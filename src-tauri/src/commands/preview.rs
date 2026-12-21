use std::collections::HashSet;
use std::fs;
use std::path::PathBuf;
use std::sync::atomic::Ordering;
use std::sync::Arc;

use codecut_core::pipeline::preview::{render_preview, MAX_PREVIEW_BYTES};
use codecut_core::temp::{strip_windows_verbatim_prefix, ManagedTempDir};
use codecut_core::traits::ProgressCallback;
use serde::Serialize;
use tauri::{ipc::Channel, State};

use crate::commands::media::resolve_media_path;
use crate::media_cache::{preview_hash, CacheGroup, CacheUsage};
use crate::state::AppState;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PreviewProxy {
    preview_id: String,
    url: String,
}

fn originals(state: &AppState) -> Result<HashSet<PathBuf>, String> {
    #[cfg(not(target_os = "android"))]
    {
        state.protected_media_paths()
    }
    #[cfg(target_os = "android")]
    {
        state
            .media_registry
            .registered_paths()
            .map(|paths| paths.into_iter().collect())
            .map_err(crate::errors::core_error)
    }
}

fn protect_paths(paths: HashSet<PathBuf>) -> HashSet<PathBuf> {
    paths
        .into_iter()
        .map(|path| {
            fs::canonicalize(&path)
                .map(|p| strip_windows_verbatim_prefix(&p))
                .unwrap_or(path)
        })
        .collect()
}

#[tauri::command]
pub async fn prepare_preview_proxy(
    state: State<'_, AppState>,
    media_id: String,
    quality: u8,
    on_progress: Channel<u8>,
) -> Result<PreviewProxy, String> {
    if !matches!(quality, 25 | 50 | 75) {
        return Err("Calidad de vista previa no válida.".into());
    }
    let source = resolve_media_path(&state, &media_id)?;
    let cache = state
        .media_cache
        .clone()
        .ok_or("La caché no está disponible.")?;
    let cancel = state.preview.begin(on_progress.id());
    let _gate = state.preview.gate.lock().await;
    if state.shutting_down.load(Ordering::SeqCst) || state.jobs.has_active_export().await {
        return Err("Espera a que termine la exportación.".into());
    }
    cancel
        .ensure_not_cancelled()
        .map_err(crate::errors::core_error)?;
    let path = source.as_path_buf();
    let reader = cache.clone();
    let (hash, cached) = tauri::async_runtime::spawn_blocking(move || {
        let hash = preview_hash(&path, quality)?;
        let cached = reader.preview(&hash);
        Ok::<_, String>((hash, cached))
    })
    .await
    .map_err(crate::errors::public_error)??;

    let path = if let Some(existing) = cached {
        existing
    } else {
        state.ensure_android_runtime().await;
        let root = state.temp_root.clone();
        let pinned: HashSet<_> = state
            .media_registry
            .preview_paths()
            .map_err(crate::errors::core_error)?
            .into_iter()
            .collect();
        let (temp, budget) = tauri::async_runtime::spawn_blocking(move || {
            let budget = pinned
                .iter()
                .filter_map(|path| fs::metadata(path).ok())
                .fold(MAX_PREVIEW_BYTES, |remaining, meta| {
                    remaining.saturating_sub(meta.len())
                });
            let temp = ManagedTempDir::create(&root, &uuid::Uuid::new_v4().to_string())?;
            Ok::<_, codecut_core::error::CoreError>((temp, budget))
        })
        .await
        .map_err(crate::errors::public_error)?
        .map_err(crate::errors::core_error)?;
        if budget == 0 {
            return Err("La caché de copias está llena. Usa una calidad menor.".into());
        }
        let output = temp
            .confined_path("preview.mp4")
            .map_err(crate::errors::core_error)?;
        let progress: ProgressCallback = Arc::new(move |fraction| {
            let _ = on_progress.send((fraction * 100.0).clamp(0.0, 99.0) as u8);
        });
        render_preview(
            state.engine.as_ref(),
            &source,
            &output,
            quality,
            budget,
            &cancel,
            &progress,
        )
        .await
        .map_err(|_| "No se pudo completar la copia. Prueba con una calidad menor.".to_string())?;
        let mut protected = originals(&state)?;
        protected.extend(
            state
                .media_registry
                .preview_paths()
                .map_err(crate::errors::core_error)?,
        );
        let check = cancel.clone();
        tauri::async_runtime::spawn_blocking(move || {
            let _temp = temp;
            if preview_hash(source.path(), quality)? != hash {
                return Err("El video cambió mientras se preparaba la copia.".into());
            }
            let protected = protect_paths(protected);
            check
                .ensure_not_cancelled()
                .map_err(crate::errors::core_error)?;
            cache.store_preview(&hash, &output, &protected)
        })
        .await
        .map_err(crate::errors::public_error)??
    };
    cancel
        .ensure_not_cancelled()
        .map_err(crate::errors::core_error)?;
    resolve_media_path(&state, &media_id)?;
    let id = state
        .media_registry
        .register_preview(path)
        .map_err(crate::errors::core_error)?;
    let url = state.media_url(&id).inspect_err(|_| {
        let _ = state.media_registry.release(&id);
    })?;
    Ok(PreviewProxy {
        preview_id: id.0,
        url,
    })
}

#[tauri::command]
#[specta::specta]
pub fn cancel_preview_proxy(state: State<'_, AppState>, channel_id: u32) {
    state.preview.cancel(Some(channel_id));
}

#[tauri::command]
#[specta::specta]
pub async fn manage_preview_cache(
    state: State<'_, AppState>,
    clear: Option<CacheGroup>,
) -> Result<CacheUsage, String> {
    let cache = state
        .media_cache
        .clone()
        .ok_or("La caché no está disponible.")?;
    let root = state.temp_root.clone();
    let mut protected = HashSet::new();
    let _gate = if clear.is_some() {
        if clear == Some(CacheGroup::Proxies) {
            state.preview.cancel(None);
        }
        let gate = state.preview.gate.lock().await;
        if state.jobs.has_active_export().await {
            return Err("Espera a que termine la exportación para liberar espacio.".into());
        }
        if clear == Some(CacheGroup::Proxies) {
            state
                .media_registry
                .release_previews()
                .map_err(crate::errors::core_error)?;
        }
        protected = originals(&state)?;
        Some(gate)
    } else {
        None
    };
    tauri::async_runtime::spawn_blocking(move || {
        cache.manage(&root, clear, &protect_paths(protected))
    })
    .await
    .map_err(crate::errors::public_error)?
}

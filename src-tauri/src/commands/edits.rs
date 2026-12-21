use crate::commands::media::{register_one, resolve_media_path, RegisteredMedia};
use crate::state::AppState;
use codecut_core::pipeline::edits::{render_edit, MediaEdit};
use codecut_core::temp::ManagedTempDir;
use codecut_core::traits::ProgressCallback;
use std::fs;
use std::path::Path;
use std::sync::Arc;
use tauri::{ipc::Channel, State};

fn temp(state: &AppState) -> Result<ManagedTempDir, String> {
    ManagedTempDir::create(&state.temp_root, &uuid::Uuid::new_v4().to_string())
        .map_err(crate::errors::core_error)
}

fn publish(state: &AppState, path: &Path, prefix: &str) -> Result<RegisteredMedia, String> {
    let folder = state.data_dir.join("generated");
    fs::create_dir_all(&folder).map_err(crate::errors::public_error)?;
    let root = state
        .data_dir
        .canonicalize()
        .map_err(crate::errors::public_error)?;
    let folder = folder.canonicalize().map_err(crate::errors::public_error)?;
    if folder.parent() != Some(root.as_path()) {
        return Err("La carpeta de medios no es válida.".into());
    }
    let ext = path
        .extension()
        .and_then(|value| value.to_str())
        .ok_or("Formato no válido.")?;
    let destination = folder.join(format!("{prefix}-{}.{ext}", uuid::Uuid::new_v4()));
    let mut source = fs::File::open(path).map_err(crate::errors::public_error)?;
    let mut output = fs::File::create_new(&destination).map_err(crate::errors::public_error)?;
    std::io::copy(&mut source, &mut output)
        .and_then(|_| output.sync_all())
        .map_err(crate::errors::public_error)?;
    drop(output);
    register_one(
        state,
        &codecut_core::temp::strip_windows_verbatim_prefix(&destination),
        None,
        None,
    )
}

#[tauri::command]
pub async fn create_media_edit(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
    media_id: String,
    edit: MediaEdit,
    on_progress: Channel<u8>,
) -> Result<RegisteredMedia, String> {
    let source = resolve_media_path(&state, &media_id)?;
    let cancel = state.edits.begin(on_progress.id());
    state.preview.cancel(None);
    let _gate = state.preview.gate.lock().await;
    if state
        .shutting_down
        .load(std::sync::atomic::Ordering::SeqCst)
        || state.jobs.has_active_export().await
    {
        return Err("Espera al final de la exportación.".into());
    }
    cancel
        .ensure_not_cancelled()
        .map_err(crate::errors::core_error)?;
    state.ensure_android_runtime().await;
    let dir = temp(&state)?;
    let name = match &edit {
        MediaEdit::Freeze { .. } => "Fotograma",
        MediaEdit::Reverse { .. } => "Reversa",
        MediaEdit::Audio { .. } => "Audio",
    };
    let progress: ProgressCallback = Arc::new(move |v| {
        let _ = on_progress.send((100.0 * v).clamp(0.0, 99.0) as u8);
    });
    let result = render_edit(
        state.engine.as_ref(),
        &source,
        edit,
        &dir,
        &cancel,
        &progress,
    )
    .await
    .map_err(|_| {
        "No se pudo procesar el tramo. Revisa su duración, el audio y el espacio disponible."
            .to_string()
    })?;
    tauri::async_runtime::spawn_blocking(move || {
        use tauri::Manager;
        let _dir = dir;
        cancel
            .ensure_not_cancelled()
            .map_err(crate::errors::core_error)?;
        publish(&app.state::<AppState>(), &result, name)
    })
    .await
    .map_err(crate::errors::public_error)?
}

#[tauri::command]
#[specta::specta]
pub fn cancel_media_edit(state: State<'_, AppState>, channel_id: u32) {
    state.edits.cancel(Some(channel_id));
}

#[cfg(target_os = "android")]
#[tauri::command]
pub async fn voice_recording(
    state: State<'_, AppState>,
    action: String,
) -> Result<Option<RegisteredMedia>, String> {
    let bridge = state.require_android_bridge()?;
    let mut active = state.recording.lock().await;
    if action == "start" && active.is_none() {
        let dir = temp(&state)?;
        let path = dir
            .confined_path("voice.m4a")
            .map_err(crate::errors::core_error)?;
        bridge.record_voice(Some(&path)).await?;
        *active = Some(dir);
        return Ok(None);
    }
    if !matches!(action.as_str(), "save" | "discard") {
        return Err("Ya hay una grabación en curso.".into());
    }
    let dir = active.take().ok_or("No hay una grabación activa.")?;
    bridge.record_voice(None).await?;
    if action == "discard" {
        return Ok(None);
    }
    let path = dir
        .confined_path("voice.m4a")
        .map_err(crate::errors::core_error)?;
    publish(&state, &path, "Voz").map(Some)
}

#[cfg(not(target_os = "android"))]
#[tauri::command]
pub fn voice_recording(
    state: State<'_, AppState>,
    request: tauri::ipc::Request<'_>,
) -> Result<Option<RegisteredMedia>, String> {
    let bytes = match request.body() {
        tauri::ipc::InvokeBody::Raw(bytes)
            if (4800..=2880000).contains(&bytes.len()) && bytes.len() % 2 == 0 =>
        {
            bytes
        }
        _ => return Err("La grabación debe durar entre 0,1 y 60 segundos.".into()),
    };
    let size = bytes.len() as u32;
    let mut wav = Vec::with_capacity(size as usize + 44);
    wav.extend(b"RIFF");
    wav.extend((36 + size).to_le_bytes());
    wav.extend(b"WAVEfmt ");
    wav.extend(16_u32.to_le_bytes());
    wav.extend([1, 0, 1, 0]);
    wav.extend(24000_u32.to_le_bytes());
    wav.extend(48000_u32.to_le_bytes());
    wav.extend([2, 0, 16, 0]);
    wav.extend(b"data");
    wav.extend(size.to_le_bytes());
    wav.extend_from_slice(bytes);
    let dir = temp(&state)?;
    let path = dir
        .write_file("voice.wav", &wav)
        .map_err(crate::errors::core_error)?;
    publish(&state, &path, "Voz").map(Some)
}

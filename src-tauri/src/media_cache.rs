use std::collections::{BTreeMap, HashSet};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};

use codecut_core::pipeline::clip_cache::{
    sha256_hex, CLIP_CACHE_DIR_NAME, DEFAULT_CLIP_CACHE_MAX_BYTES,
};
use codecut_core::pipeline::preview::MAX_PREVIEW_BYTES;
use codecut_core::temp::strip_windows_verbatim_prefix;
use serde::{Deserialize, Serialize};

use crate::paths::write_file_atomic;

pub const DEFAULT_MEDIA_CACHE_MAX_BYTES: u64 = 256 * 1024 * 1024;
const MEDIA_CACHE_SCHEMA_VERSION: &str = "media-cache-v1";
const MAX_CACHE_ENTRY_BYTES: usize = 8 * 1024 * 1024;
const MAX_FRAMES_PER_ENTRY: usize = 96;
const MAX_WAVEFORM_PEAKS: usize = 1024;

#[derive(Debug, Clone, Deserialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct MediaCacheKeyInput {
    #[serde(default)]
    pub name: Option<String>,
    #[serde(default)]
    pub source_path: Option<String>,
    #[serde(default)]
    pub source_uri: Option<String>,
    pub size: u64,
    #[serde(default)]
    pub mtime_ms: Option<u64>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct MediaCacheEntry {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub duration: Option<f64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub thumbnail: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub waveform: Option<Vec<f32>>,
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    pub frames: BTreeMap<String, String>,
}

#[derive(Debug, Clone, Default, Deserialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct MediaCachePatch {
    #[serde(default)]
    pub duration: Option<f64>,
    #[serde(default)]
    pub thumbnail: Option<String>,
    #[serde(default)]
    pub waveform: Option<Vec<f32>>,
    #[serde(default)]
    pub frames: BTreeMap<String, String>,
}

fn is_valid_hash(hash: &str) -> bool {
    hash.len() == 64 && hash.bytes().all(|byte| byte.is_ascii_hexdigit())
}

#[derive(Clone, Copy, Deserialize, specta::Type, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum CacheGroup {
    Media,
    Proxies,
    Clips,
}

#[derive(Serialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct CacheUsage {
    media_bytes: u64,
    proxy_bytes: u64,
    clip_bytes: u64,
    media_limit: u64,
    proxy_limit: u64,
    clip_limit: u64,
}

fn cache_file_hash(name: &str, group: CacheGroup) -> Option<&str> {
    let hash = match group {
        CacheGroup::Media => name.strip_suffix(".json")?,
        CacheGroup::Proxies => name.strip_prefix("preview-")?.strip_suffix(".mp4")?,
        CacheGroup::Clips => name.strip_suffix(".mkv")?,
    };
    is_valid_hash(hash).then_some(hash)
}

fn regular_cache_file(path: &Path) -> Option<fs::Metadata> {
    let meta = fs::symlink_metadata(path).ok()?;
    if !meta.is_file() || strip_windows_verbatim_prefix(&fs::canonicalize(path).ok()?) != path {
        return None;
    }
    Some(meta)
}

fn trim_cache(
    root: &Path,
    group: CacheGroup,
    limit: Option<u64>,
    protected: &HashSet<PathBuf>,
) -> Result<u64, String> {
    let mut total = 0_u64;
    let mut pinned = 0_u64;
    let mut candidates = Vec::new();
    let entries = match fs::read_dir(root) {
        Ok(entries) => entries,
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => return Ok(0),
        Err(error) => return Err(crate::errors::public_error(error)),
    };
    for entry in entries {
        let path = entry.map_err(crate::errors::public_error)?.path();
        let Some(name) = path.file_name().and_then(|value| value.to_str()) else {
            continue;
        };
        if cache_file_hash(name, group).is_none() {
            continue;
        }
        let Some(meta) = regular_cache_file(&path) else {
            continue;
        };
        total = total.saturating_add(meta.len());
        if protected.contains(&path) {
            pinned = pinned.saturating_add(meta.len());
        } else if limit.is_some() {
            candidates.push((meta.modified().unwrap_or(UNIX_EPOCH), path, meta.len()));
        }
    }
    if let Some(limit) = limit {
        if limit > 0 && pinned > limit {
            return Ok(total);
        }
        candidates.sort_by_key(|entry| entry.0);
        for (_, path, size) in candidates {
            if limit > 0 && total <= limit {
                break;
            }
            if regular_cache_file(&path).is_some() && fs::remove_file(&path).is_ok() {
                total = total.saturating_sub(size);
            }
        }
    }
    Ok(total)
}

pub fn preview_hash(source: &Path, quality: u8) -> Result<String, String> {
    let path = fs::canonicalize(source).map_err(crate::errors::public_error)?;
    let meta = fs::metadata(&path).map_err(crate::errors::public_error)?;
    let modified = meta
        .modified()
        .map_err(crate::errors::public_error)?
        .duration_since(UNIX_EPOCH)
        .map_err(crate::errors::public_error)?
        .as_nanos();
    let mut key = format!("preview-v1|{quality}|{}|{modified}|", meta.len()).into_bytes();
    key.extend_from_slice(path.as_os_str().as_encoded_bytes());
    Ok(sha256_hex(&key))
}

fn is_tmp_cache_file(path: &Path) -> bool {
    path.file_name()
        .and_then(|name| name.to_str())
        .is_some_and(|name| name.contains(".tmp"))
}

fn is_valid_data_image_url(value: &str) -> bool {
    value.starts_with("data:image/") && value.len() <= 512 * 1024
}

fn display_name_for_key(input: &MediaCacheKeyInput) -> &str {
    if let Some(name) = input
        .name
        .as_deref()
        .map(str::trim)
        .filter(|v| !v.is_empty())
    {
        return name;
    }
    if let Some(path) = input
        .source_path
        .as_deref()
        .map(str::trim)
        .filter(|v| !v.is_empty())
    {
        if let Some(file_name) = Path::new(path).file_name().and_then(|v| v.to_str()) {
            if !file_name.trim().is_empty() {
                return file_name;
            }
        }
    }
    "media"
}

pub fn compute_media_cache_hash(input: &MediaCacheKeyInput) -> Option<String> {
    if input.size == 0 {
        return None;
    }
    let name = display_name_for_key(input);
    let payload = match input.mtime_ms {
        Some(mtime_ms) => format!(
            "{MEDIA_CACHE_SCHEMA_VERSION}\0{name}\0{}\0{mtime_ms}",
            input.size
        ),
        None => {
            let identity = input
                .source_path
                .as_deref()
                .or(input.source_uri.as_deref())
                .filter(|value| !value.trim().is_empty())
                .unwrap_or(name);
            format!(
                "{MEDIA_CACHE_SCHEMA_VERSION}\0{identity}\0{}\0none",
                input.size
            )
        }
    };
    Some(sha256_hex(payload.as_bytes()))
}

pub struct MediaCache {
    root: PathBuf,
    io_lock: Mutex<()>,
}

impl MediaCache {
    pub fn new(raw_root: &Path) -> Result<Self, String> {
        fs::create_dir_all(raw_root).map_err(crate::errors::public_error)?;
        if fs::symlink_metadata(raw_root)
            .map_err(crate::errors::public_error)?
            .is_symlink()
        {
            return Err("La carpeta de caché no puede ser un enlace.".into());
        }
        let canonical = fs::canonicalize(raw_root).map_err(crate::errors::public_error)?;
        Ok(Self {
            root: strip_windows_verbatim_prefix(&canonical),
            io_lock: Mutex::new(()),
        })
    }

    pub fn manage(
        &self,
        temp_root: &Path,
        clear: Option<CacheGroup>,
        protected: &HashSet<PathBuf>,
    ) -> Result<CacheUsage, String> {
        let _guard = self.io_lock.lock().unwrap_or_else(|e| e.into_inner());
        if fs::symlink_metadata(temp_root)
            .map_err(crate::errors::public_error)?
            .is_symlink()
        {
            return Err("La carpeta temporal no puede ser un enlace.".into());
        }
        let clip_root = strip_windows_verbatim_prefix(
            &fs::canonicalize(temp_root).map_err(crate::errors::public_error)?,
        )
        .join(CLIP_CACHE_DIR_NAME);
        let usage = |group, root: &Path| {
            let limit = (clear == Some(group)).then_some(0);
            let bytes = trim_cache(root, group, limit, protected)?;
            if limit.is_some() && bytes > 0 {
                return Err("Quedaron archivos en uso. Vuelve a intentarlo más tarde.".to_string());
            }
            Ok(bytes)
        };
        Ok(CacheUsage {
            media_bytes: usage(CacheGroup::Media, &self.root)?,
            proxy_bytes: usage(CacheGroup::Proxies, &self.root)?,
            clip_bytes: usage(CacheGroup::Clips, &clip_root)?,
            media_limit: DEFAULT_MEDIA_CACHE_MAX_BYTES,
            proxy_limit: MAX_PREVIEW_BYTES,
            clip_limit: DEFAULT_CLIP_CACHE_MAX_BYTES,
        })
    }

    pub fn preview(&self, hash: &str) -> Option<PathBuf> {
        if !is_valid_hash(hash) {
            return None;
        }
        let path = self.root.join(format!("preview-{hash}.mp4"));
        let meta = regular_cache_file(&path)?;
        if meta.len() == 0 || meta.len() > MAX_PREVIEW_BYTES {
            return None;
        }
        if let Ok(file) = fs::OpenOptions::new().write(true).open(&path) {
            let _ = file.set_modified(SystemTime::now());
        }
        Some(path)
    }

    pub fn store_preview(
        &self,
        hash: &str,
        staged: &Path,
        protected: &HashSet<PathBuf>,
    ) -> Result<PathBuf, String> {
        let _guard = self.io_lock.lock().unwrap_or_else(|e| e.into_inner());
        let size = regular_cache_file(staged)
            .map(|meta| meta.len())
            .unwrap_or(0);
        if !is_valid_hash(hash) || size == 0 || size >= MAX_PREVIEW_BYTES {
            return Err("La copia no es válida o supera el límite de caché.".into());
        }
        let target = self.root.join(format!("preview-{hash}.mp4"));
        if fs::symlink_metadata(&target).is_ok()
            || strip_windows_verbatim_prefix(
                &fs::canonicalize(&self.root).map_err(crate::errors::public_error)?,
            ) != self.root
        {
            return Err("No se pudo reservar la copia de vista previa.".into());
        }
        let limit = MAX_PREVIEW_BYTES - size;
        if trim_cache(&self.root, CacheGroup::Proxies, Some(limit), protected)? > limit {
            return Err("La caché de copias está llena. Usa una calidad menor.".into());
        }
        fs::rename(staged, &target).map_err(crate::errors::public_error)?;
        Ok(target)
    }

    fn confined_existing(&self, candidate: &Path) -> Option<PathBuf> {
        let canonical = fs::canonicalize(candidate).ok()?;
        let normalized = strip_windows_verbatim_prefix(&canonical);
        if normalized.starts_with(&self.root) && normalized != self.root {
            Some(normalized)
        } else {
            None
        }
    }

    fn entry_path(&self, hash: &str) -> Option<PathBuf> {
        if !is_valid_hash(hash) {
            return None;
        }
        let target = self.root.join(format!("{hash}.json"));
        if target.starts_with(&self.root) && target != self.root {
            Some(target)
        } else {
            None
        }
    }

    pub fn cleanup_stale_temps(&self) {
        let _guard = match self.io_lock.lock() {
            Ok(guard) => guard,
            Err(poisoned) => poisoned.into_inner(),
        };
        let Ok(entries) = fs::read_dir(&self.root) else {
            return;
        };
        for entry in entries.flatten() {
            let path = entry.path();
            let Ok(file_type) = entry.file_type() else {
                continue;
            };
            if file_type.is_symlink() || !file_type.is_file() {
                continue;
            }
            if is_tmp_cache_file(&path) {
                if let Some(confined) = self.confined_existing(&path) {
                    let _ = fs::remove_file(&confined);
                }
            }
        }
    }

    pub fn get(&self, input: &MediaCacheKeyInput) -> Option<MediaCacheEntry> {
        let hash = compute_media_cache_hash(input)?;
        let _guard = match self.io_lock.lock() {
            Ok(guard) => guard,
            Err(poisoned) => poisoned.into_inner(),
        };
        let candidate = self.entry_path(&hash)?;
        let confined = self.confined_existing(&candidate)?;
        let bytes = fs::read(&confined).ok()?;
        let Ok(parsed) = serde_json::from_slice::<MediaCacheEntry>(&bytes) else {
            let _ = fs::remove_file(&confined);
            return None;
        };
        if let Ok(file) = fs::OpenOptions::new().write(true).open(&confined) {
            let _ = file.set_modified(SystemTime::now());
        }
        Some(parsed)
    }

    pub fn put(&self, input: &MediaCacheKeyInput, patch: MediaCachePatch) -> Result<(), String> {
        let Some(hash) = compute_media_cache_hash(input) else {
            return Ok(());
        };
        let _guard = match self.io_lock.lock() {
            Ok(guard) => guard,
            Err(poisoned) => poisoned.into_inner(),
        };
        let Some(target) = self.entry_path(&hash) else {
            return Err("Clave de caché de medios no válida.".to_string());
        };

        let mut entry = if let Some(existing) = self.confined_existing(&target) {
            fs::read(&existing)
                .ok()
                .and_then(|bytes| serde_json::from_slice::<MediaCacheEntry>(&bytes).ok())
                .unwrap_or_default()
        } else {
            MediaCacheEntry::default()
        };

        if let Some(duration) = patch
            .duration
            .filter(|value| value.is_finite() && *value > 0.0)
        {
            entry.duration = Some(duration);
        }
        if let Some(thumbnail) = patch
            .thumbnail
            .filter(|value| is_valid_data_image_url(value))
        {
            entry.thumbnail = Some(thumbnail);
        }
        if let Some(waveform) = patch.waveform.filter(|peaks| !peaks.is_empty()) {
            let sanitized: Vec<f32> = waveform
                .into_iter()
                .take(MAX_WAVEFORM_PEAKS)
                .map(|peak| {
                    if peak.is_finite() {
                        peak.clamp(0.0, 1.0)
                    } else {
                        0.0
                    }
                })
                .collect();
            entry.waveform = Some(sanitized);
        }
        for (time_key, data_url) in patch.frames {
            let trimmed_key = time_key.trim();
            if trimmed_key.is_empty() || trimmed_key.len() > 32 {
                continue;
            }
            if is_valid_data_image_url(&data_url) {
                entry.frames.insert(trimmed_key.to_string(), data_url);
            }
        }
        while entry.frames.len() > MAX_FRAMES_PER_ENTRY {
            let Some(first_key) = entry.frames.keys().next().cloned() else {
                break;
            };
            entry.frames.remove(&first_key);
        }

        let bytes = serde_json::to_vec(&entry).map_err(crate::errors::public_error)?;
        if bytes.len() > MAX_CACHE_ENTRY_BYTES {
            return Err(
                "La entrada de caché de medios supera el tamaño máximo permitido.".to_string(),
            );
        }
        write_file_atomic(&target, &bytes)?;
        let _ = trim_cache(
            &self.root,
            CacheGroup::Media,
            Some(DEFAULT_MEDIA_CACHE_MAX_BYTES),
            &HashSet::from([target]),
        );
        Ok(())
    }
}

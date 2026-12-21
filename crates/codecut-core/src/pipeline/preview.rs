use std::path::Path;
use std::sync::Arc;

use crate::error::CoreError;
use crate::temp::UserMediaPath;
use crate::traits::{CancellationFlag, LogCallback, MediaEngine, ProgressCallback};

pub const MAX_PREVIEW_BYTES: u64 = 1024 * 1024 * 1024;

fn preview_args(
    input: &Path,
    output: &Path,
    quality: u8,
    budget: u64,
) -> Result<Vec<String>, CoreError> {
    if !matches!(quality, 25 | 50 | 75) {
        return Err(CoreError::validation("Invalid preview scale."));
    }
    // FFmpeg aplica la rotación antes del filtro y ajusta el SAR al redondear a píxeles pares.
    let scale = format!(
        "scale=2*max(1\\,round(iw*{quality}/200)):2*max(1\\,round(ih*{quality}/200)):flags=bilinear"
    );
    let input = input.to_string_lossy();
    let output = output.to_string_lossy();
    let limit = budget.min(MAX_PREVIEW_BYTES).to_string();
    let args = [
        "-hide_banner",
        "-nostdin",
        "-n",
        "-threads",
        "1",
        "-filter_threads",
        "1",
        "-i",
        input.as_ref(),
        "-map",
        "0:V:0",
        "-map",
        "0:a:0?",
        "-vf",
        scale.as_str(),
        "-c:v",
        "libx264",
        "-threads:v",
        "2",
        "-preset",
        "veryfast",
        "-crf",
        "25",
        "-pix_fmt",
        "yuv420p",
        "-g",
        "30",
        "-fps_mode",
        "vfr",
        "-c:a",
        "aac",
        "-ac",
        "2",
        "-b:a",
        "128k",
        "-map_metadata",
        "-1",
        "-movflags",
        "+faststart",
        "-fs",
        limit.as_str(),
        output.as_ref(),
    ]
    .map(str::to_owned);
    Ok(Vec::from(args))
}

pub async fn render_preview(
    engine: &dyn MediaEngine,
    source: &UserMediaPath,
    output: &Path,
    quality: u8,
    budget: u64,
    cancel: &CancellationFlag,
    progress: &ProgressCallback,
) -> Result<(), CoreError> {
    let args = preview_args(source.path(), output, quality, budget)?;
    cancel.ensure_not_cancelled()?;
    let info = engine.probe(source).await?;
    if info.width == 0 || info.height == 0 || !info.duration.is_finite() || info.duration <= 0.0 {
        return Err(CoreError::internal(
            "Missing video or duration for preview.",
        ));
    }
    let log: LogCallback = Arc::new(|_, _| {});
    cancel.ensure_not_cancelled()?;
    engine
        .run_ffmpeg(&args, info.duration, 0, cancel, progress, &log)
        .await?;
    cancel.ensure_not_cancelled()?;
    // -fs puede cerrar el MP4 con éxito antes del último fotograma.
    let durations = engine.probe_export(output).await?;
    if std::fs::metadata(output)?.len() >= budget
        || !durations.video.is_finite()
        || durations.video <= 0.0
        || (durations.video - info.duration).abs() > 0.25
        || (info.has_audio && durations.audio <= 0.0)
    {
        return Err(CoreError::IncompleteExport {
            expected: info.duration,
            video: durations.video,
            audio: durations.audio,
        });
    }
    cancel.ensure_not_cancelled()
}

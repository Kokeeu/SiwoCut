use crate::error::CoreError;
use crate::model::export::EncodingSettings;
use crate::traits::{CancellationFlag, LogCallback, MediaEngine, ProgressCallback};
use crate::validation::validate_export_durations;
use serde::Deserialize;
use std::path::Path;

#[derive(Clone, Copy, Debug, Deserialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub enum DeliveryKind {
    Fragment,
    Cover,
    Gif,
}

#[derive(Clone, Copy, Debug, Deserialize, specta::Type)]
pub struct Delivery {
    pub kind: DeliveryKind,
    pub start: f64,
    pub end: f64,
}

impl Delivery {
    pub fn extension(self) -> &'static str {
        match self.kind {
            DeliveryKind::Fragment => "mp4",
            DeliveryKind::Cover => "png",
            DeliveryKind::Gif => "gif",
        }
    }

    pub fn validate(self, duration: f64) -> Result<(), CoreError> {
        let length = self.end - self.start;
        if !(0.0..duration).contains(&self.start)
            || !self.end.is_finite()
            || self.end > duration + 0.001
            || (!matches!(self.kind, DeliveryKind::Cover) && length < 0.09999)
            || (matches!(self.kind, DeliveryKind::Gif) && length > 12.0001)
        {
            return Err(CoreError::validation("Invalid export range."));
        }
        Ok(())
    }

    #[allow(clippy::too_many_arguments)]
    pub(crate) async fn convert(
        self,
        engine: &dyn MediaEngine,
        input: &Path,
        output: &Path,
        settings: &EncodingSettings,
        cancel: &CancellationFlag,
        progress: &ProgressCallback,
        log: &LogCallback,
    ) -> Result<(), CoreError> {
        cancel.ensure_not_cancelled()?;
        let seconds = (self.end - self.start).max(0.1);
        let mut args = [
            "-nostdin",
            "-hide_banner",
            "-n",
            "-threads",
            "2",
            "-filter_threads",
            "1",
            "-ss",
            &self.start.to_string(),
            "-i",
            &input.to_string_lossy(),
        ]
        .map(str::to_owned)
        .to_vec();
        match self.kind {
            DeliveryKind::Cover => args.extend(
                [
                    "-an",
                    "-frames:v",
                    "1",
                    "-c:v",
                    "png",
                    "-threads:v",
                    "1",
                    "-update",
                    "1",
                ]
                .map(str::to_owned),
            ),
            DeliveryKind::Fragment => {
                args.extend(
                    [
                        "-t",
                        &seconds.to_string(),
                        "-c:v",
                        "libx264",
                        "-threads:v",
                        "2",
                        "-preset",
                        "veryfast",
                        "-pix_fmt",
                        "yuv420p",
                        "-crf",
                        &settings.crf.to_string(),
                        "-maxrate",
                        &format!("{}k", settings.max_rate_kbps),
                        "-bufsize",
                        &format!("{}k", settings.buffer_size_kbps),
                        "-c:a",
                        "aac",
                        "-b:a",
                        &format!("{}k", settings.audio_bitrate_kbps),
                        "-movflags",
                        "+faststart",
                    ]
                    .map(str::to_owned),
                );
            }
            DeliveryKind::Gif => {
                let filter = format!("trim=duration={seconds:.6},fps=12,scale=360:640:flags=lanczos,split[frames][sample];[sample]palettegen[colors];[frames][colors]paletteuse=dither=bayer");
                args.extend(["-an", "-vf", &filter, "-loop", "0"].map(str::to_owned));
            }
        }
        args.push(output.to_string_lossy().into_owned());
        engine
            .run_ffmpeg(&args, seconds, 0, cancel, progress, log)
            .await?;
        cancel.ensure_not_cancelled()?;
        if std::fs::metadata(output)?.len() == 0 {
            return Err(CoreError::internal("Missing export output."));
        }
        if matches!(self.kind, DeliveryKind::Fragment) {
            validate_export_durations(
                engine.probe_export(output).await?,
                seconds,
                settings.fps.value(),
            )?;
        }
        Ok(())
    }
}

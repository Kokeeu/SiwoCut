use crate::error::CoreError;
use crate::model::speed::{atempo_chain, Speed};
use crate::temp::{ManagedTempDir, UserMediaPath};
use crate::traits::{CancellationFlag, LogCallback, MediaEngine, ProgressCallback};
use serde::Deserialize;
use std::path::PathBuf;
use std::sync::Arc;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum AudioEffect {
    Clean,
    Radio,
    Echo,
    Robot,
    Bass,
    Presence,
}

#[derive(Deserialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum MediaEdit {
    Freeze {
        at: f64,
        seconds: f64,
    },
    Reverse {
        start: f64,
        end: f64,
    },
    Audio {
        start: f64,
        end: f64,
        speed: f64,
        effect: AudioEffect,
    },
}

fn effect_chain(effect: AudioEffect, speed: f64, length: f64) -> String {
    let mut chain = atempo_chain(speed);
    let filter = match effect {
        AudioEffect::Clean => "anull",
        AudioEffect::Radio => "highpass=f=350,lowpass=f=3400,acompressor",
        AudioEffect::Echo => "aecho=0.8:0.75:120|250:0.35|0.2",
        AudioEffect::Robot => "tremolo=f=45:d=0.95,highpass=f=160",
        AudioEffect::Bass => "bass=g=6:f=110,alimiter=limit=0.95",
        AudioEffect::Presence => "highpass=f=80,treble=g=4,acompressor",
    };
    chain.push(filter.to_string());
    chain.push(format!("apad,atrim=duration={length:.6}"));
    chain.join(",")
}

pub async fn render_edit(
    engine: &dyn MediaEngine,
    source: &UserMediaPath,
    edit: MediaEdit,
    dir: &ManagedTempDir,
    cancel: &CancellationFlag,
    progress: &ProgressCallback,
) -> Result<PathBuf, CoreError> {
    let info = engine.probe(source).await?;
    let video = info.width > 0 && info.height > 0;
    let valid =
        |start: f64, end: f64| start >= 0.0 && end - start >= 0.05 && end <= info.duration + 0.04;
    let path = source.path().to_string_lossy();
    let log: LogCallback = Arc::new(|_, _| {});
    let base = || {
        [
            "-nostdin",
            "-hide_banner",
            "-n",
            "-threads",
            "2",
            "-filter_threads",
            "1",
        ]
        .map(str::to_owned)
        .to_vec()
    };
    let mut args = base();
    let audio = matches!(&edit, MediaEdit::Audio { .. });
    let output = dir.confined_path(if audio { "audio.m4a" } else { "video.mp4" })?;
    let mut fraction = 0.0;
    let length = match edit {
        MediaEdit::Freeze { at, seconds }
            if video && at >= 0.0 && at < info.duration && (0.1..=30.0).contains(&seconds) =>
        {
            let seek = at.min((info.duration - 1.0 / info.fps.clamp(1.0, 120.0)).max(0.0));
            args.extend(["-ss", &seek.to_string(), "-i", &path, "-map", "0:V:0", "-an",
                "-vf", "trim=end_frame=1,setpts=PTS-STARTPTS,scale=ceil(iw/2)*2:ceil(ih/2)*2,tpad=stop_mode=clone:stop=-1,fps=30",
                "-t",&seconds.to_string(),"-c:v","libx264","-preset","veryfast","-crf","16","-pix_fmt","yuv420p","-threads:v","2"].map(str::to_owned));
            seconds
        }
        MediaEdit::Reverse { start, end } if video && valid(start, end) && end - start <= 60.0 => {
            // reverse retiene todos los fotogramas de su entrada. Cada invocación decodifica solo un bloque.
            let bytes = u64::from(info.width)
                .saturating_mul(u64::from(info.height))
                .saturating_mul(2)
                .max(1);
            let block = (128 * 1024 * 1024 / bytes).clamp(1, 90) as u32;
            let total = ((end - start) * 30.0).round().max(1.0) as u32;
            let mut pending = total;
            let mut manifest = String::from("ffconcat version 1.0\n");
            while pending > 0 {
                cancel.ensure_not_cancelled()?;
                let frames = pending.min(block);
                let pos = (start + f64::from(pending - frames) / 30.0)
                    .min((info.duration - 1.0 / info.fps.clamp(1.0, 120.0)).max(0.0));
                let part = format!("part-{pending}.mp4");
                let dest = dir.confined_path(&part)?;
                let mut segment = base();
                let filter = format!("fps=30:start_time=0,tpad=stop_mode=clone:stop={frames},trim=end_frame={frames},scale=ceil(iw/2)*2:ceil(ih/2)*2,format=yuv420p,reverse,setpts=N/(30*TB)");
                let seconds = f64::from(frames) / 30.0;
                segment.extend(
                    [
                        "-ss",
                        &pos.to_string(),
                        "-t",
                        &(seconds + 0.1).to_string(),
                        "-i",
                        &path,
                        "-map",
                        "0:V:0",
                        "-an",
                        "-vf",
                        &filter,
                        "-c:v",
                        "libx264",
                        "-preset",
                        "veryfast",
                        "-crf",
                        "17",
                        "-threads:v",
                        "2",
                        "-bf",
                        "0",
                        &dest.to_string_lossy(),
                    ]
                    .map(str::to_owned),
                );
                let ignore: ProgressCallback = Arc::new(|_| {});
                engine
                    .run_ffmpeg(&segment, seconds, 0, cancel, &ignore, &log)
                    .await?;
                manifest.push_str(&format!("file '{part}'\n"));
                pending -= frames;
                progress(0.9 * f64::from(total - pending) / f64::from(total));
            }
            fraction = 0.9;
            let list = dir.write_file("reverse.ffconcat", manifest.as_bytes())?;
            args.extend(
                ["-f", "concat", "-safe", "1", "-i", &list.to_string_lossy()].map(str::to_owned),
            );
            if info.has_audio {
                args.extend(
                    [
                        "-ss",
                        &start.to_string(),
                        "-t",
                        &(end - start).to_string(),
                        "-i",
                        &path,
                        "-map",
                        "1:a:0",
                        "-af",
                        "aresample=48000,areverse,asetpts=N/SR/TB",
                        "-ac",
                        "2",
                        "-c:a",
                        "aac",
                        "-b:a",
                        "192k",
                    ]
                    .map(str::to_owned),
                );
            }
            args.extend(["-map", "0:v:0", "-c:v", "copy"].map(str::to_owned));
            end - start
        }
        MediaEdit::Audio {
            start,
            end,
            speed,
            effect,
        } if info.has_audio && valid(start, end) && Speed::from_number(speed).is_some() => {
            let length = (end - start) / speed;
            let chain = effect_chain(effect, speed, length);
            args.extend(
                [
                    "-ss",
                    &start.to_string(),
                    "-t",
                    &(end - start).to_string(),
                    "-i",
                    &path,
                    "-map",
                    "0:a:0",
                    "-vn",
                    "-af",
                    &chain,
                    "-c:a",
                    "aac",
                    "-ac",
                    "2",
                    "-ar",
                    "48000",
                    "-b:a",
                    "192k",
                ]
                .map(str::to_owned),
            );
            length
        }
        _ => return Err(CoreError::validation("Invalid media edit interval.")),
    };
    args.extend(["-movflags", "+faststart", &output.to_string_lossy()].map(str::to_owned));
    let report = progress.clone();
    let final_progress: ProgressCallback =
        Arc::new(move |p| report(fraction + (1.0 - fraction) * p));
    cancel.ensure_not_cancelled()?;
    engine
        .run_ffmpeg(&args, length, 0, cancel, &final_progress, &log)
        .await?;
    let result = engine.probe(&UserMediaPath::new(output.clone())).await?;
    if !result.duration.is_finite()
        || (result.duration - length).abs() > 0.15
        || (audio && !result.has_audio)
        || (!audio && result.width == 0)
    {
        return Err(CoreError::internal("Incomplete derived media."));
    }
    cancel.ensure_not_cancelled()?;
    Ok(output)
}

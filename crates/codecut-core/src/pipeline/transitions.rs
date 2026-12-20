use std::collections::BTreeMap;

use crate::constants::AUDIO_RATE;
use crate::model::clip::ClipExport;
use crate::model::transition::{resolve_all_xfades, TransitionSpec};

// Con salidas de caché la segunda entrada puede llegar a EOF antes del
// fundido. En FFmpeg 7.1 eso puede cerrar acrossfade con audio pendiente.
fn group_audio_filter(
    audio: &str,
    start: f64,
    end: f64,
    previous_end: f64,
    next_start: f64,
) -> String {
    let sample_at = |seconds: f64| (seconds * f64::from(AUDIO_RATE)).round() as i64;
    let first = sample_at(start);
    let last = sample_at(end);
    let samples = (last - first).max(1);
    let fade_in = sample_at(previous_end) - first;
    let fade_out = last - sample_at(next_start);
    let mut chain = format!("[{audio}]atrim=end_sample={samples},asettb=1/{AUDIO_RATE},asetpts=N");
    if fade_in > 0 {
        chain.push_str(&format!(",afade=t=in:ss=0:ns={fade_in}:c=tri"));
    }
    if fade_out > 0 {
        let fade_start = samples - fade_out;
        chain.push_str(&format!(",afade=t=out:ss={fade_start}:ns={fade_out}:c=tri"));
    }
    if first > 0 {
        chain.push_str(&format!(",adelay={first}S:all=1"));
    }
    chain
}

pub fn append_transition_graph(
    filters: &mut Vec<String>,
    clips: &[ClipExport],
    transitions: &BTreeMap<String, TransitionSpec>,
    clip_durations: &[f64],
    output_fps: u32,
) {
    if clips.len() == 1 {
        filters.push("[c0]null[vc]".to_string());
        filters.push("[a0]anull[ac]".to_string());
        return;
    }

    let links = resolve_all_xfades(clips, transitions, clip_durations);

    let mut groups: Vec<Vec<usize>> = Vec::new();
    let mut current_group: Vec<usize> = vec![0];
    for (i, link) in links.iter().enumerate() {
        if link.transition_type.is_some() {
            groups.push(std::mem::take(&mut current_group));
            current_group = vec![i + 1];
        } else {
            current_group.push(i + 1);
        }
    }
    groups.push(current_group);

    let mut group_labels: Vec<(String, String)> = Vec::with_capacity(groups.len());
    for (g, indices) in groups.iter().enumerate() {
        if indices.len() == 1 {
            group_labels.push((format!("c{}", indices[0]), format!("a{}", indices[0])));
        } else {
            let v = format!("g{g}v");
            let a = format!("g{g}a");
            let inputs: String = indices
                .iter()
                .map(|idx| format!("[c{idx}][a{idx}]"))
                .collect::<Vec<_>>()
                .join("");
            filters.push(format!(
                "{inputs}concat=n={}:v=1:a=1[{v}][{a}]",
                indices.len()
            ));
            group_labels.push((v, a));
        }
    }

    if groups.len() == 1 {
        let (video, audio) = &group_labels[0];
        filters.push(format!("[{video}]null[vc]"));
        filters.push(format!("[{audio}]anull[ac]"));
        return;
    }

    let mut audio_inputs = String::new();
    let mut cur_v = "xf0a".to_string();
    filters.push(format!(
        "[{}]settb=AVTB,fps={output_fps},format=yuv420p,setsar=1[{cur_v}]",
        group_labels[0].0
    ));
    let mut start = 0.0;
    let mut previous_end = 0.0;
    for (g, indices) in groups.iter().enumerate() {
        let link = links.get(indices[indices.len() - 1]);
        let group_duration: f64 = indices
            .iter()
            .map(|idx| clip_durations.get(*idx).copied().unwrap_or(0.0))
            .sum();
        let end = start + group_duration;
        let dur = link.map_or(0.0, |link| link.duration);
        let offset = (end - dur).max(0.0);
        let chain = group_audio_filter(&group_labels[g].1, start, end, previous_end, offset);
        filters.push(format!("{chain}[ga{g}]"));
        audio_inputs.push_str(&format!("[ga{g}]"));
        previous_end = end;
        start = offset;

        let Some(transition_type) = link.and_then(|link| link.transition_type) else {
            break;
        };
        let next_v = &group_labels[g + 1].0;
        let is_last = g == groups.len() - 2;
        let v_label = if is_last {
            "vc".to_string()
        } else {
            format!("gv{g}")
        };
        let xf_b = format!("xf{g}b");
        filters.push(format!(
            "[{next_v}]settb=AVTB,fps={output_fps},format=yuv420p,setsar=1[{xf_b}]"
        ));
        // xfade conserva la base de tiempo y los fps para el siguiente enlace.
        filters.push(format!(
            "[{cur_v}][{xf_b}]xfade=transition={}:duration={dur:.3}:offset={offset:.3}[{v_label}]",
            transition_type.ffmpeg_name()
        ));
        cur_v = v_label;
    }
    filters.push(format!(
        "{audio_inputs}amix=inputs={}:duration=longest:dropout_transition=0:normalize=0,asetpts=N/SR/TB[ac]",
        groups.len()
    ));
}

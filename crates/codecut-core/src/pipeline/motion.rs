use crate::model::clip::{ClipExport, MotionPoint};

// Cada tramo suma solo su incremento. Antes y después conserva el extremo más cercano.
fn curve(points: &[MotionPoint], value: fn(&MotionPoint) -> f64, t: &str) -> String {
    let mut result = value(&points[0]).to_string();
    for pair in points.windows(2) {
        let delta = value(&pair[1]) - value(&pair[0]);
        if delta != 0.0 {
            let start = pair[0].at;
            let span = pair[1].at - start;
            result.push_str(&format!("+({delta})*clip(({t}-{start})/{span},0,1)"));
        }
    }
    result
}

pub(super) fn append_motion(
    filters: &mut Vec<String>,
    clip: &ClipExport,
    input: &str,
    index: usize,
    fps: f64,
) -> String {
    let frames = &clip.motion;
    let duration = clip.source_duration().max(0.001);
    let mut label = input.to_string();
    if frames
        .iter()
        .any(|p| p.x != 0.0 || p.y != 0.0 || p.scale != 1.0 || p.rotation != 0.0)
    {
        let time = format!("on/{}", duration * fps);
        let x = curve(frames, |p| p.x / 1080.0, &time);
        let y = curve(frames, |p| p.y / 1920.0, &time);
        let angle = curve(frames, |p| p.rotation.to_radians(), &time);
        let zoom = curve(frames, |p| p.scale, &time);
        let mut corners = Vec::new();
        for (sx, sy) in [("-W", "-H"), ("W", "-H"), ("-W", "H"), ("W", "H")] {
            corners.push(format!(
                "'W*(0.5+({x}))+({zoom})*(({sx})*cos({angle})-({sy})*sin({angle}))/2'"
            ));
            corners.push(format!(
                "'H*(0.5+({y}))+({zoom})*(({sx})*sin({angle})+({sy})*cos({angle}))/2'"
            ));
        }
        // perspective repite los píxeles exteriores cuando el encuadre deja huecos.
        let edge = if frames
            .iter()
            .any(|p| p.x != 0.0 || p.y != 0.0 || p.rotation != 0.0 || p.scale < 1.0)
        {
            "drawbox=c=black:t=2,"
        } else {
            ""
        };
        filters.push(format!(
            "[{input}]{edge}perspective={}:sense=destination:eval=frame[motion{index}]",
            corners.join(":")
        ));
        label = format!("motion{index}");
    }
    if frames.iter().any(|p| p.opacity != 1.0) {
        let opacity = curve(frames, |p| p.opacity, &format!("T/{duration}"));
        filters.push(format!("[{label}]split[visible{index}][matte{index}]"));
        filters.push(format!("[matte{index}]lut=y=16:u=128:v=128[black{index}]"));
        filters.push(format!(
            "[visible{index}][black{index}]blend=all_expr='B+(A-B)*({opacity})'[opacity{index}]"
        ));
        label = format!("opacity{index}");
    }
    label
}

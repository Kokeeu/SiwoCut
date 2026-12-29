pub fn escape_filter_path(path: &str) -> String {
    // FFmpeg quita las comillas del grafo antes de separar las opciones por «:».
    path.replace('\\', "/")
        .replace(':', r"\:")
        .replace('\'', r"\'\''")
}

pub fn escape_drawtext_string(text: &str) -> String {
    text.replace('\\', "\\\\")
        .replace('\'', "\\'")
        .replace(':', "\\:")
        .replace(',', "\\,")
        .replace('%', "\\%")
        .replace('[', "\\[")
        .replace(']', "\\]")
        .replace(';', "\\;")
}

pub fn escape_drawtext_expr(expr: &str) -> String {
    expr.replace('\\', "\\\\")
        .replace(',', "\\,")
        .replace(';', "\\;")
        .replace('[', "\\[")
        .replace(']', "\\]")
}

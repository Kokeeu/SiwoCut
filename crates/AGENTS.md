# Agente de los crates Rust

Eres el agente del workspace Rust de SiwoCut. Tu árbol es `crates/`. La [guía de la raíz](../AGENTS.md) y la [arquitectura](../docs/ARCHITECTURE.md) fijan los invariantes. El workspace Rust es el motor único de producción.

## DAG de dependencias (obligatorio)

- `codecut-core` no depende de `tauri`, `axum`, `codecut-engine-*` ni de `codecut-media-server`. Solo `serde`/`serde_json`, `specta` (tipos), `thiserror`, `tokio` (sync/time), `uuid`, `url` y `tracing`.
- `codecut-engine-*` depende solo de `codecut-core`. `src-tauri` y `codecut-server` (opcional, post-Fase 5) ensamblan core + motor.
- Ningún comando de `src-tauri/src/commands/` construye filtros FFmpeg ni ejecuta procesos: delega en `codecut-core` y en el motor.

## Higiene

- Prohibido `.unwrap()`, `.expect()` y `panic!()` en producción (`deny` en el workspace y en `lib.rs`). Usa `?` con `CoreError` y valores por defecto explícitos, como hace el JS con sus clamps.
- Errores estructurados con `thiserror`. Los de validación llevan mensajes estables en inglés y `status_code()` 400/429 para la capa HTTP/IPC. Nunca pongas rutas personales ni payloads completos en errores públicos; el servicio traduce a mensajes en español con `format_public_export_error`.
- Identificadores y tipos en inglés. Mensajes visibles para el usuario en español. Sin comentarios de narración: solo invariantes que el código no muestra.
- Consistencia numérica y de contrato con `client/src/lib/` (mismos formatos `{:.3}`, `{:.6}`, mismos clamps y mismos textos de filtro). Los cambios que crucen la frontera se hacen en ambos lados en el mismo cambio.
- El desarrollador compila y prueba (`cargo check`, `cargo clippy`, `cargo test` los ejecuta él). El agente no escribe, edita ni ejecuta tests.

## Invariante #1: rutas del usuario intocables

- `UserMediaPath`: vídeos originales del usuario, solo lectura. Nunca entra en rutinas de limpieza ni implementa borrado.
- `ManagedTempDir` contiene los overlays PNG, `filter_script.txt`, `text_*.txt` y el MP4 temporal de cada job dentro de `temp_root`. Las cachés `clip-cache/` y `media-cache/` tienen limpieza por archivo. Toda escritura o eliminación verifica el confinamiento canónico dentro de su directorio administrado.

## Fronteras por crate/módulo

- `pipeline/motion.rs` aplica los puntos de `ClipExport.motion` después de la caché de video y antes del PIP. La interpolación lineal se comparte con `client/src/lib/motion.ts`.
- `pipeline/edits.rs` prepara medios derivados en directorios temporales. `pipeline/delivery.rs` convierte un montaje validado a fragmento MP4, GIF o portada PNG dentro del job antes de `complete_ready`.

- `pipeline/preview.rs` construye la copia MP4 de edición al 25, 50 o 75 % y verifica su duración. El destino es temporal y se publica en la caché de medios desde Tauri. El 100 % usa directamente el original.

- `codecut-core/src/model/`: tipos serde/specta del contrato (clips con `ClipImageLayer`, pista de audio `AudioTrackClipExport`, export, transiciones, velocidad, animaciones, YouTube). Los campos crudos son opcionales como en JS; la normalización vive en funciones puras junto a cada tipo.
- `validation.rs` valida las entradas, las fuentes de solo audio y las cuotas de overlays. Antes de confirmar la caché o marcar `ready`, `export_service.rs` consulta `MediaEngine::probe_export` sin caché y valida por separado la duración de video y audio del MP4 frente a `resolved_total_duration`. Solo `complete_ready` comunica el 100 %.
- `pipeline/transitions.rs` agrupa los cortes directos con `concat`. Los fundidos de audio usan `afade`, `adelay` y `amix` con los mismos tiempos que `xfade`. La duración del MP4 debe conservarse aunque las salidas de caché terminen en otro orden.
- En escritorio, cada intento calcula los hilos de filtros y x264 según el paralelismo disponible y las exportaciones en curso. En 2160p y 2304p se reutilizan los clips base que ya estén en caché y se evita codificar copias nuevas en paralelo al MP4. Intel Quick Sync usa NV12 tanto en la detección como en la exportación.
- `pipeline/`: construcción pura del grafo FFmpeg, `clip_graph.rs` (grados de color `eq`/`vignette` y fondos `blur`/`solid`/`gradient`/`cover`), `image_graph.rs` (capas de imagen con anclaje centrado y animaciones compartidas vía `text_graph::append_animated_overlay_filter`), `audio_graph.rs` (mezcla global de pista BGM/SFX con `amix`/`alimiter`, *loop* y *ducking* sobre intervalos audibles), `loudness_cache.rs` (medición `-14 LUFS` `loudnorm` cacheada en `temp_root/loudness-cache/`), `clip_cache.rs` (`clip-base-v3` con `normalize`, ganancia medida, `ClipColor` y `BackgroundSpec` en la clave SHA-256, tope 1 GB y evicción LRU), `hw_filters.rs` (planificación `-hwaccel auto` y `VAAPI` `init_hw_device`/`hwupload`) y `argv`. Sin procesos; la escritura de archivos temporales y el ciclo de caché viven en `export_service.rs`.
- `traits.rs`: `MediaEngine` (incluyendo `extract_thumbnail()`, `analyze_loudness()` y `prefers_mobile_profile()`), `DownloaderEngine` y `BinaryResolver`. La ejecución desktop vive en `codecut-engine-cli` (`loudness.rs` incluido) y la ejecución Android FOSS en `codecut-engine-android` (`loudness.rs` incluido).
- `codecut-engine-cli/src/`: `process.rs` (spawn sin shell, `CREATE_NO_WINDOW` + Job Object en Windows, grupo de procesos en Unix, captura con timeout), `gpu.rs` (NVENC/VideoToolbox/QSV/AMF + Linux VA-API con smoke-test), `probe.rs`, `runner.rs` (stall de 5 min y cancelación que espera el cierre), `waveform.rs` (PCM `f32le` en streaming, memoria O(1)), `thumbnails.rs` (extracción opcional JPEG por fast input seek `-ss` con caché LRU en memoria) y `youtube.rs` (progreso monótono y runtime JS `deno` → `node` → `bun` → `qjs`). Solo depende de `codecut-core`.
- `codecut-engine-android/src/`: motor Android ARM64 API 29+ (`libffmpeg.so`/`libffprobe.so` en `nativeLibraryDir`, `LD_LIBRARY_PATH`, detección/smoke-test `h264_mediacodec` en `mediacodec.rs`, fallback `libx264` con preset móvil `veryfast`/`faster` y máximo 4 hilos, `probe.rs`/`runner.rs`/`waveform.rs` sin shell y `content_uri.rs` con `ContentUri`, `ContentUriCache` confinado y trait `AndroidSafBridge`). Solo depende de `codecut-core`.
- Con perfil móvil y ancho de 2160 o 2304 px, `pipeline/mobile.rs` planifica tramos de hasta dos clips. Resuelve las transiciones en el proyecto completo y recorta cada solapamiento una sola vez. `export_service.rs` procesa los tramos en serie dentro de `ManagedTempDir`, copia el video H.264 y mezcla el audio global una vez. Cada entrada usa un hilo de decodificación y los filtros y x264 usan dos hilos cada uno. La detección y la salida de MediaCodec usan NV12.
- `codecut-media-server/src/`: `MediaRegistry` con `mediaId` opaco → `UserMediaPath`, token de sesión de 256 bits, servidor `127.0.0.1:0` con `HEAD`/`GET`/`OPTIONS`, `Range` `206`/`416` y CORS exacto del WebView (`http://tauri.localhost`, `https://tauri.localhost`, `tauri://localhost`, `http://localhost:5173`). Solo depende de `codecut-core`. Los identificadores de copias se registran aparte con `register_preview` y solo los resuelve `playback_path`. El servidor nunca borra archivos ni lee rutas de la URL.

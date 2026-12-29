# Guía de SiwoCut

[Inicio y descargas](../README.md) · [Línea de tiempo](#línea-de-tiempo) · [Top Colaborativo](#top-colaborativo) · [Atajos](#atajos-de-escritorio) · [Exportación](#exportar-el-video)

## Empezar un proyecto

En **Mis proyectos**, elige **Nuevo proyecto** para importar videos o **Abrir proyecto** para continuar un montaje. El primer video entra en la línea de tiempo. Desde **Medios** puedes previsualizar los originales y añadir más clips. Un proyecto admite hasta 50 videos y 120 clips.

En escritorio también puedes arrastrar archivos o carpetas al editor. La opción **Importar desde YouTube** acepta enlaces a videos públicos individuales en 720p, 1080p, 1440p o 2160p. Si compartes un enlace con una lista, se importa solo el video indicado. Se excluyen directos, listas completas, cuentas, cookies y contenido protegido. Importa únicamente material propio, de dominio público o que tengas permiso para usar.

## Línea de tiempo

| Quiero… | En el móvil |
| --- | --- |
| Buscar un fotograma | Desliza las pistas bajo el cabezal fijo. La reproducción se pausa al empezar. |
| Ver más pistas | Desliza hacia arriba sobre las filas o arrastra el separador de **Pistas**. Tócalo dos veces para recuperar la altura inicial. |
| Cambiar el zoom | Pellizca la línea de tiempo o usa la lupa. **Pistas** también ofrece **Ver todo**, **Ver clip** y **Precisión**. |
| Mover un clip o un audio | Mantén pulsado el elemento y arrástralo. |
| Afinar un corte | Arrastra un borde para ver el fotograma. En **Pistas → Ajustar corte** puedes avanzar de fotograma en fotograma según los fps de salida. |
| Encontrar un clip muy corto | Tócalo para acercar la vista o elígelo en **Pistas → Ir a un clip**. |

En escritorio, abre **Pistas y ritmo** con el botón **≡**. En ambas vistas puedes activar el ajuste magnético, bloquear pistas y cambiar qué filas se ven. Esas opciones afectan a la edición. El MP4 conserva el contenido de las pistas ocultas.

### Editar varios clips

Pulsa **Elegir** en móvil o el botón de las dos casillas junto al marcador **◆** en escritorio. El clip activo aparece marcado. Toca cada clip de video para añadirlo o quitarlo de la selección. **Todos** marca la pista entera y se convierte en **Ninguno**. Si faltan botones, desliza la barra de acciones hacia los lados. Sal con **Listo**.

- **Ajustes** permite fijar la velocidad, el volumen o la normalización. Se mantienen los valores de cada clip en los campos sin cambiar. **Silenciar** afecta al sonido de los videos. La pista de audio independiente sigue igual.
- Las flechas mueven cada grupo marcado un puesto, respetando el orden. **Duplicar** coloca las copias juntas después del último clip marcado. Se conservan las transiciones entre vecinos que mantienen el mismo orden. Las uniones nuevas empiezan con un corte directo.
- **Eliminar** pide confirmación. Debe quedar al menos un clip y puedes tener hasta 120.

Para reutilizar un diseño, marca un solo clip y pulsa **Copiar atributos**. La selección se vacía para que elijas los destinos. Pulsa **Pegar atributos** y revisa las casillas de encuadre, recorte, color, audio, velocidad y estilo de textos. Las capas de texto se emparejan por orden y conservan el contenido y los tiempos del destino. Los estilos de texto están deshabilitados si la pista está bloqueada.

Cada operación de grupo se deshace en un paso. Para poder seleccionar clips, la pista de video debe estar desplegada y desbloqueada.

### Cortar al ritmo de la música

1. Añade música desde **Audio** en móvil o **Medios** en escritorio.
2. Abre **Pistas y ritmo**, elige el audio y pulsa **Detectar ritmo** para estimar los golpes. Si repites el análisis, se conservan las marcas manuales.
3. Salta entre marcas y divide el clip en los puntos que quieras. Usa **+ Marca** en móvil o **◆** en escritorio para poner o quitar una marca en el cabezal.

Las marcas se guardan por proyecto en ese dispositivo. Si mueves un clip, cada marca conserva su posición en el tiempo.

## Vista previa y caché

Pulsa el porcentaje del lienzo para abrir **Vista previa y caché**. En el móvil está en la esquina inferior izquierda. El ajuste se guarda en el dispositivo y se aplica también a otros proyectos.

- **100 %** usa los originales. Es el valor inicial.
- **75 %, 50 % y 25 %** reducen el ancho y el alto del video para editar. Por ejemplo, al 50 % una fuente de 3840 × 2160 se reproduce a 1920 × 1080 cuando la copia esté lista. Se conservan el tamaño del lienzo, el proyecto y la resolución de exportación.

SiwoCut crea una copia local por video utilizado en la línea de tiempo, incluidas las superposiciones. Procesa el archivo completo, incluso si solo usas un fragmento. La primera preparación consume procesador, batería y espacio temporal. Puedes cerrar el panel y seguir editando. Mientras se prepara cada copia se reproduce el original. Si estás reproduciendo, las copias nuevas se activan al pausar.

**Detener** cancela la copia en curso y conserva las terminadas. **Continuar** retoma la cola y empieza de nuevo el archivo interrumpido. La exportación tiene prioridad y siempre lee los originales. Si falla una copia, el editor conserva el original y ofrece **Reintentar**.

En **Caché local** puedes consultar el espacio en disco y vaciar cada categoría con confirmación. Si hay una preparación en curso, detenla primero.

| Categoría | Límite | Al vaciarla |
|---|---|---|
| Copias de vista previa | 1 GiB | La calidad vuelve al 100 %. Puedes volver a elegir una calidad reducida. |
| Miniaturas y ondas | 256 MiB | Se regeneran cuando vuelvas a necesitar esos medios. |
| Clips de exportación (escritorio) | 1 GiB | La próxima exportación puede tardar más. |

La limpieza afecta a la caché compartida por los proyectos del dispositivo. Los originales, proyectos, exportaciones guardadas y archivos de acceso a la galería de Android se conservan. Si las copias en uso llenan la caché, elige un porcentaje menor o vuelve al 100 %.

## Imagen, texto y audio

- **Encuadre.** Recorta las franjas negras, ajusta la escala y la posición o superpón otro video. En **Lienzo** puedes cubrir el fondo con el video, desenfocarlo o elegir un color o degradado.
- **Transiciones.** Pulsa la unión entre dos clips para elegir un fundido, barrido, deslizamiento o círculo. Ajusta la duración y revisa el cambio en la vista previa.
- **Textos.** Toca un título para moverlo, cambiar su tamaño o girarlo. En **Texto** puedes importar letras o subtítulos desde `.lrc` y `.srt`. El karaoke avanza por palabras.
- **Imágenes.** Añade logotipos, portadas o stickers en PNG, JPEG o WebP de hasta 15 MB por imagen. Puedes usar hasta 30 capas por clip.
- **Audio.** Ajusta el volumen del clip hasta el 200 % o usa **Igualar volumen**. La pista de audio independiente admite música, efectos, voz, fundidos y reducción automática de la música cuando se oye el clip.
- **Plantillas.** Aplica un diseño a todo el montaje o solo al clip activo. Puedes combinar una introducción, el contenido principal y un cierre. Guarda tus propios temas y plantillas para reutilizarlos.

## Estudio

Selecciona un clip y pulsa **Estudio** en la barra superior de escritorio o en el menú del proyecto en móvil. El editor pausa la reproducción en el cabezal. Cada operación aplicada se puede deshacer en un paso.

### Movimiento

Pulsa **Acercar** o **Alejar** para preparar un zoom de extremo a extremo. Para crear tu propio recorrido, mueve el deslizador de tiempo al principio, pulsa **+ Fotograma clave**, avanza y cambia la posición, el zoom, el giro o la opacidad. Los cambios en otra posición crean un nuevo punto. Pulsa un rombo para editarlo y **Aplicar movimiento** para volver al lienzo.

Se admiten hasta 12 puntos por clip. El editor interpola los valores linealmente y conserva el primer y el último valor fuera del intervalo animado. La miniatura de Estudio muestra la fuente como referencia. En el montaje se animan el video y el fondo juntos. Los textos, imágenes y video superpuesto conservan sus posiciones.

### Video y silencios

- **Insertar fotograma congelado** añade entre 0,1 y 30 segundos sin sonido en el cabezal. El nuevo clip conserva los textos e imágenes visibles en ese instante. El video superpuesto sigue en los tramos originales.
- **Invertir clip** invierte el tramo de video y su audio. Admite hasta 60 segundos de fuente por operación. Los textos y las imágenes mantienen su orden temporal.
- **Detectar silencios** mide los picos del audio original. Ajusta el umbral y la duración mínima de las pausas, revisa cuánto se recortará y pulsa **Quitar pausas**. Los cortes afectan al clip de video y sus capas. La pista independiente mantiene sus posiciones, así que conviene revisar la sincronización.

### Audio

Elige el video activo para **Extraer a la pista de audio**. El audio separado empieza donde comienza el clip, conserva su velocidad y silencia la fuente en el montaje. Para procesar música o una narración existente, elige ese audio en **Origen del audio** y aplica un efecto. Puedes elegir claridad de voz, graves, radio, eco o robot.

**Grabar voz** solicita permiso de micrófono al comenzar. Pulsa **Detener e insertar** para colocar la toma en el cabezal o **Descartar** para salir. La toma se detiene al minuto. Mantén la aplicación en primer plano mientras grabas.

La reversa y la congelación generan MP4 a 30 fps. Los efectos y la extracción generan audio AAC. Las grabaciones se guardan como WAV en escritorio y M4A en Android. Estos archivos quedan en la carpeta `generated` de los datos locales de SiwoCut y pueden ocupar espacio incluso después de deshacer. Se conservan al limpiar la caché. Si trasladas el proyecto, incluye también los medios generados.

## Top Colaborativo

La plantilla abre **Datos del Top**. Puedes volver a entrar desde el inspector, incluso con un texto seleccionado.

El artista aparece como texto bajo la canción. Cada participante tiene su nombre encima de la foto circular y su nota debajo. El color elegido para cada persona se usa en el aro de la foto. Si no añades una imagen, verás su inicial. El total se muestra debajo del grupo.

1. Escribe el título y añade los nombres, fotos y colores de los participantes. El título se comparte entre canciones, incluso cuando lo editas en el lienzo.
2. Elige el formato de los nombres de archivo, por ejemplo `Artista - Canción.mp4`, `Canción - Artista.mp4` o solo la canción. **Completar desde archivos** respeta lo que ya escribiste. Marca **Reemplazar** si quieres volver a interpretar los nombres. También puedes definir un artista predeterminado.
3. Introduce notas de 0 a 10 en la tabla o pega filas desde una hoja de cálculo. El orden de las columnas es canción, artista y una nota por participante. Por ejemplo, con dos participantes puedes copiar estas filas separadas por tabuladores.

```text
Canción	Artista	Ana	Luis
Horizontes	Luz del Sur	9,5	8
Ecos	Norte	8	9
```

Las celdas vacías conservan los valores anteriores. Si un total se escribió a mano, **Manual · usar suma** vuelve a calcularlo. Los puestos automáticos siguen el orden de la línea de tiempo, incluso al dividir o duplicar clips. Para clasificar por puntuación, reordena los clips. También puedes asignar los puestos a mano.

**Aplicar diseño del clip activo a todos** copia la posición, fuente, tamaño y colores de los cuatro textos vinculados. Cada canción conserva su contenido y sus tiempos. Los clips nuevos heredan el diseño del primero. Puedes deshacer los cambios en bloque.

## Guardar y recuperar proyectos

En móvil abre el menú de tres barras. En escritorio pulsa **Guardar**. Elige la biblioteca local o un archivo `.siwocut` y revisa el nombre y el destino.

Para guardar una variante con todos los cambios actuales, abre **Guardar proyecto → Duplicar en la biblioteca**, escribe un nombre y pulsa **Crear copia**. Seguirás editando el original con sus cambios pendientes. Abre la copia en **Mis proyectos** para trabajar sobre ella. También puedes duplicar un proyecto ya guardado desde esa galería.

El **Historial de edición** está junto a Deshacer y Rehacer en escritorio y en el menú de proyecto en móvil. Conserva hasta 80 pasos de esta sesión. Elige un estado para volver a él. Puedes recuperar los pasos posteriores hasta que hagas otra edición. Si retiras un medio de la biblioteca del editor, el historial se limita a los pasos recuperables sin ese archivo.

**Conserva los archivos originales.** El proyecto guarda referencias a los videos y al audio externo. Si trasladas el montaje, lleva también esos archivos. Usa **Re-vincular** si cambia una ruta o **Re-vincular carpeta…** en escritorio para buscar varios medios a la vez.

Los archivos `.siwocut` guardan una sola copia de cada imagen repetida y admiten hasta 32 MiB. La biblioteca guarda las imágenes por separado. También puedes abrir proyectos anteriores `.codecut` y `.json`.

Al iniciar, SiwoCut ofrece recuperar el último autoguardado disponible. Al abrir un proyecto, puedes restaurar o descartar una copia más reciente de ese montaje. Al cerrar en escritorio con cambios pendientes, puedes guardar, descartar los cambios o cancelar el cierre.

## Atajos de escritorio

| Teclas | Acción |
| --- | --- |
| `Espacio` | Reproducir o pausar |
| `J` · `K` · `L` | Retroceder, pausar o avanzar |
| `S` | Dividir el clip en el cabezal |
| `I` · `O` | Marcar el inicio o el fin del clip |
| `[` · `]` | Ir al clip anterior o siguiente |
| `←` · `→` | Retroceder o avanzar un fotograma en pausa, o diez con `Shift` |
| Flechas con texto o imagen seleccionados | Mover 2 px, o 20 px con `Shift` |
| `Ctrl` + clic · `Shift` + clic | Añadir o quitar un clip, o seleccionar un intervalo |
| `Ctrl+A` · `Esc` | Seleccionar todos los clips de video o salir de la selección |
| `Alt+←` · `Alt+→` | Mover los clips seleccionados un puesto |
| `Ctrl+Alt+C` · `Ctrl+Alt+V` | Copiar atributos de un clip o elegir cuáles pegar |
| `M` | Silenciar o activar el audio del clip o de la selección |
| `Ctrl+D` | Duplicar el texto, la imagen o los clips seleccionados |
| `Supr` · `Retroceso` | Borrar el elemento seleccionado o pedir confirmación para borrar el clip activo |
| `Ctrl+Z` · `Ctrl+Y` o `Ctrl+Shift+Z` | Deshacer y rehacer |
| `Ctrl+S` · `Ctrl+Shift+S` | Guardar y guardar como |
| `Alt` + rueda, o `Option` + rueda en Mac | Cambiar el zoom sobre la línea de tiempo |
| `?` | Abrir la ayuda de atajos |

## Exportar el video

En **Exportar**, TikTok y Reels parten de 1080 × 1920 a 30 fps. Shorts usa la misma resolución a 60 fps. Los tres ajustes usan calidad alta. En **Personalizado** puedes elegir 24, 30 o 60 fps y resoluciones de 720 × 1280, 1080 × 1920, 1440 × 2560, 2160 × 3840 o 2304 × 4096.

SiwoCut genera un MP4 con video H.264 y audio AAC estéreo a 48 kHz mediante FFmpeg. Antes de ofrecer el archivo para guardar, comprueba que ambas pistas lleguen al final del proyecto.

En escritorio, si aparece **Aceleración GPU**, puedes activarla para reducir el tiempo de exportación. Se mantienen la resolución y los fps. La compresión y el tamaño del MP4 pueden variar según el codificador. Si la GPU falla, SiwoCut vuelve a intentarlo con la CPU.

En **Salida** puedes elegir el video completo, un fragmento MP4 con inicio y fin en segundos, una portada PNG en un instante concreto con título opcional, un GIF en bucle o un lote de proyectos. El GIF dura hasta 12 segundos, se genera a 360 × 640 y 12 fps y se guarda sin sonido. Para exportar un fragmento con pista de audio independiente se procesa primero el montaje completo. Reserva espacio para esa copia temporal.

En un lote se usan las versiones guardadas en la biblioteca y los ajustes de exportación que acabas de elegir. Los proyectos se procesan uno tras otro. Un error o una cancelación detiene los siguientes y conserva las salidas ya guardadas. En escritorio eliges la ubicación de cada archivo al terminar. En Android, busca los MP4 en `Movies/SiwoCut/` y las imágenes en `Pictures/SiwoCut/`. El inicio del siguiente proyecto del lote necesita que la vista del editor siga activa.

### Exportar con la pantalla apagada en Android

1. Mantén abierto el editor durante **Preparando**. En Android 13 o posterior, acepta el permiso de notificaciones si quieres ver el progreso.
2. Cuando veas la notificación de SiwoCut, por ejemplo `[####------] 40%`, puedes bloquear la pantalla o cambiar de aplicación. Toca la notificación para volver al editor y cancelar si lo necesitas.
3. La notificación **Archivo guardado** confirma que el resultado ya está en la galería. El guardado es automático en todas las resoluciones.

Si desactivas las notificaciones, SiwoCut sigue intentando exportar en segundo plano. Evita forzar el cierre de la aplicación. Las restricciones de batería del teléfono pueden interrumpir el proceso.

En Android, al exportar a 2160 × 3840 o 2304 × 4096, SiwoCut pausa la vista previa para liberar memoria. Si el proyecto tiene más de dos clips, lo procesa por tramos. Deja espacio libre para los archivos temporales y el MP4 final. La vista previa vuelve al terminar o cancelar.

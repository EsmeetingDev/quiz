# Esmeeting Quiz

El ponente lleva la partida desde [Organización](https://esmeetingdev.github.io/quiz/#organizar). Cada participante responde desde su móvil. Para cargar el curso del CEP, el ponente abre el enlace privado de su manual.

1. Conecta el ordenador y los móviles a la misma Wi-Fi. Elige el evento, la ronda y el tiempo. Pulsa **Abrir sala**.
2. Pulsa **Añadir participante**. Una persona escanea esa invitación con el móvil, escribe el PIN de la pantalla y su nombre, y pulsa **Conectar mi móvil**.
3. El móvil muestra otro QR. Pulsa **Escanear QR del móvil** en el ordenador y léelo con la webcam. Cuando aparezca el nombre, repite con la siguiente persona.
4. Pulsa **Empezar**. Cada persona envía una respuesta por pregunta. Un acierto vale un punto. Al cerrar la pregunta puedes comentar la explicación y mostrar la clasificación.
5. Si se interrumpe la conexión, pulsa **Vincular de nuevo**. La persona utiliza el mismo móvil, navegador y nombre.

La conexión directa usa WebRTC. La Wi-Fi debe permitir la comunicación entre dispositivos. Si aísla los móviles, utiliza [Pantalla única](https://esmeetingdev.github.io/quiz/aula.html): el ponente registra cada respuesta en una sola pantalla. Un evento editado queda en ese navegador. **Descargar evento** guarda una copia para compartir.

El generador QR es qrcode-generator 2.0.4 (licencia [MIT](vendor/LICENSE-qrcode.txt)); el lector es jsQR 1.4.0 ([Apache 2.0](vendor/LICENSE-jsQR.txt)). Geist se distribuye con su [licencia SIL OFL 1.1](brand/OFL-Geist.txt).

## Recoger preguntas y trabajar casos por escrito

Desde la sala de espera o entre dos preguntas puedes abrir **Recoger preguntas** o **Pedir respuesta escrita**. Cada persona puede enviar varias dudas o corregir su solución hasta que cierres la actividad. Los textos se guardan en el navegador del ponente y quedan fuera de la clasificación.

Abre **Revisar aportaciones** en tu ordenador. Comparte solo **Abrir ventana de proyección** con el público. **Proyectar** muestra una pregunta o hasta dos soluciones sin nombres en esa ventana y en los móviles. Al cerrar, **Descargar aportaciones** guarda un CSV interno con los nombres y textos. **Volver a la partida** recupera la misma pregunta o clasificación.

Para preparar un caso antes del evento, entra en **Editar evento → Actividades de texto → Añadir actividad de texto**. En sala, elígelo en **Actividad preparada** y pulsa **Usar actividad preparada**. También puedes abrir una sala dedicada seleccionando **Solo actividades de texto**.

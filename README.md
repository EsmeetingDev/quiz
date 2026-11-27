# Esmeeting Quiz

[Modo directo](https://esmeetingdev.github.io/quiz/) para dirigir una partida con un móvil por equipo. La web se sirve en GitHub Pages.

1. Abre [Organización](https://esmeetingdev.github.io/quiz/#organizar), introduce la clave y selecciona el evento y la ronda. Usa **Importar evento (JSON)** si ya tienes el archivo.
2. Conecta el ordenador y los móviles a la misma Wi-Fi. El navegador puede pedir permiso para acceder a la red local.
3. Pulsa **Vincular equipo**. El equipo escanea la invitación, introduce el PIN de la sala y su nombre. Escanea en Organización el QR que aparece en el móvil. Repite una vez por equipo.
4. Pulsa **Empezar**. Los equipos responden en sus pantallas. Organización ve el contador de respuestas y, cuando se cierran, los votos por opción, la explicación y la clasificación.
5. Si un equipo pierde la conexión, usa **Vincular de nuevo** y el mismo nombre en el mismo navegador.

La cuenta atrás inicial es de 90 segundos. Puedes elegir dos o tres minutos, el tiempo de cada pregunta o jugar sin límite.

Los navegadores intercambian los datos por conexión directa WebRTC y usan los QR para negociar el enlace. La red debe permitir comunicación entre dispositivos. No se configuran servidores de señalización, STUN ni TURN. Conserva abierta la pestaña del ponente. En redes de invitados con aislamiento está disponible [Pantalla única](https://esmeetingdev.github.io/quiz/aula.html).

En Organización puedes pulsar **Nuevo evento**, añadir rondas y escribir las preguntas. **Guardar evento** lo guarda en el navegador del ordenador. **Descargar evento** crea un JSON que otro ponente puede importar. La web pública solo contiene el cuestionario de ensayo. La clave de Organización es un filtro en el navegador. El PIN también se valida al vincular el equipo.

El generador QR es qrcode-generator 2.0.4, bajo [licencia MIT](vendor/LICENSE-qrcode.txt). El lector local es jsQR 1.4.0, bajo [licencia Apache 2.0](vendor/LICENSE-jsQR.txt). La tipografía Geist se distribuye con su [licencia SIL OFL 1.1](brand/OFL-Geist.txt).

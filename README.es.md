<p align="center">
  <img src="docs/icon.png" width="96" alt="Arky, el compañero de Arky AI" />
</p>

<h1 align="center">Arky AI</h1>

<p align="center">
  <b>Un compañero con IA para World of Warcraft.</b><br />
  Pulsa <kbd>Alt</kbd>+<kbd>Q</kbd> y pregunta lo que sea sin salir del juego. Arky AI ve tu personaje y responde sobre <i>tu</i> partida.
</p>

<p align="center">
  <a href="https://github.com/Leoocast/arky-ai-wow/releases/latest"><b>Descargar para Windows</b></a>
  ·
  <a href="https://leoocast.github.io/arky-ai-wow/es/">Página web</a>
  ·
  <a href="README.md">English</a>
</p>

<p align="center">
  <img src="docs/es/og-image.png" width="860" alt="La ventana de Arky AI respondiendo dónde está la esposa de Mankrik, con el nivel, la zona y las misiones del personaje" />
</p>

> [!NOTE]
> **Beta 1.0.** Arky AI acaba de salir y puede tener algún fallo. Si algo no funciona, [abre una incidencia](https://github.com/Leoocast/arky-ai-wow/issues).

## Qué hace

- **Chat encima del juego.** <kbd>Alt</kbd>+<kbd>Q</kbd> lo abre y lo cierra, <kbd>Esc</kbd> lo oculta. Puedes tener todos los chats que quieras y cambiarles el nombre.
- **Conoce a tu personaje.** Nivel, zona y coordenadas, misiones y su progreso, profesiones, equipo, bolsas, talentos y reputaciones, gracias a un pequeño addon que solo lee.
- **Registro de misiones con respuestas.** Mira qué te falta en cada misión y dónde se entrega. Haz clic en una misión para adjuntarla al chat; con clic derecho preguntas en un chat nuevo o copias el `/way` de entrega. Los puntos de entrega salen del addon QuestieDB, si lo tienes instalado.
- **Bolsas y equipo.** Vista de inventario con nivel de objeto, estadísticas y tooltips de Wowhead.
- **Capturas e imágenes.** Captura la ventana de WoW con un clic, pega con <kbd>Ctrl</kbd>+<kbd>V</kbd> o arrastra una imagen.
- **Guías de YouTube.** Los vídeos de las respuestas se ven en el chat o en un mini reproductor flotante encima del juego mientras sigues jugando.
- **Búsqueda web** para parches, misiones y objetos nuevos que la IA aún no conoce.
- **Memoria entre chats.** Dile «recuerda que…» u «olvida que…», o gestiónala en Ajustes → Memoria.
- **Compañero flotante.** Arky flota sobre el juego: un clic abre el chat y te avisa cuando llegó una respuesta con el chat oculto.
- **Español e inglés.** La interfaz usa el idioma de tu cliente de WoW. La IA responde en el idioma en que le escribas.

## Requisitos

- Windows 10 u 11.
- World of Warcraft. Arky AI está hecho para el cliente WoW Forever (la carpeta `_forever_`).
- Una forma de usar la IA:
  - una suscripción de **ChatGPT** (Go, Plus, Pro o Business), o
  - una cuenta gratuita de **Groq**, o
  - una **clave de API de OpenAI**.
- WoW en **Pantalla completa (ventana)** para que el chat se vea encima del juego (Opciones → Gráficos → Modo de pantalla).

## Instalación

1. Descarga `Arky-AI-Setup-1.0.0-beta.1.exe` de [la última versión](https://github.com/Leoocast/arky-ai-wow/releases/latest) y ábrelo. Se instala solo para tu usuario de Windows (sin permisos de administrador) y abre Arky AI al terminar.

   > El instalador aún no está firmado, así que Windows SmartScreen puede decir «Windows protegió su PC». Pulsa **Más información → Ejecutar de todas formas**.

2. La bienvenida te guía en cinco pasos:
   1. **Bienvenida.** Conoce a Arky.
   2. **Cuenta.** Pulsa *Iniciar sesión con ChatGPT*: se abre el navegador, entras y das permiso para usar tu plan. Si no tienes ChatGPT, elige *No tengo ChatGPT: usar Groq* y pega una clave de [console.groq.com](https://console.groq.com/keys). También puedes usar una clave de API de OpenAI.
   3. **Juego.** Arky AI encuentra tu carpeta de WoW (o la eliges tú) e instala el addon. Si WoW está abierto, ciérralo y vuelve a abrirlo: un addon nuevo no se carga con `/reload`.
   4. **Atajo.** Pulsa <kbd>Alt</kbd>+<kbd>Q</kbd> para ver cómo Arky AI se oculta y vuelve.
   5. **Listo.** Entra con tu personaje y escribe `/arky sync` en el chat del juego. Cuando Arky AI vea a tu personaje, ya está.

## Cómo se usa

- <kbd>Alt</kbd>+<kbd>Q</kbd> abre y cierra Arky AI desde cualquier sitio, aunque el juego esté delante. El atajo se cambia en Ajustes → Ventana.
- Arky AI vive en la bandeja del sistema, junto al reloj. Para cerrarlo del todo: clic derecho en el icono → **Salir**.
- Se abre con Windows por defecto, en segundo plano en la bandeja. Se desactiva en Ajustes → Ventana.
- La bienvenida se puede repetir desde Ajustes → Ventana.

### Comandos en el juego

| Comando | Qué hace |
|---|---|
| `/arky sync` o <kbd>Ctrl</kbd>+<kbd>Mayús</kbd>+<kbd>S</kbd> | Envía tus datos a Arky AI al momento (recarga la interfaz). No funciona en combate. |
| `/arky estado` | Muestra qué se está guardando. |

La tecla <kbd>Ctrl</kbd>+<kbd>Mayús</kbd>+<kbd>S</kbd> solo se asigna si está libre (nunca quita una tuya). Se cambia en las opciones de teclas de WoW, sección Arky AI.

Cuando una versión nueva de la app trae un addon más reciente, el addon se actualiza solo: basta con `/reload`.

## Qué IA usar

| Opción | Coste | Conviene saber |
|---|---|---|
| **ChatGPT** (por defecto) | Incluido en tu plan Go, Plus, Pro o Business | Usa el sistema oficial de OpenAI [Sign in with ChatGPT](https://developers.openai.com/siwc/token-sharing-open-source) para apps locales, que aún está en preview. Arky AI comparte los límites de uso de tu ChatGPT; puedes ver su consumo y ponerle un tope en chatgpt.com → Ajustes → Uso. No ve tus conversaciones ni tu memoria de ChatGPT. |
| **Groq** | Plan gratuito con límites por minuto y por día, o de pago con la misma clave | Muy rápido. Crea una clave en [console.groq.com](https://console.groq.com/keys). |
| **Clave de API de OpenAI** | Se cobra aparte en platform.openai.com | Ajustes → Avanzado. |

## Privacidad y seguridad de la cuenta

- **Seguro para tu cuenta de WoW.** Arky AI no toca el cliente del juego: no lee su memoria, no envía teclas ni mueve a tu personaje. Es solo una ventana encima del juego, como el overlay de Discord.
- **El addon solo lee.** Guarda los datos de tu personaje en el archivo SavedVariables del propio WoW (`WTF\Account\<cuenta>\SavedVariables\ArkyAI.lua`) al hacer `/reload`, cerrar sesión o salir. No automatiza nada ni se conecta a internet.
- **La IA solo recibe lo que cada pregunta necesita.** Personaje, ubicación, misiones y profesiones siempre; bolsas, equipo, talentos o reputaciones solo si preguntas por eso. Puedes desactivar los datos del juego en Ajustes.
- **Tus datos se quedan en tu PC.** Chats, memoria, ajustes e imágenes están en `%APPDATA%\Arky AI`. La sesión de ChatGPT y las claves de API se guardan cifradas con DPAPI de Windows. *Cerrar sesión* en Ajustes revoca la sesión de ChatGPT.
- **Sin telemetría.** Arky AI solo se conecta al proveedor de IA que elijas (OpenAI o Groq), a Wowhead y al CDN de iconos de Blizzard para los iconos y tooltips de los objetos, y a YouTube para los vídeos.

## Problemas frecuentes

- **El chat no aparece encima del juego.** Pon WoW en *Pantalla completa (ventana)*. En pantalla completa exclusiva, Windows no deja dibujar otras ventanas encima.
- **Arky AI no ve a mi personaje.** Comprueba que *Arky AI* está activado en la lista de addons al elegir personaje y escribe `/arky sync`. Justo después de instalar el addon por primera vez, reinicia WoW.
- **Faltan misiones.** Despliega las categorías plegadas del registro de misiones para que el addon pueda leerlas.
- **<kbd>Alt</kbd>+<kbd>Q</kbd> no hace nada.** Otra app puede estar usándolo. Elige otro atajo en Ajustes → Ventana.

## Desarrollo

Arky AI es una app de [Electron](https://www.electronjs.org/) con la interfaz en React, más un addon de WoW en Lua.

```bash
cd app
npm install
npm run dev
```

Necesitas Node.js 22 o superior. Si npm pide aprobar scripts de instalación, aprueba `koffi` y `electron-winstaller`.

| Comando (en `app/`) | Qué hace |
|---|---|
| `npm run dev` | Interfaz con recarga en caliente, más Electron |
| `npm start` | Compila la interfaz y abre la app |
| `npm test` | Prueba el inicio de sesión, los clientes de IA, el addon (con la API de WoW simulada en [fengari](https://github.com/fengari-lua/fengari)), la memoria, los enlaces y las traducciones |
| `npm run typecheck` | Comprueba los tipos de TypeScript |
| `npm run dist` | Crea el instalador en `app/release/` |

La estructura del proyecto está en el [README en inglés](README.md#project-layout).

**Añadir un idioma:** copia `app/i18n/en.json`, tradúcelo y regístralo en `app/src/i18n.tsx` y `app/electron/i18n.cjs`. `npm test` comprueba que tenga las mismas claves y marcadores `{…}` que el inglés.

## Página web

La página está en [`docs/`](docs): `index.html` en inglés y `es/index.html` en español. Se publica con GitHub Pages desde la carpeta `docs` de la rama `master`.

## Licencia

[MIT](LICENSE) © Leoocast

Arky AI es un proyecto de fans. No está afiliado ni respaldado por Blizzard Entertainment ni por OpenAI. World of Warcraft es una marca registrada de Blizzard Entertainment, Inc.

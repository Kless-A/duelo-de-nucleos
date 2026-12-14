# Duelo de Núcleos

Juego de pelea 3D de 2 a 4 jugadores, todos contra todos hasta que quede uno.
Se juega contra la CPU, con dos personas en un teclado, o en línea con cada jugador en su celular.
Se puede instalar como app (PWA).

**Personajes:** Spreen, Westcol, La Cobra, AuronPlay, Rubius y Davoo Xeneize, con las habilidades, fortalezas y debilidades de sus fichas.
**Escenarios:** Estadio Carmesí, Navidad nevada, Infierno, El cielo, Calle de Lima, Nueva York y Arena del Núcleo.

## Subirlo a Vercel

No necesita compilar nada: es un sitio estático.

**Opción A, con la terminal**
1. Instala Node.js si no lo tienes.
2. Abre una terminal en esta carpeta (`jueguito`).
3. Ejecuta `npx vercel` y sigue las preguntas (inicia sesión con tu cuenta de Vercel).
   - Framework: **Other**. Build command: vacío. Output directory: `.` (esta misma carpeta).
4. Para publicar la versión final: `npx vercel --prod`.

**Opción B, con GitHub**
1. Sube esta carpeta a un repositorio de GitHub.
2. En vercel.com, toca **Add New → Project**, elige el repositorio e impórtalo.
3. Framework Preset: **Other**, sin build command. Toca **Deploy**.

Vercel te da una dirección `https://….vercel.app`. Esa es la que compartes.

## Instalarlo en el celular
- **Android (Chrome):** abre la dirección y toca **Instalar como app** en el menú del juego, o ⋮ → Instalar aplicación.
- **iPhone (Safari):** Compartir → **Añadir a pantalla de inicio**.

## Pantalla completa y botón atrás
- Al abrir el juego desde el navegador aparece una pantalla con el botón grande **Jugar en pantalla completa** (los navegadores exigen un toque para entrar). En celular también intenta poner el teléfono en horizontal.
- Arriba a la derecha queda un botón para entrar o salir de pantalla completa cuando quieras.
- En iPhone, Safari no permite pantalla completa en páginas web: la pantalla de entrada explica cómo añadirlo a la pantalla de inicio, y abierto desde ese ícono se ve sin barras.
- Instalado como app, se abre directo en pantalla completa (el `manifest.webmanifest` ya lo pide).
- El botón atrás del celular no saca del juego: en los menús vuelve a la pantalla anterior, y en la sala o la pelea pregunta "¿Salir?" antes de irse. Si intentan recargar o cerrar en plena pelea, el navegador también avisa.
- Para probar sin la pantalla de entrada, abre la dirección con `?nofs` al final.

## Jugar en línea
1. Una persona toca **Crear sala en línea**, elige 2, 3 o 4 jugadores y comparte el código de 4 letras.
2. Los demás tocan **Unirme a una sala** y escriben el código.
3. Cada uno elige personaje. El anfitrión elige el escenario (los demás lo ven en la sala) y toca **Empezar** (o empieza con la CPU en los lugares vacíos).

Cómo funciona: el celular que crea la sala hace de “servidor” de la pelea y los demás se conectan directo a él (WebRTC).
Para encontrarse usan el servidor público y gratuito de PeerJS (0.peerjs.com); no hace falta cuenta ni clave.
### Si no se pueden unir (arreglado el 14 de diciembre)

- El código de la sala aparece solo cuando la sala ya quedó registrada (antes verás `····`).
- Si el anfitrión cambia de app para mandar el código (WhatsApp, por ejemplo) o se le apaga la pantalla, la sala se vuelve a registrar sola con el mismo código al regresar.
- El anfitrión ya no ve el mensaje "No encontré esa sala", que era de un invitado y no de su sala.
- El invitado busca la sala dos veces y, si no conecta en 25 segundos, ve un mensaje claro y el botón **Reintentar**.
- Hay más servidores STUN y un servidor TURN público y gratuito de respaldo (Open Relay). El TURN retransmite la partida cuando los celulares no pueden hablarse directo, que es lo que suele fallar con datos móviles o con algunos routers de casa.
- **Mismo wifi:** muchos routers de casa no dejan que dos celulares de la misma red se hablen directo. Si la conexión directa no abre en 9 segundos, el invitado vuelve a intentar solo por el servidor TURN (verás "Probando por otra ruta…"). Ese tiempo se cambia en `relayAfterMs` de `config.js`.

**Cómo probar:** sube esta versión a Vercel y abre el juego de nuevo en los dos celulares (si estaba instalado, ciérralo del todo y ábrelo otra vez para que cargue la versión nueva). El anfitrión crea la sala y deja esa pantalla abierta; el invitado escribe el código y toca Unirse.

**Si aun así no conectan:** el TURN público de respaldo no está garantizado. Lo confiable es tu propio TURN gratuito:
1. Crea una cuenta gratis en Metered (Open Relay); el plan gratis trae 20 GB al mes, de sobra para este juego.
2. Crea una "app" ahí y copia la dirección de credenciales TURN con tu API key (se ve como `https://TU-APP.metered.live/api/v1/turn/credentials?apiKey=...`).
3. Pégala en `config.js`, en `turnApi`, sube `CACHE` en `sw.js` y vuelve a publicar.

## Editar personajes
Todo está en `personajes.js`: nombre, colores, forma del cuerpo, arma, capa, vida, velocidad, daño, fortalezas, debilidades y las 3 habilidades.
Cada debilidad tiene un efecto en la pelea (por ejemplo `def` = recibe más daño, `air` = le duelen más los saltos); la lista está al principio del archivo.
Las dos primeras habilidades de cada uno son las de su ficha; la tercera la agregué yo para llenar los 3 botones, y se puede cambiar ahí mismo.
Los retratos de la selección están en la carpeta `personajes/` (recortes de tus imágenes). El de Davoo está recortado sin los escudos de clubes.

## Cómo se ven los personajes
Los modelos están hechos con piezas en `game.js` (función `buildModel`), con sombreado tipo anime en 3 tonos y contorno negro.
Cada uno tiene sus detalles: Spreen con casco de oso, hombreras con púas, hacha de hielo y capa rasgada; Westcol con cadenas moradas en los brazos y girando a su alrededor, audífonos y abrigo; La Cobra (el más gordito) con una serpiente de energía que lo rodea y un balón dorado flotando; AuronPlay con casco samurái de media luna dorada, armadura, fuego en una mano y rayos en la otra; Rubius con dos katanas de energía (roja y azul), visor rojo y capa blanca; Davoo (el más flaquito) con lentes, capa azul y un balón en llamas.
En celular, las piezas muy chicas no llevan contorno ni sombra, para que vaya fluido.

## Poner modelos 3D propios (opcional)
Si consigues modelos 3D de verdad (por ejemplo, encargados a un artista 3D a partir de tus imágenes), el juego los usa solo:
1. Crea la carpeta `models/` junto a `index.html`.
2. Pon cada modelo en formato `.glb` con este nombre exacto: `spreen.glb`, `westcol.glb`, `lacobra.glb`, `auronplay.glb`, `rubius.glb`, `davoo.glb`. Puedes poner solo algunos; los que falten siguen con el modelo de piezas.
3. El modelo debe mirar hacia adelante en el eje +Z (lo normal en Blender al exportar glTF con "+Y arriba"). El tamaño da igual: el juego lo ajusta a la altura del personaje.
4. Animaciones (opcionales), con estos nombres: `idle` (quieto), `walk` (caminar; también vale `run`), `attack` (golpe), `cast` (habilidad), `hit` (recibe daño), `death` (derrota; también vale `die`) y `win` (victoria). Si falta alguna, el juego mueve el modelo entero (salto, inclinación, caída).
5. Sube `CACHE` en `sw.js` y vuelve a publicar en Vercel.
Que cada archivo pese poco (idealmente menos de 3 MB) para que cargue rápido en el celular.

## Escenarios
Están al principio de `game.js`, en la lista `STAGES`. Cada uno arma su cielo, su suelo y su decorado con figuras simples para que vaya fluido en el celular.

## Controles
- Teclado jugador 1: WASD mover, F golpe, G escudo, R/T/Y habilidades.
- Teclado jugador 2: flechas mover, K golpe, L escudo, I/O/P habilidades.
- Celular: joystick a la izquierda; golpe, escudo (mantener) y 3 habilidades a la derecha.

## Archivos
- `index.html`, `game.js`: el juego y los escenarios. `personajes.js` y `personajes/`: los personajes y sus retratos. `config.js`: ajustes del modo en línea.
- `lib/`: three.js r128 (con su lector de modelos GLB) y PeerJS 1.5.4, incluidos para que funcione sin internet.
- `models/` (opcional): tus modelos 3D en `.glb`.
- `manifest.webmanifest`, `sw.js`, `icons/`: lo que lo hace instalable.
- `vercel.json`: encabezados para que el service worker se actualice bien.

Si cambias archivos después de publicar, sube el número en `CACHE` dentro de `sw.js` (ahora está en `duelo-nucleos-v5`; súbelo a `v6`).

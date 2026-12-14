// Configuración del modo en línea. Normalmente no hace falta tocar nada.
window.DUELO_CONFIG = {
  // Prefijo de las salas en el servidor público de PeerJS (cambiarlo separa tus salas de otras versiones del juego)
  peerPrefix: 'duelo-nucleos-v1-',
  // null = servidor público gratuito de PeerJS. Para usar uno propio: { host: 'mi-servidor.com', port: 443, path: '/', secure: true }
  peerServer: null,
  // Servidores STUN gratuitos: ayudan a que los celulares se encuentren a través del router
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
    { urls: 'stun:stun3.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' }
  ],
  // Opción más confiable para el mismo wifi y datos móviles: crea una cuenta gratis en Metered (Open Relay),
  // copia la dirección de credenciales con tu API key y pégala aquí, por ejemplo:
  // 'https://TU-APP.metered.live/api/v1/turn/credentials?apiKey=TU_API_KEY'
  turnApi: '',
  // Respaldo TURN público y gratuito de Open Relay, sin cuenta (no garantizado). false para desactivarlo
  openRelay: true,
  // Milisegundos que espera la conexión directa antes de probar por el servidor TURN
  relayAfterMs: 9000
};

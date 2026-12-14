/* Ajustes del modo en línea. No hace falta tocar nada para empezar.
   - El código de sala se busca en el servidor público y gratuito de PeerJS (0.peerjs.com).
     Ese servidor solo presenta a los jugadores; la pelea viaja directo entre los celulares.
   - Si en algunas redes móviles la conexión no llega a abrirse, agrega un servidor TURN
     en iceServers (por ejemplo de Metered o Twilio) con el usuario y clave que te den. */
window.DUELO_CONFIG = {
  peerPrefix: 'duelo-nucleos-v1-',
  peerServer: null, // ejemplo propio: { host: 'mi-servidor.com', port: 443, path: '/', secure: true }
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' }
    // { urls: 'turn:TU_SERVIDOR:443', username: 'USUARIO', credential: 'CLAVE' }
  ]
};

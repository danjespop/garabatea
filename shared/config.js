// Configuración común (TV y tablets)
window.PICTO_CONFIG = {
  // URL pública del mando (GitHub Pages). El QR de la TV apunta aquí.
  PAD_BASE_URL: 'https://danjespop.github.io/garabatea/pad/',
  // Prefijo de los IDs de sala en el broker PeerJS
  ID_PREFIX: 'garabatea-',
  // Palabras actualizables: la TV intenta descargar este fichero al arrancar (si falla, usa el incluido)
  WORDS_URL: 'https://danjespop.github.io/garabatea/words.json',
  // Broker de emparejamiento. Vacío = broker público gratuito de PeerJS.
  // Si algún día quieres uno propio en tu NAS Synology:
  //   PEER: { host: '192.168.1.50', port: 9000, path: '/', secure: false }
  PEER: {},
};

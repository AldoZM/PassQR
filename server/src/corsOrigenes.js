const PUERTO_PARA_CORS = process.env.PORT || 3001;

/**
 * Con tunel el origen es conocido y se cierra a el. Sin tunel se entra por la
 * IP de la LAN, que cambia de red en red y no se puede enumerar; ahi queda
 * abierto, como estaba, y la credencial del profesor es lo que protege.
 */
export function origenesPermitidos() {
  const publica = process.env.URL_PUBLICA;
  if (!publica) return '*';
  return [publica, `http://localhost:${PUERTO_PARA_CORS}`, `http://127.0.0.1:${PUERTO_PARA_CORS}`];
}

/**
 * El unico lugar que decide de donde viene una peticion.
 *
 * Esa decision es la cerca del ADR-27: si esta mal, un alumno ausente pasa
 * lista desde su casa. El unico encabezado confiable es CF-Connecting-IP, que
 * pone Cloudflare, y solo cuando la conexion entro por loopback, porque el
 * tunel corre en esta misma maquina y se conecta a localhost. Desde cualquier
 * otro origen ese encabezado lo escribio quien quiso.
 *
 * X-Forwarded-For no se usa nunca: es el mas facil de falsificar y no aporta
 * nada que CF-Connecting-IP no de.
 */

const LOOPBACK = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);

/** Quita el envoltorio IPv6 de una IPv4 y recorta espacios. */
export function normalizar(direccion) {
  if (typeof direccion !== 'string') return null;
  const limpia = direccion.trim();
  if (!limpia) return null;
  const mapeada = limpia.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i);
  return mapeada ? mapeada[1] : limpia;
}

function esLoopback(direccion) {
  return LOOPBACK.has(direccion);
}

export function ipDeLaPeticion(req) {
  const origen = req?.socket?.remoteAddress;
  const directa = normalizar(origen);

  if (directa && esLoopback(origen) && req?.headers) {
    const delTunel = normalizar(req.headers['cf-connecting-ip']);
    if (delTunel) return delTunel;
  }

  return directa;
}

/** Prefijo /64 de una IPv6: los cuatro primeros grupos, ya expandidos. */
function prefijo64(direccion) {
  const partes = direccion.toLowerCase().split('::');
  const izquierda = partes[0] ? partes[0].split(':') : [];
  if (partes.length === 1) return izquierda.slice(0, 4).join(':');

  const derecha = partes[1] ? partes[1].split(':') : [];
  const faltantes = 8 - izquierda.length - derecha.length;
  const completa = [...izquierda, ...Array(faltantes).fill('0'), ...derecha];
  return completa.slice(0, 4).map((g) => String(parseInt(g || '0', 16))).join(':');
}

export function mismaRed(a, b) {
  const uno = normalizar(a);
  const dos = normalizar(b);
  if (!uno || !dos) return false;

  const unoEsV6 = uno.includes(':');
  const dosEsV6 = dos.includes(':');
  if (unoEsV6 !== dosEsV6) return false;

  // Cada dispositivo del campus tiene su propia IPv6; comparandolas enteras la
  // cerca rechazaria a todos. El /64 es la red, que es lo que se comparte.
  if (unoEsV6) return prefijo64(uno) === prefijo64(dos);

  return uno === dos;
}

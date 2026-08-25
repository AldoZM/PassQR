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

const SERVICIO_IP = 'https://api.ipify.org';

const IPV4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;
const IPV6 = /^[0-9a-f:]+$/i;

/**
 * Si esto acepta basura, esa basura se guarda como referencia de la clase y
 * ningun alumno coincide con ella: el grupo entero rechazado. Por eso no basta
 * con "trae dos puntos", que dejaba pasar un "Error: rate limit exceeded".
 */
function esDireccionIp(direccion) {
  const v4 = direccion.match(IPV4);
  if (v4) return v4.slice(1).every((octeto) => Number(octeto) <= 255);

  if (!direccion.includes(':') || !IPV6.test(direccion)) return false;
  // Una IPv6 valida trae al menos dos grupos y a lo sumo una abreviatura '::'.
  return direccion.split('::').length <= 2 && direccion.split(':').length >= 3;
}

/**
 * La IP publica por la que sale esta maquina: la referencia de la cerca.
 *
 * No se puede sacar de la peticion del profesor, porque el abre el panel en
 * localhost y por ahi el servidor solo ve 127.0.0.1.
 *
 * Ante cualquier fallo devuelve null, y quien llama debe entenderlo como
 * "sesion sin cerca". Nunca lanza: una cerca que no sabe contra que comparar
 * no puede rechazar a nadie, y bloquear al grupo entero por un problema de
 * red seria el peor resultado posible.
 */
export async function descubrirIpPublica({ fetchImpl = fetch, timeoutMs = 5000 } = {}) {
  try {
    const respuesta = await fetchImpl(SERVICIO_IP, { signal: AbortSignal.timeout(timeoutMs) });
    if (!respuesta?.ok) return null;

    const texto = (await respuesta.text())?.trim();
    const direccion = normalizar(texto);
    if (!direccion) return null;

    return esDireccionIp(direccion) ? direccion : null;
  } catch {
    return null;
  }
}


export const CLAVE_HUELLA = 'asistencia_device_id';

// Se usa solo cuando el navegador bloquea el almacenamiento (modo privado):
// la huella dura lo que dure la pagina abierta.
let huellaTemporal = null;

function nuevaHuella() {
  if (globalThis.crypto?.randomUUID) {
    return globalThis.crypto.randomUUID();
  }
  return `dev-${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
}

/**
 * Identificador estable del navegador del alumno.
 *
 * Es aleatorio a proposito: una huella derivada del userAgent y la pantalla
 * es identica en dos telefonos del mismo modelo, y bloquearia a alumnos
 * legitimos. Esto es evadible borrando los datos del sitio, pero sube lo
 * suficiente la friccion para cortar el pase de lista por los companeros.
 */
export function obtenerHuellaDispositivo() {
  try {
    const guardada = localStorage.getItem(CLAVE_HUELLA);
    if (guardada) return guardada;

    const huella = nuevaHuella();
    localStorage.setItem(CLAVE_HUELLA, huella);
    return huella;
  } catch {
    if (!huellaTemporal) huellaTemporal = nuevaHuella();
    return huellaTemporal;
  }
}

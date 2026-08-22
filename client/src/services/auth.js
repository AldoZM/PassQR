export const CLAVE_PIN = 'asistencia_teacher_pin';

/** PIN de profesor guardado en este navegador, o null si aun no lo escribe. */
export function obtenerPin() {
  try {
    return localStorage.getItem(CLAVE_PIN);
  } catch {
    return null;
  }
}

export function guardarPin(pin) {
  try {
    localStorage.setItem(CLAVE_PIN, String(pin).trim());
  } catch {
    // Modo privado: el profesor tendra que escribirlo de nuevo al recargar.
  }
}

/** Se llama cuando el servidor responde 401: el PIN guardado ya no sirve. */
export function borrarPin() {
  try {
    localStorage.removeItem(CLAVE_PIN);
  } catch {
    // Nada que borrar si el almacenamiento esta bloqueado.
  }
}

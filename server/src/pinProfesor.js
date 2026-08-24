import crypto from 'crypto';

/**
 * PIN de profesor tomado del entorno (TEACHER_PIN).
 *
 * Es la valvula de escape para despliegues sin disco donde guardar el archivo
 * de credencial. El flujo normal es el de src/credencial.js: el profesor elige
 * su PIN o su contrasena la primera vez que abre el panel.
 *
 * Aqui ya no se genera nada: un PIN que el profesor nunca eligio, escrito en un
 * .env que nunca abre, era una credencial que no sabia que tenia.
 */

/** Comparacion en tiempo constante, para no filtrar el PIN por latencia. */
export function pinEsValido(recibido) {
  const esperado = process.env.TEACHER_PIN;
  if (!esperado || !recibido) return false;

  const a = Buffer.from(String(recibido));
  const b = Buffer.from(String(esperado));
  if (a.length !== b.length) return false;

  return crypto.timingSafeEqual(a, b);
}

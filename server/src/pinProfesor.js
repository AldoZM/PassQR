import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const RUTA_ENV_POR_DEFECTO = path.join(__dirname, '..', '.env');

function generarPin() {
  // 6 digitos, con entropia criptografica y sin sesgo por modulo.
  let pin = '';
  while (pin.length < 6) {
    const digito = crypto.randomBytes(1)[0];
    if (digito < 250) pin += String(digito % 10);
  }
  return pin;
}

/**
 * Garantiza que exista un PIN de profesor.
 *
 * Si no hay ninguno, genera uno y lo guarda en server/.env, para que el
 * profesor no tenga que configurar nada a mano en el primer arranque.
 * Devuelve el PIN vigente.
 */
export function asegurarPinProfesor({ rutaEnv = RUTA_ENV_POR_DEFECTO } = {}) {
  if (process.env.TEACHER_PIN) {
    return process.env.TEACHER_PIN;
  }

  const contenido = fs.existsSync(rutaEnv) ? fs.readFileSync(rutaEnv, 'utf8') : '';
  const yaEscrito = contenido.match(/^TEACHER_PIN=(.+)$/m);

  if (yaEscrito) {
    const pin = yaEscrito[1].trim();
    process.env.TEACHER_PIN = pin;
    return pin;
  }

  const pin = generarPin();
  const separador = contenido && !contenido.endsWith('\n') ? '\n' : '';
  fs.writeFileSync(rutaEnv, `${contenido}${separador}TEACHER_PIN=${pin}\n`, 'utf8');
  process.env.TEACHER_PIN = pin;
  return pin;
}

/** Comparacion en tiempo constante, para no filtrar el PIN por latencia. */
export function pinEsValido(recibido) {
  const esperado = process.env.TEACHER_PIN;
  if (!esperado || !recibido) return false;

  const a = Buffer.from(String(recibido));
  const b = Buffer.from(String(esperado));
  if (a.length !== b.length) return false;

  return crypto.timingSafeEqual(a, b);
}

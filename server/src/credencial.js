import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const RUTA_POR_DEFECTO = path.join(__dirname, '..', 'data', 'credencial.json');

// scrypt con los parametros por defecto de Node: caro a proposito, para que un
// PIN de 6 digitos no se pueda probar a millones por segundo.
const LARGO_HASH = 64;

function calcularHash(valor, sal) {
  return crypto.scryptSync(String(valor), sal, LARGO_HASH).toString('hex');
}

function validar({ tipo, valor }) {
  const texto = String(valor ?? '');

  if (tipo === 'pin') {
    if (!/^\d{6}$/.test(texto)) {
      throw new Error('El PIN debe ser exactamente 6 digitos.');
    }
    return texto;
  }

  if (tipo === 'contrasena') {
    if (texto.length < 8) {
      throw new Error('La contrasena debe tener al menos 8 caracteres.');
    }
    return texto;
  }

  throw new Error('Tipo de credencial invalido: usa "pin" o "contrasena".');
}

/**
 * Credencial del profesor: la elige el en el primer arranque, y elige tambien
 * si prefiere un PIN de 6 digitos (rapido de teclear frente al grupo) o una
 * contrasena (mas larga, mas dificil de mirar por encima del hombro).
 *
 * Se guarda hasheada con sal. El valor en claro no queda en ningun lado, asi
 * que si el profesor la olvida no hay forma de recuperarla: hay que borrarla y
 * volver a configurarla.
 */
export function crearAlmacenCredencial({ ruta = RUTA_POR_DEFECTO } = {}) {
  const leer = () => {
    try {
      return JSON.parse(fs.readFileSync(ruta, 'utf8'));
    } catch {
      return null;
    }
  };

  return {
    estaConfigurada: () => leer() !== null,

    tipo: () => leer()?.tipo ?? null,

    configurar({ tipo, valor }) {
      if (leer()) {
        throw new Error('La credencial ya esta configurada. Borrala primero si quieres cambiarla.');
      }

      const limpio = validar({ tipo, valor });
      const sal = crypto.randomBytes(16).toString('hex');

      fs.mkdirSync(path.dirname(ruta), { recursive: true });
      fs.writeFileSync(
        ruta,
        JSON.stringify({ tipo, sal, hash: calcularHash(limpio, sal), creada: new Date().toISOString() }, null, 2),
        'utf8'
      );

      return { tipo };
    },

    /** Comparacion en tiempo constante, para no filtrar la credencial por latencia. */
    verificar(recibido) {
      const guardada = leer();
      if (!guardada || recibido === undefined || recibido === null || recibido === '') return false;

      const candidato = Buffer.from(calcularHash(recibido, guardada.sal), 'hex');
      const esperado = Buffer.from(guardada.hash, 'hex');
      if (candidato.length !== esperado.length) return false;

      return crypto.timingSafeEqual(candidato, esperado);
    },

    borrar() {
      fs.rmSync(ruta, { force: true });
    }
  };
}

export const credencial = crearAlmacenCredencial({ ruta: process.env.PASSQR_CREDENCIAL_PATH });

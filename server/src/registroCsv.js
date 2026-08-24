import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { registro } from './registro.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// El BOM es lo que hace que Excel en Windows abra el archivo como UTF-8 y no
// convierta "José Muñoz" en basura.
const BOM = '\ufeff';
const ENCABEZADO = 'matricula,nombre,estado,hora,fecha';

const ESTADOS = {
  present: 'PRESENTE',
  late: 'RETARDO',
  manual: 'MANUAL',
  baja: 'BAJA'
};

/** Comillas solo cuando hacen falta; las internas se duplican. */
function campo(valor) {
  const texto = String(valor ?? '');
  if (/[",\n\r]/.test(texto)) return `"${texto.replace(/"/g, '""')}"`;
  return texto;
}

/** Un nombre de archivo que Windows acepte, legible para el profesor. */
function parteDeNombre(texto) {
  return String(texto ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Espejo en texto plano de las asistencias, escrito conforme ocurren.
 *
 * La fuente de verdad sigue siendo SQLite. Esto existe para que el profesor
 * tenga el registro en disco aunque nunca descargue el Excel, aunque se le
 * cierre la ventana o se le apague la laptop a media clase. Por eso solo
 * anexa: nunca reescribe una linea ya escrita, ni siquiera en una baja.
 */
export function crearRegistroCsv({ carpeta } = {}) {
  const destino = carpeta || path.join(__dirname, '..', '..', 'registros');

  const rutaDe = (sesion) =>
    path.join(destino, `${sesion.date}_${parteDeNombre(sesion.group_id)}_${parteDeNombre(sesion.subject)}.csv`);

  return {
    rutaDe,

    /** Devuelve true si quedo escrito. Nunca lanza: no puede tumbar un pase de lista. */
    anexar(sesion, { matricula, nombre, estado, hora }) {
      try {
        fs.mkdirSync(destino, { recursive: true });
        const ruta = rutaDe(sesion);
        const nuevo = !fs.existsSync(ruta);

        const linea = [matricula, nombre, ESTADOS[estado] || String(estado).toUpperCase(), hora, sesion.date]
          .map(campo)
          .join(',');

        fs.appendFileSync(ruta, (nuevo ? BOM + ENCABEZADO + '\n' : '') + linea + '\n', 'utf8');
        return true;
      } catch (error) {
        registro.error('No se pudo escribir el CSV de asistencia:', error.message);
        return false;
      }
    }
  };
}

export const registroCsv = crearRegistroCsv({ carpeta: process.env.PASSQR_CSV_DIR });

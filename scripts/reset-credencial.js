/**
 * Borra la credencial del profesor para poder crear otra.
 *
 * Es la unica salida cuando se olvida: lo guardado es un hash con sal, no hay
 * de donde recuperar el valor original. No toca la base de datos: las clases,
 * el padron y las asistencias quedan intactos.
 */
import { crearAlmacenCredencial } from '../server/src/credencial.js';

const almacen = crearAlmacenCredencial({ ruta: process.env.PASSQR_CREDENCIAL_PATH });

if (!almacen.estaConfigurada()) {
  console.log('No hay credencial que borrar. Al arrancar, el panel te pedira crear una.');
  process.exit(0);
}

almacen.borrar();
console.log('Credencial borrada. Arranca el sistema y el panel te pedira crear una nueva.');
console.log('Tus clases, tu padron y tus asistencias no se tocaron.');

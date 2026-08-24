import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/**
 * Carga server/.env por ruta absoluta.
 *
 * 'dotenv/config' lo busca en el directorio desde el que se lanzo el proceso, y
 * el arranque de un boton lanza el servidor desde la raiz del proyecto: el
 * archivo quedaba sin leer segun como se hubiera arrancado. Este modulo debe
 * importarse ANTES que cualquier otro que lea process.env.
 */
dotenv.config({ path: path.join(__dirname, '..', '.env'), quiet: true });

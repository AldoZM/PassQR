import fs from 'fs';
import path from 'path';

// Carpetas que no dicen nada sobre si el build esta al dia: node_modules trae
// fechas recientes por cualquier npm install, y dist es justo el resultado.
const IGNORADAS = new Set(['node_modules', 'dist', '.git', '.vite']);

/** Fecha de modificacion mas reciente dentro de una carpeta, recursivo. */
function masReciente(ruta) {
  let maxima = 0;

  const visitar = (actual) => {
    for (const entrada of fs.readdirSync(actual, { withFileTypes: true })) {
      if (IGNORADAS.has(entrada.name)) continue;
      const hijo = path.join(actual, entrada.name);
      if (entrada.isDirectory()) visitar(hijo);
      else maxima = Math.max(maxima, fs.statSync(hijo).mtimeMs);
    }
  };

  visitar(ruta);
  return maxima;
}

/**
 * Decide si el cliente hay que recompilarlo antes de arrancar.
 *
 * El arranque de un solo boton no puede permitirse compilar siempre (son
 * decenas de segundos delante del grupo), ni nunca (el profesor veria una
 * version vieja). Se compila solo cuando alguna fuente es mas nueva que el
 * index.html del ultimo build.
 */
export function necesitaCompilar({ rutaCliente }) {
  const index = path.join(rutaCliente, 'dist', 'index.html');
  if (!fs.existsSync(index)) return true;

  const compiladoEn = fs.statSync(index).mtimeMs;
  const fuentes = Math.max(
    masReciente(path.join(rutaCliente, 'src')),
    fs.existsSync(path.join(rutaCliente, 'package.json'))
      ? fs.statSync(path.join(rutaCliente, 'package.json')).mtimeMs
      : 0
  );

  return fuentes > compiladoEn;
}

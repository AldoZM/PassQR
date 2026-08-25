import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { bin, install } from 'cloudflared';

/**
 * El unico lugar que sabe de cloudflared.
 *
 * Existe porque la red del campus aisla clientes: el telefono del alumno no
 * alcanza al servidor por la LAN, asi que el trafico sale a internet y vuelve
 * por un tunel. Ver el ADR-26.
 *
 * El comando es inyectable para que las pruebas no toquen la red ni dependan
 * del binario, igual que redLocal.js recibe la tabla de interfaces.
 */

const URL_DEL_TUNEL = /https:\/\/[a-z0-9-]+\.trycloudflare\.com/i;

let procesoActual = null;

/**
 * Ruta absoluta del binario, la del paquete instalado.
 *
 * No puede ser el nombre suelto 'cloudflared': `iniciar.bat` e
 * `iniciar.command` lanzan `node scripts/arrancar.js` directo, sin pasar por
 * npm, asi que `node_modules/.bin` no esta en el PATH y spawn responde ENOENT.
 * El tunel no abriria nunca por el unico camino que usa el profesor.
 */
export function rutaDelBinario() {
  return bin;
}

/**
 * Baja el binario si falta. En un clon recien hecho no esta, y el profesor no
 * tiene por que enterarse: es parte de "un boton y arranca todo".
 */
export async function asegurarBinario() {
  if (fs.existsSync(bin)) return bin;
  await install(bin);
  return bin;
}

/** Si hay un tunel vivo del que este modulo siga siendo dueno. */
export function hayTunelAbierto() {
  return procesoActual !== null;
}

export function cerrarTunel() {
  if (!procesoActual) return;
  const proceso = procesoActual;
  procesoActual = null;
  try {
    proceso.kill();
  } catch {
    // Ya estaba muerto: no hay nada que cerrar.
  }
}

export function abrirTunel({
  puerto,
  comando = bin,
  argumentos = ['tunnel', '--url', `http://localhost:${puerto}`],
  timeoutMs = 20000
} = {}) {
  cerrarTunel();

  return new Promise((resolve, reject) => {
    let proceso;
    try {
      proceso = spawn(comando, argumentos, { stdio: ['ignore', 'pipe', 'pipe'] });
    } catch (err) {
      return reject(new Error(`No se pudo lanzar el tunel: ${err.message}`));
    }

    procesoActual = proceso;
    let resuelto = false;

    const terminar = (fn, valor) => {
      if (resuelto) return;
      resuelto = true;
      clearTimeout(reloj);
      fn(valor);
    };

    const reloj = setTimeout(() => {
      cerrarTunel();
      terminar(reject, new Error(`El tunel no anuncio ninguna URL en ${timeoutMs} ms.`));
    }, timeoutMs);

    // cloudflared escribe la URL en stderr; se leen los dos por si cambia.
    const mirar = (trozo) => {
      const encontrada = String(trozo).match(URL_DEL_TUNEL);
      if (encontrada) terminar(resolve, { url: encontrada[0], cerrar: cerrarTunel });
    };

    proceso.stdout.on('data', mirar);
    proceso.stderr.on('data', mirar);

    proceso.on('error', (err) => {
      cerrarTunel();
      terminar(reject, new Error(`No se pudo lanzar el tunel: ${err.message}`));
    });

    proceso.on('exit', (codigo) => {
      // Solo suelta la referencia si sigue siendo suya. El evento llega tarde,
      // y si para entonces ya se abrio otro tunel, anularla a ciegas dejaria a
      // ese otro sin quien lo cierre: vivo para siempre.
      if (procesoActual === proceso) procesoActual = null;
      terminar(reject, new Error(`El tunel termino con codigo ${codigo} sin anunciar una URL.`));
    });
  });
}

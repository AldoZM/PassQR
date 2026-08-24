/**
 * Registro de consola con nivel.
 *
 * Existe por una razon concreta: node:test arranca cada archivo de prueba en
 * un proceso hijo y usa su stdout como canal de protocolo. Un console.log del
 * codigo bajo prueba compite con ese canal y, con la suite en paralelo, lo
 * corrompe ("Unable to deserialize cloned data"). Node marca esos procesos con
 * NODE_TEST_CONTEXT, asi que aqui se detecta y se calla solo.
 *
 * PASSQR_LOG (silencio | error | aviso | info) manda sobre la deteccion, para
 * poder depurar dentro de las pruebas cuando hace falta.
 */
const NIVELES = { silencio: 0, error: 1, aviso: 2, info: 3 };

export function nivelDeRegistro(env = process.env) {
  if (env.PASSQR_LOG && env.PASSQR_LOG in NIVELES) return env.PASSQR_LOG;
  if (env.NODE_TEST_CONTEXT) return 'silencio';
  return 'info';
}

export function crearRegistro({ env = process.env, consola = console } = {}) {
  const nivel = NIVELES[nivelDeRegistro(env)];

  return {
    info: (...mensaje) => { if (nivel >= NIVELES.info) consola.log(...mensaje); },
    aviso: (...mensaje) => { if (nivel >= NIVELES.aviso) consola.warn(...mensaje); },
    error: (...mensaje) => { if (nivel >= NIVELES.error) consola.error(...mensaje); }
  };
}

export const registro = crearRegistro();

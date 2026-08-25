/**
 * Arranque de un solo boton para el salon de clases.
 *
 * Instala lo que falte, compila el cliente solo si hace falta, levanta el
 * servidor (que sirve la API y el cliente en el mismo puerto) y abre el panel
 * del profesor en el navegador. El profesor no toca la terminal.
 */
import { spawn, spawnSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { necesitaCompilar } from '../server/src/compilacionCliente.js';
import { elegirIpDeLaRed } from '../server/src/redLocal.js';
import { consejoDeInstalacion } from '../server/src/consejoDeInstalacion.js';
import { abrirTunel, cerrarTunel, asegurarBinario } from '../server/src/tunel.js';

const RAIZ = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUERTO = process.env.PORT || 3001;
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';

function paso(texto) {
  console.log(`\n\u2192 ${texto}`);
}

/**
 * Ejecuta un comando fijo del proyecto.
 *
 * Se pasa como una sola cadena y no como comando + argumentos: en Windows npm
 * es un .cmd y hace falta shell, y Node avisa (DEP0190) de que los argumentos
 * no se escapan al combinarlos con shell. Aqui no hay entrada de usuario, son
 * comandos literales, pero el aviso ensuciaba el arranque del profesor.
 */
function correr(comando, cwd) {
  const resultado = spawnSync(comando, { cwd, stdio: 'inherit', shell: true });
  if (resultado.status !== 0) {
    console.error(`\n\u274c Fallo: ${comando}`);
    process.exit(resultado.status ?? 1);
  }
}

function instalarSiFalta(carpeta, etiqueta) {
  if (fs.existsSync(path.join(carpeta, 'node_modules'))) return;
  paso(`Instalando dependencias de ${etiqueta} (solo la primera vez)...`);
  const resultado = spawnSync(`${npm} install`, { cwd: carpeta, stdio: 'inherit', shell: true });
  if (resultado.status !== 0) {
    // Un muro de errores de node-gyp no le sirve a quien va a dar clase.
    console.error(`
❌ No se pudieron instalar las dependencias de ${etiqueta}.
`);
    console.error(consejoDeInstalacion());
    process.exit(resultado.status ?? 1);
  }
}

function abrirNavegador(url) {
  if (process.platform === 'win32') spawn('cmd', ['/c', 'start', '""', url], { detached: true, stdio: 'ignore' }).unref();
  else if (process.platform === 'darwin') spawn('open', [url], { detached: true, stdio: 'ignore' }).unref();
  else spawn('xdg-open', [url], { detached: true, stdio: 'ignore' }).unref();
}

/** Espera a que el servidor conteste antes de abrir el navegador. */
async function esperarAlServidor(url, intentos = 60) {
  for (let i = 0; i < intentos; i++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(1000) });
      if (res.ok) return true;
    } catch {
      // Todavia no levanta.
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  return false;
}

async function main() {
  instalarSiFalta(RAIZ, 'la raiz');
  instalarSiFalta(path.join(RAIZ, 'server'), 'el servidor');
  instalarSiFalta(path.join(RAIZ, 'client'), 'el cliente');

  if (necesitaCompilar({ rutaCliente: path.join(RAIZ, 'client') })) {
    paso('Compilando el cliente (solo cuando hay cambios)...');
    correr(`${npm} run build`, path.join(RAIZ, 'client'));
  } else {
    paso('El cliente ya esta compilado y al dia.');
  }

  // El tunel primero: el servidor necesita la URL en su entorno, y el QR la
  // necesita desde el primer token. Ver el ADR-26.
  let urlPublica = null;
  paso('Abriendo el tunel publico (los alumnos entran por aqui)...');
  try {
    // En un clon recien hecho el binario no esta todavia.
    await asegurarBinario();
    const tunel = await abrirTunel({ puerto: PUERTO });
    urlPublica = tunel.url;
  } catch (err) {
    // Sin tunel se sigue: en una red sin aislamiento la LAN alcanza, y sin
    // internet es lo unico que hay. Un problema de red no tumba una clase.
    console.warn(`\n⚠️  No se pudo abrir el tunel: ${err.message}`);
    console.warn('   Se sigue en modo LAN. Los alumnos solo podran entrar si');
    console.warn('   la red del salon permite el trafico entre dispositivos.\n');
  }

  paso('Arrancando el servidor...');
  const servidor = spawn(process.execPath, [path.join(RAIZ, 'server', 'src', 'index.js')], {
    cwd: RAIZ,
    stdio: 'inherit',
    env: { ...process.env, PORT: String(PUERTO), ...(urlPublica ? { URL_PUBLICA: urlPublica } : {}) }
  });

  servidor.on('exit', (codigo) => {
    cerrarTunel();
    process.exit(codigo ?? 0);
  });
  process.on('SIGINT', () => {
    cerrarTunel();
    servidor.kill('SIGINT');
  });

  if (await esperarAlServidor(`http://localhost:${PUERTO}/api/health`)) {
    const ip = elegirIpDeLaRed();
    console.log('\n' + '='.repeat(55));
    console.log(`  Panel del profesor:  http://localhost:${PUERTO}`);
    if (urlPublica) {
      console.log(`  Para los alumnos:    ${urlPublica}`);
    } else {
      console.log(`  Para los alumnos:    http://${ip}:${PUERTO}  (solo LAN)`);
    }
    console.log('='.repeat(55));
    console.log('  Deja esta ventana abierta durante la clase.');
    console.log('  Para cerrar todo: Ctrl+C\n');
    abrirNavegador(`http://localhost:${PUERTO}`);
  } else {
    console.error('\n\u274c El servidor no respondio. Revisa los mensajes de arriba.');
  }
}

main();

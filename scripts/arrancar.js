/**
 * Arranque de un solo boton para el salon de clases.
 *
 * Instala lo que falte, compila el cliente solo si hace falta, levanta el
 * servidor (que sirve la API y el cliente en el mismo puerto) y abre el panel
 * del profesor en el navegador. El profesor no toca la terminal.
 */
import { spawn, spawnSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { necesitaCompilar } from '../server/src/compilacionCliente.js';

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
  correr(`${npm} install`, carpeta);
}

/** IP de la LAN, la que los alumnos alcanzan desde su telefono. */
function ipDeLaRed() {
  for (const [nombre, interfaces] of Object.entries(os.networkInterfaces())) {
    const minusculas = nombre.toLowerCase();
    if (/tailscale|virtual|loopback|bluetooth|wsl/.test(minusculas)) continue;
    for (const red of interfaces) {
      if (red.family !== 'IPv4' || red.internal) continue;
      if (red.address.startsWith('169.254.') || red.address.startsWith('100.')) continue;
      return red.address;
    }
  }
  return 'localhost';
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

  paso('Arrancando el servidor...');
  const servidor = spawn(process.execPath, [path.join(RAIZ, 'server', 'src', 'index.js')], {
    cwd: RAIZ,
    stdio: 'inherit',
    env: { ...process.env, PORT: String(PUERTO) }
  });

  servidor.on('exit', (codigo) => process.exit(codigo ?? 0));
  process.on('SIGINT', () => servidor.kill('SIGINT'));

  if (await esperarAlServidor(`http://localhost:${PUERTO}/api/health`)) {
    const ip = ipDeLaRed();
    console.log('\n' + '='.repeat(55));
    console.log(`  Panel del profesor:  http://localhost:${PUERTO}`);
    console.log(`  Para los alumnos:    http://${ip}:${PUERTO}`);
    console.log('='.repeat(55));
    console.log('  Deja esta ventana abierta durante la clase.');
    console.log('  Para cerrar todo: Ctrl+C\n');
    abrirNavegador(`http://localhost:${PUERTO}`);
  } else {
    console.error('\n\u274c El servidor no respondio. Revisa los mensajes de arriba.');
  }
}

main();

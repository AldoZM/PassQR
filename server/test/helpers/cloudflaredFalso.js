/**
 * Imita a cloudflared para que las pruebas no toquen la red.
 *
 * Se invoca como: node cloudflaredFalso.js <modo>
 *   url    - imprime el banner con una URL, como el binario real
 *   mudo   - no imprime nada y se queda vivo (vence el tiempo limite)
 *   muere  - se cae de inmediato con codigo 1
 */
const modo = process.argv[2];

if (!modo) {
  // Cuando node --test descubre este archivo como parte de test/
  process.exit(0);
}

if (modo === 'url') {
  process.stderr.write('2026-08-24T01:00:00Z INF Requesting new quick tunnel...\n');
  process.stderr.write('+---------------------------------------------+\n');
  process.stderr.write('|  https://prueba-passqr.trycloudflare.com     |\n');
  process.stderr.write('+---------------------------------------------+\n');
  setInterval(() => {}, 1000);
} else if (modo === 'mudo') {
  setInterval(() => {}, 1000);
} else {
  process.stderr.write('failed to connect\n');
  process.exit(1);
}

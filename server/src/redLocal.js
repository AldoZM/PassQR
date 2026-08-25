import os from 'os';

/**
 * El unico lugar que decide cual es la IP de la LAN.
 *
 * Esa IP viaja dentro del QR: si se elige la de un adaptador virtual, el
 * telefono del alumno abre una direccion que no existe en la red del salon y
 * se queda cargando sin dar error. Antes esta decision estaba escrita dos
 * veces, en `scripts/arrancar.js` y en `routes/api.js`, con reglas distintas y
 * con una IP escrita en duro como respaldo. Es la misma leccion del ADR-23:
 * dos lugares que deciden lo mismo terminan discrepando.
 *
 * Las funciones reciben la tabla de interfaces en vez de llamar a
 * os.networkInterfaces(). Asi se puede probar el comportamiento en macOS desde
 * Windows y al contrario, que es justo lo que no se podia verificar antes.
 */

/**
 * Adaptadores que nunca alcanzan al telefono de un alumno.
 *
 * macOS: `lo` (loopback), `utun` (VPN, incluida Tailscale), `awdl` y `llw`
 * (AirDrop y Apple Wireless Direct Link), `bridge` (Parallels, Docker,
 * comparticion de internet), `vmnet` y `vnic` (VMware, Fusion), `anpi` y `ap1`
 * (interfaces internas de Apple).
 *
 * Windows: loopback, Hyper-V, WSL, VirtualBox, VMware, Bluetooth PAN.
 */
const NOMBRES_DESCARTADOS = [
  /^lo\d*$/,
  /^utun/,
  /^awdl/,
  /^llw/,
  /^bridge/,
  /^vmnet/,
  /^vnic/,
  /^anpi/,
  /^ap\d+$/,
  /^veth/,
  /^docker/,
  /tailscale/,
  /virtual/,
  /loopback/,
  /bluetooth/,
  /wsl/,
  /hyper-v/,
  /vmware/,
  /vbox/
];

/** Los adaptadores por los que de verdad sale el trafico del salon. */
const NOMBRES_PREFERIDOS = [/^en0$/, /^en1$/, /^wi-fi$/, /^wlan/, /^ethernet$/, /^en\d+$/];

function esIPv4(red) {
  return red.family === 'IPv4' || red.family === 4;
}

/** 100.64.0.0/10 es el CGNAT que usa Tailscale; el resto del 100.x es normal. */
function esCgnat(direccion) {
  const [primero, segundo] = direccion.split('.').map(Number);
  return primero === 100 && segundo >= 64 && segundo <= 127;
}

function esDireccionUsable(direccion) {
  if (typeof direccion !== 'string' || !/^\d+\.\d+\.\d+\.\d+$/.test(direccion)) return false;
  if (direccion.startsWith('169.254.')) return false; // Autoconfiguracion: no hay red.
  return !esCgnat(direccion);
}

function nombreDescartado(nombre) {
  const minusculas = nombre.toLowerCase();
  return NOMBRES_DESCARTADOS.some((patron) => patron.test(minusculas));
}

/** Cuanto mas bajo, mas probable es que sea la red del salon. */
function prioridadDelNombre(nombre) {
  const minusculas = nombre.toLowerCase();
  const posicion = NOMBRES_PREFERIDOS.findIndex((patron) => patron.test(minusculas));
  return posicion === -1 ? NOMBRES_PREFERIDOS.length : posicion;
}

function esRangoPrivado(direccion) {
  return (
    direccion.startsWith('192.168.') ||
    direccion.startsWith('10.') ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(direccion)
  );
}

/**
 * Las IPs por las que un alumno podria alcanzar al servidor, la mejor primero.
 * El panel las muestra cuando la elegida no funciona.
 */
export function ipsCandidatas(interfaces = os.networkInterfaces()) {
  if (!interfaces || typeof interfaces !== 'object') return [];

  const candidatas = [];

  for (const [nombre, redes] of Object.entries(interfaces)) {
    if (!Array.isArray(redes)) continue;
    if (nombreDescartado(nombre)) continue;

    for (const red of redes) {
      if (!red || !esIPv4(red) || red.internal) continue;
      if (!esDireccionUsable(red.address)) continue;

      candidatas.push({
        name: nombre,
        ip: red.address,
        isLan: esRangoPrivado(red.address),
        prioridad: prioridadDelNombre(nombre)
      });
    }
  }

  // Primero el adaptador que suele llevar el trafico del salon; entre iguales,
  // el que esta en un rango privado, que es donde vive la red de un aula.
  candidatas.sort((a, b) => a.prioridad - b.prioridad || Number(b.isLan) - Number(a.isLan));

  return candidatas.map(({ name, ip, isLan }) => ({ name, ip, isLan }));
}

/**
 * La IP que va dentro del QR.
 *
 * Sin candidatas devuelve 'localhost' y no una IP escrita en duro: mas vale
 * que el profesor vea que no hay red que anunciar a los alumnos una direccion
 * que no existe.
 */
export function elegirIpDeLaRed(interfaces = os.networkInterfaces()) {
  const [mejor] = ipsCandidatas(interfaces);
  return mejor ? mejor.ip : 'localhost';
}

import test, { describe } from 'node:test';
import assert from 'node:assert/strict';
import { elegirIpDeLaRed, ipsCandidatas } from '../src/redLocal.js';

/**
 * La IP que se elige aqui es la que va dentro del QR: si esta mal, los alumnos
 * apuntan la camara a una direccion que no existe y el telefono se queda
 * cargando sin dar error. Por eso la funcion recibe la tabla de interfaces en
 * vez de llamar a os.networkInterfaces(): asi se puede probar el
 * comportamiento en macOS desde Windows, y al contrario.
 */

/** Tabla tipica de un MacBook con Wi-Fi, Parallels, VPN y AirDrop encendidos. */
const MAC_CON_ESTORBOS = {
  lo0: [{ family: 'IPv4', address: '127.0.0.1', internal: true }],
  en0: [{ family: 'IPv4', address: '192.168.100.42', internal: false }],
  awdl0: [{ family: 'IPv6', address: 'fe80::1', internal: false }],
  llw0: [{ family: 'IPv6', address: 'fe80::2', internal: false }],
  bridge100: [{ family: 'IPv4', address: '10.37.129.2', internal: false }],
  utun3: [{ family: 'IPv4', address: '10.2.0.5', internal: false }],
  vmnet1: [{ family: 'IPv4', address: '172.16.203.1', internal: false }]
};

/** Escritorio con Windows: Wi-Fi real, Hyper-V, WSL y Tailscale. */
const WINDOWS_CON_ESTORBOS = {
  'Loopback Pseudo-Interface 1': [{ family: 'IPv4', address: '127.0.0.1', internal: true }],
  'Wi-Fi': [{ family: 'IPv4', address: '192.168.100.4', internal: false }],
  'vEthernet (WSL)': [{ family: 'IPv4', address: '172.28.16.1', internal: false }],
  'VirtualBox Host-Only Network': [{ family: 'IPv4', address: '192.168.56.1', internal: false }],
  tailscale0: [{ family: 'IPv4', address: '100.101.102.103', internal: false }]
};

describe('La IP que va dentro del QR', () => {
  test('en macOS elige en0 y no el puente de Parallels ni la VPN', () => {
    assert.equal(elegirIpDeLaRed(MAC_CON_ESTORBOS), '192.168.100.42');
  });

  test('en Windows elige el Wi-Fi y no Hyper-V, WSL ni Tailscale', () => {
    assert.equal(elegirIpDeLaRed(WINDOWS_CON_ESTORBOS), '192.168.100.4');
  });

  test('descarta AirDrop y las link-local: son IPv6 o 169.254', () => {
    const soloEstorbosDeApple = {
      lo0: [{ family: 'IPv4', address: '127.0.0.1', internal: true }],
      awdl0: [{ family: 'IPv4', address: '169.254.7.7', internal: false }],
      llw0: [{ family: 'IPv4', address: '169.254.8.8', internal: false }]
    };
    assert.equal(elegirIpDeLaRed(soloEstorbosDeApple), 'localhost');
  });

  test('descarta el rango CGNAT de Tailscale sin tocar el 100.x publico', () => {
    const conCgnat = {
      utun0: [{ family: 'IPv4', address: '100.101.102.103', internal: false }],
      en0: [{ family: 'IPv4', address: '100.20.30.40', internal: false }]
    };
    // 100.64-100.127 es CGNAT (Tailscale); 100.20 es una IP normal.
    assert.equal(elegirIpDeLaRed(conCgnat), '100.20.30.40');
  });

  test('sin ninguna red usable devuelve localhost, no una IP inventada', () => {
    assert.equal(elegirIpDeLaRed({}), 'localhost');
    assert.equal(
      elegirIpDeLaRed({ lo0: [{ family: 'IPv4', address: '127.0.0.1', internal: true }] }),
      'localhost'
    );
  });

  test('prefiere en0 sobre en5, que suele ser el adaptador USB-Ethernet', () => {
    const macConDosCables = {
      en5: [{ family: 'IPv4', address: '192.168.100.90', internal: false }],
      en0: [{ family: 'IPv4', address: '192.168.100.42', internal: false }]
    };
    assert.equal(elegirIpDeLaRed(macConDosCables), '192.168.100.42');
  });

  test('acepta el numero 4 de family, que es lo que da Node en algunas versiones', () => {
    const conFamilyNumerico = {
      en0: [{ family: 4, address: '192.168.1.50', internal: false }]
    };
    assert.equal(elegirIpDeLaRed(conFamilyNumerico), '192.168.1.50');
  });

  test('no revienta con una tabla nula o a medias', () => {
    assert.equal(elegirIpDeLaRed(null), 'localhost');
    assert.equal(elegirIpDeLaRed({ en0: null }), 'localhost');
    assert.equal(elegirIpDeLaRed({ en0: [{ address: '192.168.1.9' }] }), 'localhost');
  });
});

describe('La lista de candidatas que ve el profesor', () => {
  test('trae la elegida primero y marca cual es de LAN', () => {
    const candidatas = ipsCandidatas(MAC_CON_ESTORBOS);

    assert.equal(candidatas[0].ip, '192.168.100.42');
    assert.equal(candidatas[0].name, 'en0');
    assert.equal(candidatas[0].isLan, true);
  });

  test('no incluye las descartadas por nombre', () => {
    const nombres = ipsCandidatas(MAC_CON_ESTORBOS).map((c) => c.name);

    assert.ok(!nombres.includes('bridge100'), 'el puente de Parallels no debe salir');
    assert.ok(!nombres.includes('utun3'), 'la VPN no debe salir');
    assert.ok(!nombres.includes('vmnet1'), 'la red virtual no debe salir');
    assert.ok(!nombres.includes('lo0'), 'loopback no debe salir');
  });

  test('con una tabla vacia devuelve una lista vacia, no un hueco', () => {
    assert.deepEqual(ipsCandidatas({}), []);
  });
});

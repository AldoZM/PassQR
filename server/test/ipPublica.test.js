import test, { describe } from 'node:test';
import assert from 'node:assert/strict';
import { ipDeLaPeticion, mismaRed, normalizar } from '../src/ipPublica.js';

/**
 * De donde viene una peticion decide si un alumno pasa lista o no. El unico
 * encabezado en el que se puede confiar es CF-Connecting-IP, y solo cuando la
 * conexion entro por loopback: el tunel corre en esta misma maquina. Desde
 * cualquier otro origen el encabezado lo escribio quien quiso.
 */

function peticion({ desde, headers = {} }) {
  return { headers, socket: { remoteAddress: desde } };
}

describe('De donde viene una peticion', () => {
  test('confia en CF-Connecting-IP cuando la conexion entra por loopback', () => {
    const req = peticion({
      desde: '127.0.0.1',
      headers: { 'cf-connecting-ip': '132.248.10.5' }
    });
    assert.equal(ipDeLaPeticion(req), '132.248.10.5');
  });

  test('confia en CF-Connecting-IP cuando loopback llega como ::1', () => {
    const req = peticion({ desde: '::1', headers: { 'cf-connecting-ip': '132.248.10.5' } });
    assert.equal(ipDeLaPeticion(req), '132.248.10.5');
  });

  test('IGNORA CF-Connecting-IP cuando la conexion no viene de loopback', () => {
    const req = peticion({
      desde: '10.104.131.99',
      headers: { 'cf-connecting-ip': '132.248.10.5' }
    });
    assert.equal(ipDeLaPeticion(req), '10.104.131.99');
  });

  test('nunca usa X-Forwarded-For, ni siquiera desde loopback', () => {
    const req = peticion({
      desde: '127.0.0.1',
      headers: { 'x-forwarded-for': '132.248.10.5' }
    });
    assert.equal(ipDeLaPeticion(req), '127.0.0.1');
  });

  test('sin socket ni encabezados devuelve null en vez de reventar', () => {
    assert.equal(ipDeLaPeticion({}), null);
    assert.equal(ipDeLaPeticion({ headers: {}, socket: {} }), null);
  });
});

describe('Normalizacion de direcciones', () => {
  test('una IPv4 mapeada a IPv6 se compara como IPv4', () => {
    assert.equal(normalizar('::ffff:10.0.0.1'), '10.0.0.1');
    assert.ok(mismaRed('::ffff:10.0.0.1', '10.0.0.1'));
  });

  test('dos IPv4 distintas no son la misma red', () => {
    assert.equal(mismaRed('132.248.10.5', '189.203.44.7'), false);
  });

  test('dos IPv6 del mismo /64 son la misma red', () => {
    assert.ok(mismaRed('2806:2f0:5000:abcd:1::9', '2806:2f0:5000:abcd:ffff::1'));
  });

  test('dos IPv6 de /64 distinto no son la misma red', () => {
    assert.equal(mismaRed('2806:2f0:5000:abcd::1', '2806:2f0:5000:ef01::1'), false);
  });

  test('comparar contra null o vacio es siempre falso', () => {
    assert.equal(mismaRed(null, '10.0.0.1'), false);
    assert.equal(mismaRed('10.0.0.1', null), false);
    assert.equal(mismaRed('', ''), false);
  });
});

import { descubrirIpPublica } from '../src/ipPublica.js';

/**
 * De aqui sale la referencia contra la que se compara a cada alumno. El caso
 * que mas caro sale es el del fallo: si esto devolviera algo inventado en vez
 * de null, la cerca rechazaria al grupo entero.
 */
describe('La IP publica del salon', () => {
  test('devuelve la direccion que responde el servicio', async () => {
    const fetchImpl = async () => ({ ok: true, text: async () => '132.248.10.5\n' });
    assert.equal(await descubrirIpPublica({ fetchImpl }), '132.248.10.5');
  });

  test('devuelve null si el servicio contesta con error', async () => {
    const fetchImpl = async () => ({ ok: false, text: async () => '' });
    assert.equal(await descubrirIpPublica({ fetchImpl }), null);
  });

  test('devuelve null si la peticion revienta, sin propagar el error', async () => {
    const fetchImpl = async () => { throw new Error('sin red'); };
    assert.equal(await descubrirIpPublica({ fetchImpl }), null);
  });

  test('devuelve null si la respuesta no parece una IP', async () => {
    const fetchImpl = async () => ({ ok: true, text: async () => '<html>error</html>' });
    assert.equal(await descubrirIpPublica({ fetchImpl }), null);
  });

  /**
   * Una referencia con la que nadie coincide es peor que no tener cerca:
   * rechaza al grupo entero. Cualquier texto con dos puntos pasaba por IPv6.
   */
  test('un mensaje de error con dos puntos no pasa por IPv6', async () => {
    const fetchImpl = async () => ({ ok: true, text: async () => 'Error: rate limit exceeded' });
    assert.equal(await descubrirIpPublica({ fetchImpl }), null);
  });

  test('tampoco pasa una URL, que tambien lleva dos puntos', async () => {
    const fetchImpl = async () => ({ ok: true, text: async () => 'https://api.ipify.org' });
    assert.equal(await descubrirIpPublica({ fetchImpl }), null);
  });

  test('una IPv6 de verdad si pasa', async () => {
    const fetchImpl = async () => ({ ok: true, text: async () => '2806:2f0:5000:abcd::1' });
    assert.equal(await descubrirIpPublica({ fetchImpl }), '2806:2f0:5000:abcd::1');
  });

  test('una IPv4 con octetos imposibles no pasa', async () => {
    const fetchImpl = async () => ({ ok: true, text: async () => '999.1.1.1' });
    assert.equal(await descubrirIpPublica({ fetchImpl }), null);
  });
});


import test, { describe, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { crearServidorDePrueba, sembrarSesion, sembrarAlumno } from './helpers/servidorDePrueba.js';
import { generateSessionToken } from '../src/tokenManager.js';

const PIN = '482913';

describe('La sesion guarda la IP publica del salon', () => {
  let servidor;

  before(async () => {
    // Mismo camino que networkInfo.test.js: la credencial sale del entorno.
    process.env.TEACHER_PIN = PIN;
    // La cerca solo tiene sentido si el trafico entra por el tunel.
    process.env.URL_PUBLICA = 'https://prueba-passqr.trycloudflare.com';
    servidor = await crearServidorDePrueba({ ipPublica: '132.248.10.5' });
  });

  after(async () => {
    await servidor.cerrar();
    delete process.env.TEACHER_PIN;
    delete process.env.URL_PUBLICA;
  });

  beforeEach(() => {
    servidor.db.exec('DELETE FROM attendances; DELETE FROM sessions;');
  });

  function crearSesion() {
    return servidor.pedir('/api/sessions', {
      method: 'POST',
      headers: { 'x-teacher-pin': PIN },
      body: JSON.stringify({ subject: 'Calculo', group_id: 'Grupo 1' })
    });
  }

  test('la guarda al crear la clase', async () => {
    const respuesta = await crearSesion();
    assert.equal(respuesta.status, 201);

    const { id } = await respuesta.json();
    const fila = servidor.db.prepare('SELECT ip_referencia FROM sessions WHERE id = ?').get(id);
    assert.equal(fila.ip_referencia, '132.248.10.5');
  });

  test('nunca sale en la respuesta, igual que la llave HMAC', async () => {
    const cuerpo = await (await crearSesion()).json();
    assert.equal(cuerpo.ip_referencia, undefined);
    assert.equal(cuerpo.secret_key, undefined);
  });
});

describe('Sin IP publica no hay cerca', () => {
  let servidor;

  before(async () => {
    process.env.TEACHER_PIN = PIN;
    servidor = await crearServidorDePrueba({ ipPublica: null });
  });

  after(async () => {
    await servidor.cerrar();
    delete process.env.TEACHER_PIN;
  });

  test('la sesion queda con ip_referencia en null', async () => {
    const respuesta = await servidor.pedir('/api/sessions', {
      method: 'POST',
      headers: { 'x-teacher-pin': PIN },
      body: JSON.stringify({ subject: 'Calculo', group_id: 'Grupo 1' })
    });

    const { id } = await respuesta.json();
    const fila = servidor.db.prepare('SELECT ip_referencia FROM sessions WHERE id = ?').get(id);
    assert.equal(fila.ip_referencia, null);
  });
});

/**
 * El servidor de prueba escucha en 127.0.0.1, o sea que toda peticion entra
 * por loopback y CF-Connecting-IP se respeta. Eso permite simular desde donde
 * llega cada alumno.
 */
describe('La cerca por IP publica', () => {
  let servidor;

  before(async () => {
    servidor = await crearServidorDePrueba({ ipPublica: '132.248.10.5' });
  });

  after(async () => {
    await servidor.cerrar();
  });

  beforeEach(() => {
    servidor.db.exec('DELETE FROM attendances; DELETE FROM sessions;');
    servidor.emitidos.length = 0;
  });

  function sesionCercada(ipReferencia = '132.248.10.5') {
    const sesion = sembrarSesion(servidor.db);
    servidor.db.prepare('UPDATE sessions SET ip_referencia = ? WHERE id = ?')
      .run(ipReferencia, sesion.id);
    return sesion;
  }

  function escanearDesde(sesion, matricula, ip, huella = 'telefono-' + matricula) {
    const { token } = generateSessionToken(sesion.id, sesion.secreto, sesion.intervalo);
    return servidor.pedir('/api/attendances/scan', {
      method: 'POST',
      headers: { 'cf-connecting-ip': ip },
      body: JSON.stringify({ token, matricula, device_fingerprint: huella })
    });
  }

  test('acepta al alumno que sale por la misma IP que el profesor', async () => {
    const sesion = sesionCercada();
    sembrarAlumno(servidor.db, '315565401', 'Carlos Mendoza');

    const respuesta = await escanearDesde(sesion, '315565401', '132.248.10.5');
    assert.equal(respuesta.status, 201);
  });

  test('rechaza al que sale por otra IP y avisa al panel', async () => {
    const sesion = sesionCercada();
    sembrarAlumno(servidor.db, '315565402', 'Valeria Gomez');

    const respuesta = await escanearDesde(sesion, '315565402', '189.203.44.7');
    assert.equal(respuesta.status, 403);

    const cuerpo = await respuesta.json();
    assert.equal(cuerpo.fueraDeRed, true);

    const aviso = servidor.emitidos.find((e) => e.evento === 'fuera_de_red');
    assert.ok(aviso, 'el panel debe enterarse del rechazo');
    assert.equal(aviso.sala, `session:${sesion.id}`);
    assert.equal(aviso.payload.matricula, '315565402');
  });

  test('el rechazo no deja asistencia en la base', async () => {
    const sesion = sesionCercada();
    await escanearDesde(sesion, '315565402', '189.203.44.7');

    const cuenta = servidor.db
      .prepare('SELECT COUNT(*) c FROM attendances WHERE session_id = ?')
      .get(sesion.id).c;
    assert.equal(cuenta, 0);
  });

  test('el rechazo no consume la regla de un dispositivo por matricula', async () => {
    const sesion = sesionCercada();
    sembrarAlumno(servidor.db, '315565403', 'Mateo Rodriguez');

    // Mismo telefono: primero rechazado por la cerca, luego ya en la red buena.
    await escanearDesde(sesion, '315565403', '189.203.44.7', 'telefono-de-mateo');
    const segunda = await escanearDesde(sesion, '315565403', '132.248.10.5', 'telefono-de-mateo');

    assert.equal(segunda.status, 201);
  });

  test('con la sesion sin cerca pasa cualquiera', async () => {
    const sesion = sembrarSesion(servidor.db); // ip_referencia queda en NULL
    sembrarAlumno(servidor.db, '315565404', 'Sofia Martinez');

    const respuesta = await escanearDesde(sesion, '315565404', '189.203.44.7');
    assert.equal(respuesta.status, 201);
  });

  test('guarda la IP de cada registro aceptado', async () => {
    const sesion = sesionCercada();
    sembrarAlumno(servidor.db, '315565405', 'Diego Ruiz');

    await escanearDesde(sesion, '315565405', '132.248.10.5');

    const fila = servidor.db
      .prepare('SELECT ip_publica FROM attendances WHERE matricula = ?')
      .get('315565405');
    assert.equal(fila.ip_publica, '132.248.10.5');
  });
});


/**
 * Sin tunel los alumnos entran por la LAN, con IPs privadas del salon. Una
 * referencia publica no coincide con ninguna, asi que cercar ahi rechaza al
 * grupo entero: justo lo que el diseno declaro inaceptable.
 */
describe('Sin tunel no hay cerca, aunque se sepa la IP publica', () => {
  let servidor;

  before(async () => {
    process.env.TEACHER_PIN = PIN;
    delete process.env.URL_PUBLICA;
    servidor = await crearServidorDePrueba({ ipPublica: '132.248.10.5' });
  });

  after(async () => {
    await servidor.cerrar();
    delete process.env.TEACHER_PIN;
  });

  test('la sesion queda sin cerca y el panel lo sabe', async () => {
    const respuesta = await servidor.pedir('/api/sessions', {
      method: 'POST',
      headers: { 'x-teacher-pin': PIN },
      body: JSON.stringify({ subject: 'Calculo', group_id: 'Grupo 1' })
    });

    const cuerpo = await respuesta.json();
    assert.equal(cuerpo.cercaActiva, false);

    const fila = servidor.db.prepare('SELECT ip_referencia FROM sessions WHERE id = ?').get(cuerpo.id);
    assert.equal(fila.ip_referencia, null);
  });

  test('y por lo tanto un alumno de la LAN pasa lista sin problema', async () => {
    const crear = await servidor.pedir('/api/sessions', {
      method: 'POST',
      headers: { 'x-teacher-pin': PIN },
      body: JSON.stringify({ subject: 'Algebra', group_id: 'Grupo 1' })
    });
    const sesion = await crear.json();
    const fila = servidor.db.prepare('SELECT secret_key, rotation_interval FROM sessions WHERE id = ?').get(sesion.id);

    sembrarAlumno(servidor.db, '315565409', 'Ana Lopez');
    const { token } = generateSessionToken(sesion.id, fila.secret_key, fila.rotation_interval);

    const respuesta = await servidor.pedir('/api/attendances/scan', {
      method: 'POST',
      headers: { 'cf-connecting-ip': '10.104.131.77' },
      body: JSON.stringify({ token, matricula: '315565409', device_fingerprint: 'telefono-de-ana' })
    });

    assert.equal(respuesta.status, 201);
  });
});

/**
 * La IP de referencia no cambia entre clases. Averiguarla en cada una deja al
 * profesor esperando frente al grupo cada vez que arranca.
 */
describe('La IP publica se averigua una sola vez', () => {
  let servidor;
  let llamadas;

  before(async () => {
    process.env.TEACHER_PIN = PIN;
    process.env.URL_PUBLICA = 'https://prueba-passqr.trycloudflare.com';
    llamadas = { total: 0 };
    servidor = await crearServidorDePrueba({
      descubrirIp: async () => {
        llamadas.total += 1;
        return '132.248.10.5';
      }
    });
  });

  after(async () => {
    await servidor.cerrar();
    delete process.env.TEACHER_PIN;
    delete process.env.URL_PUBLICA;
  });

  test('dos clases seguidas no la consultan dos veces', async () => {
    const crear = () => servidor.pedir('/api/sessions', {
      method: 'POST',
      headers: { 'x-teacher-pin': PIN },
      body: JSON.stringify({ subject: 'Calculo', group_id: 'Grupo 1' })
    });

    await crear();
    await crear();

    assert.equal(llamadas.total, 1);
  });
});

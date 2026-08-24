import test, { describe, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { Server } from 'socket.io';
import { io as clienteSocket } from 'socket.io-client';
import { crearServidorDePrueba, sembrarSesion } from './helpers/servidorDePrueba.js';
import { registrarSockets } from '../src/sockets.js';

const CONTRASENA = 'calculo-2026';

/**
 * El QR vive en la sala de WebSocket. Cuando la credencial dejo de venir de
 * TEACHER_PIN, la API se actualizo pero el guardia del socket se quedo
 * comprobando el entorno: el profesor entraba al panel y el QR se quedaba en
 * "Cargando QR..." para siempre, porque el token nunca llegaba.
 */
describe('El profesor sigue el QR con la credencial que el creo', () => {
  let servidor;
  let io;
  let httpServer;
  let url;

  before(async () => {
    delete process.env.TEACHER_PIN;
    servidor = await crearServidorDePrueba();

    httpServer = http.createServer();
    io = new Server(httpServer, { cors: { origin: '*' } });
    registrarSockets(io, servidor.db);
    httpServer.listen(0);
    await new Promise((r) => httpServer.once('listening', r));
    url = `http://127.0.0.1:${httpServer.address().port}`;
  });

  after(async () => {
    io.close();
    await new Promise((r) => httpServer.close(r));
    await servidor.cerrar();
  });

  beforeEach(() => {
    servidor.db.exec('DELETE FROM attendances; DELETE FROM sessions;');
    servidor.credencial.borrar();
    servidor.credencial.configurar({ tipo: 'contrasena', valor: CONTRASENA });
  });

  function intentarUnirse(sessionId, clave) {
    return new Promise((resolve) => {
      const socket = clienteSocket(url, { transports: ['websocket'], forceNew: true });
      let recibido = null;
      let rechazo = null;

      socket.on('token_refresh', (d) => { recibido = d; });
      socket.on('join_denied', (d) => { rechazo = d; });
      socket.on('connect', () => socket.emit('join_session', sessionId, clave));

      setTimeout(() => {
        socket.close();
        resolve({ recibido, rechazo });
      }, 400);
    });
  }

  test('entrega el token del QR a quien trae la contrasena correcta', async () => {
    const sesion = sembrarSesion(servidor.db);

    const { recibido, rechazo } = await intentarUnirse(sesion.id, CONTRASENA);

    assert.equal(rechazo, null, 'no debe rechazar la credencial buena');
    assert.ok(recibido, 'el profesor debe recibir el token vigente');
    assert.ok(recibido.token.startsWith(sesion.id));
  });

  test('tambien acepta un PIN de 6 digitos si es lo que eligio', async () => {
    servidor.credencial.borrar();
    servidor.credencial.configurar({ tipo: 'pin', valor: '135790' });
    const sesion = sembrarSesion(servidor.db);

    const { recibido } = await intentarUnirse(sesion.id, '135790');

    assert.ok(recibido, 'el PIN elegido debe abrir la sala igual que la contrasena');
  });

  test('sigue rechazando al alumno que se inventa la clave', async () => {
    const sesion = sembrarSesion(servidor.db);

    const { recibido, rechazo } = await intentarUnirse(sesion.id, 'lo-que-sea-1234');

    assert.equal(recibido, null, 'un intruso no debe recibir tokens');
    assert.ok(rechazo);
  });

  test('sigue rechazando a quien no manda nada', async () => {
    const sesion = sembrarSesion(servidor.db);

    const { recibido } = await intentarUnirse(sesion.id, undefined);

    assert.equal(recibido, null);
  });
});

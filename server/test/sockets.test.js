import test, { describe, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { Server } from 'socket.io';
import { io as clienteSocket } from 'socket.io-client';
import { crearServidorDePrueba, sembrarSesion } from './helpers/servidorDePrueba.js';
import { registrarSockets } from '../src/sockets.js';

const PIN = '482913';

/**
 * El QR rota cada 8 segundos, pero los tokens viajan por WebSocket.
 * Si cualquiera puede unirse a la sala de una sesion, recibe los tokens
 * vigentes desde su casa y el anti-fraude vuelve a ser decorativo.
 */
describe('La sala de una sesion es solo para el profesor', () => {
  let servidor;
  let io;
  let httpServer;
  let url;

  before(async () => {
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
    delete process.env.TEACHER_PIN;
  });

  beforeEach(() => {
    servidor.db.exec('DELETE FROM attendances; DELETE FROM sessions;');
    process.env.TEACHER_PIN = PIN;
  });

  /** Se une a la sala y espera a ver si llega un token. */
  function intentarUnirse(sessionId, pin) {
    return new Promise((resolve) => {
      const socket = clienteSocket(url, { transports: ['websocket'], forceNew: true });
      let recibido = null;
      let rechazo = null;

      socket.on('token_refresh', (d) => { recibido = d; });
      socket.on('join_denied', (d) => { rechazo = d; });
      socket.on('connect', () => socket.emit('join_session', sessionId, pin));

      setTimeout(() => {
        socket.close();
        resolve({ recibido, rechazo });
      }, 350);
    });
  }

  test('entrega el token al profesor con el PIN correcto', async () => {
    const sesion = sembrarSesion(servidor.db);

    const { recibido } = await intentarUnirse(sesion.id, PIN);

    assert.ok(recibido, 'el profesor debe recibir el token vigente');
    assert.ok(recibido.token.startsWith(sesion.id));
  });

  test('no entrega nada a quien se une sin PIN', async () => {
    const sesion = sembrarSesion(servidor.db);

    const { recibido, rechazo } = await intentarUnirse(sesion.id, undefined);

    assert.equal(recibido, null, 'un alumno no debe recibir tokens por socket');
    assert.ok(rechazo, 'debe avisarle que fue rechazado');
  });

  test('no entrega nada con el PIN equivocado', async () => {
    const sesion = sembrarSesion(servidor.db);

    const { recibido } = await intentarUnirse(sesion.id, '000000');

    assert.equal(recibido, null);
  });

  test('el rechazado tampoco recibe los tokens que se emiten despues', async () => {
    const sesion = sembrarSesion(servidor.db);
    const espia = clienteSocket(url, { transports: ['websocket'], forceNew: true });
    const recibidos = [];

    espia.on('token_refresh', (d) => recibidos.push(d));
    await new Promise((r) => espia.on('connect', r));
    espia.emit('join_session', sesion.id, 'pin-inventado');
    await new Promise((r) => setTimeout(r, 200));

    // El emisor periodico del servidor manda tokens a la sala de la sesion.
    io.to(`session:${sesion.id}`).emit('token_refresh', { token: `${sesion.id}.1.abc` });
    await new Promise((r) => setTimeout(r, 200));

    espia.close();
    assert.equal(recibidos.length, 0, 'el intruso no debe estar en la sala');
  });
});

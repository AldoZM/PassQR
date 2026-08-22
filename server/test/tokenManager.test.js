import test, { describe, mock } from 'node:test';
import assert from 'node:assert/strict';
import { generateSessionToken, validateSessionToken } from '../src/tokenManager.js';

const SESSION = 'SES-ABC12345';
const SECRET = 'a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6';
const INTERVAL = 8;

// Instante fijo para que las ventanas de tiempo sean deterministas.
const EPOCH = 1_700_000_000_000;

function conRelojEn(ms, fn) {
  mock.timers.enable({ apis: ['Date'], now: ms });
  try {
    return fn();
  } finally {
    mock.timers.reset();
  }
}

describe('generateSessionToken', () => {
  test('arma el token como sessionId.ventana.firma', () => {
    const { token } = conRelojEn(EPOCH, () =>
      generateSessionToken(SESSION, SECRET, INTERVAL)
    );

    const partes = token.split('.');
    assert.equal(partes.length, 3);
    assert.equal(partes[0], SESSION);
    assert.equal(partes[1], String(Math.floor(EPOCH / (INTERVAL * 1000))));
    assert.match(partes[2], /^[0-9a-f]{16}$/);
  });

  test('devuelve el mismo token dentro de la misma ventana', () => {
    const primero = conRelojEn(EPOCH, () => generateSessionToken(SESSION, SECRET, INTERVAL));
    const segundo = conRelojEn(EPOCH + 1000, () => generateSessionToken(SESSION, SECRET, INTERVAL));

    assert.equal(primero.token, segundo.token);
  });

  test('cambia de token al cruzar a la siguiente ventana', () => {
    const primero = conRelojEn(EPOCH, () => generateSessionToken(SESSION, SECRET, INTERVAL));
    const segundo = conRelojEn(EPOCH + INTERVAL * 1000, () =>
      generateSessionToken(SESSION, SECRET, INTERVAL)
    );

    assert.notEqual(primero.token, segundo.token);
  });

  test('informa los segundos que le quedan de vida al token', () => {
    // EPOCH cae justo al inicio de una ventana, asi que quedan los 8 segundos.
    const alInicio = conRelojEn(EPOCH, () => generateSessionToken(SESSION, SECRET, INTERVAL));
    assert.equal(alInicio.remainingSeconds, INTERVAL);

    const casiExpirado = conRelojEn(EPOCH + 7500, () =>
      generateSessionToken(SESSION, SECRET, INTERVAL)
    );
    assert.equal(casiExpirado.remainingSeconds, 1);
  });
});

describe('validateSessionToken', () => {
  test('acepta el token de la ventana actual', () => {
    const valido = conRelojEn(EPOCH, () => {
      const { token } = generateSessionToken(SESSION, SECRET, INTERVAL);
      return validateSessionToken(token, SESSION, SECRET, INTERVAL);
    });

    assert.equal(valido, true);
  });

  test('acepta el token de la ventana anterior por tolerancia de red', () => {
    const { token } = conRelojEn(EPOCH, () => generateSessionToken(SESSION, SECRET, INTERVAL));

    const valido = conRelojEn(EPOCH + INTERVAL * 1000, () =>
      validateSessionToken(token, SESSION, SECRET, INTERVAL)
    );

    assert.equal(valido, true);
  });

  test('rechaza el token de dos ventanas atras', () => {
    const { token } = conRelojEn(EPOCH, () => generateSessionToken(SESSION, SECRET, INTERVAL));

    const valido = conRelojEn(EPOCH + 2 * INTERVAL * 1000, () =>
      validateSessionToken(token, SESSION, SECRET, INTERVAL)
    );

    assert.equal(valido, false);
  });

  test('rechaza un token con la firma alterada', () => {
    const valido = conRelojEn(EPOCH, () => {
      const { token } = generateSessionToken(SESSION, SECRET, INTERVAL);
      const [id, ventana, firma] = token.split('.');
      const firmaAlterada = firma.replace(/^./, (c) => (c === 'a' ? 'b' : 'a'));
      return validateSessionToken(`${id}.${ventana}.${firmaAlterada}`, SESSION, SECRET, INTERVAL);
    });

    assert.equal(valido, false);
  });

  test('rechaza un token de otra sesion aunque comparta el secreto', () => {
    const valido = conRelojEn(EPOCH, () => {
      const { token } = generateSessionToken('SES-OTRA0000', SECRET, INTERVAL);
      return validateSessionToken(token, SESSION, SECRET, INTERVAL);
    });

    assert.equal(valido, false);
  });

  test('rechaza un token firmado con otro secreto', () => {
    const valido = conRelojEn(EPOCH, () => {
      const { token } = generateSessionToken(SESSION, 'secreto-del-atacante', INTERVAL);
      return validateSessionToken(token, SESSION, SECRET, INTERVAL);
    });

    assert.equal(valido, false);
  });

  test('rechaza entradas malformadas sin reventar', () => {
    for (const basura of [null, undefined, '', 'sin-puntos', 'a.b', 'a.b.c.d', 42, {}]) {
      assert.equal(validateSessionToken(basura, SESSION, SECRET, INTERVAL), false, `entrada: ${JSON.stringify(basura)}`);
    }
  });

  test('rechaza un token cuya ventana no es un numero', () => {
    const valido = conRelojEn(EPOCH, () =>
      validateSessionToken(`${SESSION}.ventana.0123456789abcdef`, SESSION, SECRET, INTERVAL)
    );

    assert.equal(valido, false);
  });
});

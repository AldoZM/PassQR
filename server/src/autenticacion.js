import { pinEsValido } from './pinProfesor.js';
import { credencial as credencialPorDefecto } from './credencial.js';

/**
 * Quien es el profesor se decide aqui, en un solo lugar.
 *
 * Existe por un fallo concreto: la API y el WebSocket comprobaban la
 * credencial cada uno por su cuenta. Al pasar del PIN autogenerado a la
 * credencial que elige el profesor se actualizo la API y el socket se quedo
 * mirando TEACHER_PIN, asi que el panel abria pero el QR no cargaba nunca: el
 * token viaja por la sala del socket, y nadie podia entrar en ella.
 *
 * TEACHER_PIN del entorno manda sobre el archivo: es la valvula de escape
 * para desplegar donde no haya disco donde guardarlo.
 */
export function crearVerificador({ credencial = credencialPorDefecto } = {}) {
  return {
    hayCredencial: () => Boolean(process.env.TEACHER_PIN) || credencial.estaConfigurada(),

    esValida(recibido) {
      if (recibido === undefined || recibido === null || recibido === '') return false;
      if (process.env.TEACHER_PIN) return pinEsValido(recibido);
      return credencial.verificar(recibido);
    },

    tipo: () => (process.env.TEACHER_PIN ? 'pin' : credencial.tipo())
  };
}

export const verificador = crearVerificador();

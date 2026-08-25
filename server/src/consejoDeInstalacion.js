/**
 * Que hacer cuando la instalacion de dependencias se cae.
 *
 * La causa casi siempre es la misma: better-sqlite3 es un modulo nativo y no
 * hay binario listo para la version de Node instalada, asi que npm intenta
 * compilarlo. El error que sale es un muro de node-gyp y del compilador de
 * C++, ilegible para quien solo queria pasar lista. Esto lo traduce.
 */

const HERRAMIENTAS = {
  darwin: 'Instala las herramientas de compilacion de Apple:\n     xcode-select --install',
  win32:
    'Instala Visual Studio Build Tools con el paquete\n     "Desarrollo para el escritorio con C++":\n     https://visualstudio.microsoft.com/visual-cpp-build-tools/',
  linux: 'Instala las herramientas de compilacion:\n     sudo apt install build-essential python3'
};

export function consejoDeInstalacion(plataforma = process.platform) {
  const herramientas =
    HERRAMIENTAS[plataforma] ??
    'Instala las herramientas de compilacion de C++ de tu sistema\n     (compilador, make y python3).';

  return [
    'La instalacion fallo. Casi siempre es better-sqlite3, que es un modulo',
    'nativo y necesita un binario para tu version de Node.',
    '',
    'Dos caminos, el primero es el rapido:',
    '',
    `  1. Usa una version de Node con binario ya compilado (LTS par: 20, 22, 24).`,
    '     Comprueba la tuya con:  node -v',
    '',
    `  2. ${herramientas}`,
    ''
  ].join('\n');
}

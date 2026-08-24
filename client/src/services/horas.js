/**
 * SQLite escribe sus timestamps en UTC y sin marca de zona
 * ("2026-08-24 03:25:34"). new Date() de esa cadena la interpreta como hora
 * local, y el panel mostraba el registro con las horas corridas. El servidor
 * hace la misma normalizacion en src/horas.js.
 */
export function horaDeRegistro(timestamp, opciones = { hour: '2-digit', minute: '2-digit' }) {
  if (!timestamp) return '-';

  const texto = String(timestamp).trim();
  const normalizado = /[Zz]|[+-]\d{2}:?\d{2}$/.test(texto) ? texto : texto.replace(' ', 'T') + 'Z';

  const fecha = new Date(normalizado);
  if (Number.isNaN(fecha.getTime())) return '-';

  return fecha.toLocaleTimeString('es-MX', { ...opciones, hourCycle: 'h23' });
}

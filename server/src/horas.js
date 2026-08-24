/**
 * SQLite escribe CURRENT_TIMESTAMP en UTC y sin marca de zona:
 * "2026-08-24 03:25:34". Pasarle esa cadena a new Date() la interpreta como
 * hora local, y el Excel acababa mostrando una hora corrida respecto al CSV.
 * Aqui se marca explicitamente como UTC y se traduce a la zona del profesor.
 */
export function horaDeRegistro(timestamp, zona = Intl.DateTimeFormat().resolvedOptions().timeZone) {
  if (!timestamp) return '-';

  const texto = String(timestamp).trim();
  const normalizado = /[Zz]|[+-]\d{2}:?\d{2}$/.test(texto)
    ? texto
    : texto.replace(' ', 'T') + 'Z';

  const fecha = new Date(normalizado);
  if (Number.isNaN(fecha.getTime())) return '-';

  return new Intl.DateTimeFormat('es-MX', {
    timeZone: zona,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23'
  }).format(fecha);
}

/**
 * Acumulado de asistencia de un grupo a lo largo del semestre.
 *
 * El Excel de una sesion responde "quien vino hoy". Esto responde la pregunta
 * que el profesor tiene al final del periodo: "quien se esta quedando sin
 * derecho a examen".
 */
export function construirReporte(db, { grupo, desde, hasta }) {
  const filtros = ['group_id = ?'];
  const parametros = [grupo];

  if (desde) {
    filtros.push('date >= ?');
    parametros.push(desde);
  }
  if (hasta) {
    filtros.push('date <= ?');
    parametros.push(hasta);
  }

  const sesiones = db
    .prepare(`SELECT id, date FROM sessions WHERE ${filtros.join(' AND ')} ORDER BY date ASC`)
    .all(...parametros);

  const totalSesiones = sesiones.length;
  const idsSesiones = sesiones.map((s) => s.id);

  const alumnos = db
    .prepare('SELECT matricula, name FROM students WHERE group_id = ? ORDER BY name ASC')
    .all(grupo);

  const marcadores = idsSesiones.map(() => '?').join(',');
  const registros = idsSesiones.length
    ? db.prepare(`SELECT matricula, status FROM attendances WHERE session_id IN (${marcadores})`).all(...idsSesiones)
    : [];

  const acumulado = new Map();
  for (const registro of registros) {
    if (!acumulado.has(registro.matricula)) {
      acumulado.set(registro.matricula, { asistencias: 0, retardos: 0 });
    }
    const cuenta = acumulado.get(registro.matricula);
    // El retardo cuenta como presencia para el porcentaje, pero se reporta aparte.
    if (registro.status === 'late') cuenta.retardos += 1;
    else cuenta.asistencias += 1;
  }

  const filas = alumnos.map((alumno) => {
    const cuenta = acumulado.get(alumno.matricula) || { asistencias: 0, retardos: 0 };
    const presencias = cuenta.asistencias + cuenta.retardos;

    return {
      matricula: alumno.matricula,
      nombre: alumno.name,
      asistencias: cuenta.asistencias,
      retardos: cuenta.retardos,
      faltas: Math.max(0, totalSesiones - presencias),
      porcentaje: totalSesiones ? Math.round((presencias / totalSesiones) * 1000) / 10 : null
    };
  });

  // Primero quien mas falta: es a quien el profesor necesita ver.
  filas.sort((a, b) => {
    if (a.porcentaje === b.porcentaje) return a.nombre.localeCompare(b.nombre, 'es');
    if (a.porcentaje === null) return 1;
    if (b.porcentaje === null) return -1;
    return a.porcentaje - b.porcentaje;
  });

  return {
    grupo,
    totalSesiones,
    desde: desde || sesiones[0]?.date || null,
    hasta: hasta || sesiones[sesiones.length - 1]?.date || null,
    alumnos: filas
  };
}

import ExcelJS from 'exceljs';

// La paleta del panel, para que el Excel se vea de la misma familia.
const TINTA = 'FF1E1B4B';
const ENCABEZADO_FONDO = 'FF4F46E5';
const ENCABEZADO_TEXTO = 'FFFFFFFF';

const COLOR_ESTADO = {
  PRESENTE: 'FF047857',
  'PRESENTE (MANUAL)': 'FF1D4ED8',
  MANUAL: 'FF1D4ED8',
  RETARDO: 'FFB45309',
  FALTA: 'FFB91C1C',
  BAJA: 'FF7C3AED'
};

/** Titulo fusionado arriba de la tabla: dice de que clase es el archivo. */
function ponerTitulo(hoja, texto, columnas) {
  hoja.mergeCells(1, 1, 1, columnas);
  const celda = hoja.getCell('A1');
  celda.value = texto;
  celda.font = { bold: true, size: 14, color: { argb: TINTA } };
  celda.alignment = { vertical: 'middle' };
  hoja.getRow(1).height = 24;
}

function ponerEncabezados(hoja, columnas) {
  const fila = hoja.getRow(2);
  fila.values = columnas.map((c) => c.titulo);
  fila.height = 20;

  fila.eachCell((celda) => {
    celda.font = { bold: true, color: { argb: ENCABEZADO_TEXTO } };
    celda.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: ENCABEZADO_FONDO } };
    celda.alignment = { vertical: 'middle', horizontal: 'center' };
  });

  hoja.columns = columnas.map((c) => ({ width: c.ancho }));
  hoja.views = [{ state: 'frozen', ySplit: 2 }];
  hoja.autoFilter = { from: { row: 2, column: 1 }, to: { row: 2, column: columnas.length } };
}

/** Bordes suaves: separan los renglones sin convertir la hoja en una reja. */
function rayar(fila, columnas) {
  for (let i = 1; i <= columnas; i++) {
    fila.getCell(i).border = { bottom: { style: 'hair', color: { argb: 'FFCBD5E1' } } };
  }
}

/**
 * Excel de una clase: quien vino hoy.
 *
 * El estado va en color porque es lo unico que el profesor ojea de verdad, y
 * al pie va el conteo, que es lo que acaba apuntando en su lista.
 */
export async function excelDeSesion({ sesion, filas }) {
  const libro = new ExcelJS.Workbook();
  libro.creator = 'PassQR';
  libro.created = new Date();

  const hoja = libro.addWorksheet('Asistencia');
  const columnas = [
    { titulo: 'No.', ancho: 6 },
    { titulo: 'Matrícula', ancho: 16 },
    { titulo: 'Nombre del Alumno', ancho: 34 },
    { titulo: 'Grupo', ancho: 12 },
    { titulo: 'Estado', ancho: 20 },
    { titulo: 'Hora de Registro', ancho: 18 },
    { titulo: 'Fecha', ancho: 14 }
  ];

  ponerTitulo(hoja, `${sesion.subject} · ${sesion.group_id} · ${sesion.date}`, columnas.length);
  ponerEncabezados(hoja, columnas);

  for (const dato of filas) {
    const fila = hoja.addRow([
      dato.numero,
      String(dato.matricula),
      dato.nombre,
      dato.grupo,
      dato.estado,
      dato.hora,
      dato.fecha
    ]);

    fila.getCell(1).alignment = { horizontal: 'center' };
    fila.getCell(5).font = { bold: true, color: { argb: COLOR_ESTADO[dato.estado] || TINTA } };
    fila.getCell(5).alignment = { horizontal: 'center' };
    fila.getCell(6).alignment = { horizontal: 'center' };
    rayar(fila, columnas.length);
  }

  // Todo el conteo en una celda: es una linea que se lee de corrido, no una
  // tabla que haya que ir cruzando con la de arriba.
  const cuenta = (estado) => filas.filter((f) => f.estado.startsWith(estado)).length;
  hoja.addRow([]);
  const resumen = hoja.addRow([
    `Presentes: ${cuenta('PRESENTE')}    Retardos: ${cuenta('RETARDO')}    ` +
    `Faltas: ${cuenta('FALTA')}    Total: ${filas.length}`
  ]);
  hoja.mergeCells(resumen.number, 1, resumen.number, columnas.length);
  resumen.getCell(1).font = { bold: true, color: { argb: TINTA } };
  resumen.getCell(1).alignment = { horizontal: 'right' };
  resumen.height = 20;

  return Buffer.from(await libro.xlsx.writeBuffer());
}

/**
 * Excel del acumulado: quien se esta quedando sin derecho a examen.
 *
 * Va ordenado de peor a mejor y el porcentaje bajo se pinta en rojo, porque
 * esa columna es la razon entera por la que existe el reporte.
 */
export async function excelDeReporte({ reporte, umbralRiesgo = 80 }) {
  const libro = new ExcelJS.Workbook();
  libro.creator = 'PassQR';
  libro.created = new Date();

  const hoja = libro.addWorksheet('Acumulado');
  const columnas = [
    { titulo: 'Matrícula', ancho: 16 },
    { titulo: 'Nombre del Alumno', ancho: 34 },
    { titulo: 'Asistencias', ancho: 14 },
    { titulo: 'Retardos', ancho: 12 },
    { titulo: 'Faltas', ancho: 12 },
    { titulo: '% Asistencia', ancho: 15 }
  ];

  const periodo = [reporte.desde, reporte.hasta].filter(Boolean).join(' a ') || 'todo el periodo';
  ponerTitulo(
    hoja,
    `Acumulado · ${reporte.grupo} · ${periodo} · ${reporte.totalSesiones} clases`,
    columnas.length
  );
  ponerEncabezados(hoja, columnas);

  for (const alumno of reporte.alumnos) {
    const fila = hoja.addRow([
      String(alumno.matricula),
      alumno.nombre,
      alumno.asistencias,
      alumno.retardos,
      alumno.faltas,
      alumno.porcentaje
    ]);

    const porcentaje = fila.getCell(6);
    porcentaje.numFmt = '0.0"%"';
    porcentaje.alignment = { horizontal: 'center' };
    porcentaje.font = {
      bold: true,
      color: { argb: alumno.porcentaje !== null && alumno.porcentaje < umbralRiesgo ? COLOR_ESTADO.FALTA : COLOR_ESTADO.PRESENTE }
    };

    for (const columna of [3, 4, 5]) fila.getCell(columna).alignment = { horizontal: 'center' };
    rayar(fila, columnas.length);
  }

  return Buffer.from(await libro.xlsx.writeBuffer());
}

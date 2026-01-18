export interface Cliente {
  nombre: string;
  apellido: string;
  dni: number;
  estado: string;
  fechaIngreso: Date;
  esPep: boolean;
  esSujetoObligado: boolean | null;
}

export const parseLine = (line: string): Cliente | null => {
  const fields = line.split('|');
  if (fields.length !== 7) return null; // Ignora líneas corruptas rápidamente

  const [nombre, apellido, dniStr, estado, fechaStr, esPepStr, esSujetoStr] = fields;

  // Validar DNI
  const dni = parseInt(dniStr);
  if (isNaN(dni) || dni <= 0) return null;

  // Validar fecha (formato MM/DD/YYYY)
  let fecha: Date;
  if (fechaStr.includes('/')) {
    const [month, day, year] = fechaStr.split('/').map(Number);
    if (isNaN(month) || isNaN(day) || isNaN(year) || month < 1 || month > 12 || day < 1 || day > 31) {
      return null;
    }
    fecha = new Date(year, month - 1, day);
    if (fecha.getFullYear() !== year || fecha.getMonth() !== month - 1 || fecha.getDate() !== day) {
      return null;
    }
  } else {
    fecha = new Date(fechaStr);
  }
  if (isNaN(fecha.getTime()) || fecha.getFullYear() < 1900 || fecha.getFullYear() > 2100) return null;

  // Validar longitudes
  const nombreCompleto = `${nombre} ${apellido}`.trim();
  if (nombreCompleto.length > 100 || nombreCompleto.length === 0) return null;
  if (estado.length > 10 || estado.length === 0) return null;

  return {
    nombre,
    apellido,
    dni,
    estado,
    fechaIngreso: fecha,
    esPep: esPepStr.toLowerCase() === 'true',
    esSujetoObligado: esSujetoStr.toLowerCase() === 'true' ? true : 
                      esSujetoStr.toLowerCase() === 'false' ? false : null
  };
};
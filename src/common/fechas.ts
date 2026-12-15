import { BadRequestException } from '@nestjs/common';

export function parseFechaCalendario(valor: string, campo: string): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(valor)) {
    throw new BadRequestException(`${campo} debe tener formato YYYY-MM-DD`);
  }

  const fecha = new Date(`${valor}T00:00:00.000Z`);

  if (
    Number.isNaN(fecha.getTime()) ||
    fecha.toISOString().slice(0, 10) !== valor
  ) {
    throw new BadRequestException(`${campo} no es una fecha válida`);
  }

  return fecha;
}

export function formatearFecha(fecha: Date): string {
  return fecha.toISOString().slice(0, 10);
}

export function fechaHoyBolivia(): Date {
  const partes = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/La_Paz',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const obtener = (tipo: string) =>
    partes.find((parte) => parte.type === tipo)?.value ?? '';
  const fecha = `${obtener('year')}-${obtener('month')}-${obtener('day')}`;

  return new Date(`${fecha}T00:00:00.000Z`);
}

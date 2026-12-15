import { BadRequestException } from '@nestjs/common';
import ExcelJS from 'exceljs';
import {
  MAX_BYTES_IMPORTACION,
  MAX_FILAS_IMPORTACION,
  parsearArchivoImportacion,
} from './importaciones.parser';
import type { ArchivoSubido } from './importaciones.types';

function crearArchivo(
  nombre: string,
  contenido: string | Buffer,
): ArchivoSubido {
  const buffer = Buffer.isBuffer(contenido)
    ? contenido
    : Buffer.from(contenido, 'utf8');

  return {
    fieldname: 'archivo',
    originalname: nombre,
    encoding: '7bit',
    mimetype: 'application/octet-stream',
    size: buffer.length,
    buffer,
  };
}

describe('parsearArchivoImportacion', () => {
  it('lee CSV con BOM, delimitador semicolon y encabezados normalizados', async () => {
    const archivo = crearArchivo(
      'funcionarios.csv',
      '\uFEFFUsuario;Correo Electr\u00f3nico;Nombres\nana;ANA@EXAMPLE.COM;Ana\n',
    );

    const resultado = await parsearArchivoImportacion(archivo);

    expect(resultado.encabezados).toEqual([
      'usuario',
      'correo_electronico',
      'nombres',
    ]);
    expect(resultado.filas).toEqual([
      {
        numero: 2,
        valores: {
          usuario: 'ana',
          correo_electronico: 'ANA@EXAMPLE.COM',
          nombres: 'Ana',
        },
      },
    ]);
  });

  it('detecta tabulaciones como delimitador', async () => {
    const archivo = crearArchivo(
      'datos.csv',
      'codigo\tnombre\nDEP-1\tFinanzas\n',
    );

    const resultado = await parsearArchivoImportacion(archivo);

    expect(resultado.encabezados).toEqual(['codigo', 'nombre']);
    expect(resultado.filas[0].valores).toEqual({
      codigo: 'DEP-1',
      nombre: 'Finanzas',
    });
  });

  it('convierte celdas Date de XLSX a fecha y hora legibles', async () => {
    const workbook = new ExcelJS.Workbook();
    const hoja = workbook.addWorksheet('Datos');

    hoja.addRow(['fecha_ingreso', 'hora_entrada', 'nombre']);
    hoja.addRow([
      new Date('2024-03-15T00:00:00.000Z'),
      new Date('1970-01-01T08:30:00.000Z'),
      'Ana',
    ]);

    const archivo = crearArchivo(
      'funcionarios.xlsx',
      Buffer.from(await workbook.xlsx.writeBuffer()),
    );

    const resultado = await parsearArchivoImportacion(archivo);

    expect(resultado.filas[0].valores.fecha_ingreso).toBe('2024-03-15');
    expect(resultado.filas[0].valores.hora_entrada).toBe('08:30');
  });

  it('rechaza extensiones distintas de csv o xlsx', async () => {
    await expect(
      parsearArchivoImportacion(
        crearArchivo('funcionarios.xls', 'codigo,nombre\nDEP-1,Finanzas'),
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rechaza encabezados repetidos despues de normalizarlos', async () => {
    await expect(
      parsearArchivoImportacion(
        crearArchivo('datos.csv', 'codigo,CODIGO\nDEP-1,DEP-2\n'),
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rechaza archivos sin filas de datos', async () => {
    await expect(
      parsearArchivoImportacion(
        crearArchivo('datos.csv', 'codigo,nombre\n'),
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rechaza archivos vacios', async () => {
    await expect(
      parsearArchivoImportacion(crearArchivo('datos.csv', '')),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rechaza archivos que superan el limite de bytes', async () => {
    const archivo = crearArchivo(
      'datos.csv',
      Buffer.alloc(MAX_BYTES_IMPORTACION + 1, 'a'),
    );

    await expect(
      parsearArchivoImportacion(archivo),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rechaza archivos que superan el limite de filas', async () => {
    const filas = Array.from(
      { length: MAX_FILAS_IMPORTACION + 1 },
      (_, indice) => `DEP-${indice},Departamento ${indice}`,
    );
    const archivo = crearArchivo(
      'datos.csv',
      ['codigo,nombre', ...filas].join('\n'),
    );

    await expect(
      parsearArchivoImportacion(archivo),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});

import { BadRequestException } from '@nestjs/common';
import ExcelJS from 'exceljs';
import { Readable } from 'node:stream';
import type {
  ArchivoSubido,
  FilaCruda,
  ResultadoParseo,
} from './importaciones.types';

export const MAX_BYTES_IMPORTACION = 5 * 1024 * 1024;
export const MAX_FILAS_IMPORTACION = 2000;

const EXTENSIONES_PERMITIDAS = new Set(['.csv', '.xlsx']);

function normalizarEncabezado(valor: string): string {
  return valor
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function valorCelda(celda: ExcelJS.Cell): string {
  const valor = celda.value;

  if (valor === null || valor === undefined) {
    return '';
  }

  if (valor instanceof Date) {
    const iso = valor.toISOString();

    if (
      valor.getUTCHours() !== 0 ||
      valor.getUTCMinutes() !== 0 ||
      valor.getUTCSeconds() !== 0
    ) {
      return iso.slice(11, 16);
    }

    return iso.slice(0, 10);
  }

  if (typeof valor === 'object') {
    if ('text' in valor && valor.text !== undefined) {
      return String(valor.text).trim();
    }

    if ('result' in valor && valor.result !== undefined) {
      return String(valor.result).trim();
    }

    if ('richText' in valor && Array.isArray(valor.richText)) {
      return valor.richText.map((parte) => parte.text).join('').trim();
    }

    if ('hyperlink' in valor && valor.hyperlink !== undefined) {
      return String(valor.text ?? valor.hyperlink).trim();
    }

    return String(valor).trim();
  }

  return String(valor).trim();
}

function detectarDelimitador(texto: string): string {
  const primeraLinea =
    texto
      .split(/\r?\n/)
      .find((linea) => linea.trim().length > 0) ?? '';

  const candidatos = [',', ';', '\t'];
  let delimitador = ',';
  let mayor = 0;

  for (const candidato of candidatos) {
    const cantidad = primeraLinea.split(candidato).length - 1;

    if (cantidad > mayor) {
      mayor = cantidad;
      delimitador = candidato;
    }
  }

  return delimitador;
}

async function cargarLibro(
  archivo: ArchivoSubido,
  extension: string,
): Promise<ExcelJS.Workbook> {
  const workbook = new ExcelJS.Workbook();

  try {
    if (extension === '.csv') {
      const texto = archivo.buffer.toString('utf8').replace(/^\uFEFF/, '');
      const delimitador = detectarDelimitador(texto);

      await workbook.csv.read(Readable.from([texto]), {
        parserOptions: {
          delimiter: delimitador,
        },
      });
    } else {
      await workbook.xlsx.load(archivo.buffer as unknown as ArrayBuffer);
    }
  } catch {
    throw new BadRequestException(
      'No se pudo leer el archivo. Verifica que sea un CSV o XLSX válido',
    );
  }

  return workbook;
}

export async function parsearArchivoImportacion(
  archivo: ArchivoSubido,
): Promise<ResultadoParseo> {
  if (!archivo || !Buffer.isBuffer(archivo.buffer) || archivo.size === 0) {
    throw new BadRequestException('Debes enviar un archivo CSV o XLSX');
  }

  if (archivo.size > MAX_BYTES_IMPORTACION) {
    throw new BadRequestException('El archivo supera el límite de 5 MB');
  }

  const coincidencia = archivo.originalname.toLowerCase().match(/(\.[^.]+)$/);
  const extension = coincidencia?.[1] ?? '';

  if (!EXTENSIONES_PERMITIDAS.has(extension)) {
    throw new BadRequestException('Solo se permiten archivos .csv o .xlsx');
  }

  const workbook = await cargarLibro(archivo, extension);
  const worksheet = workbook.worksheets[0];

  if (!worksheet) {
    throw new BadRequestException('El archivo no contiene hojas de datos');
  }

  let filaEncabezado: ExcelJS.Row | null = null;

  worksheet.eachRow({ includeEmpty: false }, (fila) => {
    if (filaEncabezado) {
      return;
    }

    const tieneValores = Array.from(
      { length: fila.cellCount },
      (_, indice) => valorCelda(fila.getCell(indice + 1)),
    ).some((valor) => valor.length > 0);

    if (tieneValores) {
      filaEncabezado = fila;
    }
  });

  if (!filaEncabezado) {
    throw new BadRequestException('El archivo está vacío');
  }

  const encabezados: string[] = [];
  const encabezadosNormalizados = new Set<string>();
  const columnas: Array<{ indice: number; encabezado: string }> = [];

  for (
    let indice = 1;
    indice <= (filaEncabezado as ExcelJS.Row).cellCount;
    indice += 1
  ) {
    const encabezado = normalizarEncabezado(
      valorCelda((filaEncabezado as ExcelJS.Row).getCell(indice)),
    );

    if (!encabezado) {
      continue;
    }

    if (encabezadosNormalizados.has(encabezado)) {
      throw new BadRequestException(
        `El archivo tiene la columna repetida "${encabezado}"`,
      );
    }

    encabezadosNormalizados.add(encabezado);
    encabezados.push(encabezado);
    columnas.push({ indice, encabezado });
  }

  if (encabezados.length === 0) {
    throw new BadRequestException(
      'El archivo no tiene encabezados de columna válidos',
    );
  }

  const filas: FilaCruda[] = [];

  worksheet.eachRow({ includeEmpty: false }, (fila) => {
    if (fila.number <= (filaEncabezado as ExcelJS.Row).number) {
      return;
    }

    const valores: Record<string, string> = {};

    for (const columna of columnas) {
      valores[columna.encabezado] = valorCelda(fila.getCell(columna.indice));
    }

    const tieneValores = Object.values(valores).some(
      (valor) => valor.length > 0,
    );

    if (!tieneValores) {
      return;
    }

    filas.push({
      numero: fila.number,
      valores,
    });
  });

  if (filas.length === 0) {
    throw new BadRequestException('El archivo no contiene filas de datos');
  }

  if (filas.length > MAX_FILAS_IMPORTACION) {
    throw new BadRequestException(
      `El archivo supera el límite de ${MAX_FILAS_IMPORTACION} filas`,
    );
  }

  return {
    encabezados,
    filas,
  };
}

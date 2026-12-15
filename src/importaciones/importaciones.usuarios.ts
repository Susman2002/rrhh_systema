import type { ResultadoParseo } from './importaciones.types';

export const ALIAS_COLUMNAS_USUARIOS: Record<string, string> = {
  nombre: 'nombres',
  sigla: 'departamento_codigo',
  correo: 'email',
  horario: 'horario_nombre',
  superior: 'superior_username',
};

export function aplicarAliasColumnasUsuarios(
  parseo: ResultadoParseo,
): ResultadoParseo {
  const presentes = new Set(parseo.encabezados);
  const renombres = new Map<string, string>();
  const destinos = new Set<string>();

  for (const encabezado of parseo.encabezados) {
    const destino = ALIAS_COLUMNAS_USUARIOS[encabezado];

    if (destino && !presentes.has(destino) && !destinos.has(destino)) {
      renombres.set(encabezado, destino);
      destinos.add(destino);
    }
  }

  if (renombres.size === 0) {
    return parseo;
  }

  return {
    encabezados: parseo.encabezados.map(
      (encabezado) => renombres.get(encabezado) ?? encabezado,
    ),
    filas: parseo.filas.map((fila) => {
      const valores: Record<string, string> = {};

      for (const [columna, valor] of Object.entries(fila.valores)) {
        valores[renombres.get(columna) ?? columna] = valor;
      }

      return {
        numero: fila.numero,
        valores,
      };
    }),
  };
}

export function normalizarFechaImportacion(valor: string): string {
  const texto = valor.trim();
  const iso = texto.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);

  if (iso) {
    return `${iso[1]}-${iso[2].padStart(2, '0')}-${iso[3].padStart(2, '0')}`;
  }

  const diaMesAnio = texto.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);

  if (diaMesAnio) {
    return `${diaMesAnio[3]}-${diaMesAnio[2].padStart(2, '0')}-${diaMesAnio[1].padStart(2, '0')}`;
  }

  return texto;
}

import {
  aplicarAliasColumnasUsuarios,
  normalizarFechaImportacion,
} from './importaciones.usuarios';
import type { ResultadoParseo } from './importaciones.types';

describe('importaciones.usuarios', () => {
  it('reconoce alias de columnas de usuarios y remapea sus valores', () => {
    const parseo: ResultadoParseo = {
      encabezados: [
        'username',
        'ci',
        'nombre',
        'apellidos',
        'cargo',
        'fecha_ingreso',
        'sigla',
        'correo',
        'roles',
      ],
      filas: [
        {
          numero: 2,
          valores: {
            username: 'ana',
            ci: '123',
            nombre: 'Ana Maria',
            apellidos: 'Perez',
            cargo: 'Tecnica',
            fecha_ingreso: '15/01/2024',
            sigla: 'DGE',
            correo: 'ana@example.com',
            roles: 'USER',
          },
        },
      ],
    };

    const resultado = aplicarAliasColumnasUsuarios(parseo);

    expect(resultado.encabezados).toEqual([
      'username',
      'ci',
      'nombres',
      'apellidos',
      'cargo',
      'fecha_ingreso',
      'departamento_codigo',
      'email',
      'roles',
    ]);
    expect(resultado.filas[0].valores).toEqual({
      username: 'ana',
      ci: '123',
      nombres: 'Ana Maria',
      apellidos: 'Perez',
      cargo: 'Tecnica',
      fecha_ingreso: '15/01/2024',
      departamento_codigo: 'DGE',
      email: 'ana@example.com',
      roles: 'USER',
    });
    expect(parseo.encabezados[2]).toBe('nombre');
  });

  it('reconoce los alias HORARIO y SUPERIOR', () => {
    const parseo: ResultadoParseo = {
      encabezados: ['username', 'horario', 'superior'],
      filas: [
        {
          numero: 2,
          valores: {
            username: 'rbedoya',
            horario: 'Normal',
            superior: 'dparedes ',
          },
        },
      ],
    };

    const resultado = aplicarAliasColumnasUsuarios(parseo);

    expect(resultado.encabezados).toEqual([
      'username',
      'horario_nombre',
      'superior_username',
    ]);
    expect(resultado.filas[0].valores).toEqual({
      username: 'rbedoya',
      horario_nombre: 'Normal',
      superior_username: 'dparedes ',
    });
  });

  it('prioriza la columna canonica cuando el archivo ya la incluye', () => {
    const parseo: ResultadoParseo = {
      encabezados: ['nombres', 'nombre', 'correo'],
      filas: [
        {
          numero: 2,
          valores: {
            nombres: 'Ana',
            nombre: 'Alias ignorado',
            correo: 'ana@example.com',
          },
        },
      ],
    };

    const resultado = aplicarAliasColumnasUsuarios(parseo);

    expect(resultado.encabezados).toEqual(['nombres', 'nombre', 'email']);
    expect(resultado.filas[0].valores).toEqual({
      nombres: 'Ana',
      nombre: 'Alias ignorado',
      email: 'ana@example.com',
    });
  });

  it('no modifica encabezados que no estan en la lista de alias', () => {
    const parseo: ResultadoParseo = {
      encabezados: ['codigo', 'descripcion'],
      filas: [
        {
          numero: 2,
          valores: {
            codigo: 'DGE',
            descripcion: 'Direccion General',
          },
        },
      ],
    };

    expect(aplicarAliasColumnasUsuarios(parseo)).toBe(parseo);
  });

  it('normaliza fechas YYYY-MM-DD, YYYY/MM/DD, DD/MM/YYYY y DD-MM-YYYY', () => {
    expect(normalizarFechaImportacion('2024-01-15')).toBe('2024-01-15');
    expect(normalizarFechaImportacion('2024/1/5')).toBe('2024-01-05');
    expect(normalizarFechaImportacion('15/01/2024')).toBe('2024-01-15');
    expect(normalizarFechaImportacion('5/1/2024')).toBe('2024-01-05');
    expect(normalizarFechaImportacion('15-01-2024')).toBe('2024-01-15');
  });

  it('deja sin cambios valores que no coinciden con un formato soportado', () => {
    expect(normalizarFechaImportacion('15/01/24')).toBe('15/01/24');
    expect(normalizarFechaImportacion('enero 2024')).toBe('enero 2024');
    expect(normalizarFechaImportacion('')).toBe('');
  });
});

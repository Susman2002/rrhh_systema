import {
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma.service';
import { HorariosService } from './horarios.service';

type HorarioMock = {
  id: string;
  nombre: string;
  hora_entrada: Date;
  hora_salida: Date;
  horas_jornada: Prisma.Decimal;
  tolerancia_minutos: number;
  dias_laborables: number[];
  activo: boolean;
  created_at: Date;
  updated_at: Date;
  created_by: string | null;
  usuario_horario: Array<{ id: string }>;
};

describe('HorariosService', () => {
  let service: HorariosService;

  const prisma = {
    horario: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    usuario: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
    },
    usuario_horario: {
      findMany: jest.fn(),
    },
    $transaction: jest.fn(),
  };

  const tx = {
    usuario: {
      findFirst: jest.fn(),
    },
    horario: {
      findUnique: jest.fn(),
    },
    usuario_horario: {
      findMany: jest.fn(),
      updateMany: jest.fn(),
      create: jest.fn(),
    },
    auditoria: {
      create: jest.fn(),
    },
  };

  const horario = (
    overrides: Partial<HorarioMock> = {},
  ): HorarioMock => ({
    id: 'horario-1',
    nombre: 'Administrativo',
    hora_entrada: new Date('1970-01-01T08:00:00.000Z'),
    hora_salida: new Date('1970-01-01T16:00:00.000Z'),
    horas_jornada: new Prisma.Decimal('8.00'),
    tolerancia_minutos: 5,
    dias_laborables: [1, 2, 3, 4, 5],
    activo: true,
    created_at: new Date('2026-01-01T00:00:00.000Z'),
    updated_at: new Date('2026-01-01T00:00:00.000Z'),
    created_by: 'admin-1',
    usuario_horario: [],
    ...overrides,
  });

  beforeEach(() => {
    jest.clearAllMocks();
    service = new HorariosService(prisma as unknown as PrismaService);

    prisma.$transaction.mockImplementation(
      async (callback: (client: typeof tx) => unknown) => callback(tx),
    );
    tx.usuario.findFirst.mockResolvedValue({ id: 'usuario-1' });
    tx.horario.findUnique.mockResolvedValue({
      id: 'horario-1',
      activo: true,
    });
    tx.usuario_horario.findMany.mockResolvedValue([]);
    tx.usuario_horario.updateMany.mockResolvedValue({ count: 1 });
    tx.auditoria.create.mockResolvedValue({ id: 'auditoria-1' });
    tx.usuario_horario.create.mockImplementation(
      async ({ data }: { data: Record<string, unknown> }) => ({
        id: 'asignacion-nueva',
        ...data,
        vigente_hasta: null,
        usuario: { id: data.usuario_id },
        horario: horario(),
        asignador: { id: data.asignado_por },
      }),
    );
  });

  it('lista horarios con horas formateadas y asignaciones vigentes', async () => {
    prisma.horario.findMany.mockResolvedValue([
      horario({ usuario_horario: [{ id: 'asignacion-1' }] }),
    ]);

    const resultado = await service.listar();

    expect(resultado).toEqual([
      expect.objectContaining({
        id: 'horario-1',
        hora_entrada: '08:00',
        hora_salida: '16:00',
        horas_jornada: 8,
        usuarios_asignados: 1,
      }),
    ]);
  });

  it('crea un horario normalizando nombre y días laborables', async () => {
    prisma.horario.findFirst.mockResolvedValue(null);
    prisma.horario.create.mockImplementation(
      async ({ data }: { data: Record<string, unknown> }) =>
        horario({
          nombre: data.nombre as string,
          dias_laborables: data.dias_laborables as number[],
          created_by: data.created_by as string,
        }),
    );

    const resultado = await service.crear(
      {
        nombre: '  Administrativo  ',
        hora_entrada: '08:00',
        hora_salida: '16:00',
        horas_jornada: 8,
        tolerancia_minutos: 5,
        dias_laborables: [5, 1, 3, 2, 4, 3],
      },
      'admin-1',
    );

    expect(prisma.horario.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          nombre: 'Administrativo',
          hora_entrada: new Date('1970-01-01T08:00:00.000Z'),
          hora_salida: new Date('1970-01-01T16:00:00.000Z'),
          dias_laborables: [1, 2, 3, 4, 5],
          created_by: 'admin-1',
        }),
      }),
    );
    expect(resultado).toEqual(
      expect.objectContaining({
        hora_entrada: '08:00',
        usuarios_asignados: 0,
      }),
    );
  });

  it('rechaza una hora de salida anterior o igual a la entrada', async () => {
    prisma.horario.findFirst.mockResolvedValue(null);

    await expect(
      service.crear(
        {
          nombre: 'Nocturno',
          hora_entrada: '20:00',
          hora_salida: '08:00',
          horas_jornada: 12,
          tolerancia_minutos: 5,
          dias_laborables: [1, 2, 3, 4, 5],
        },
        'admin-1',
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rechaza nombres de horario duplicados', async () => {
    prisma.horario.findFirst.mockResolvedValue({ id: 'existente' });

    await expect(
      service.crear(
        {
          nombre: 'Administrativo',
          hora_entrada: '08:00',
          hora_salida: '16:00',
          horas_jornada: 8,
          tolerancia_minutos: 5,
          dias_laborables: [1, 2, 3, 4, 5],
        },
        'admin-1',
      ),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('no permite desactivar un horario con funcionarios asignados', async () => {
    prisma.horario.findUnique.mockResolvedValue(
      horario({ usuario_horario: [{ id: 'asignacion-1' }] }),
    );

    await expect(service.desactivar('horario-1')).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('cierra la asignación anterior el día previo a la nueva vigencia', async () => {
    tx.usuario_horario.findMany.mockResolvedValue([
      {
        id: 'asignacion-anterior',
        horario_id: 'horario-anterior',
        vigente_desde: new Date('2026-01-01T00:00:00.000Z'),
      },
    ]);

    const resultado = await service.asignar(
      {
        usuario_id: 'usuario-1',
        horario_id: 'horario-1',
        vigente_desde: '2026-02-15',
      },
      'admin-1',
    );

    expect(tx.usuario_horario.updateMany).toHaveBeenCalledWith({
      where: {
        id: 'asignacion-anterior',
        vigente_hasta: null,
      },
      data: {
        vigente_hasta: new Date('2026-02-14T00:00:00.000Z'),
      },
    });
    expect(tx.usuario_horario.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          usuario_id: 'usuario-1',
          horario_id: 'horario-1',
          vigente_desde: new Date('2026-02-15T00:00:00.000Z'),
          asignado_por: 'admin-1',
        }),
      }),
    );
    expect(resultado).toEqual(
      expect.objectContaining({
        id: 'asignacion-nueva',
        usuario_id: 'usuario-1',
      }),
    );
    expect(tx.auditoria.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        usuario_id: 'admin-1',
        entidad: 'usuario',
        entidad_id: 'usuario-1',
        accion: 'ASIGNAR_HORARIO',
      }),
    });
  });

  it('rechaza asignar el mismo horario vigente', async () => {
    tx.usuario_horario.findMany.mockResolvedValue([
      {
        id: 'asignacion-anterior',
        horario_id: 'horario-1',
        vigente_desde: new Date('2026-01-01T00:00:00.000Z'),
      },
    ]);

    await expect(
      service.asignar(
        {
          usuario_id: 'usuario-1',
          horario_id: 'horario-1',
          vigente_desde: '2026-02-15',
        },
        'admin-1',
      ),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('rechaza una nueva vigencia que no sea posterior a la actual', async () => {
    tx.usuario_horario.findMany.mockResolvedValue([
      {
        id: 'asignacion-anterior',
        horario_id: 'horario-anterior',
        vigente_desde: new Date('2026-02-15T00:00:00.000Z'),
      },
    ]);

    await expect(
      service.asignar(
        {
          usuario_id: 'usuario-1',
          horario_id: 'horario-1',
          vigente_desde: '2026-02-15',
        },
        'admin-1',
      ),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('rechaza asignar un horario inactivo', async () => {
    tx.horario.findUnique.mockResolvedValue({
      id: 'horario-1',
      activo: false,
    });

    await expect(
      service.asignar(
        {
          usuario_id: 'usuario-1',
          horario_id: 'horario-1',
          vigente_desde: '2026-02-15',
        },
        'admin-1',
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('lista el historial de horarios de un funcionario', async () => {
    prisma.usuario.findFirst.mockResolvedValue({ id: 'usuario-1' });
    prisma.usuario_horario.findMany.mockResolvedValue([
      {
        id: 'asignacion-1',
        vigente_desde: new Date('2026-01-01T00:00:00.000Z'),
        vigente_hasta: null,
        created_at: new Date('2026-01-01T00:00:00.000Z'),
        horario: horario(),
        asignador: {
          id: 'admin-1',
          username: 'admin',
          nombres: 'Ada',
          apellidos: 'Lovelace',
        },
      },
    ]);

    const resultado = await service.listarHistorial('usuario-1');

    expect(resultado).toHaveLength(1);
    expect(resultado[0]).toEqual(
      expect.objectContaining({
        vigente_desde: '2026-01-01',
        vigente_hasta: null,
        horario: expect.objectContaining({ hora_entrada: '08:00' }),
      }),
    );
  });
});

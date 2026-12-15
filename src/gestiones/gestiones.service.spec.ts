import {
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { GestionesService } from './gestiones.service';

type GestionMock = {
  anio: number;
  nombre: string;
  fecha_inicio: Date;
  fecha_fin: Date;
  activa: boolean;
  cerrada: boolean;
  created_at: Date;
  updated_at: Date;
  created_by: string | null;
};

describe('GestionesService', () => {
  let service: GestionesService;

  const prisma = {
    gestion: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
  };

  const gestion = (
    overrides: Partial<GestionMock> = {},
  ): GestionMock => ({
    anio: 2026,
    nombre: 'Gestión 2026',
    fecha_inicio: new Date('2026-01-01T00:00:00.000Z'),
    fecha_fin: new Date('2026-12-31T00:00:00.000Z'),
    activa: false,
    cerrada: false,
    created_at: new Date('2026-01-01T00:00:00.000Z'),
    updated_at: new Date('2026-01-01T00:00:00.000Z'),
    created_by: 'admin-1',
    ...overrides,
  });

  beforeEach(() => {
    jest.clearAllMocks();
    service = new GestionesService(prisma as unknown as PrismaService);
  });

  it('lista gestiones con fechas en formato YYYY-MM-DD', async () => {
    prisma.gestion.findMany.mockResolvedValue([gestion()]);

    const resultado = await service.listar();

    expect(prisma.gestion.findMany).toHaveBeenCalledWith({
      orderBy: { anio: 'desc' },
    });
    expect(resultado).toEqual([
      expect.objectContaining({
        anio: 2026,
        fecha_inicio: '2026-01-01',
        fecha_fin: '2026-12-31',
      }),
    ]);
  });

  it('crea una gestión inactiva normalizando el nombre', async () => {
    prisma.gestion.findUnique.mockResolvedValue(null);
    prisma.gestion.create.mockImplementation(
      async ({ data }: { data: Partial<GestionMock> }) =>
        gestion({
          anio: data.anio as number,
          nombre: data.nombre as string,
          fecha_inicio: data.fecha_inicio as Date,
          fecha_fin: data.fecha_fin as Date,
          created_by: data.created_by as string,
        }),
    );

    const resultado = await service.crear(
      {
        anio: 2026,
        nombre: '  Gestión 2026  ',
        fecha_inicio: '2026-01-01',
        fecha_fin: '2026-12-31',
      },
      'admin-1',
    );

    expect(prisma.gestion.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          anio: 2026,
          nombre: 'Gestión 2026',
          fecha_inicio: new Date('2026-01-01T00:00:00.000Z'),
          fecha_fin: new Date('2026-12-31T00:00:00.000Z'),
          created_by: 'admin-1',
        }),
      }),
    );
    expect(resultado).toEqual(
      expect.objectContaining({
        anio: 2026,
        fecha_inicio: '2026-01-01',
        activa: false,
        cerrada: false,
      }),
    );
  });

  it('rechaza una gestión duplicada para el mismo año', async () => {
    prisma.gestion.findUnique.mockResolvedValue({ anio: 2026 });

    await expect(
      service.crear(
        {
          anio: 2026,
          nombre: 'Gestión 2026',
          fecha_inicio: '2026-01-01',
          fecha_fin: '2026-12-31',
        },
        'admin-1',
      ),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('rechaza fechas incoherentes al crear', async () => {
    prisma.gestion.findUnique.mockResolvedValue(null);

    await expect(
      service.crear(
        {
          anio: 2026,
          nombre: 'Gestión 2026',
          fecha_inicio: '2026-12-31',
          fecha_fin: '2026-01-01',
        },
        'admin-1',
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('no permite editar una gestión cerrada', async () => {
    prisma.gestion.findUnique.mockResolvedValue(gestion({ cerrada: true }));

    await expect(
      service.actualizar(2026, { nombre: 'Otro nombre' }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('rechaza activar una gestión si ya existe otra activa', async () => {
    prisma.gestion.findUnique.mockResolvedValue(gestion());
    prisma.gestion.findFirst.mockResolvedValue({ anio: 2025 });

    await expect(service.activar(2026)).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('activa una gestión cuando no hay otra activa', async () => {
    prisma.gestion.findUnique.mockResolvedValue(gestion());
    prisma.gestion.findFirst.mockResolvedValue(null);
    prisma.gestion.update.mockResolvedValue(gestion({ activa: true }));

    const resultado = await service.activar(2026);

    expect(prisma.gestion.update).toHaveBeenCalledWith({
      where: { anio: 2026 },
      data: { activa: true },
    });
    expect(resultado).toEqual(expect.objectContaining({ activa: true }));
  });

  it('cerrar una gestión la marca como cerrada e inactiva', async () => {
    prisma.gestion.findUnique.mockResolvedValue(gestion({ activa: true }));
    prisma.gestion.update.mockResolvedValue(
      gestion({ activa: false, cerrada: true }),
    );

    const resultado = await service.cerrar(2026);

    expect(prisma.gestion.update).toHaveBeenCalledWith({
      where: { anio: 2026 },
      data: { cerrada: true, activa: false },
    });
    expect(resultado).toEqual(
      expect.objectContaining({ cerrada: true, activa: false }),
    );
  });

  it('no permite activar una gestión cerrada', async () => {
    prisma.gestion.findUnique.mockResolvedValue(
      gestion({ activa: false, cerrada: true }),
    );

    await expect(service.activar(2026)).rejects.toBeInstanceOf(
      ConflictException,
    );
  });
});

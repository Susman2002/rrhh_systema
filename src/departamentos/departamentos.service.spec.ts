import { BadRequestException, ConflictException } from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { DepartamentosService } from './departamentos.service';

type DepartamentoMock = {
  id: string;
  codigo: string;
  nombre: string;
  padre_id: string | null;
  activo: boolean;
  created_at: Date;
  updated_at: Date;
  created_by: string | null;
  padre: {
    id: string;
    codigo: string;
    nombre: string;
  } | null;
  usuario: Array<{ id: string }>;
};

describe('DepartamentosService', () => {
  let service: DepartamentosService;

  const prisma = {
    departamento: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      count: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    usuario: {
      count: jest.fn(),
    },
  };

  const departamento = (
    overrides: Partial<DepartamentoMock> = {},
  ): DepartamentoMock => ({
    id: 'departamento-1',
    codigo: 'RRHH',
    nombre: 'Recursos Humanos',
    padre_id: null,
    activo: true,
    created_at: new Date('2026-01-01T00:00:00.000Z'),
    updated_at: new Date('2026-01-01T00:00:00.000Z'),
    created_by: 'admin-1',
    padre: null,
    usuario: [],
    ...overrides,
  });

  beforeEach(() => {
    jest.clearAllMocks();
    service = new DepartamentosService(prisma as unknown as PrismaService);
  });

  it('lista departamentos con el conteo de funcionarios activos', async () => {
    prisma.departamento.findMany.mockResolvedValue([
      departamento({
        usuario: [{ id: 'usuario-1' }, { id: 'usuario-2' }],
      }),
    ]);

    const resultado = await service.listar();

    expect(resultado).toEqual([
      expect.objectContaining({
        id: 'departamento-1',
        usuarios_activos: 2,
      }),
    ]);
  });

  it('crea un departamento normalizando espacios en código y nombre', async () => {
    prisma.departamento.findFirst.mockResolvedValue(null);
    prisma.departamento.create.mockImplementation(
      async ({ data }: { data: Record<string, unknown> }) =>
        departamento({
          codigo: data.codigo as string,
          nombre: data.nombre as string,
          created_by: data.created_by as string,
        }),
    );

    const resultado = await service.crear(
      {
        codigo: '  RRHH  ',
        nombre: '  Recursos Humanos  ',
      },
      'admin-1',
    );

    expect(prisma.departamento.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          codigo: 'RRHH',
          nombre: 'Recursos Humanos',
          created_by: 'admin-1',
        }),
      }),
    );
    expect(resultado).toEqual(
      expect.objectContaining({
        codigo: 'RRHH',
        usuarios_activos: 0,
      }),
    );
  });

  it('rechaza códigos o nombres duplicados', async () => {
    prisma.departamento.findFirst.mockResolvedValue({ id: 'existente' });

    await expect(
      service.crear(
        {
          codigo: 'RRHH',
          nombre: 'Recursos Humanos',
        },
        'admin-1',
      ),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('rechaza un departamento padre inexistente o inactivo', async () => {
    prisma.departamento.findFirst.mockResolvedValue(null);
    prisma.departamento.findUnique.mockResolvedValue({
      id: 'padre-1',
      activo: false,
    });

    await expect(
      service.crear(
        {
          codigo: 'CONTABILIDAD',
          nombre: 'Contabilidad',
          padre_id: '8b3f2a1e-0c6b-4b0b-9f4d-2f6d8a2b4c10',
        },
        'admin-1',
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rechaza que un departamento sea su propio padre', async () => {
    prisma.departamento.findUnique.mockResolvedValue(departamento());

    await expect(
      service.actualizar('departamento-1', {
        padre_id: 'departamento-1',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rechaza cambios que generen un ciclo de departamentos', async () => {
    prisma.departamento.findUnique
      .mockResolvedValueOnce(departamento({ id: 'departamento-a' }))
      .mockResolvedValueOnce({ id: 'departamento-b', activo: true });
    prisma.departamento.findMany.mockResolvedValue([
      { id: 'departamento-a', padre_id: null },
      { id: 'departamento-b', padre_id: 'departamento-a' },
    ]);

    await expect(
      service.actualizar('departamento-a', {
        padre_id: 'departamento-b',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('no permite desactivar un departamento con funcionarios activos', async () => {
    prisma.departamento.findUnique.mockResolvedValue(departamento());
    prisma.usuario.count.mockResolvedValue(1);

    await expect(service.desactivar('departamento-1')).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('no permite desactivar un departamento con subdepartamentos activos', async () => {
    prisma.departamento.findUnique.mockResolvedValue(departamento());
    prisma.usuario.count.mockResolvedValue(0);
    prisma.departamento.count.mockResolvedValue(1);

    await expect(service.desactivar('departamento-1')).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('no permite activar un departamento cuyo padre está inactivo', async () => {
    prisma.departamento.findUnique
      .mockResolvedValueOnce(
        departamento({
          id: 'departamento-hijo',
          activo: false,
          padre_id: 'departamento-padre',
        }),
      )
      .mockResolvedValueOnce({ id: 'departamento-padre', activo: false });

    await expect(service.activar('departamento-hijo')).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });
});

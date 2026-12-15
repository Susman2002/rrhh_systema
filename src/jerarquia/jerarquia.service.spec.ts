import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { JerarquiaService } from './jerarquia.service';

describe('JerarquiaService', () => {
  let service: JerarquiaService;

  const prisma = {
    usuario: {
      findFirst: jest.fn(),
    },
    usuario_supervisor: {
      findMany: jest.fn(),
    },
    $transaction: jest.fn(),
  };

  const tx = {
    usuario: {
      findFirst: jest.fn(),
    },
    usuario_supervisor: {
      findMany: jest.fn(),
      updateMany: jest.fn(),
      create: jest.fn(),
    },
    auditoria: {
      create: jest.fn(),
    },
  };

  beforeEach(() => {
    jest.clearAllMocks();
    service = new JerarquiaService(prisma as unknown as PrismaService);

    prisma.$transaction.mockImplementation(
      async (callback: (client: typeof tx) => unknown) => callback(tx),
    );
    tx.usuario.findFirst.mockResolvedValue({ id: 'usuario-1' });
    tx.usuario_supervisor.findMany.mockResolvedValue([]);
    tx.usuario_supervisor.updateMany.mockResolvedValue({ count: 1 });
    tx.auditoria.create.mockResolvedValue({ id: 'auditoria-1' });
    tx.usuario_supervisor.create.mockImplementation(
      async ({ data }: { data: Record<string, unknown> }) => ({
        id: 'asignacion-nueva',
        ...data,
      }),
    );
  });

  it('rechaza que un funcionario sea su propio superior', async () => {
    await expect(
      service.asignarSupervisor(
        {
          usuario_id: 'usuario-1',
          supervisor_id: 'usuario-1',
          vigente_desde: '2026-02-01',
        },
        'admin-1',
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rechaza una asignación que genere un ciclo jerárquico', async () => {
    tx.usuario_supervisor.findMany.mockResolvedValue([
      {
        id: 'asignacion-existente',
        usuario_id: 'supervisor-1',
        supervisor_id: 'usuario-1',
        vigente_desde: new Date('2026-01-01T00:00:00.000Z'),
      },
    ]);

    await expect(
      service.asignarSupervisor(
        {
          usuario_id: 'usuario-1',
          supervisor_id: 'supervisor-1',
          vigente_desde: '2026-02-01',
        },
        'admin-1',
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('cierra la asignación anterior el día previo a la nueva vigencia', async () => {
    tx.usuario_supervisor.findMany.mockResolvedValue([
      {
        id: 'asignacion-anterior',
        usuario_id: 'usuario-1',
        supervisor_id: 'supervisor-anterior',
        vigente_desde: new Date('2026-01-01T00:00:00.000Z'),
      },
    ]);

    const resultado = await service.asignarSupervisor(
      {
        usuario_id: 'usuario-1',
        supervisor_id: 'supervisor-nuevo',
        vigente_desde: '2026-02-15',
      },
      'admin-1',
    );

    expect(tx.usuario_supervisor.updateMany).toHaveBeenCalledWith({
      where: {
        id: 'asignacion-anterior',
        vigente_hasta: null,
      },
      data: {
        vigente_hasta: new Date('2026-02-14T00:00:00.000Z'),
      },
    });
    expect(tx.usuario_supervisor.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          usuario_id: 'usuario-1',
          supervisor_id: 'supervisor-nuevo',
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
        accion: 'ASIGNAR_SUPERVISOR',
      }),
    });
  });

  it('rechaza una nueva vigencia que no sea posterior a la actual', async () => {
    tx.usuario_supervisor.findMany.mockResolvedValue([
      {
        id: 'asignacion-anterior',
        usuario_id: 'usuario-1',
        supervisor_id: 'supervisor-anterior',
        vigente_desde: new Date('2026-02-15T00:00:00.000Z'),
      },
    ]);

    await expect(
      service.asignarSupervisor(
        {
          usuario_id: 'usuario-1',
          supervisor_id: 'supervisor-nuevo',
          vigente_desde: '2026-02-15',
        },
        'admin-1',
      ),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('rechaza reasignar al mismo superior vigente', async () => {
    tx.usuario_supervisor.findMany.mockResolvedValue([
      {
        id: 'asignacion-anterior',
        usuario_id: 'usuario-1',
        supervisor_id: 'supervisor-1',
        vigente_desde: new Date('2026-01-01T00:00:00.000Z'),
      },
    ]);

    await expect(
      service.asignarSupervisor(
        {
          usuario_id: 'usuario-1',
          supervisor_id: 'supervisor-1',
          vigente_desde: '2026-02-01',
        },
        'admin-1',
      ),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('rechaza funcionarios o superiores inexistentes o inactivos', async () => {
    tx.usuario.findFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ id: 'supervisor-1' });

    await expect(
      service.asignarSupervisor(
        {
          usuario_id: 'usuario-1',
          supervisor_id: 'supervisor-1',
          vigente_desde: '2026-02-01',
        },
        'admin-1',
      ),
    ).rejects.toBeInstanceOf(NotFoundException);

    tx.usuario.findFirst
      .mockResolvedValueOnce({ id: 'usuario-1' })
      .mockResolvedValueOnce(null);

    await expect(
      service.asignarSupervisor(
        {
          usuario_id: 'usuario-1',
          supervisor_id: 'supervisor-1',
          vigente_desde: '2026-02-01',
        },
        'admin-1',
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('exige que el superior tenga el rol USER_APROBADOR activo', async () => {
    tx.usuario.findFirst
      .mockResolvedValueOnce({ id: 'usuario-1' })
      .mockResolvedValueOnce(null);

    await expect(
      service.asignarSupervisor(
        {
          usuario_id: 'usuario-1',
          supervisor_id: 'supervisor-sin-rol',
          vigente_desde: '2026-02-01',
        },
        'admin-1',
      ),
    ).rejects.toThrow('USER_APROBADOR');

    const llamadaSupervisor = tx.usuario.findFirst.mock.calls[1][0] as {
      where: Record<string, unknown>;
    };

    expect(llamadaSupervisor.where).toEqual(
      expect.objectContaining({
        id: 'supervisor-sin-rol',
        activo: true,
        eliminado_en: null,
        usuario_rol: {
          some: {
            rol: {
              codigo: 'USER_APROBADOR',
              activo: true,
            },
          },
        },
      }),
    );
  });

  it('lista los subordinados activos de un superior', async () => {
    prisma.usuario.findFirst.mockResolvedValue({ id: 'jefe-1' });
    prisma.usuario_supervisor.findMany.mockResolvedValue([
      {
        id: 'asignacion-1',
        vigente_desde: new Date('2026-01-01T00:00:00.000Z'),
        usuario: {
          id: 'usuario-1',
          username: 'funcionario',
          nombres: 'Ada',
          apellidos: 'Lovelace',
          cargo: 'Analista',
          departamento: {
            id: 'departamento-1',
            codigo: 'RRHH',
            nombre: 'Recursos Humanos',
          },
        },
      },
    ]);

    const resultado = await service.listarSubordinados('jefe-1');

    expect(prisma.usuario_supervisor.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          supervisor_id: 'jefe-1',
          vigente_hasta: null,
        }),
      }),
    );
    expect(resultado).toHaveLength(1);
  });
});

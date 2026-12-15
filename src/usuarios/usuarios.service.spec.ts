import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import type { SessionUser } from '../auth/auth.types';
import { verifyPassword } from '../auth/password';
import { PrismaService } from '../prisma.service';
import type { CrearUsuarioDto } from './dto/crear-usuario.dto';
import { UsuariosService } from './usuarios.service';

type UsuarioMock = {
  id: string;
  username: string;
  ci: string;
  nombres: string;
  apellidos: string;
  cargo: string;
  email: string | null;
  password_hash: string;
  debe_cambiar_password: boolean;
  activo: boolean;
  eliminado_en: Date | null;
  intentos_fallidos: number;
  bloqueado_hasta: Date | null;
  ultimo_acceso_en: Date | null;
  departamento_id: string;
  fecha_ingreso: Date;
  created_at: Date;
  updated_at: Date;
  departamento: {
    id: string;
    codigo: string;
    nombre: string;
  };
  usuario_rol: Array<{
    rol: {
      id: number;
      codigo: string;
      nombre: string;
      activo: boolean;
    };
  }>;
  supervisor_titular: Array<{
    id: string;
    vigente_desde: Date;
    supervisor: {
      id: string;
      username: string;
      nombres: string;
      apellidos: string;
    };
  }>;
  usuario_horario: Array<{
    id: string;
    vigente_desde: Date;
    horario: {
      id: string;
      nombre: string;
    };
  }>;
  created_by?: string | null;
  creador?: {
    id: string;
    username: string;
    nombres: string;
    apellidos: string;
  } | null;
};

describe('UsuariosService', () => {
  let service: UsuariosService;

  const prisma = {
    usuario: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      count: jest.fn(),
    },
    departamento: {
      findUnique: jest.fn(),
    },
    rol: {
      findMany: jest.fn(),
    },
    $queryRaw: jest.fn(),
    $transaction: jest.fn(),
  };

  const tx = {
    usuario: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      findUniqueOrThrow: jest.fn(),
    },
    departamento: {
      findUnique: jest.fn(),
    },
    horario: {
      findUnique: jest.fn(),
    },
    usuario_horario: {
      updateMany: jest.fn(),
      create: jest.fn(),
    },
    usuario_supervisor: {
      findMany: jest.fn(),
      updateMany: jest.fn(),
      create: jest.fn(),
    },
    usuario_rol: {
      createMany: jest.fn(),
      deleteMany: jest.fn(),
    },
    refresh_token: {
      updateMany: jest.fn(),
    },
    auditoria: {
      create: jest.fn(),
    },
  };

  const crearUsuarioMock = (overrides: Partial<UsuarioMock> = {}): UsuarioMock => ({
    id: 'usuario-1',
    username: 'maria',
    ci: '123456',
    nombres: 'Maria',
    apellidos: 'Perez',
    cargo: 'Analista',
    email: null,
    password_hash: 'hash-anterior',
    debe_cambiar_password: false,
    activo: true,
    eliminado_en: null,
    intentos_fallidos: 0,
    bloqueado_hasta: null,
    ultimo_acceso_en: null,
    departamento_id: 'departamento-1',
    fecha_ingreso: new Date('2024-01-15T00:00:00.000Z'),
    created_at: new Date('2024-01-15T00:00:00.000Z'),
    updated_at: new Date('2024-01-15T00:00:00.000Z'),
    departamento: {
      id: 'departamento-1',
      codigo: 'RRHH',
      nombre: 'Recursos Humanos',
    },
    usuario_rol: [
      {
        rol: {
          id: 4,
          codigo: 'ADMIN',
          nombre: 'Administrador',
          activo: true,
        },
      },
    ],
    supervisor_titular: [],
    usuario_horario: [],
    ...overrides,
  });

  const crearActor = (roles: SessionUser['roles']): SessionUser => ({
    id: 'actor-1',
    username: 'actor',
    nombres: 'Actor',
    apellidos: 'Prueba',
    cargo: 'Encargado',
    email: null,
    departamento: {
      id: 'departamento-1',
      codigo: 'RRHH',
      nombre: 'Recursos Humanos',
    },
    roles,
    debe_cambiar_password: false,
  });

  const crearDto = (overrides: Partial<CrearUsuarioDto> = {}): CrearUsuarioDto => ({
    username: 'nuevo',
    ci: '999999',
    nombres: 'Nuevo',
    apellidos: 'Funcionario',
    cargo: 'Tecnico',
    fecha_ingreso: '2024-02-01',
    departamento_id: 'departamento-1',
    ...overrides,
  });

  beforeEach(() => {
    jest.clearAllMocks();

    prisma.usuario.findMany.mockReset();
    prisma.usuario.findFirst.mockReset();
    prisma.usuario.findUnique.mockReset();
    prisma.usuario.count.mockReset();
    prisma.departamento.findUnique.mockReset();
    prisma.rol.findMany.mockReset();
    prisma.$queryRaw.mockReset();
    prisma.$queryRaw.mockResolvedValue([]);
    prisma.$transaction.mockReset();

    prisma.$transaction.mockImplementation(
      async (callback: (cliente: typeof tx) => unknown) => callback(tx),
    );

    tx.usuario.findMany.mockReset();
    tx.usuario.findFirst.mockReset();
    tx.usuario.create.mockReset();
    tx.usuario.update.mockReset();
    tx.usuario.findUniqueOrThrow.mockReset();
    tx.departamento.findUnique.mockReset();
    tx.horario.findUnique.mockReset();
    tx.usuario_horario.updateMany.mockReset();
    tx.usuario_horario.create.mockReset();
    tx.usuario_supervisor.findMany.mockReset();
    tx.usuario_supervisor.updateMany.mockReset();
    tx.usuario_supervisor.create.mockReset();
    tx.usuario_rol.createMany.mockReset();
    tx.usuario_rol.deleteMany.mockReset();
    tx.refresh_token.updateMany.mockReset();
    tx.auditoria.create.mockReset();

    tx.usuario.create.mockResolvedValue({ id: 'usuario-nuevo' });
    tx.usuario.update.mockResolvedValue({});
    tx.usuario_rol.createMany.mockResolvedValue({ count: 1 });
    tx.usuario_rol.deleteMany.mockResolvedValue({ count: 1 });
    tx.refresh_token.updateMany.mockResolvedValue({ count: 1 });
    tx.usuario_horario.updateMany.mockResolvedValue({ count: 1 });
    tx.usuario_horario.create.mockResolvedValue({});
    tx.usuario_supervisor.findMany.mockResolvedValue([]);
    tx.usuario_supervisor.updateMany.mockResolvedValue({ count: 1 });
    tx.usuario_supervisor.create.mockResolvedValue({});
    tx.auditoria.create.mockResolvedValue({ id: 'auditoria-1' });
    tx.usuario.findUniqueOrThrow.mockResolvedValue(
      crearUsuarioMock({
        id: 'usuario-nuevo',
        username: 'nuevo',
        ci: '999999',
        nombres: 'Nuevo',
        apellidos: 'Funcionario',
        cargo: 'Tecnico',
        debe_cambiar_password: true,
        usuario_rol: [
          {
            rol: {
              id: 1,
              codigo: 'USER',
              nombre: 'Funcionario',
              activo: true,
            },
          },
        ],
      }),
    );

    service = new UsuariosService(prisma as unknown as PrismaService);
  });

  it('impide que USER_RRHH asigne roles elevados al crear', async () => {
    await expect(
      service.crear(
        crearDto({ roles: ['ADMIN'] }),
        crearActor(['USER_RRHH']),
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(prisma.usuario.findFirst).not.toHaveBeenCalled();
    expect(tx.usuario.create).not.toHaveBeenCalled();
  });

  it('crea un funcionario con rol USER por defecto, password temporal y flag de cambio', async () => {
    prisma.usuario.findFirst.mockResolvedValue(null);
    prisma.departamento.findUnique.mockResolvedValue({ activo: true });
    prisma.rol.findMany.mockResolvedValue([{ id: 1, codigo: 'USER' }]);

    const resultado = await service.crear(
      crearDto({ email: ' NUEVO@EXAMPLE.COM ' }),
      crearActor(['USER_RRHH']),
      '127.0.0.1',
    );

    expect(resultado.usuario.username).toBe('nuevo');
    expect(resultado.usuario.debe_cambiar_password).toBe(true);
    expect(resultado.password_temporal).toHaveLength(16);

    const creacion = tx.usuario.create.mock.calls[0][0] as {
      data: Record<string, unknown>;
    };

    expect(creacion.data.email).toBe('nuevo@example.com');
    expect(creacion.data.debe_cambiar_password).toBe(true);
    expect(creacion.data.password_hash).not.toBe(resultado.password_temporal);
    await expect(
      verifyPassword(
        creacion.data.password_hash as string,
        resultado.password_temporal,
      ),
    ).resolves.toBe(true);

    expect(tx.usuario_rol.createMany).toHaveBeenCalledWith({
      data: [
        {
          usuario_id: 'usuario-nuevo',
          rol_id: 1,
          asignado_por: 'actor-1',
        },
      ],
    });
    expect(tx.auditoria.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          accion: 'CREAR',
          entidad_id: 'usuario-nuevo',
        }),
      }),
    );
  });

  it('impide desactivar la propia cuenta', async () => {
    await expect(
      service.desactivar('actor-1', crearActor(['ADMIN'])),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(prisma.usuario.findUnique).not.toHaveBeenCalled();
  });

  it('impide desactivar la ultima cuenta ADMIN activa', async () => {
    prisma.usuario.findUnique.mockResolvedValue(crearUsuarioMock());
    prisma.usuario.count.mockResolvedValue(0);

    await expect(
      service.desactivar('usuario-1', crearActor(['ADMIN'])),
    ).rejects.toBeInstanceOf(ConflictException);

    expect(tx.usuario.update).not.toHaveBeenCalled();
  });

  it('impide quitar el rol ADMIN a la ultima cuenta activa', async () => {
    prisma.usuario.findUnique.mockResolvedValue(crearUsuarioMock());
    prisma.rol.findMany.mockResolvedValue([{ id: 1, codigo: 'USER' }]);
    prisma.usuario.count.mockResolvedValue(0);

    await expect(
      service.actualizarRoles(
        'usuario-1',
        { roles: ['USER'] },
        crearActor(['ADMIN']),
      ),
    ).rejects.toBeInstanceOf(ConflictException);

    expect(tx.usuario_rol.deleteMany).not.toHaveBeenCalled();
  });

  it('restablece la password, revoca sesiones y audita sin guardar texto plano', async () => {
    prisma.usuario.findUnique.mockResolvedValue({
      id: 'usuario-1',
      eliminado_en: null,
    });

    const resultado = await service.restablecerPassword(
      'usuario-1',
      crearActor(['ADMIN']),
      '10.0.0.1',
    );

    expect(resultado.password_temporal).toHaveLength(16);

    const actualizacion = tx.usuario.update.mock.calls[0][0] as {
      data: Record<string, unknown>;
    };

    expect(actualizacion.data.debe_cambiar_password).toBe(true);
    expect(actualizacion.data.intentos_fallidos).toBe(0);
    expect(actualizacion.data.bloqueado_hasta).toBeNull();
    expect(actualizacion.data.password_hash).not.toBe(
      resultado.password_temporal,
    );
    await expect(
      verifyPassword(
        actualizacion.data.password_hash as string,
        resultado.password_temporal,
      ),
    ).resolves.toBe(true);

    expect(tx.refresh_token.updateMany).toHaveBeenCalledWith({
      where: {
        usuario_id: 'usuario-1',
        revocado_en: null,
      },
      data: {
        revocado_en: expect.any(Date),
      },
    });
  });

  it('impide eliminar la propia cuenta', async () => {
    await expect(
      service.eliminar('actor-1', crearActor(['ADMIN'])),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(tx.usuario.update).not.toHaveBeenCalled();
  });

  it('incluye la última actualización auditada al listar funcionarios', async () => {
    prisma.usuario.findMany.mockResolvedValue([crearUsuarioMock()]);
    prisma.$queryRaw.mockResolvedValue([
      {
        entidad_id: 'usuario-1',
        fecha_hora: new Date('2026-12-15T15:19:04.777Z'),
        accion: 'ACTUALIZAR',
        actor_id: 'actor-1',
        actor_username: 'asanz',
        actor_nombres: 'Ana',
        actor_apellidos: 'Sanz',
      },
    ]);

    const resultado = await service.listar();

    expect(resultado[0].ultima_actualizacion).toEqual({
      fecha_hora: '2026-12-15T15:19:04.777Z',
      accion: 'ACTUALIZAR',
      actor: {
        id: 'actor-1',
        username: 'asanz',
        nombres: 'Ana',
        apellidos: 'Sanz',
      },
      aproximado: false,
    });
  });

  it('usa la fecha de creación y el creador como respaldo sin auditoría, aunque haya iniciado sesión después', async () => {
    const creacion = new Date('2026-12-15T14:24:43.320Z');
    const ultimoAcceso = new Date('2026-12-15T15:50:00.000Z');
    prisma.usuario.findMany.mockResolvedValue([
      crearUsuarioMock({
        created_at: creacion,
        updated_at: ultimoAcceso,
        created_by: 'actor-1',
        creador: {
          id: 'actor-1',
          username: 'asanz',
          nombres: 'Ana',
          apellidos: 'Sanz',
        },
      }),
    ]);

    const resultado = await service.listar();

    expect(resultado[0].ultima_actualizacion).toEqual({
      fecha_hora: creacion.toISOString(),
      accion: 'CREAR',
      actor: {
        id: 'actor-1',
        username: 'asanz',
        nombres: 'Ana',
        apellidos: 'Sanz',
      },
      aproximado: true,
    });
  });

  it('rechaza una edición masiva sin datos a cambiar', async () => {
    await expect(
      service.editarLote({ ids: ['usuario-1'] }, crearActor(['ADMIN'])),
    ).rejects.toThrow('al menos un dato');
  });

  it('actualiza departamento y cargo en lote, omite sin cambios y audita cada funcionario', async () => {
    const usuarioA = crearUsuarioMock({
      id: 'usuario-1',
      username: 'ana',
      departamento_id: 'departamento-1',
      cargo: 'Analista',
    });
    const usuarioB = crearUsuarioMock({
      id: 'usuario-2',
      username: 'beto',
      departamento_id: 'departamento-2',
      cargo: 'Tecnico',
    });
    const usuarioC = crearUsuarioMock({
      id: 'usuario-3',
      username: 'carla',
      departamento_id: 'departamento-2',
      cargo: 'Analista',
    });
    tx.usuario.findMany.mockResolvedValue([usuarioA, usuarioB, usuarioC]);
    tx.departamento.findUnique.mockResolvedValue({ activo: true });

    const resultado = await service.editarLote(
      {
        ids: ['usuario-1', 'usuario-2', 'usuario-3'],
        departamento_id: 'departamento-2',
        cargo: 'Analista',
      },
      crearActor(['ADMIN']),
      '127.0.0.1',
    );

    expect(resultado).toEqual({
      total: 3,
      actualizados: 2,
      sin_cambios: 1,
      actualizados_usuarios: ['ana', 'beto'],
      sin_cambios_usuarios: ['carla'],
    });
    expect(tx.usuario.update).toHaveBeenCalledTimes(2);
    expect(tx.usuario.update).toHaveBeenCalledWith({
      where: { id: 'usuario-1' },
      data: { departamento_id: 'departamento-2' },
    });
    expect(tx.usuario.update).toHaveBeenCalledWith({
      where: { id: 'usuario-2' },
      data: { cargo: 'Analista' },
    });
    expect(tx.auditoria.create).toHaveBeenCalledTimes(2);
    expect(tx.auditoria.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        usuario_id: 'actor-1',
        entidad: 'usuario',
        entidad_id: 'usuario-1',
        accion: 'ACTUALIZAR',
      }),
    });
  });

  it('rechaza una edición masiva de superiores que genere un ciclo', async () => {
    const usuarioA = crearUsuarioMock({ id: 'usuario-1', username: 'ana' });
    tx.usuario.findMany.mockResolvedValue([usuarioA]);
    tx.usuario.findFirst.mockResolvedValue({ id: 'usuario-2' });
    tx.usuario_supervisor.findMany.mockResolvedValue([
      { usuario_id: 'usuario-2', supervisor_id: 'usuario-1' },
    ]);

    await expect(
      service.editarLote(
        { ids: ['usuario-1'], supervisor_id: 'usuario-2' },
        crearActor(['ADMIN']),
      ),
    ).rejects.toThrow('ciclo');

    expect(tx.usuario_supervisor.create).not.toHaveBeenCalled();
    expect(tx.auditoria.create).not.toHaveBeenCalled();
  });
});

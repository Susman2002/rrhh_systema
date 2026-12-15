import {
  BadRequestException,
  HttpException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Algorithm, hash } from '@node-rs/argon2';
import { createHash } from 'node:crypto';
import { PrismaService } from '../prisma.service';
import { AuthService } from './auth.service';
import type { SessionUser } from './auth.types';

type UsuarioMock = {
  id: string;
  username: string;
  nombres: string;
  apellidos: string;
  cargo: string;
  email: string | null;
  password_hash: string;
  debe_cambiar_password: boolean;
  intentos_fallidos: number;
  bloqueado_hasta: Date | null;
  activo: boolean;
  eliminado_en: Date | null;
  departamento: {
    id: string;
    codigo: string;
    nombre: string;
  };
  usuario_rol: Array<{
    rol: {
      codigo: string;
      activo: boolean;
    };
  }>;
};

describe('AuthService', () => {
  let service: AuthService;
  let passwordHash: string;

  const prisma = {
    usuario: {
      findFirst: jest.fn(),
      update: jest.fn(),
    },
    refresh_token: {
      findUnique: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
    $transaction: jest.fn(),
  };

  const tx = {
    usuario: {
      update: jest.fn(),
    },
    refresh_token: {
      create: jest.fn(),
      updateMany: jest.fn(),
    },
    auditoria: {
      create: jest.fn(),
    },
  };

  const jwt = {
    signAsync: jest.fn(),
  };

  const crearUsuario = (overrides: Partial<UsuarioMock> = {}): UsuarioMock => ({
    id: 'usuario-1',
    username: 'admin',
    nombres: 'Ada',
    apellidos: 'Administradora',
    cargo: 'Jefa de RRHH',
    email: null,
    password_hash: passwordHash,
    debe_cambiar_password: false,
    intentos_fallidos: 0,
    bloqueado_hasta: null,
    activo: true,
    eliminado_en: null,
    departamento: {
      id: 'departamento-1',
      codigo: 'RRHH',
      nombre: 'Recursos Humanos',
    },
    usuario_rol: [
      { rol: { codigo: 'ADMIN', activo: true } },
      { rol: { codigo: 'USER_APROBADOR', activo: true } },
      { rol: { codigo: 'USER_RRHH', activo: false } },
    ],
    ...overrides,
  });

  const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

  beforeAll(async () => {
    passwordHash = await hash('CorrectPassword123!', {
      algorithm: Algorithm.Argon2id,
      memoryCost: 19456,
      timeCost: 2,
      parallelism: 1,
      outputLen: 32,
    });
  });

  beforeEach(() => {
    jest.clearAllMocks();

    prisma.usuario.findFirst.mockReset();
    prisma.usuario.update.mockReset();
    prisma.refresh_token.findUnique.mockReset();
    prisma.refresh_token.update.mockReset();
    prisma.refresh_token.updateMany.mockReset();
    prisma.$transaction.mockReset();
    prisma.$transaction.mockImplementation(
      async (callback: (client: typeof tx) => unknown) => callback(tx),
    );

    tx.usuario.update.mockReset();
    tx.refresh_token.create.mockReset();
    tx.refresh_token.updateMany.mockReset();
    tx.auditoria.create.mockReset();
    tx.refresh_token.create.mockResolvedValue({ id: 'refresh-nuevo' });
    tx.refresh_token.updateMany.mockResolvedValue({ count: 1 });

    jwt.signAsync.mockReset();
    jwt.signAsync.mockResolvedValue('access-token');

    service = new AuthService(
      prisma as unknown as PrismaService,
      jwt as unknown as JwtService,
    );
  });

  it('inicia sesión, normaliza el usuario y entrega tokens', async () => {
    const usuario = crearUsuario();
    prisma.usuario.findFirst.mockResolvedValue(usuario);
    tx.usuario.update.mockResolvedValue(usuario);

    const resultado = await service.login('  admin  ', 'CorrectPassword123!');

    expect(resultado.accessToken).toBe('access-token');
    expect(resultado.refreshToken).toHaveLength(64);
    expect(resultado.user.roles).toEqual(['ADMIN', 'USER_APROBADOR']);
    expect(resultado.user.departamento.codigo).toBe('RRHH');
    expect(prisma.usuario.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          username: {
            equals: 'admin',
            mode: 'insensitive',
          },
        }),
      }),
    );
    expect(jwt.signAsync).toHaveBeenCalledWith({
      sub: 'usuario-1',
      username: 'admin',
      roles: ['ADMIN', 'USER_APROBADOR'],
    });
    expect(tx.usuario.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          intentos_fallidos: 0,
          bloqueado_hasta: null,
          ultimo_acceso_en: expect.any(Date),
        }),
      }),
    );
    expect(tx.refresh_token.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          usuario_id: 'usuario-1',
          token_hash: hashToken(resultado.refreshToken),
          expira_en: expect.any(Date),
        }),
      }),
    );
  });

  it('rechaza credenciales incorrectas y registra el intento fallido', async () => {
    prisma.usuario.findFirst.mockResolvedValue(crearUsuario());
    prisma.usuario.update.mockResolvedValue({ intentos_fallidos: 1 });

    await expect(service.login('admin', 'incorrecta')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );

    expect(prisma.usuario.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: {
          intentos_fallidos: {
            increment: 1,
          },
        },
      }),
    );
    expect(tx.refresh_token.create).not.toHaveBeenCalled();
  });

  it('bloquea la cuenta al llegar a cinco intentos fallidos', async () => {
    prisma.usuario.findFirst.mockResolvedValue(crearUsuario());
    prisma.usuario.update
      .mockResolvedValueOnce({ intentos_fallidos: 5 })
      .mockResolvedValueOnce({});

    let error: unknown;

    try {
      await service.login('admin', 'incorrecta');
    } catch (fallo) {
      error = fallo;
    }

    expect(error).toBeInstanceOf(HttpException);
    expect((error as HttpException).getStatus()).toBe(423);
    expect(prisma.usuario.update).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        data: {
          bloqueado_hasta: expect.any(Date),
        },
      }),
    );
  });

  it('rechaza el ingreso mientras la cuenta está bloqueada', async () => {
    prisma.usuario.findFirst.mockResolvedValue(
      crearUsuario({
        bloqueado_hasta: new Date(Date.now() + 60_000),
      }),
    );

    let error: unknown;

    try {
      await service.login('admin', 'CorrectPassword123!');
    } catch (fallo) {
      error = fallo;
    }

    expect(error).toBeInstanceOf(HttpException);
    expect((error as HttpException).getStatus()).toBe(423);
    expect(prisma.usuario.update).not.toHaveBeenCalled();
  });

  it('rota el refresh token y revoca el token anterior', async () => {
    const refreshAnterior = 'refresh-anterior';
    const usuario = crearUsuario();
    prisma.refresh_token.findUnique.mockResolvedValue({
      id: 'refresh-1',
      usuario_id: usuario.id,
      token_hash: hashToken(refreshAnterior),
      expira_en: new Date(Date.now() + 60_000),
      revocado_en: null,
      usuario,
    });

    const resultado = await service.refresh(refreshAnterior);

    expect(resultado.session.accessToken).toBe('access-token');
    expect(resultado.refreshToken).toHaveLength(64);
    expect(prisma.refresh_token.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          token_hash: hashToken(refreshAnterior),
        },
      }),
    );
    expect(tx.refresh_token.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          usuario_id: 'usuario-1',
          token_hash: hashToken(resultado.refreshToken),
        }),
      }),
    );
    expect(tx.refresh_token.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id: 'refresh-1',
          revocado_en: null,
        },
        data: expect.objectContaining({
          revocado_en: expect.any(Date),
          reemplazado_por: 'refresh-nuevo',
        }),
      }),
    );
  });

  it('revoca todas las sesiones cuando detecta reutilización de un refresh token', async () => {
    prisma.refresh_token.findUnique.mockResolvedValue({
      id: 'refresh-1',
      usuario_id: 'usuario-1',
      token_hash: hashToken('refresh-reutilizado'),
      expira_en: new Date(Date.now() + 60_000),
      revocado_en: new Date(),
      usuario: crearUsuario(),
    });

    await expect(service.refresh('refresh-reutilizado')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );

    expect(prisma.refresh_token.updateMany).toHaveBeenCalledWith({
      where: {
        usuario_id: 'usuario-1',
        revocado_en: null,
      },
      data: {
        revocado_en: expect.any(Date),
      },
    });
    expect(tx.refresh_token.create).not.toHaveBeenCalled();
  });

  it('revoca el refresh token al cerrar sesión', async () => {
    await service.logout('refresh-actual');

    expect(prisma.refresh_token.updateMany).toHaveBeenCalledWith({
      where: {
        token_hash: hashToken('refresh-actual'),
        revocado_en: null,
      },
      data: {
        revocado_en: expect.any(Date),
      },
    });
  });

  it('cambia la contraseña, desmarca el cambio obligatorio y revoca sesiones', async () => {
    prisma.usuario.findFirst.mockResolvedValue({
      id: 'usuario-1',
      password_hash: passwordHash,
    });

    await service.cambiarPassword(
      'usuario-1',
      'CorrectPassword123!',
      'NuevaPassword456!',
      '127.0.0.1',
    );

    const actualizacion = tx.usuario.update.mock.calls[0][0] as {
      data: Record<string, unknown>;
    };

    expect(actualizacion.data.debe_cambiar_password).toBe(false);
    expect(actualizacion.data.password_hash).not.toBe(passwordHash);
    expect(actualizacion.data.password_hash).toContain('$argon2id$');
    expect(tx.refresh_token.updateMany).toHaveBeenCalledWith({
      where: {
        usuario_id: 'usuario-1',
        revocado_en: null,
      },
      data: {
        revocado_en: expect.any(Date),
      },
    });
    expect(tx.auditoria.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          accion: 'CAMBIAR_PASSWORD',
          entidad_id: 'usuario-1',
          ip: '127.0.0.1',
        }),
      }),
    );
  });

  it('rechaza el cambio de contraseña cuando la actual no coincide', async () => {
    prisma.usuario.findFirst.mockResolvedValue({
      id: 'usuario-1',
      password_hash: passwordHash,
    });

    await expect(
      service.cambiarPassword(
        'usuario-1',
        'Incorrecta123!',
        'NuevaPassword456!',
      ),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(tx.usuario.update).not.toHaveBeenCalled();
    expect(tx.refresh_token.updateMany).not.toHaveBeenCalled();
  });

  it('rechaza reutilizar la contraseña actual', async () => {
    prisma.usuario.findFirst.mockResolvedValue({
      id: 'usuario-1',
      password_hash: passwordHash,
    });

    await expect(
      service.cambiarPassword(
        'usuario-1',
        'CorrectPassword123!',
        'CorrectPassword123!',
      ),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(tx.usuario.update).not.toHaveBeenCalled();
  });

  it('mantiene la forma de usuario de sesión sin datos sensibles', () => {
    const usuario = crearUsuario();
    const metodo = (
      service as unknown as { toSessionUser: (usuario: UsuarioMock) => SessionUser }
    ).toSessionUser;

    const sesion = metodo(usuario);

    expect(sesion).toEqual({
      id: 'usuario-1',
      username: 'admin',
      nombres: 'Ada',
      apellidos: 'Administradora',
      cargo: 'Jefa de RRHH',
      email: null,
      departamento: {
        id: 'departamento-1',
        codigo: 'RRHH',
        nombre: 'Recursos Humanos',
      },
      roles: ['ADMIN', 'USER_APROBADOR'],
      debe_cambiar_password: false,
    });
    expect('password_hash' in sesion).toBe(false);
  });
});

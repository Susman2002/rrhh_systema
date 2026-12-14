import {
  ExecutionContext,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../prisma.service';
import { JwtAuthGuard, RolesGuard } from './auth.guards';

function crearContexto(request: Record<string, unknown>): ExecutionContext {
  return {
    switchToHttp: () => ({
      getRequest: () => request,
    }),
    getHandler: () => function handler() {},
    getClass: () => class Controller {},
  } as unknown as ExecutionContext;
}

function crearRequest(token?: string) {
  const headers: Record<string, string> = token
    ? { authorization: `Bearer ${token}` }
    : {};

  return {
    headers,
    header: (name: string) => headers[name.toLowerCase()],
  };
}

const usuario = {
  id: 'usuario-1',
  username: 'admin',
  nombres: 'Ada',
  apellidos: 'Administradora',
  cargo: 'Jefa de RRHH',
  email: null,
  password_hash: 'hash',
  activo: true,
  eliminado_en: null,
  departamento: {
    id: 'departamento-1',
    codigo: 'RRHH',
    nombre: 'Recursos Humanos',
  },
  usuario_rol: [
    { rol: { codigo: 'ADMIN', activo: true } },
    { rol: { codigo: 'USER_RRHH', activo: false } },
  ],
};

describe('RolesGuard', () => {
  const reflector = {
    getAllAndOverride: jest.fn(),
  };

  const guard = new RolesGuard(reflector as unknown as Reflector);

  beforeEach(() => {
    reflector.getAllAndOverride.mockReset();
  });

  it('permite el acceso cuando el usuario tiene uno de los roles requeridos', () => {
    reflector.getAllAndOverride.mockReturnValue(['ADMIN']);
    const request = { user: { roles: ['ADMIN'] } };

    expect(guard.canActivate(crearContexto(request))).toBe(true);
  });

  it('rechaza el acceso cuando el usuario no tiene el rol requerido', () => {
    reflector.getAllAndOverride.mockReturnValue(['USER_RRHH']);
    const request = { user: { roles: ['ADMIN'] } };

    expect(() => guard.canActivate(crearContexto(request))).toThrow(
      ForbiddenException,
    );
  });

  it('permite el acceso cuando no hay roles declarados', () => {
    reflector.getAllAndOverride.mockReturnValue(undefined);
    const request = { user: { roles: ['USER'] } };

    expect(guard.canActivate(crearContexto(request))).toBe(true);
  });

  it('exige una sesión autenticada cuando hay roles declarados', () => {
    reflector.getAllAndOverride.mockReturnValue(['ADMIN']);

    expect(() => guard.canActivate(crearContexto({}))).toThrow(
      UnauthorizedException,
    );
  });
});

describe('JwtAuthGuard', () => {
  const jwt = {
    verifyAsync: jest.fn(),
  };

  const prisma = {
    usuario: {
      findFirst: jest.fn(),
    },
  };

  const guard = new JwtAuthGuard(
    jwt as unknown as JwtService,
    prisma as unknown as PrismaService,
  );

  beforeEach(() => {
    jwt.verifyAsync.mockReset();
    prisma.usuario.findFirst.mockReset();
  });

  it('valida el token y carga el usuario activo con sus roles', async () => {
    jwt.verifyAsync.mockResolvedValue({
      sub: 'usuario-1',
      username: 'admin',
      roles: ['ADMIN'],
    });
    prisma.usuario.findFirst.mockResolvedValue(usuario);

    const request = crearRequest('token-valido');

    await expect(guard.canActivate(crearContexto(request))).resolves.toBe(true);

    expect(prisma.usuario.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id: 'usuario-1',
          activo: true,
          eliminado_en: null,
        },
      }),
    );
    expect((request as { user?: { roles: string[] } }).user).toEqual(
      expect.objectContaining({
        id: 'usuario-1',
        username: 'admin',
        roles: ['ADMIN'],
      }),
    );
  });

  it('rechaza una solicitud sin cabecera Authorization', async () => {
    const request = crearRequest();

    await expect(guard.canActivate(crearContexto(request))).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    expect(jwt.verifyAsync).not.toHaveBeenCalled();
  });

  it('rechaza un token inválido o expirado', async () => {
    jwt.verifyAsync.mockRejectedValue(new Error('jwt expired'));

    await expect(
      guard.canActivate(crearContexto(crearRequest('token-invalido'))),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rechaza un token de un usuario inactivo o eliminado', async () => {
    jwt.verifyAsync.mockResolvedValue({
      sub: 'usuario-1',
      username: 'admin',
      roles: ['ADMIN'],
    });
    prisma.usuario.findFirst.mockResolvedValue(null);

    await expect(
      guard.canActivate(crearContexto(crearRequest('token-valido'))),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });
});

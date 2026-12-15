import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';
import { PrismaService } from '../prisma.service';
import { ROLES_KEY } from './auth.decorators';
import type { AccessTokenPayload, RoleCode, SessionUser } from './auth.types';

type AuthenticatedRequest = Request & { user?: SessionUser };

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const authorization = request.header('authorization');

    if (!authorization?.startsWith('Bearer ')) {
      throw new UnauthorizedException('Token de acceso requerido');
    }

    const token = authorization.slice('Bearer '.length).trim();

    if (!token) {
      throw new UnauthorizedException('Token de acceso requerido');
    }

    let payload: AccessTokenPayload;

    try {
      payload = await this.jwtService.verifyAsync<AccessTokenPayload>(token);
    } catch {
      throw new UnauthorizedException('Token de acceso inválido o expirado');
    }

    if (typeof payload.sub !== 'string') {
      throw new UnauthorizedException('Token de acceso inválido');
    }

    const usuario = await this.prisma.usuario.findFirst({
      where: {
        id: payload.sub,
        activo: true,
        eliminado_en: null,
      },
      include: {
        departamento: {
          select: {
            id: true,
            codigo: true,
            nombre: true,
          },
        },
        usuario_rol: {
          include: {
            rol: true,
          },
        },
      },
    });

    if (!usuario) {
      throw new UnauthorizedException('Usuario no disponible');
    }

    const roles = usuario.usuario_rol
      .filter((asignacion) => asignacion.rol.activo)
      .map((asignacion) => asignacion.rol.codigo as RoleCode);

    request.user = {
      id: usuario.id,
      username: usuario.username,
      nombres: usuario.nombres,
      apellidos: usuario.apellidos,
      cargo: usuario.cargo,
      email: usuario.email,
      departamento: usuario.departamento,
      roles: Array.from(new Set(roles)),
      debe_cambiar_password: usuario.debe_cambiar_password,
    };

    return true;
  }
}

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<RoleCode[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (!requiredRoles || requiredRoles.length === 0) {
      return true;
    }

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const user = request.user;

    if (!user) {
      throw new UnauthorizedException('Sesión requerida');
    }

    if (!requiredRoles.some((role) => user.roles.includes(role))) {
      throw new ForbiddenException('No tienes permisos para acceder a este recurso');
    }

    return true;
  }
}

import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { createHash, randomBytes } from 'node:crypto';
import { registrarAuditoria } from '../common/auditoria';
import { PrismaService } from '../prisma.service';
import type {
  AccessTokenPayload,
  AuthSession,
  RoleCode,
  SessionUser,
} from './auth.types';
import {
  hashPassword,
  verifyPassword as verificarPassword,
} from './password';

const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MS = 10 * 60 * 1000;
const REFRESH_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;

type UsuarioConRelaciones = {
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

@Injectable()
export class AuthService {
  static readonly REFRESH_COOKIE = 'rrhh_refresh';
  static readonly REFRESH_TTL_MS = REFRESH_TOKEN_TTL_MS;

  private readonly dummyHashPromise = hashPassword('dummy-password-for-timing');

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
  ) {}

  async login(username: string, password: string): Promise<AuthSession & { refreshToken: string }> {
    const normalizedUsername = username.trim();
    const usuario = await this.prisma.usuario.findFirst({
      where: {
        username: {
          equals: normalizedUsername,
          mode: 'insensitive',
        },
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
      await verificarPassword(await this.dummyHashPromise, password);
      throw new UnauthorizedException('Credenciales inválidas');
    }

    if (!usuario.activo) {
      await verificarPassword(usuario.password_hash, password);
      throw new UnauthorizedException('Credenciales inválidas');
    }

    const now = new Date();

    if (usuario.bloqueado_hasta && usuario.bloqueado_hasta > now) {
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((usuario.bloqueado_hasta.getTime() - now.getTime()) / 1000),
      );

      throw new HttpException(
        {
          statusCode: HttpStatus.LOCKED,
          message: 'Cuenta bloqueada temporalmente por demasiados intentos fallidos',
          retryAfterSeconds,
        },
        HttpStatus.LOCKED,
      );
    }

    if (usuario.bloqueado_hasta && usuario.bloqueado_hasta <= now) {
      await this.prisma.usuario.update({
        where: { id: usuario.id },
        data: {
          intentos_fallidos: 0,
          bloqueado_hasta: null,
        },
      });
      usuario.intentos_fallidos = 0;
      usuario.bloqueado_hasta = null;
    }

    const passwordOk = await verificarPassword(usuario.password_hash, password);

    if (!passwordOk) {
      return this.registerFailedAttempt(usuario.id);
    }

    const refreshToken = this.generateRefreshToken();
    const refreshTokenHash = this.hashToken(refreshToken);
    const refreshExpiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL_MS);

    const authenticatedUser = await this.prisma.$transaction(async (tx) => {
      const updatedUser = await tx.usuario.update({
        where: { id: usuario.id },
        data: {
          intentos_fallidos: 0,
          bloqueado_hasta: null,
          ultimo_acceso_en: now,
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

      await tx.refresh_token.create({
        data: {
          usuario_id: usuario.id,
          token_hash: refreshTokenHash,
          expira_en: refreshExpiresAt,
        },
      });

      return updatedUser;
    });

    const sessionUser = this.toSessionUser(authenticatedUser);
    const accessToken = await this.issueAccessToken(sessionUser);

    return {
      accessToken,
      refreshToken,
      user: sessionUser,
    };
  }

  async refresh(refreshToken: string): Promise<{
    session: AuthSession;
    refreshToken: string;
  }> {
    const tokenHash = this.hashToken(refreshToken);
    const storedToken = await this.prisma.refresh_token.findUnique({
      where: { token_hash: tokenHash },
      include: {
        usuario: {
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
        },
      },
    });

    if (!storedToken) {
      throw new UnauthorizedException('Sesión no válida');
    }

    if (storedToken.revocado_en) {
      await this.prisma.refresh_token.updateMany({
        where: {
          usuario_id: storedToken.usuario_id,
          revocado_en: null,
        },
        data: {
          revocado_en: new Date(),
        },
      });

      throw new UnauthorizedException('Sesión no válida');
    }

    if (storedToken.expira_en <= new Date()) {
      await this.prisma.refresh_token.update({
        where: { id: storedToken.id },
        data: { revocado_en: new Date() },
      });

      throw new UnauthorizedException('Sesión expirada');
    }

    if (!storedToken.usuario.activo || storedToken.usuario.eliminado_en) {
      await this.prisma.refresh_token.update({
        where: { id: storedToken.id },
        data: { revocado_en: new Date() },
      });

      throw new UnauthorizedException('Usuario no disponible');
    }

    const newRefreshToken = this.generateRefreshToken();
    const newTokenHash = this.hashToken(newRefreshToken);
    const newExpiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL_MS);

    await this.prisma.$transaction(async (tx) => {
      const newStoredToken = await tx.refresh_token.create({
        data: {
          usuario_id: storedToken.usuario_id,
          token_hash: newTokenHash,
          expira_en: newExpiresAt,
        },
        select: {
          id: true,
        },
      });

      const revoked = await tx.refresh_token.updateMany({
        where: {
          id: storedToken.id,
          revocado_en: null,
        },
        data: {
          revocado_en: new Date(),
          reemplazado_por: newStoredToken.id,
        },
      });

      if (revoked.count !== 1) {
        throw new UnauthorizedException('Sesión no válida');
      }
    });

    const sessionUser = this.toSessionUser(storedToken.usuario);
    const accessToken = await this.issueAccessToken(sessionUser);

    return {
      session: {
        accessToken,
        user: sessionUser,
      },
      refreshToken: newRefreshToken,
    };
  }

  async cambiarPassword(
    usuarioId: string,
    passwordActual: string,
    passwordNueva: string,
    ip?: string | null,
  ): Promise<void> {
    const usuario = await this.prisma.usuario.findFirst({
      where: {
        id: usuarioId,
        activo: true,
        eliminado_en: null,
      },
      select: {
        id: true,
        password_hash: true,
      },
    });

    if (!usuario) {
      throw new UnauthorizedException('Usuario no disponible');
    }

    const actualOk = await verificarPassword(usuario.password_hash, passwordActual);

    if (!actualOk) {
      throw new BadRequestException('La contraseña actual no es correcta');
    }

    const igual = await verificarPassword(usuario.password_hash, passwordNueva);

    if (igual) {
      throw new BadRequestException('La nueva contraseña debe ser diferente a la actual');
    }

    const passwordHash = await hashPassword(passwordNueva);

    await this.prisma.$transaction(async (tx) => {
      await tx.usuario.update({
        where: { id: usuario.id },
        data: {
          password_hash: passwordHash,
          debe_cambiar_password: false,
          intentos_fallidos: 0,
          bloqueado_hasta: null,
        },
      });

      await tx.refresh_token.updateMany({
        where: {
          usuario_id: usuario.id,
          revocado_en: null,
        },
        data: {
          revocado_en: new Date(),
        },
      });

      await registrarAuditoria(tx, {
        usuario_id: usuario.id,
        entidad: 'usuario',
        entidad_id: usuario.id,
        accion: 'CAMBIAR_PASSWORD',
        datos_nuevos: {
          debe_cambiar_password: false,
          sesiones_revocadas: true,
        },
        ip,
      });
    });
  }

  async logout(refreshToken: string): Promise<void> {
    await this.prisma.refresh_token.updateMany({
      where: {
        token_hash: this.hashToken(refreshToken),
        revocado_en: null,
      },
      data: {
        revocado_en: new Date(),
      },
    });
  }

  private async registerFailedAttempt(usuarioId: string): Promise<never> {
    const updatedUser = await this.prisma.usuario.update({
      where: { id: usuarioId },
      data: {
        intentos_fallidos: {
          increment: 1,
        },
      },
      select: {
        intentos_fallidos: true,
      },
    });

    if (updatedUser.intentos_fallidos >= MAX_FAILED_ATTEMPTS) {
      const blockedUntil = new Date(Date.now() + LOCKOUT_MS);

      await this.prisma.usuario.update({
        where: { id: usuarioId },
        data: {
          bloqueado_hasta: blockedUntil,
        },
      });

      throw new HttpException(
        {
          statusCode: HttpStatus.LOCKED,
          message: 'Cuenta bloqueada temporalmente por demasiados intentos fallidos',
          retryAfterSeconds: Math.ceil(LOCKOUT_MS / 1000),
        },
        HttpStatus.LOCKED,
      );
    }

    throw new UnauthorizedException('Credenciales inválidas');
  }

  private generateRefreshToken(): string {
    return randomBytes(48).toString('base64url');
  }

  private hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  private issueAccessToken(user: SessionUser): Promise<string> {
    const payload: AccessTokenPayload = {
      sub: user.id,
      username: user.username,
      roles: user.roles,
    };

    return this.jwtService.signAsync(payload);
  }

  private toSessionUser(usuario: UsuarioConRelaciones): SessionUser {
    const roles = usuario.usuario_rol
      .filter((asignacion) => asignacion.rol.activo)
      .map((asignacion) => asignacion.rol.codigo as RoleCode);

    return {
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
  }
}

import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Patch,
  Post,
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { obtenerIpSolicitud } from '../common/auditoria';
import { CurrentUser } from './auth.decorators';
import { JwtAuthGuard } from './auth.guards';
import { AuthService } from './auth.service';
import type { AuthSession, SessionUser } from './auth.types';
import { CambiarPasswordDto } from './dto/cambiar-password.dto';
import { LoginDto } from './dto/login.dto';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(
    @Body() dto: LoginDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<AuthSession> {
    const { refreshToken, ...session } = await this.authService.login(
      dto.username,
      dto.password,
    );

    this.setRefreshCookie(response, refreshToken);
    return session;
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  async refresh(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<AuthSession> {
    const refreshToken = request.cookies?.[AuthService.REFRESH_COOKIE];

    if (!refreshToken || typeof refreshToken !== 'string') {
      throw new UnauthorizedException('Sesión no válida');
    }

    const result = await this.authService.refresh(refreshToken);
    this.setRefreshCookie(response, result.refreshToken);

    return result.session;
  }

  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  async logout(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    const refreshToken = request.cookies?.[AuthService.REFRESH_COOKIE];

    if (refreshToken && typeof refreshToken === 'string') {
      await this.authService.logout(refreshToken);
    }

    response.clearCookie(AuthService.REFRESH_COOKIE, this.refreshCookieOptions());
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  me(@CurrentUser() user: SessionUser): SessionUser {
    return user;
  }

  @Patch('password')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.NO_CONTENT)
  async cambiarPassword(
    @CurrentUser() user: SessionUser,
    @Body() dto: CambiarPasswordDto,
    @Req() request: Request,
  ): Promise<void> {
    await this.authService.cambiarPassword(
      user.id,
      dto.password_actual,
      dto.password_nueva,
      obtenerIpSolicitud(request),
    );
  }

  private setRefreshCookie(response: Response, refreshToken: string): void {
    response.cookie(AuthService.REFRESH_COOKIE, refreshToken, {
      ...this.refreshCookieOptions(),
      maxAge: AuthService.REFRESH_TTL_MS,
    });
  }

  private refreshCookieOptions() {
    return {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax' as const,
      path: '/api/auth',
    };
  }
}

import { Controller, Get, UseGuards } from '@nestjs/common';
import { CurrentUser, Roles } from './auth/auth.decorators';
import { JwtAuthGuard, RolesGuard } from './auth/auth.guards';
import type { SessionUser } from './auth/auth.types';

@Controller('panel')
@UseGuards(JwtAuthGuard, RolesGuard)
export class PanelController {
  @Get('usuario')
  usuario(@CurrentUser() user: SessionUser) {
    return {
      panel: 'usuario',
      message: 'Acceso al panel de funcionario confirmado',
      user,
    };
  }

  @Get('aprobador')
  @Roles('USER_APROBADOR')
  aprobador(@CurrentUser() user: SessionUser) {
    return {
      panel: 'aprobador',
      message: 'Acceso al panel de aprobador confirmado',
      user,
    };
  }

  @Get('rrhh')
  @Roles('USER_RRHH')
  rrhh(@CurrentUser() user: SessionUser) {
    return {
      panel: 'rrhh',
      message: 'Acceso al panel operativo de RRHH confirmado',
      user,
    };
  }

  @Get('admin')
  @Roles('ADMIN')
  admin(@CurrentUser() user: SessionUser) {
    return {
      panel: 'admin',
      message: 'Acceso al panel de administración confirmado',
      user,
    };
  }
}

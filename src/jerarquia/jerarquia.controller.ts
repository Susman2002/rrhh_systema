import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { CurrentUser, Roles } from '../auth/auth.decorators';
import { JwtAuthGuard, RolesGuard } from '../auth/auth.guards';
import type { SessionUser } from '../auth/auth.types';
import { obtenerIpSolicitud } from '../common/auditoria';
import { AsignarSupervisorDto } from './dto/asignar-supervisor.dto';
import { JerarquiaService } from './jerarquia.service';

@Controller('jerarquia')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN', 'USER_RRHH')
export class JerarquiaController {
  constructor(private readonly jerarquiaService: JerarquiaService) {}

  @Get('usuarios')
  listarUsuarios() {
    return this.jerarquiaService.listarUsuarios();
  }

  @Post('asignaciones')
  asignarSupervisor(
    @Body() dto: AsignarSupervisorDto,
    @CurrentUser() user: SessionUser,
    @Req() request: Request,
  ) {
    return this.jerarquiaService.asignarSupervisor(
      dto,
      user.id,
      obtenerIpSolicitud(request),
    );
  }

  @Get('usuarios/:id/subordinados')
  listarSubordinados(@Param('id', ParseUUIDPipe) id: string) {
    return this.jerarquiaService.listarSubordinados(id);
  }
}

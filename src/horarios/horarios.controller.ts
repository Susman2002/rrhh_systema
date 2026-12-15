import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { CurrentUser, Roles } from '../auth/auth.decorators';
import { JwtAuthGuard, RolesGuard } from '../auth/auth.guards';
import type { SessionUser } from '../auth/auth.types';
import { obtenerIpSolicitud } from '../common/auditoria';
import { ActualizarHorarioDto } from './dto/actualizar-horario.dto';
import { AsignarHorarioDto } from './dto/asignar-horario.dto';
import { CrearHorarioDto } from './dto/crear-horario.dto';
import { HorariosService } from './horarios.service';

@Controller('horarios')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN', 'USER_RRHH')
export class HorariosController {
  constructor(private readonly horariosService: HorariosService) {}

  @Get()
  listar() {
    return this.horariosService.listar();
  }

  @Post()
  crear(@Body() dto: CrearHorarioDto, @CurrentUser() user: SessionUser) {
    return this.horariosService.crear(dto, user.id);
  }

  @Get('usuarios')
  listarUsuarios() {
    return this.horariosService.listarUsuarios();
  }

  @Post('asignaciones')
  asignar(
    @Body() dto: AsignarHorarioDto,
    @CurrentUser() user: SessionUser,
    @Req() request: Request,
  ) {
    return this.horariosService.asignar(
      dto,
      user.id,
      obtenerIpSolicitud(request),
    );
  }

  @Get('usuarios/:id/historial')
  listarHistorial(@Param('id', ParseUUIDPipe) id: string) {
    return this.horariosService.listarHistorial(id);
  }

  @Patch(':id')
  actualizar(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ActualizarHorarioDto,
  ) {
    return this.horariosService.actualizar(id, dto);
  }

  @Patch(':id/desactivar')
  desactivar(@Param('id', ParseUUIDPipe) id: string) {
    return this.horariosService.desactivar(id);
  }

  @Patch(':id/activar')
  activar(@Param('id', ParseUUIDPipe) id: string) {
    return this.horariosService.activar(id);
  }
}

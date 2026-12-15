import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser, Roles } from '../auth/auth.decorators';
import { JwtAuthGuard, RolesGuard } from '../auth/auth.guards';
import type { SessionUser } from '../auth/auth.types';
import { ActualizarGestionDto } from './dto/actualizar-gestion.dto';
import { CrearGestionDto } from './dto/crear-gestion.dto';
import { GestionesService } from './gestiones.service';

@Controller('gestiones')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN', 'USER_RRHH')
export class GestionesController {
  constructor(private readonly gestionesService: GestionesService) {}

  @Get()
  listar() {
    return this.gestionesService.listar();
  }

  @Post()
  crear(@Body() dto: CrearGestionDto, @CurrentUser() user: SessionUser) {
    return this.gestionesService.crear(dto, user.id);
  }

  @Patch(':anio')
  actualizar(
    @Param('anio', ParseIntPipe) anio: number,
    @Body() dto: ActualizarGestionDto,
  ) {
    return this.gestionesService.actualizar(anio, dto);
  }

  @Patch(':anio/activar')
  activar(@Param('anio', ParseIntPipe) anio: number) {
    return this.gestionesService.activar(anio);
  }

  @Patch(':anio/desactivar')
  desactivar(@Param('anio', ParseIntPipe) anio: number) {
    return this.gestionesService.desactivar(anio);
  }

  @Patch(':anio/cerrar')
  cerrar(@Param('anio', ParseIntPipe) anio: number) {
    return this.gestionesService.cerrar(anio);
  }
}

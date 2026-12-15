import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser, Roles } from '../auth/auth.decorators';
import { JwtAuthGuard, RolesGuard } from '../auth/auth.guards';
import type { SessionUser } from '../auth/auth.types';
import { DepartamentosService } from './departamentos.service';
import { ActualizarDepartamentoDto } from './dto/actualizar-departamento.dto';
import { CrearDepartamentoDto } from './dto/crear-departamento.dto';

@Controller('departamentos')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN', 'USER_RRHH')
export class DepartamentosController {
  constructor(private readonly departamentosService: DepartamentosService) {}

  @Get()
  listar() {
    return this.departamentosService.listar();
  }

  @Post()
  crear(
    @Body() dto: CrearDepartamentoDto,
    @CurrentUser() user: SessionUser,
  ) {
    return this.departamentosService.crear(dto, user.id);
  }

  @Patch(':id')
  actualizar(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ActualizarDepartamentoDto,
  ) {
    return this.departamentosService.actualizar(id, dto);
  }

  @Patch(':id/desactivar')
  desactivar(@Param('id', ParseUUIDPipe) id: string) {
    return this.departamentosService.desactivar(id);
  }

  @Patch(':id/activar')
  activar(@Param('id', ParseUUIDPipe) id: string) {
    return this.departamentosService.activar(id);
  }
}

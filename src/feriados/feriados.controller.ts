import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser, Roles } from '../auth/auth.decorators';
import { JwtAuthGuard, RolesGuard } from '../auth/auth.guards';
import type { SessionUser } from '../auth/auth.types';
import { ActualizarFeriadoDto } from './dto/actualizar-feriado.dto';
import { CrearFeriadoDto } from './dto/crear-feriado.dto';
import { FeriadosService } from './feriados.service';

@Controller('feriados')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN', 'USER_RRHH')
export class FeriadosController {
  constructor(private readonly feriadosService: FeriadosService) {}

  @Get()
  listar(@Query('anio') anio?: string) {
    return this.feriadosService.listar(anio);
  }

  @Post()
  crear(@Body() dto: CrearFeriadoDto, @CurrentUser() user: SessionUser) {
    return this.feriadosService.crear(dto, user.id);
  }

  @Patch(':id')
  actualizar(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ActualizarFeriadoDto,
  ) {
    return this.feriadosService.actualizar(id, dto);
  }

  @Patch(':id/desactivar')
  desactivar(@Param('id', ParseUUIDPipe) id: string) {
    return this.feriadosService.desactivar(id);
  }

  @Patch(':id/activar')
  activar(@Param('id', ParseUUIDPipe) id: string) {
    return this.feriadosService.activar(id);
  }
}

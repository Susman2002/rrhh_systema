import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  UseGuards,
} from '@nestjs/common';
import { Roles } from '../auth/auth.decorators';
import { JwtAuthGuard, RolesGuard } from '../auth/auth.guards';
import { ActualizarEscalaDto } from './dto/actualizar-escala.dto';
import { EscalasService } from './escalas.service';

@Controller('escalas')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN', 'USER_RRHH')
export class EscalasController {
  constructor(private readonly escalasService: EscalasService) {}

  @Get()
  listar() {
    return this.escalasService.listar();
  }

  @Patch(':id')
  actualizar(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ActualizarEscalaDto,
  ) {
    return this.escalasService.actualizar(id, dto);
  }

  @Patch(':id/desactivar')
  desactivar(@Param('id', ParseIntPipe) id: number) {
    return this.escalasService.desactivar(id);
  }

  @Patch(':id/activar')
  activar(@Param('id', ParseIntPipe) id: number) {
    return this.escalasService.activar(id);
  }
}

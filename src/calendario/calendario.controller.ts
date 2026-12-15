import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { Roles } from '../auth/auth.decorators';
import { JwtAuthGuard, RolesGuard } from '../auth/auth.guards';
import { CalendarioService } from './calendario.service';
import { CalcularDiasHabilesDto } from './dto/calcular-dias-habiles.dto';

@Controller('calendario')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN', 'USER_RRHH')
export class CalendarioController {
  constructor(private readonly calendarioService: CalendarioService) {}

  @Get('dias-habiles')
  calcularDiasHabiles(@Query() dto: CalcularDiasHabilesDto) {
    return this.calendarioService.calcularDiasHabiles(dto);
  }
}

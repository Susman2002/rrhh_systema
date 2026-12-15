import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { HorariosController } from './horarios.controller';
import { HorariosService } from './horarios.service';

@Module({
  imports: [AuthModule],
  controllers: [HorariosController],
  providers: [HorariosService],
})
export class HorariosModule {}

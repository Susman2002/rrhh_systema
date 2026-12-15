import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { EscalasController } from './escalas.controller';
import { EscalasService } from './escalas.service';

@Module({
  imports: [AuthModule],
  controllers: [EscalasController],
  providers: [EscalasService],
})
export class EscalasModule {}

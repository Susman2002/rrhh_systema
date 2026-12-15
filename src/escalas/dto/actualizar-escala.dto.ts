import { IsOptional, IsString, MaxLength } from 'class-validator';

export class ActualizarEscalaDto {
  @IsOptional()
  @IsString()
  @MaxLength(255)
  observacion?: string | null;
}

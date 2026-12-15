import { IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';

export class ActualizarDepartamentoDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(20)
  codigo?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  nombre?: string;

  @IsOptional()
  @IsUUID('4')
  padre_id?: string | null;
}

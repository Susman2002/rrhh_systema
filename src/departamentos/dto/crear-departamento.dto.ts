import { IsOptional, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';

export class CrearDepartamentoDto {
  @IsString()
  @MinLength(1)
  @MaxLength(20)
  codigo!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(120)
  nombre!: string;

  @IsOptional()
  @IsUUID('4')
  padre_id?: string | null;
}

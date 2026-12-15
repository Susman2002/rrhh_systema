import {
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

const FECHA_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export class ActualizarGestionDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  nombre?: string;

  @IsOptional()
  @IsString()
  @Matches(FECHA_REGEX, { message: 'fecha_inicio debe tener formato YYYY-MM-DD' })
  fecha_inicio?: string;

  @IsOptional()
  @IsString()
  @Matches(FECHA_REGEX, { message: 'fecha_fin debe tener formato YYYY-MM-DD' })
  fecha_fin?: string;
}

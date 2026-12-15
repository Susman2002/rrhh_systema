import {
  IsInt,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

const FECHA_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export class CrearGestionDto {
  @IsInt()
  @Min(2000)
  @Max(2100)
  anio!: number;

  @IsString()
  @MinLength(1)
  @MaxLength(80)
  nombre!: string;

  @IsString()
  @Matches(FECHA_REGEX, { message: 'fecha_inicio debe tener formato YYYY-MM-DD' })
  fecha_inicio!: string;

  @IsString()
  @Matches(FECHA_REGEX, { message: 'fecha_fin debe tener formato YYYY-MM-DD' })
  fecha_fin!: string;
}

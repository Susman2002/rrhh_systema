import {
  ArrayMaxSize,
  ArrayNotEmpty,
  ArrayUnique,
  IsArray,
  IsInt,
  IsNumber,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

const HORA_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

export class CrearHorarioDto {
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  nombre!: string;

  @IsString()
  @Matches(HORA_REGEX, { message: 'hora_entrada debe tener formato HH:mm' })
  hora_entrada!: string;

  @IsString()
  @Matches(HORA_REGEX, { message: 'hora_salida debe tener formato HH:mm' })
  hora_salida!: string;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  @Max(24)
  horas_jornada!: number;

  @IsInt()
  @Min(0)
  @Max(60)
  tolerancia_minutos!: number;

  @IsArray()
  @ArrayNotEmpty()
  @ArrayUnique()
  @ArrayMaxSize(7)
  @IsInt({ each: true })
  @Min(1, { each: true })
  @Max(7, { each: true })
  dias_laborables!: number[];
}

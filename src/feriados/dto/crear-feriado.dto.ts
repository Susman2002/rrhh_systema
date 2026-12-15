import {
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CrearFeriadoDto {
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'fecha debe tener formato YYYY-MM-DD',
  })
  fecha!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(150)
  descripcion!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(60)
  ambito!: string;
}

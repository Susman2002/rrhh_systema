import {
  ArrayNotEmpty,
  ArrayUnique,
  IsArray,
  IsIn,
} from 'class-validator';
import { ROLE_CODES, type RoleCode } from '../../auth/auth.types';

export class ActualizarRolesDto {
  @IsArray()
  @ArrayNotEmpty()
  @ArrayUnique()
  @IsIn(ROLE_CODES, { each: true })
  roles!: RoleCode[];
}

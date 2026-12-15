export type RoleCode = 'USER' | 'USER_APROBADOR' | 'USER_RRHH' | 'ADMIN';

export const ROLE_CODES: RoleCode[] = [
  'USER',
  'USER_APROBADOR',
  'USER_RRHH',
  'ADMIN',
];

export type SessionUser = {
  id: string;
  username: string;
  nombres: string;
  apellidos: string;
  cargo: string;
  email: string | null;
  departamento: {
    id: string;
    codigo: string;
    nombre: string;
  };
  roles: RoleCode[];
  debe_cambiar_password: boolean;
};

export type AccessTokenPayload = {
  sub: string;
  username: string;
  roles: RoleCode[];
};

export type AuthSession = {
  accessToken: string;
  user: SessionUser;
};

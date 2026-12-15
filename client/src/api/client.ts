export type RoleCode = 'USER' | 'USER_APROBADOR' | 'USER_RRHH' | 'ADMIN';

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

export type AuthSession = {
  accessToken: string;
  user: SessionUser;
};

type ErrorPayload = {
  message?: string | string[];
  retryAfterSeconds?: number;
};

export class ApiError extends Error {
  readonly status: number;
  readonly payload: unknown;

  constructor(message: string, status: number, payload: unknown = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.payload = payload;
  }
}

let accessToken: string | null = null;
let refreshPromise: Promise<AuthSession | null> | null = null;
let sessionExpiredHandler: (() => void) | null = null;

export function setSessionExpiredHandler(handler: (() => void) | null): void {
  sessionExpiredHandler = handler;
}

async function toApiError(response: Response): Promise<ApiError> {
  let payload: unknown = null;

  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  const errorPayload = payload as ErrorPayload | null;
  const rawMessage = errorPayload?.message;
  const message = Array.isArray(rawMessage)
    ? rawMessage.join(', ')
    : rawMessage ?? 'No se pudo completar la solicitud';

  return new ApiError(message, response.status, payload);
}

async function performRefresh(): Promise<AuthSession | null> {
  try {
    const response = await fetch('/api/auth/refresh', {
      method: 'POST',
      credentials: 'include',
    });

    if (!response.ok) {
      accessToken = null;
      return null;
    }

    const session = (await response.json()) as AuthSession;
    accessToken = session.accessToken;
    return session;
  } catch {
    accessToken = null;
    return null;
  }
}

export function refreshSession(): Promise<AuthSession | null> {
  if (!refreshPromise) {
    refreshPromise = performRefresh().finally(() => {
      refreshPromise = null;
    });
  }

  return refreshPromise;
}

export async function login(username: string, password: string): Promise<AuthSession> {
  const response = await fetch('/api/auth/login', {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ username, password }),
  });

  if (!response.ok) {
    throw await toApiError(response);
  }

  const session = (await response.json()) as AuthSession;
  accessToken = session.accessToken;
  return session;
}

export async function cambiarPassword(
  passwordActual: string,
  passwordNueva: string,
): Promise<void> {
  await apiFetch<void>('/api/auth/password', {
    method: 'PATCH',
    body: JSON.stringify({
      password_actual: passwordActual,
      password_nueva: passwordNueva,
    }),
  });
}

export async function logout(): Promise<void> {
  try {
    await fetch('/api/auth/logout', {
      method: 'POST',
      credentials: 'include',
    });
  } finally {
    accessToken = null;
  }
}

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);

  if (accessToken) {
    headers.set('Authorization', `Bearer ${accessToken}`);
  }

  if (init.body && typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  let response = await fetch(path, {
    ...init,
    headers,
    credentials: 'include',
  });

  if (response.status === 401 && accessToken) {
    let session: AuthSession | null = null;

    try {
      session = await refreshSession();
    } catch {
      session = null;
    }

    if (!session) {
      accessToken = null;
      sessionExpiredHandler?.();
      throw new ApiError('Tu sesión expiró. Vuelve a iniciar sesión.', 401);
    }

    headers.set('Authorization', `Bearer ${session.accessToken}`);
    response = await fetch(path, {
      ...init,
      headers,
      credentials: 'include',
    });

    if (response.status === 401) {
      accessToken = null;
      sessionExpiredHandler?.();
      throw new ApiError('Tu sesión expiró. Vuelve a iniciar sesión.', 401);
    }
  }

  if (!response.ok) {
    throw await toApiError(response);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}

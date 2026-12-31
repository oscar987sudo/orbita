import type { Request, Response } from 'express';
import { extractAdminToken, isValidAdminToken } from '../localAdmin.ts';
import { extractUserToken, getUserByToken, type PublicLocalUser } from '../localUsers.ts';

export interface VerifiedUser {
  uid: string;
  email: string;
  displayName: string;
  emailVerified: boolean;
  isAdmin: boolean;
  authProvider?: string;
}

const LOCAL_ID_RE = /^[a-zA-Z0-9_-]{4,80}$/;

/**
 * Identidad del cliente.
 *
 * El chat principal exige una cuenta local y envía su token en Authorization;
 * el UID verificado se usa como clave de cuotas. El constructor /agente acepta
 * el mismo token y, por compatibilidad, el ID local del navegador.
 */
export function getLocalClientId(req: Request): string {
  const headerId = req.header('x-orbita-client')?.trim();
  if (headerId && LOCAL_ID_RE.test(headerId)) return headerId;
  const ip = req.ip || req.socket.remoteAddress || 'local';
  return `ip_${ip.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 48)}`;
}

function toVerifiedUser(user: PublicLocalUser): VerifiedUser {
  return {
    uid: user.uid,
    email: user.email,
    displayName: user.displayName,
    emailVerified: true,
    isAdmin: false,
    authProvider: 'local-password',
  };
}

export async function getRequestUser(req: Request): Promise<VerifiedUser | null> {
  const adminToken = extractAdminToken(req);
  if (isValidAdminToken(adminToken)) {
    return {
      uid: 'local-admin',
      email: 'admin@orbita.local',
      displayName: 'Administrador local',
      emailVerified: true,
      isAdmin: true,
      authProvider: 'local-admin',
    };
  }

  const userToken = extractUserToken(req);
  const localUser = getUserByToken(userToken);
  if (localUser) return toVerifiedUser(localUser);

  // Compatibilidad con el constructor si el cliente solo envía x-orbita-client.
  const clientId = getLocalClientId(req);
  if (clientId.startsWith('orb_')) {
    return {
      uid: clientId,
      email: '',
      displayName: 'Usuario local',
      emailVerified: true,
      isAdmin: false,
      authProvider: 'local-client',
    };
  }
  return null;
}

export async function requireAuth(req: Request, res: Response): Promise<VerifiedUser | null> {
  const user = await getRequestUser(req);
  if (!user) {
    res.status(401).json({
      error: 'Debes iniciar sesión con tu correo y contraseña locales para usar Órbita.',
      code: 'LOCAL_AUTH_REQUIRED',
    });
    return null;
  }
  return user;
}

export async function requireAdmin(req: Request, res: Response): Promise<VerifiedUser | null> {
  const adminToken = extractAdminToken(req);
  if (isValidAdminToken(adminToken)) {
    return {
      uid: 'local-admin',
      email: 'admin@orbita.local',
      displayName: 'Administrador local',
      emailVerified: true,
      isAdmin: true,
      authProvider: 'local-admin',
    };
  }
  const user = await requireAuth(req, res);
  if (!user) return null;
  if (!user.isAdmin) {
    res.status(403).json({
      error:
        'Acceso de administrador requerido. Inicia sesión en /admin con la contraseña local del servidor.',
    });
    return null;
  }
  return user;
}

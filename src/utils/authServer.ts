import crypto from 'node:crypto';
import { deriveUserNameFromEmail } from './jarvisLogic.ts';

export const DEFAULT_ADMIN_EMAIL = 'philipeuna@gmail.com';
const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours

export interface PasswordHashRecord {
  salt: string;
  hash: string;
}

export interface ServerSessionRecord {
  token: string;
  email: string;
  name: string;
  loggedInAt: string;
  expiresAt: number;
}

export function hashPasswordScrypt(password: string): PasswordHashRecord {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash: derived };
}

export function verifyPasswordScrypt(
  password: string,
  record: PasswordHashRecord,
): boolean {
  const derived = crypto.scryptSync(password, record.salt, 64);
  const stored = Buffer.from(record.hash, 'hex');
  if (derived.length !== stored.length) return false;
  return crypto.timingSafeEqual(derived, stored);
}

function timingSafeStringEqual(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

export interface AuthStoreOptions {
  getEnvEmail?: () => string | undefined;
  getEnvPassword?: () => string | undefined;
}

export class JarvisAuthStore {
  private claimedEmail: string | null = null;
  private claimedPasswordHash: PasswordHashRecord | null = null;
  private sessions = new Map<string, ServerSessionRecord>();
  private getEnvEmail: () => string | undefined;
  private getEnvPassword: () => string | undefined;

  constructor(options?: AuthStoreOptions) {
    this.getEnvEmail =
      options?.getEnvEmail ?? (() => process.env.JARVIS_AUTH_EMAIL);
    this.getEnvPassword =
      options?.getEnvPassword ?? (() => process.env.JARVIS_AUTH_PASSWORD);
  }

  getConfiguredEmail(): string {
    const envEmail = (this.getEnvEmail() || '').trim().toLowerCase();
    if (envEmail) return envEmail;
    if (this.claimedEmail) return this.claimedEmail;
    return DEFAULT_ADMIN_EMAIL;
  }

  hasEnvPassword(): boolean {
    return Boolean((this.getEnvPassword() || '').trim());
  }

  isConfigured(): boolean {
    return this.hasEnvPassword() || this.claimedPasswordHash !== null;
  }

  getStatus(): {
    configured: boolean;
    adminEmail: string;
    source: 'env' | 'claimed' | 'unclaimed';
  } {
    const source = this.hasEnvPassword()
      ? 'env'
      : this.claimedPasswordHash
        ? 'claimed'
        : 'unclaimed';
    return {
      configured: source !== 'unclaimed',
      adminEmail: this.getConfiguredEmail(),
      source,
    };
  }

  claimFirstRunCredentials(
    email: string,
    password: string,
  ): { ok: true; session: ServerSessionRecord } | { ok: false; status: number; error: string } {
    if (this.isConfigured()) {
      return {
        ok: false,
        status: 409,
        error: 'As credenciais de acesso já foram configuradas.',
      };
    }

    const normalizedEmail = email.trim().toLowerCase();
    const expectedEmail = this.getConfiguredEmail();
    if (normalizedEmail !== expectedEmail) {
      return {
        ok: false,
        status: 400,
        error: `Use o e-mail autorizado (${expectedEmail}) para concluir a configuração inicial.`,
      };
    }

    const cleanPassword = password.trim();
    if (cleanPassword.length < 6) {
      return {
        ok: false,
        status: 400,
        error: 'A senha deve conter pelo menos 6 caracteres.',
      };
    }

    this.claimedEmail = expectedEmail;
    this.claimedPasswordHash = hashPasswordScrypt(cleanPassword);

    const session = this.issueSession(expectedEmail);
    return { ok: true, session };
  }

  authenticate(
    email: string,
    password: string,
  ): { ok: true; session: ServerSessionRecord } | { ok: false; status: number; error: string } {
    if (!this.isConfigured()) {
      return {
        ok: false,
        status: 409,
        error: 'Defina a senha inicial de acesso antes de entrar.',
      };
    }

    const normalizedEmail = email.trim().toLowerCase();
    const expectedEmail = this.getConfiguredEmail();
    const emailMatches = timingSafeStringEqual(normalizedEmail, expectedEmail);

    let passwordMatches = false;
    const envPassword = (this.getEnvPassword() || '').trim();
    if (envPassword) {
      passwordMatches = timingSafeStringEqual(password, envPassword);
    } else if (this.claimedPasswordHash) {
      passwordMatches = verifyPasswordScrypt(password, this.claimedPasswordHash);
    }

    if (!emailMatches || !passwordMatches) {
      return {
        ok: false,
        status: 401,
        error: 'E-mail ou senha inválidos.',
      };
    }

    const session = this.issueSession(expectedEmail);
    return { ok: true, session };
  }

  verifyBearerToken(authHeader: string | undefined): ServerSessionRecord | null {
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return null;
    }
    const token = authHeader.slice('Bearer '.length).trim();
    if (!token) return null;

    const record = this.sessions.get(token);
    if (!record) return null;

    if (Date.now() > record.expiresAt) {
      this.sessions.delete(token);
      return null;
    }
    return record;
  }

  revokeBearerToken(authHeader: string | undefined): void {
    if (!authHeader || !authHeader.startsWith('Bearer ')) return;
    const token = authHeader.slice('Bearer '.length).trim();
    if (token) {
      this.sessions.delete(token);
    }
  }

  private issueSession(email: string): ServerSessionRecord {
    const token = crypto.randomBytes(32).toString('base64url');
    const now = Date.now();
    const session: ServerSessionRecord = {
      token,
      email,
      name: deriveUserNameFromEmail(email),
      loggedInAt: new Date(now).toISOString(),
      expiresAt: now + SESSION_TTL_MS,
    };
    this.sessions.set(token, session);
    return session;
  }
}

import crypto from 'crypto';
import { createClient } from '@supabase/supabase-js';
import type { NextFunction, Request, Response } from 'express';
import { getDatabase, saveDatabase } from './dataStore.ts';

// Ephemeral HMAC signing key (in-memory fallback if no env secret is provided)
const SESSION_SIGNING_KEY = crypto.randomBytes(32);
const TOKEN_TTL_MS = 1000 * 60 * 60 * 12; // 12 hours

export interface AuthenticatedAdmin {
  email: string;
  role: 'super_admin' | 'admin' | 'editor';
  mode: 'supabase' | 'local_preview';
}

declare global {
  namespace Express {
    interface Request {
      adminUser?: AuthenticatedAdmin;
    }
  }
}

export function isSupabaseAuthConfigured(): boolean {
  return Boolean(
    process.env.SUPABASE_URL?.trim() &&
      process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() &&
      process.env.VITE_SUPABASE_URL?.trim() &&
      process.env.VITE_SUPABASE_ANON_KEY?.trim(),
  );
}

export function hashPasswordScrypt(password: string, salt?: string): { hash: string; salt: string } {
  const actualSalt = salt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, actualSalt, 64).toString('hex');
  return { hash: derived, salt: actualSalt };
}

export function verifyPasswordScrypt(password: string, expectedHash: string, salt: string): boolean {
  const candidate = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHash, 'hex');
  if (candidate.length !== expected.length) return false;
  return crypto.timingSafeEqual(candidate, expected);
}

function signLocalToken(email: string): string {
  const payload = Buffer.from(
    JSON.stringify({ email, role: 'super_admin', exp: Date.now() + TOKEN_TTL_MS }),
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SIGNING_KEY).update(payload).digest('base64url');
  return `so_${payload}.${sig}`;
}

function verifyLocalToken(token: string): AuthenticatedAdmin | null {
  if (!token.startsWith('so_')) return null;
  const raw = token.slice(3);
  const parts = raw.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SIGNING_KEY)
    .update(payloadB64)
    .digest('base64url');
  const sigBuf = Buffer.from(sigB64);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      email: string;
      role: 'super_admin' | 'admin' | 'editor';
      exp: number;
    };
    if (!parsed.exp || Date.now() > parsed.exp) return null;
    return { email: parsed.email, role: parsed.role || 'super_admin', mode: 'local_preview' };
  } catch {
    return null;
  }
}

export async function getAuthBootstrapState() {
  if (isSupabaseAuthConfigured()) {
    return {
      mode: 'supabase' as const,
      needsFirstRunSetup: false,
      envPasscodeConfigured: false,
    };
  }
  const envPasscode = process.env.ADMIN_PASSCODE?.trim();
  const db = await getDatabase();
  const hasClaimed = Boolean(db.adminAuth?.passwordHash);
  return {
    mode: 'local_preview' as const,
    needsFirstRunSetup: !envPasscode && !hasClaimed,
    envPasscodeConfigured: Boolean(envPasscode),
    claimedEmail: db.adminAuth?.email || undefined,
  };
}

export async function claimFirstRunAdmin(
  email: string,
  password: string,
): Promise<{ ok: true; token: string; email: string } | { ok: false; error: string }> {
  if (isSupabaseAuthConfigured()) {
    return { ok: false, error: 'Supabase Auth est actif. Utilisez votre compte Supabase.' };
  }
  if (process.env.ADMIN_PASSCODE?.trim()) {
    return { ok: false, error: 'Un code administrateur serveur est déjà configuré.' };
  }
  const db = await getDatabase();
  if (db.adminAuth?.passwordHash) {
    return { ok: false, error: 'Le compte administrateur a déjà été configuré.' };
  }
  if (password.length < 8) {
    return { ok: false, error: 'Le mot de passe doit contenir au moins 8 caractères.' };
  }
  const { hash, salt } = hashPasswordScrypt(password);
  const normalizedEmail = email.trim().toLowerCase();
  db.adminAuth = {
    email: normalizedEmail,
    passwordHash: hash,
    salt,
    createdAt: new Date().toISOString(),
  };
  await saveDatabase(db);
  return { ok: true, token: signLocalToken(normalizedEmail), email: normalizedEmail };
}

export async function loginLocalAdmin(
  email: string,
  password: string,
): Promise<{ ok: true; token: string; email: string } | { ok: false; error: string }> {
  const normalizedEmail = email.trim().toLowerCase();
  const envPasscode = process.env.ADMIN_PASSCODE?.trim();
  if (envPasscode) {
    const a = Buffer.from(password);
    const b = Buffer.from(envPasscode);
    if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
      return {
        ok: true,
        token: signLocalToken(normalizedEmail || 'admin@smartorga.ma'),
        email: normalizedEmail || 'admin@smartorga.ma',
      };
    }
    return { ok: false, error: 'Identifiants administrateur invalides.' };
  }

  const db = await getDatabase();
  if (!db.adminAuth?.passwordHash) {
    return { ok: false, error: 'Veuillez d’abord initialiser le mot de passe administrateur.' };
  }
  if (db.adminAuth.email !== normalizedEmail) {
    return { ok: false, error: 'Identifiants administrateur invalides.' };
  }
  const valid = verifyPasswordScrypt(password, db.adminAuth.passwordHash, db.adminAuth.salt);
  if (!valid) {
    return { ok: false, error: 'Identifiants administrateur invalides.' };
  }
  return { ok: true, token: signLocalToken(db.adminAuth.email), email: db.adminAuth.email };
}

export async function requireAdmin(req: Request, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!token) {
    res.status(401).json({ error: 'Authentification administrateur requise.' });
    return;
  }

  // 1. Verify Supabase Auth JWT + admin_roles if Supabase is configured
  if (isSupabaseAuthConfigured() && !token.startsWith('so_')) {
    try {
      const supabaseAdmin = createClient(
        process.env.SUPABASE_URL!.trim(),
        process.env.SUPABASE_SERVICE_ROLE_KEY!.trim(),
        { auth: { persistSession: false } },
      );
      const { data: userData, error: userErr } = await supabaseAdmin.auth.getUser(token);
      if (userErr || !userData.user) {
        res.status(401).json({ error: 'Session Supabase expirée ou invalide.' });
        return;
      }
      const { data: roleRow } = await supabaseAdmin
        .from('admin_roles')
        .select('role')
        .eq('user_id', userData.user.id)
        .maybeSingle();

      if (!roleRow || !['super_admin', 'admin', 'editor'].includes(roleRow.role)) {
        res.status(403).json({ error: 'Accès refusé : privilèges administrateur requis.' });
        return;
      }

      req.adminUser = {
        email: userData.user.email || 'admin@smartorga.ma',
        role: roleRow.role as 'super_admin' | 'admin' | 'editor',
        mode: 'supabase',
      };
      next();
      return;
    } catch {
      res.status(401).json({ error: 'Échec de vérification de la session.' });
      return;
    }
  }

  // 2. Verify local preview HMAC Bearer token
  const localAdmin = verifyLocalToken(token);
  if (!localAdmin) {
    res.status(401).json({ error: 'Session administrateur expirée ou invalide.' });
    return;
  }
  req.adminUser = localAdmin;
  next();
}

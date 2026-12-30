/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import 'dotenv/config';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = (() => {
  try {
    if (typeof import.meta !== 'undefined' && import.meta.url) {
      return path.dirname(fileURLToPath(import.meta.url));
    }
  } catch {
    // Fallback untuk bundle CJS serverless (misalnya Netlify Functions)
  }
  return process.cwd();
})();

type UserRole = 'admin' | 'operator';

interface StoredAuthUser {
  email: string;
  nama: string;
  peran: UserRole;
  passwordHash?: string;
}

interface TenantRecord {
  id: string;
  kodeDesa: string;
  namaDesa: string;
  kecamatan: string;
  kabupaten: string;
  spreadsheetId: string;
  webhookUrl: string;
  logoUrl?: string;
  adminEmail?: string;
  adminPasscodeHash?: string;
  operatorPasscodeHash?: string;
  licenseKey: string;
  licenseSalt: string;
  licenseExpiresAt?: string; // YYYY-MM-DD opsional (kosong = tanpa batas waktu)
  aktif: boolean;
  isDefault?: boolean;
  createdAt: string;
  updatedAt: string;
}

interface SessionPayload {
  sub: string;
  nama: string;
  peran: UserRole;
  isSuperAdmin: boolean;
  tenantId: string;
  jti: string;
  iat: number;
  exp: number;
}

interface AuthedRequest extends Request {
  authSession?: SessionPayload;
}

// ============================================================================
// KONFIGURASI KEAMANAN SERVER-SIDE
// ============================================================================

const CLI_PORT = (() => {
  const idx = process.argv.indexOf('--port');
  if (idx !== -1 && process.argv[idx + 1]) {
    const parsed = Number(process.argv[idx + 1]);
    if (Number.isFinite(parsed) && parsed > 0) return parsed;
  }
  return null;
})();
const IS_VERCEL = Boolean(process.env.VERCEL);
const IS_NETLIFY = Boolean(process.env.NETLIFY || process.env.AWS_LAMBDA_FUNCTION_NAME);
const IS_SERVERLESS = IS_VERCEL || IS_NETLIFY;
const PORT = CLI_PORT || Number(process.env.PORT) || 3000;
const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 jam
const SESSION_SECRET = (() => {
  const explicit = (process.env.SESSION_SECRET || process.env.AUTH_SESSION_SECRET || '').trim();
  if (explicit.length >= 16) return explicit;
  // Di lingkungan serverless (Vercel), jika SESSION_SECRET belum diisi manual,
  // turunkan kunci penandatanganan secara deterministik dari rahasia env agar
  // sesi login tetap valid lintas cold-start/instance.
  const seedMaterial = [
    process.env.ADMIN_PASSCODE || '',
    process.env.SUPER_ADMIN_WEBHOOK_URL || process.env.SUPER_ADMIN_WEBH || '',
    process.env.SUPER_ADMIN_REGISTRY_KEY || '',
    process.env.ADMIN_EMAIL || '',
  ]
    .map((s) => s.trim())
    .filter(Boolean)
    .join('|');
  if (seedMaterial) {
    return crypto.createHmac('sha256', 'pandawa-serverless-session-v1').update(seedMaterial).digest('hex');
  }
  return crypto.randomBytes(32).toString('hex');
})();

function stripMatchingQuotes(raw: string): string {
  const trimmed = raw.trim();
  if (
    trimmed.length >= 2 &&
    ((trimmed.startsWith('"') && trimmed.endsWith('"')) ||
      (trimmed.startsWith("'") && trimmed.endsWith("'")))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

function isPlaceholderSecret(val: string): boolean {
  if (!val) return true;
  return /^(MY_[A-Z0-9_]+|YOUR_[A-Z0-9_]+|REPLACE_[A-Z0-9_]+|CHANGE_?ME|PLACEHOLDER|<[^>]+>)$/i.test(val);
}

const DEFAULT_ADMIN_EMAIL = (() => {
  const raw = stripMatchingQuotes(process.env.ADMIN_EMAIL || '');
  if (raw && raw.includes('@') && !isPlaceholderSecret(raw)) {
    return raw.toLowerCase();
  }
  return 'arunkacreatif@gmail.com';
})();

const DEFAULT_TENANT_ID = 'poncol';
const DEFAULT_SPREADSHEET_ID = '1yaw5a-V-7rcUxa9QVy3Gqi2mHJ0572Smy-c-pkE1vgc';
const DEFAULT_WEBHOOK_URL =
  'https://script.google.com/macros/s/AKfycbyEcbFrE26EdLypMjMG6SHYFgLCx_XmH3JanRHuhphEbIXs1OJBKD7m3K1zkNY7zizhDA/exec';
const DEFAULT_LOGO_URL =
  'https://res.cloudinary.com/maswardi/image/upload/v1772681855/magetan_u0plbg.png';

// Lokasi tetap file direktori desa (di luar public/ dan dist/, tidak pernah berasal dari input pengguna).
// Pada lingkungan Serverless (Vercel / Netlify), filesystem proyek bersifat read-only sehingga cache sementara diletakkan di os.tmpdir().
const DATA_DIR = IS_SERVERLESS ? path.resolve(os.tmpdir(), 'pandawa-data') : path.resolve(__dirname, 'data');
const TENANTS_FILE = path.resolve(DATA_DIR, 'tenants.json');

// Generator License Key kriptografis: PNDW-XXXX-XXXX-XXXX (tanpa karakter ambigu 0/O/1/I)
const LICENSE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateLicenseKey(desaSlug?: string): string {
  const randomGroup = (len: number): string => {
    const bytes = crypto.randomBytes(len);
    let out = '';
    for (let i = 0; i < len; i++) {
      out += LICENSE_ALPHABET[bytes[i] % LICENSE_ALPHABET.length];
    }
    return out;
  };
  const prefixRaw = String(desaSlug || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .replace(/[01IO]/g, '')
    .slice(0, 4);

  const existingKeys = new Set<string>();
  if (typeof tenantsStore !== 'undefined') {
    for (const t of tenantsStore.values()) {
      if (t.licenseKey) existingKeys.add(t.licenseKey);
    }
  }

  for (let attempt = 0; attempt < 20; attempt++) {
    const tag = (prefixRaw + randomGroup(4)).slice(0, 4);
    const candidate = `PNDW-${tag}-${randomGroup(4)}-${randomGroup(4)}`;
    if (!existingKeys.has(candidate)) {
      return candidate;
    }
  }
  return `PNDW-${randomGroup(4)}-${randomGroup(4)}-${randomGroup(4)}`;
}

function normalizeLicenseKey(raw: unknown): string {
  return String(raw ?? '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '');
}

function isValidExpiryDate(raw: string): boolean {
  if (!raw) return true;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return false;
  const d = new Date(`${raw}T23:59:59Z`);
  return !isNaN(d.getTime());
}

function isLicenseExpired(expiresAt?: string): boolean {
  if (!expiresAt || !/^\d{4}-\d{2}-\d{2}$/.test(expiresAt)) return false;
  // Berlaku hingga akhir hari tanggal kedaluwarsa (WIB UTC+7)
  const endOfDayWib = new Date(`${expiresAt}T23:59:59+07:00`).getTime();
  return Date.now() > endOfDayWib;
}

// Menghasilkan grant perangkat deterministik dari licenseKey + licenseSalt desa.
// Grant ini HANYA membuka form login desa (bukan token sesi), dan langsung tidak berlaku jika key di-reset!
function computeLicenseGrant(tenant: TenantRecord): string {
  return crypto
    .createHmac('sha256', tenant.licenseSalt)
    .update(`${tenant.id}:${tenant.licenseKey}`)
    .digest('hex');
}

// Validasi URL ketat (perlindungan SSRF untuk API Endpoint Basis Data Cloud)
function isAllowedAppsScriptWebhook(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:') return false;
    if (parsed.hostname !== 'script.google.com') return false;
    if (parsed.username || parsed.password) return false;
    if (!parsed.pathname.startsWith('/macros/s/')) return false;
    return true;
  } catch {
    return false;
  }
}

function isPrivateOrLoopbackHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  if (h === 'localhost' || h === '::1' || h === '0.0.0.0' || h.endsWith('.local')) return true;
  if (/^127\./.test(h) || /^10\./.test(h) || /^169\.254\./.test(h) || /^192\.168\./.test(h)) return true;
  const match172 = h.match(/^172\.(\d+)\./);
  if (match172) {
    const second = Number(match172[1]);
    if (second >= 16 && second <= 31) return true;
  }
  return false;
}

function isSafeLogoUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return true;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return false;
    if (parsed.username || parsed.password) return false;
    if (isPrivateOrLoopbackHost(parsed.hostname)) return false;
    return true;
  } catch {
    return false;
  }
}

const TENANT_ID_REGEX = /^[a-z0-9][a-z0-9_-]{1,39}$/;

function normalizeTenantId(raw: unknown): string {
  return String(raw ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9_-]/g, '');
}

// Hash kata sandi dengan scrypt + random salt (16 byte)
function hashPassword(plain: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(plain, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function isScryptHashFormat(val: string): boolean {
  const parts = val.split(':');
  return parts.length === 2 && /^[0-9a-f]{32}$/i.test(parts[0]) && /^[0-9a-f]{128}$/i.test(parts[1]);
}

function verifyPasswordHash(plain: string, storedHash: string): boolean {
  if (!isScryptHashFormat(storedHash)) return false;
  const [salt, expectedHex] = storedHash.split(':');
  const derivedBuf = crypto.scryptSync(plain, salt, 64);
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (derivedBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(derivedBuf, expectedBuf);
}

function constantTimeStringEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) {
    crypto.timingSafeEqual(bufA, bufA);
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

function getEnvAdminPasscode(): string {
  const val = stripMatchingQuotes(process.env.ADMIN_PASSCODE || '');
  return isPlaceholderSecret(val) ? '' : val;
}

function getEnvOperatorPasscode(): string {
  const val = stripMatchingQuotes(
    process.env.OPERATOR_PASSCODE || process.env.OPERATOR_PASSCOD || ''
  );
  return isPlaceholderSecret(val) ? '' : val;
}

function getSuperAdminWebhookUrl(): string {
  const val = stripMatchingQuotes(
    process.env.SUPER_ADMIN_WEBHOOK_URL || process.env.SUPER_ADMIN_WEBH || ''
  );
  if (!val || isPlaceholderSecret(val)) return '';
  return isAllowedAppsScriptWebhook(val) ? val : '';
}

function getSuperAdminRegistryKey(): string {
  const val = stripMatchingQuotes(process.env.SUPER_ADMIN_REGISTRY_KEY || '');
  return isPlaceholderSecret(val) ? '' : val;
}

// ============================================================================
// DIREKTORI MULTI-DESA + LICENSE KEY (OPSI 1: 1 DESA = 1 BASIS DATA TERPISAH)
// ============================================================================

const tenantsStore = new Map<string, TenantRecord>();

function createDefaultPoncolTenant(): TenantRecord {
  const nowIso = new Date().toISOString();
  return {
    id: DEFAULT_TENANT_ID,
    kodeDesa: '403.401.02',
    namaDesa: 'Poncol',
    kecamatan: 'Poncol',
    kabupaten: 'Magetan',
    spreadsheetId: DEFAULT_SPREADSHEET_ID,
    webhookUrl: DEFAULT_WEBHOOK_URL,
    logoUrl: DEFAULT_LOGO_URL,
    adminEmail: DEFAULT_ADMIN_EMAIL,
    licenseKey: generateLicenseKey('PNCL'),
    licenseSalt: crypto.randomBytes(16).toString('hex'),
    licenseExpiresAt: '',
    aktif: true,
    isDefault: true,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

function loadTenantsFromDisk(): void {
  tenantsStore.clear();
  let needsPersist = false;
  try {
    if (fs.existsSync(TENANTS_FILE)) {
      const raw = fs.readFileSync(TENANTS_FILE, 'utf8');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (
            item &&
            typeof item.id === 'string' &&
            TENANT_ID_REGEX.test(item.id) &&
            typeof item.namaDesa === 'string' &&
            typeof item.webhookUrl === 'string' &&
            isAllowedAppsScriptWebhook(item.webhookUrl)
          ) {
            let licenseKey = normalizeLicenseKey(item.licenseKey);
            let licenseSalt = typeof item.licenseSalt === 'string' ? item.licenseSalt.trim() : '';
            if (!licenseKey) {
              licenseKey = generateLicenseKey(item.id);
              needsPersist = true;
            }
            if (!licenseSalt) {
              licenseSalt = crypto.randomBytes(16).toString('hex');
              needsPersist = true;
            }
            const expiresRaw = String(item.licenseExpiresAt || '').trim();
            tenantsStore.set(item.id, {
              id: item.id,
              kodeDesa: String(item.kodeDesa || '').trim().slice(0, 40),
              namaDesa: String(item.namaDesa).trim().slice(0, 80),
              kecamatan: String(item.kecamatan || '').trim().slice(0, 80),
              kabupaten: String(item.kabupaten || '').trim().slice(0, 80),
              spreadsheetId: String(item.spreadsheetId || '').trim().slice(0, 120),
              webhookUrl: item.webhookUrl.trim(),
              logoUrl: isSafeLogoUrl(String(item.logoUrl || '')) ? String(item.logoUrl || '').trim() : '',
              adminEmail:
                typeof item.adminEmail === 'string' && item.adminEmail.includes('@')
                  ? item.adminEmail.trim().toLowerCase()
                  : undefined,
              adminPasscodeHash:
                typeof item.adminPasscodeHash === 'string' ? item.adminPasscodeHash : undefined,
              operatorPasscodeHash:
                typeof item.operatorPasscodeHash === 'string' ? item.operatorPasscodeHash : undefined,
              licenseKey,
              licenseSalt,
              licenseExpiresAt: isValidExpiryDate(expiresRaw) ? expiresRaw : '',
              aktif: item.aktif !== false,
              isDefault: Boolean(item.isDefault || item.id === DEFAULT_TENANT_ID),
              createdAt: String(item.createdAt || new Date().toISOString()),
              updatedAt: String(item.updatedAt || new Date().toISOString()),
            });
          }
        }
      }
    }
  } catch (err) {
    console.warn('Gagal membaca direktori desa dari disk, memuat data bawaan:', err);
  }

  if (!tenantsStore.has(DEFAULT_TENANT_ID)) {
    tenantsStore.set(DEFAULT_TENANT_ID, createDefaultPoncolTenant());
    needsPersist = true;
  }

  if (needsPersist) {
    persistTenantsToDisk();
  }
}

function persistTenantsToDisk(): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const serialized = JSON.stringify(Array.from(tenantsStore.values()), null, 2);
    const tmpFile = `${TENANTS_FILE}.tmp`;
    fs.writeFileSync(tmpFile, serialized, { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmpFile, TENANTS_FILE);
  } catch (err) {
    console.warn('Gagal menyimpan direktori desa ke disk:', err);
  }
}

function toPublicTenant(t: TenantRecord) {
  return {
    id: t.id,
    kodeDesa: t.kodeDesa,
    namaDesa: t.namaDesa,
    kecamatan: t.kecamatan,
    kabupaten: t.kabupaten,
    logoUrl: t.logoUrl || '',
    aktif: t.aktif,
    licenseExpiresAt: t.licenseExpiresAt || '',
  };
}

function toActiveTenant(t: TenantRecord) {
  return {
    ...toPublicTenant(t),
    spreadsheetId: t.spreadsheetId,
    webhookUrl: t.webhookUrl,
  };
}

function toManageTenant(t: TenantRecord) {
  return {
    ...toActiveTenant(t),
    adminEmail: t.adminEmail || '',
    licenseKey: t.licenseKey,
    hasCustomAdminPasscode: Boolean(t.adminPasscodeHash),
    hasCustomOperatorPasscode: Boolean(t.operatorPasscodeHash),
    isDefault: Boolean(t.isDefault || t.id === DEFAULT_TENANT_ID),
    createdAt: t.createdAt,
    updatedAt: t.updatedAt,
  };
}

loadTenantsFromDisk();

// ============================================================================
// SINKRONISASI BASIS DATA INDUK SUPER ADMIN (TABEL: DIREKTORI_DESA)
// ============================================================================

const registrySyncState = {
  lastSyncedAt: '',
  lastError: '',
  spreadsheetTitle: '',
  lastAttemptMs: 0,
};

function parseSheetBoolean(val: unknown, fallback = true): boolean {
  if (typeof val === 'boolean') return val;
  const s = String(val ?? '').trim().toUpperCase();
  if (!s) return fallback;
  if (s === 'TRUE' || s === '1' || s === 'YA' || s === 'AKTIF') return true;
  if (s === 'FALSE' || s === '0' || s === 'TIDAK' || s === 'NONAKTIF') return false;
  return fallback;
}

function tenantToRegistryRow(t: TenantRecord): Record<string, string> {
  return {
    id: t.id,
    kode_desa: t.kodeDesa || '',
    nama_desa: t.namaDesa || '',
    kecamatan: t.kecamatan || '',
    kabupaten: t.kabupaten || '',
    spreadsheet_id: t.spreadsheetId || '',
    webhook_url: t.webhookUrl || '',
    logo_url: t.logoUrl || '',
    admin_email: t.adminEmail || '',
    admin_passcode_hash: t.adminPasscodeHash || '',
    operator_passcode_hash: t.operatorPasscodeHash || '',
    license_key: t.licenseKey || '',
    license_salt: t.licenseSalt || '',
    license_expires_at: t.licenseExpiresAt || '',
    aktif: t.aktif ? 'TRUE' : 'FALSE',
    is_default: t.isDefault ? 'TRUE' : 'FALSE',
    created_at: t.createdAt || new Date().toISOString(),
    updated_at: t.updatedAt || new Date().toISOString(),
  };
}

function registryRowToTenant(row: unknown): TenantRecord | null {
  if (!row || typeof row !== 'object') return null;
  const r = row as Record<string, unknown>;
  const id = normalizeTenantId(r.id);
  const namaDesa = String(r.nama_desa ?? r.namaDesa ?? '').trim().slice(0, 80);
  const webhookUrl = String(r.webhook_url ?? r.webhookUrl ?? '').trim();
  if (!id || !TENANT_ID_REGEX.test(id) || !namaDesa || !isAllowedAppsScriptWebhook(webhookUrl)) {
    return null;
  }

  const rawLogo = String(r.logo_url ?? r.logoUrl ?? '').trim();
  const rawAdminEmail = normalizeEmail(r.admin_email ?? r.adminEmail ?? '');
  const rawAdminHash = String(r.admin_passcode_hash ?? r.adminPasscodeHash ?? '').trim();
  const rawOperatorHash = String(r.operator_passcode_hash ?? r.operatorPasscodeHash ?? '').trim();
  const rawLicenseKey = normalizeLicenseKey(r.license_key ?? r.licenseKey ?? '');
  const rawLicenseSalt = String(r.license_salt ?? r.licenseSalt ?? '').trim();
  const rawExpires = String(r.license_expires_at ?? r.licenseExpiresAt ?? '').trim();
  const nowIso = new Date().toISOString();

  const resolvedLicenseKey = rawLicenseKey || generateLicenseKey(id);
  const deterministicFallbackSalt = crypto
    .createHmac('sha256', 'pandawa-registry-manual-salt-v1')
    .update(`${id}:${resolvedLicenseKey}`)
    .digest('hex')
    .slice(0, 32);

  return {
    id,
    kodeDesa: String(r.kode_desa ?? r.kodeDesa ?? '').trim().slice(0, 40),
    namaDesa,
    kecamatan: String(r.kecamatan ?? '').trim().slice(0, 80),
    kabupaten: String(r.kabupaten ?? '').trim().slice(0, 80),
    spreadsheetId: String(r.spreadsheet_id ?? r.spreadsheetId ?? '').trim().slice(0, 120),
    webhookUrl,
    logoUrl: isSafeLogoUrl(rawLogo) ? rawLogo : '',
    adminEmail: rawAdminEmail && EMAIL_REGEX.test(rawAdminEmail) ? rawAdminEmail : undefined,
    adminPasscodeHash: rawAdminHash
      ? isScryptHashFormat(rawAdminHash)
        ? rawAdminHash
        : hashPassword(rawAdminHash)
      : undefined,
    operatorPasscodeHash: rawOperatorHash
      ? isScryptHashFormat(rawOperatorHash)
        ? rawOperatorHash
        : hashPassword(rawOperatorHash)
      : undefined,
    licenseKey: resolvedLicenseKey,
    licenseSalt: rawLicenseSalt || deterministicFallbackSalt,
    licenseExpiresAt: isValidExpiryDate(rawExpires) ? rawExpires : '',
    aktif: parseSheetBoolean(r.aktif, true),
    isDefault: parseSheetBoolean(r.is_default ?? r.isDefault, false) || id === DEFAULT_TENANT_ID,
    createdAt: String(r.created_at ?? r.createdAt ?? nowIso),
    updatedAt: String(r.updated_at ?? r.updatedAt ?? nowIso),
  };
}

async function callSuperAdminRegistry(
  method: 'GET' | 'POST',
  action: string,
  payload?: Record<string, unknown>
): Promise<{
  ok: boolean;
  message?: string;
  spreadsheetTitle?: string;
  data?: unknown[];
}> {
  const baseUrl = getSuperAdminWebhookUrl();
  if (!baseUrl) {
    return { ok: false, message: 'SUPER_ADMIN_WEBHOOK_URL belum dikonfigurasi.' };
  }
  const registryKey = getSuperAdminRegistryKey();
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 12000);

  try {
    let res: globalThis.Response;
    if (method === 'GET') {
      const url = new URL(baseUrl);
      url.searchParams.set('action', action);
      if (registryKey) {
        url.searchParams.set('registryKey', registryKey);
      }
      res = await fetch(url.toString(), {
        method: 'GET',
        signal: controller.signal,
      });
    } else {
      const bodyObj: Record<string, unknown> = {
        action,
        ...(payload || {}),
      };
      if (registryKey) {
        bodyObj.registryKey = registryKey;
      }
      res = await fetch(baseUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bodyObj),
        signal: controller.signal,
      });
    }

    clearTimeout(timeoutId);

    if (!res.ok) {
      return {
        ok: false,
        message: `Basis Data Induk merespons HTTP ${res.status}. Pastikan deployment Web App mengizinkan akses "Anyone".`,
      };
    }

    const json = (await res.json().catch(() => null)) as {
      ok?: boolean;
      status?: string;
      message?: string;
      spreadsheetTitle?: string;
      data?: unknown[];
    } | null;

    if (!json || (!json.ok && json.status !== 'success')) {
      return {
        ok: false,
        message: json?.message || 'Respons Basis Data Induk Super Admin tidak valid.',
      };
    }

    return {
      ok: true,
      message: json.message,
      spreadsheetTitle: json.spreadsheetTitle,
      data: Array.isArray(json.data) ? json.data : undefined,
    };
  } catch (err: any) {
    clearTimeout(timeoutId);
    return {
      ok: false,
      message:
        err?.name === 'AbortError'
          ? 'Koneksi ke Basis Data Induk Super Admin melewati batas waktu (timeout).'
          : 'Gagal terhubung ke Basis Data Induk Super Admin.',
    };
  }
}

function getDefaultTenant(): TenantRecord {
  return (
    tenantsStore.get(DEFAULT_TENANT_ID) ||
    Array.from(tenantsStore.values()).find((t) => t.isDefault) ||
    Array.from(tenantsStore.values())[0] ||
    createDefaultPoncolTenant()
  );
}

function applyRemoteRegistryRows(rawRows: unknown[]): number {
  const parsed = new Map<string, TenantRecord>();
  for (const row of rawRows) {
    const tenant = registryRowToTenant(row);
    if (tenant) {
      parsed.set(tenant.id, tenant);
    }
  }
  if (parsed.size === 0) return 0;

  // Jangan menambahkan duplikat "poncol" jika Spreadsheet Induk sudah berisi desa utama
  // (mis. memakai ID kustom seperti "akm-131" dengan webhookUrl/spreadsheetId yang sama).
  let hasDefault = false;
  for (const rec of parsed.values()) {
    if (
      rec.isDefault ||
      rec.id === DEFAULT_TENANT_ID ||
      rec.webhookUrl === DEFAULT_WEBHOOK_URL ||
      (rec.spreadsheetId && rec.spreadsheetId === DEFAULT_SPREADSHEET_ID)
    ) {
      rec.isDefault = true;
      hasDefault = true;
      break;
    }
  }
  if (!hasDefault) {
    const first = parsed.values().next().value as TenantRecord | undefined;
    if (first) first.isDefault = true;
  }

  tenantsStore.clear();
  for (const [id, rec] of parsed.entries()) {
    tenantsStore.set(id, rec);
  }
  remoteUsersCacheByTenant.clear();
  persistTenantsToDisk();
  return parsed.size;
}

async function syncTenantsFromSuperAdminCloud(options?: {
  pushIfRemoteEmpty?: boolean;
}): Promise<{ ok: boolean; message: string; count: number }> {
  const url = getSuperAdminWebhookUrl();
  if (!url) {
    return { ok: false, message: 'SUPER_ADMIN_WEBHOOK_URL belum dikonfigurasi.', count: tenantsStore.size };
  }

  registrySyncState.lastAttemptMs = Date.now();
  const listRes = await callSuperAdminRegistry('GET', 'listTenants');
  if (!listRes.ok) {
    registrySyncState.lastError = listRes.message || 'Gagal sinkronisasi Basis Data Induk.';
    return { ok: false, message: registrySyncState.lastError, count: tenantsStore.size };
  }

  if (listRes.spreadsheetTitle) {
    registrySyncState.spreadsheetTitle = listRes.spreadsheetTitle;
  }

  const remoteRows = Array.isArray(listRes.data) ? listRes.data : [];
  if (remoteRows.length === 0 && options?.pushIfRemoteEmpty && tenantsStore.size > 0) {
    const localRows = Array.from(tenantsStore.values()).map(tenantToRegistryRow);
    const pushRes = await callSuperAdminRegistry('POST', 'syncAllTenants', { tenants: localRows });
    if (!pushRes.ok) {
      registrySyncState.lastError = pushRes.message || 'Gagal mengunggah direktori lokal ke Basis Data Induk.';
      return { ok: false, message: registrySyncState.lastError, count: tenantsStore.size };
    }
    registrySyncState.lastSyncedAt = new Date().toISOString();
    registrySyncState.lastError = '';
    return {
      ok: true,
      message: `Direktori lokal (${localRows.length} desa) berhasil disalin ke tabel DIREKTORI_DESA.`,
      count: tenantsStore.size,
    };
  }

  if (remoteRows.length > 0) {
    const applied = applyRemoteRegistryRows(remoteRows);
    registrySyncState.lastSyncedAt = new Date().toISOString();
    registrySyncState.lastError = '';
    return {
      ok: true,
      message: `Sinkronisasi berhasil (${applied} desa dimuat dari Basis Data Induk).`,
      count: applied,
    };
  }

  registrySyncState.lastSyncedAt = new Date().toISOString();
  registrySyncState.lastError = '';
  return {
    ok: true,
    message: 'Basis Data Induk terhubung (tabel DIREKTORI_DESA masih kosong).',
    count: tenantsStore.size,
  };
}

async function initSuperAdminRegistryCloud(): Promise<{ ok: boolean; message: string }> {
  const url = getSuperAdminWebhookUrl();
  if (!url) {
    return {
      ok: false,
      message: 'SUPER_ADMIN_WEBHOOK_URL belum diatur di Settings → Secrets.',
    };
  }

  registrySyncState.lastAttemptMs = Date.now();
  const seedTenants = Array.from(tenantsStore.values()).map(tenantToRegistryRow);
  const res = await callSuperAdminRegistry('POST', 'initRegistry', { seedTenants });
  if (!res.ok) {
    registrySyncState.lastError = res.message || 'Gagal menginisialisasi tabel DIREKTORI_DESA.';
    return { ok: false, message: registrySyncState.lastError };
  }

  if (res.spreadsheetTitle) {
    registrySyncState.spreadsheetTitle = res.spreadsheetTitle;
  }
  if (Array.isArray(res.data) && res.data.length > 0) {
    applyRemoteRegistryRows(res.data);
  }

  registrySyncState.lastSyncedAt = new Date().toISOString();
  registrySyncState.lastError = '';
  return {
    ok: true,
    message: res.message || 'Tabel DIREKTORI_DESA berhasil disiapkan dan disinkronkan.',
  };
}

async function upsertTenantToSuperAdminCloud(
  tenant: TenantRecord
): Promise<{ configured: boolean; synced: boolean; error?: string }> {
  if (!getSuperAdminWebhookUrl()) {
    return { configured: false, synced: false };
  }
  const res = await callSuperAdminRegistry('POST', 'upsertTenant', {
    tenant: tenantToRegistryRow(tenant),
  });
  if (res.ok) {
    registrySyncState.lastSyncedAt = new Date().toISOString();
    registrySyncState.lastError = '';
    return { configured: true, synced: true };
  }
  registrySyncState.lastError = res.message || 'Gagal menyimpan perubahan ke Basis Data Induk.';
  return { configured: true, synced: false, error: registrySyncState.lastError };
}

async function deleteTenantFromSuperAdminCloud(
  tenantId: string
): Promise<{ configured: boolean; synced: boolean; error?: string }> {
  if (!getSuperAdminWebhookUrl()) {
    return { configured: false, synced: false };
  }
  const res = await callSuperAdminRegistry('POST', 'deleteTenant', { id: tenantId });
  if (res.ok) {
    registrySyncState.lastSyncedAt = new Date().toISOString();
    registrySyncState.lastError = '';
    return { configured: true, synced: true };
  }
  registrySyncState.lastError = res.message || 'Gagal menghapus desa dari Basis Data Induk.';
  return { configured: true, synced: false, error: registrySyncState.lastError };
}

// ============================================================================
// PENYIMPANAN AUTENTIKASI SERVER-SIDE (SCOPED PER DESA + SUPER ADMIN)
// ============================================================================

let claimedAdminEmail: string = DEFAULT_ADMIN_EMAIL;
let claimedAdminName: string = 'Administrator PBJ Desa';
let claimedAdminPasswordHash: string | null = null;
let claimedOperatorPasscodeHash: string | null = null;

// Key format: `${tenantId}::${email}` agar akun antar desa terisolasi penuh
const usersStore = new Map<string, StoredAuthUser>([
  [
    `${DEFAULT_TENANT_ID}::${DEFAULT_ADMIN_EMAIL}`,
    {
      email: DEFAULT_ADMIN_EMAIL,
      nama: 'Administrator PBJ Desa',
      peran: 'admin',
    },
  ],
  [
    `${DEFAULT_TENANT_ID}::operator@desa.id`,
    {
      email: 'operator@desa.id',
      nama: 'Operator Pengadaan Desa',
      peran: 'operator',
    },
  ],
]);

function userStoreKey(tenantId: string, email: string): string {
  return `${tenantId}::${email}`;
}

function isSuperAdminEmail(email: string): boolean {
  const normalized = email.trim().toLowerCase();
  return normalized === claimedAdminEmail || normalized === DEFAULT_ADMIN_EMAIL;
}

// Cache ringan daftar USERS dari Basis Data Cloud per desa (refresh maksimal tiap 60 detik)
const remoteUsersCacheByTenant = new Map<string, { fetchedAt: number; users: StoredAuthUser[] }>();

async function fetchRemoteUsersForTenant(tenant: TenantRecord): Promise<StoredAuthUser[]> {
  const now = Date.now();
  const cached = remoteUsersCacheByTenant.get(tenant.id);
  if (cached && now - cached.fetchedAt < 60_000 && cached.users.length > 0) {
    return cached.users;
  }

  if (!isAllowedAppsScriptWebhook(tenant.webhookUrl)) {
    return cached?.users || [];
  }

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 10000);
    const res = await fetch(`${tenant.webhookUrl}?tab=USERS`, {
      method: 'GET',
      signal: controller.signal,
    });
    clearTimeout(timeoutId);

    if (!res.ok) return cached?.users || [];
    const json = (await res.json()) as { data?: Array<{ email?: string; nama?: string; peran?: string }> };
    if (Array.isArray(json?.data)) {
      const normalized: StoredAuthUser[] = json.data
        .filter((u) => u && typeof u.email === 'string' && u.email.trim().includes('@'))
        .map((u) => ({
          email: String(u.email).trim().toLowerCase(),
          nama: String(u.nama || u.email).trim(),
          peran: String(u.peran || '').toLowerCase() === 'admin' ? 'admin' : 'operator',
        }));
      remoteUsersCacheByTenant.set(tenant.id, { fetchedAt: now, users: normalized });
      return normalized;
    }
  } catch {
    // Abaikan jika remote sedang tidak terjangkau; gunakan store lokal server
  }
  return cached?.users || [];
}

function isAuthInitialized(): boolean {
  return Boolean(getEnvAdminPasscode() || claimedAdminPasswordHash);
}

function isOperatorAccessEnabled(): boolean {
  if (getEnvOperatorPasscode() || claimedOperatorPasscodeHash) return true;
  for (const t of tenantsStore.values()) {
    if (t.operatorPasscodeHash) return true;
  }
  for (const u of usersStore.values()) {
    if (u.peran === 'operator' && u.passwordHash) return true;
  }
  return false;
}

// ============================================================================
// TOKEN SESI BERBASIS HMAC-SHA256 + REVOKASI LOGOUT
// ============================================================================

const revokedTokenIds = new Map<string, number>();

function cleanupRevokedTokens(): void {
  const now = Date.now();
  for (const [jti, exp] of revokedTokenIds.entries()) {
    if (exp < now) revokedTokenIds.delete(jti);
  }
}

function signSessionToken(user: {
  email: string;
  nama: string;
  peran: UserRole;
  isSuperAdmin: boolean;
  tenantId: string;
}): string {
  const now = Date.now();
  const payload: SessionPayload = {
    sub: user.email,
    nama: user.nama,
    peran: user.peran,
    isSuperAdmin: user.isSuperAdmin,
    tenantId: user.tenantId,
    jti: crypto.randomBytes(16).toString('hex'),
    iat: now,
    exp: now + SESSION_TTL_MS,
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encodedPayload)
    .digest('base64url');
  return `${encodedPayload}.${signature}`;
}

function verifySessionToken(token: string): SessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encodedPayload, signature] = parts;
  if (!encodedPayload || !signature) return null;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encodedPayload)
    .digest('base64url');

  if (!constantTimeStringEqual(signature, expectedSig)) return null;

  try {
    const payload = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8')) as SessionPayload;
    if (!payload || !payload.sub || !payload.peran || !payload.tenantId || !payload.exp || !payload.jti) {
      return null;
    }
    if (payload.exp < Date.now()) return null;
    if (revokedTokenIds.has(payload.jti)) return null;
    return payload;
  } catch {
    return null;
  }
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  return token || null;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ ok: false, message: 'Sesi tidak ditemukan. Silakan masuk kembali.' });
    return;
  }
  const session = verifySessionToken(token);
  if (!session) {
    res.status(401).json({ ok: false, message: 'Sesi sudah kedaluwarsa atau tidak valid. Silakan masuk kembali.' });
    return;
  }
  req.authSession = session;
  next();
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  requireAuth(req, res, () => {
    if (req.authSession?.peran !== 'admin') {
      res.status(403).json({ ok: false, message: 'Akses ditolak. Fitur ini khusus Administrator.' });
      return;
    }
    next();
  });
}

function requireSuperAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  requireAuth(req, res, () => {
    if (!req.authSession?.isSuperAdmin || req.authSession?.peran !== 'admin') {
      res.status(403).json({ ok: false, message: 'Akses ditolak. Fitur ini khusus Super Admin Multi-Desa.' });
      return;
    }
    next();
  });
}

// ============================================================================
// PEMBATAS PERCOBAAN LOGIN & AKTIVASI LISENSI (RATE LIMITING PER IP)
// ============================================================================

const loginAttempts = new Map<string, { count: number; resetAt: number }>();
const MAX_AUTH_ATTEMPTS = 20;
const RATE_WINDOW_MS = 15 * 60 * 1000;

function checkAuthRateLimit(req: Request, res: Response): boolean {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  const now = Date.now();
  const entry = loginAttempts.get(ip);

  if (entry && entry.resetAt > now) {
    if (entry.count >= MAX_AUTH_ATTEMPTS) {
      res.status(429).json({
        ok: false,
        message: 'Terlalu banyak percobaan gagal. Silakan tunggu beberapa menit lalu coba lagi.',
      });
      return false;
    }
    entry.count += 1;
  } else {
    loginAttempts.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS });
  }
  return true;
}

function resetAuthRateLimit(req: Request): void {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  loginAttempts.delete(ip);
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function normalizeEmail(raw: unknown): string {
  return String(raw ?? '').trim().toLowerCase();
}

async function resolveUserRecordForTenant(
  tenant: TenantRecord,
  email: string
): Promise<(StoredAuthUser & { isSuperAdmin: boolean }) | null> {
  const superAdmin = isSuperAdminEmail(email);
  const local = usersStore.get(userStoreKey(tenant.id, email));
  const remoteUsers = await fetchRemoteUsersForTenant(tenant);
  const remoteMatch = remoteUsers.find((u) => u.email === email);

  if (superAdmin) {
    return {
      email,
      nama: remoteMatch?.nama || local?.nama || claimedAdminName || 'Super Admin PANDAWA',
      peran: 'admin',
      passwordHash: local?.passwordHash,
      isSuperAdmin: true,
    };
  }

  if (remoteMatch && local) {
    return {
      ...local,
      nama: remoteMatch.nama || local.nama,
      peran:
        tenant.adminEmail && email === tenant.adminEmail
          ? 'admin'
          : remoteMatch.peran,
      isSuperAdmin: false,
    };
  }
  if (local) return { ...local, isSuperAdmin: false };
  if (remoteMatch) return { ...remoteMatch, isSuperAdmin: false };

  if (tenant.adminEmail && email === tenant.adminEmail) {
    return {
      email,
      nama: `Admin Desa ${tenant.namaDesa}`,
      peran: 'admin',
      isSuperAdmin: false,
    };
  }

  return null;
}

// ============================================================================
// INISIALISASI EXPRESS APP & RUTE API AUTENTIKASI + LICENSE KEY MULTI-DESA
// ============================================================================

let coldStartHydrationPromise: Promise<void> | null = null;

async function ensureRegistryHydratedOnce(): Promise<void> {
  if (!getSuperAdminWebhookUrl()) return;
  if (registrySyncState.lastAttemptMs > 0) return;
  if (!coldStartHydrationPromise) {
    coldStartHydrationPromise = syncTenantsFromSuperAdminCloud({ pushIfRemoteEmpty: false })
      .then(() => undefined)
      .catch(() => undefined)
      .finally(() => {
        coldStartHydrationPromise = null;
      });
  }
  await coldStartHydrationPromise;
}

export function createApiApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '256kb' }));

  // Pada cold-start serverless (Vercel), pastikan direktori multi-desa sudah ditarik
  // dari Basis Data Induk DIREKTORI_DESA sebelum memproses rute API tenant/auth.
  app.use('/api', async (req: Request, _res: Response, next: NextFunction) => {
    if (req.path !== '/auth/status' && getSuperAdminWebhookUrl() && registrySyncState.lastAttemptMs === 0) {
      await ensureRegistryHydratedOnce();
    }
    next();
  });

  // 1. Cek status inisialisasi autentikasi (publik, tanpa membocorkan daftar desa atau rahasia)
  app.get('/api/auth/status', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      initialized: isAuthInitialized(),
      envAdminConfigured: Boolean(getEnvAdminPasscode()),
      envOperatorConfigured: Boolean(getEnvOperatorPasscode()),
      operatorEnabled: isOperatorAccessEnabled(),
      primaryAdminEmail: claimedAdminEmail,
    });
  });

  // 2. Aktivasi perangkat desa menggunakan License Key (tanpa dropdown publik!)
  app.post('/api/tenants/activate', async (req: Request, res: Response) => {
    if (!checkAuthRateLimit(req, res)) return;

    const inputKey = normalizeLicenseKey(req.body?.licenseKey);
    const requestedSlug = normalizeTenantId(req.body?.desaSlug);

    if (!inputKey || inputKey.length < 8) {
      res.status(400).json({
        ok: false,
        message: 'Masukkan License Key desa yang valid (contoh: PNDW-XXXX-XXXX-XXXX).',
      });
      return;
    }

    const findMatchingTenant = (): TenantRecord | null => {
      let found: TenantRecord | null = null;
      for (const t of tenantsStore.values()) {
        if (constantTimeStringEqual(inputKey, t.licenseKey)) {
          found = t;
        }
      }
      return found;
    };

    let matched = findMatchingTenant();

    // Jika License Key belum ada di memori (mis. baru ditambahkan langsung di Spreadsheet Induk),
    // sinkronkan otomatis dari DIREKTORI_DESA terlebih dahulu.
    if (!matched && getSuperAdminWebhookUrl() && Date.now() - registrySyncState.lastAttemptMs > 5000) {
      await syncTenantsFromSuperAdminCloud({ pushIfRemoteEmpty: false });
      matched = findMatchingTenant();
    }

    if (!matched) {
      res.status(401).json({
        ok: false,
        message: 'License Key tidak dikenali. Periksa kembali kode lisensi dari Super Admin PANDAWA.',
      });
      return;
    }

    if (requestedSlug && matched.id !== requestedSlug) {
      res.status(401).json({
        ok: false,
        message: 'License Key tidak cocok dengan tautan desa yang dibuka. Periksa tautan atau kode lisensi Anda.',
      });
      return;
    }

    if (!matched.aktif) {
      res.status(401).json({
        ok: false,
        message: `Lisensi Desa ${matched.namaDesa} saat ini sedang dinonaktifkan. Hubungi Super Admin.`,
      });
      return;
    }

    if (isLicenseExpired(matched.licenseExpiresAt)) {
      res.status(401).json({
        ok: false,
        message: `Masa berlaku lisensi Desa ${matched.namaDesa} telah berakhir (${matched.licenseExpiresAt}). Hubungi Super Admin untuk perpanjangan.`,
      });
      return;
    }

    resetAuthRateLimit(req);

    // Pre-warm daftar USERS desa di latar belakang agar proses login berikutnya lebih cepat
    void fetchRemoteUsersForTenant(matched);

    res.json({
      ok: true,
      message: `Lisensi Desa ${matched.namaDesa} berhasil diaktifkan pada perangkat ini.`,
      tenant: toPublicTenant(matched),
      grant: computeLicenseGrant(matched),
    });
  });

  // 3. Verifikasi ulang aktivasi perangkat yang tersimpan (memastikan lisensi masih aktif & tidak di-reset)
  app.post('/api/tenants/verify-activation', async (req: Request, res: Response) => {
    const tenantId = normalizeTenantId(req.body?.tenantId);
    const grant = String(req.body?.grant || '').trim();

    if (!tenantId || !grant) {
      res.status(401).json({ ok: false, message: 'Aktivasi lisensi desa belum ditemukan.' });
      return;
    }

    let tenant = tenantsStore.get(tenantId);
    if (!tenant && getSuperAdminWebhookUrl() && Date.now() - registrySyncState.lastAttemptMs > 5000) {
      await syncTenantsFromSuperAdminCloud({ pushIfRemoteEmpty: false });
      tenant = tenantsStore.get(tenantId);
    }

    if (!tenant || !tenant.aktif || isLicenseExpired(tenant.licenseExpiresAt)) {
      res.status(401).json({
        ok: false,
        message: 'Lisensi desa sudah tidak aktif atau masa berlakunya berakhir. Masukkan License Key terbaru.',
      });
      return;
    }

    const expectedGrant = computeLicenseGrant(tenant);
    if (!constantTimeStringEqual(grant, expectedGrant)) {
      res.status(401).json({
        ok: false,
        message: 'License Key desa telah diperbarui oleh Super Admin. Silakan masukkan License Key terbaru.',
      });
      return;
    }

    void fetchRemoteUsersForTenant(tenant);

    res.json({
      ok: true,
      tenant: toPublicTenant(tenant),
    });
  });

  // 4. Daftar desa aktif untuk pemilih cepat di Navbar (HANYA Super Admin — tidak lagi publik!)
  app.get('/api/tenants', requireSuperAdmin, (_req: AuthedRequest, res: Response) => {
    const activeList = Array.from(tenantsStore.values())
      .filter((t) => t.aktif)
      .sort((a, b) => {
        if (a.isDefault) return -1;
        if (b.isDefault) return 1;
        return a.namaDesa.localeCompare(b.namaDesa, 'id');
      })
      .map(toPublicTenant);

    res.json({
      ok: true,
      tenants: activeList,
    });
  });

  // 5. Setup Awal Satu Kali (First-Run Admin Claim)
  app.post('/api/auth/bootstrap', (req: Request, res: Response) => {
    if (!checkAuthRateLimit(req, res)) return;

    if (isAuthInitialized()) {
      res.status(409).json({
        ok: false,
        message: 'Keamanan Administrator sudah aktif. Silakan masuk menggunakan halaman login.',
      });
      return;
    }

    const email = normalizeEmail(req.body?.adminEmail || DEFAULT_ADMIN_EMAIL);
    const nama = String(req.body?.adminName || 'Administrator PBJ Desa').trim().slice(0, 80);
    const adminPassword = String(req.body?.adminPassword || '');
    const operatorPassword = String(req.body?.operatorPassword || '');

    if (!EMAIL_REGEX.test(email)) {
      res.status(400).json({ ok: false, message: 'Format email Administrator tidak valid.' });
      return;
    }
    if (adminPassword.length < 6) {
      res.status(400).json({ ok: false, message: 'Kata sandi Administrator minimal 6 karakter.' });
      return;
    }
    if (operatorPassword && operatorPassword.length < 6) {
      res.status(400).json({ ok: false, message: 'Kata sandi akses Operator minimal 6 karakter.' });
      return;
    }

    const adminHash = hashPassword(adminPassword);
    claimedAdminEmail = email;
    claimedAdminName = nama || 'Administrator PBJ Desa';
    claimedAdminPasswordHash = adminHash;

    usersStore.set(userStoreKey(DEFAULT_TENANT_ID, email), {
      email,
      nama: claimedAdminName,
      peran: 'admin',
      passwordHash: adminHash,
    });

    if (operatorPassword) {
      claimedOperatorPasscodeHash = hashPassword(operatorPassword);
    }

    resetAuthRateLimit(req);

    const defaultTenant = getDefaultTenant();
    const user = {
      email,
      nama: claimedAdminName,
      peran: 'admin' as UserRole,
      isSuperAdmin: true,
      tenantId: defaultTenant.id,
    };
    const token = signSessionToken(user);

    res.status(201).json({
      ok: true,
      message: 'Aktivasi keamanan Administrator berhasil. Anda kini masuk sebagai Super Admin.',
      token,
      user,
      activeTenant: toActiveTenant(defaultTenant),
    });
  });

  // 6. Login Terpisah Operator vs Administrator (wajib lisensi desa valid, kecuali jalur khusus Super Admin)
  app.post('/api/auth/login', async (req: Request, res: Response) => {
    if (!checkAuthRateLimit(req, res)) return;

    if (!isAuthInitialized()) {
      res.status(409).json({
        ok: false,
        message: 'Sistem autentikasi belum diaktifkan. Silakan selesaikan aktivasi awal Administrator.',
      });
      return;
    }

    const email = normalizeEmail(req.body?.email);
    const rawPassword = String(req.body?.password || '');
    const trimmedPassword = rawPassword.trim();
    const superAdminMode = Boolean(req.body?.superAdminMode);
    const roleMode: UserRole = superAdminMode
      ? 'admin'
      : req.body?.roleMode === 'admin'
      ? 'admin'
      : 'operator';
    const requestedTenantId = normalizeTenantId(req.body?.tenantId) || DEFAULT_TENANT_ID;
    const providedGrant = String(req.body?.licenseGrant || '').trim();
    const providedLicenseKey = normalizeLicenseKey(req.body?.licenseKey || '');

    if (!EMAIL_REGEX.test(email) || !trimmedPassword) {
      res.status(400).json({ ok: false, message: 'Email dan kata sandi wajib diisi.' });
      return;
    }

    if (superAdminMode && !isSuperAdminEmail(email)) {
      res.status(401).json({
        ok: false,
        message: 'Email ini bukan akun Super Admin. Silakan masuk menggunakan License Key desa Anda.',
      });
      return;
    }

    let tenant = tenantsStore.get(requestedTenantId) || (superAdminMode ? getDefaultTenant() : undefined);
    if (!tenant && getSuperAdminWebhookUrl() && Date.now() - registrySyncState.lastAttemptMs > 5000) {
      await syncTenantsFromSuperAdminCloud({ pushIfRemoteEmpty: false });
      tenant = tenantsStore.get(requestedTenantId) || (superAdminMode ? getDefaultTenant() : undefined);
    }
    if (!tenant || !tenant.aktif) {
      res.status(401).json({
        ok: false,
        licenseInvalid: !superAdminMode,
        message: 'Desa tidak ditemukan atau lisensi sedang dinonaktifkan. Hubungi Super Admin.',
      });
      return;
    }

    // Verifikasi lisensi desa KETAT di server untuk SEMUA login jalur desa (superAdminMode === false)
    if (!superAdminMode) {
      if (isLicenseExpired(tenant.licenseExpiresAt)) {
        res.status(401).json({
          ok: false,
          licenseInvalid: true,
          message: `Masa berlaku lisensi Desa ${tenant.namaDesa} telah berakhir. Hubungi Super Admin.`,
        });
        return;
      }
      const expectedGrant = computeLicenseGrant(tenant);
      const grantValid = Boolean(providedGrant && constantTimeStringEqual(providedGrant, expectedGrant));
      const keyValid = Boolean(providedLicenseKey && constantTimeStringEqual(providedLicenseKey, tenant.licenseKey));
      if (!grantValid && !keyValid) {
        res.status(401).json({
          ok: false,
          licenseInvalid: true,
          message: 'Aktivasi License Key desa tidak valid atau telah di-reset oleh Super Admin. Masukkan kembali License Key desa.',
        });
        return;
      }
    }

    const record = await resolveUserRecordForTenant(tenant, email);
    if (!record) {
      res.status(401).json({
        ok: false,
        message: `Email belum terdaftar pada Desa ${tenant.namaDesa}. Periksa kembali alamat email Anda.`,
      });
      return;
    }

    // Pemisahan peran ketat (gunakan HTTP 401 agar reverse proxy tidak menimpa body JSON)
    if (roleMode === 'admin' && record.peran !== 'admin') {
      res.status(401).json({
        ok: false,
        suggestedRole: 'operator',
        message: 'Akun ini terdaftar sebagai Operator. Silakan pilih tab Masuk Operator.',
      });
      return;
    }
    if (roleMode === 'operator' && record.peran === 'admin') {
      res.status(401).json({
        ok: false,
        suggestedRole: 'admin',
        message: 'Akun ini terdaftar sebagai Administrator. Silakan pilih tab Masuk Administrator.',
      });
      return;
    }

    const matchesEnvPass = (expected: string): boolean =>
      constantTimeStringEqual(rawPassword, expected) ||
      (trimmedPassword !== rawPassword && constantTimeStringEqual(trimmedPassword, expected));

    const matchesHash = (storedHash: string): boolean =>
      verifyPasswordHash(rawPassword, storedHash) ||
      (trimmedPassword !== rawPassword && verifyPasswordHash(trimmedPassword, storedHash));

    let passwordValid = false;

    if (record.peran === 'admin') {
      const envAdminPass = getEnvAdminPasscode();

      if (record.isSuperAdmin) {
        if (envAdminPass) {
          passwordValid = matchesEnvPass(envAdminPass);
        } else if (claimedAdminPasswordHash) {
          passwordValid = matchesHash(claimedAdminPasswordHash);
        } else if (record.passwordHash) {
          passwordValid = matchesHash(record.passwordHash);
        }
        // Jika masuk lewat portal desa (bukan Super Admin) dan email cocok dengan admin_email desa,
        // izinkan kata sandi admin khusus desa tersebut (sesi tetap terkunci ke 1 desa).
        if (!passwordValid && !superAdminMode && tenant.adminEmail === email && tenant.adminPasscodeHash) {
          passwordValid = matchesHash(tenant.adminPasscodeHash);
        }
      } else {
        if (record.passwordHash) {
          passwordValid = matchesHash(record.passwordHash);
        }
        if (!passwordValid && tenant.adminPasscodeHash) {
          passwordValid = matchesHash(tenant.adminPasscodeHash);
        }
        if (!passwordValid && !tenant.adminPasscodeHash) {
          if (envAdminPass) {
            passwordValid = matchesEnvPass(envAdminPass);
          } else if (claimedAdminPasswordHash) {
            passwordValid = matchesHash(claimedAdminPasswordHash);
          }
        }
      }
    } else {
      const envOpPass = getEnvOperatorPasscode();
      if (record.passwordHash) {
        passwordValid = matchesHash(record.passwordHash);
      }
      if (!passwordValid && tenant.operatorPasscodeHash) {
        passwordValid = matchesHash(tenant.operatorPasscodeHash);
      }
      if (!passwordValid && !tenant.operatorPasscodeHash) {
        if (envOpPass) {
          passwordValid = matchesEnvPass(envOpPass);
        } else if (claimedOperatorPasscodeHash) {
          passwordValid = matchesHash(claimedOperatorPasscodeHash);
        }
      }

      if (
        !passwordValid &&
        !record.passwordHash &&
        !tenant.operatorPasscodeHash &&
        !envOpPass &&
        !claimedOperatorPasscodeHash
      ) {
        res.status(401).json({
          ok: false,
          message:
            'Kata sandi login Operator belum diatur oleh Administrator. Hubungi Administrator untuk mengaktifkan akses Operator.',
        });
        return;
      }
    }

    if (!passwordValid) {
      res.status(401).json({ ok: false, message: 'Kata sandi yang Anda masukkan salah. Periksa huruf besar/kecil.' });
      return;
    }

    resetAuthRateLimit(req);

    // Hak Super Admin (dropdown pindah desa & Kelola Multi-Desa) HANYA diberikan
    // jika masuk melalui Portal Super Admin (superAdminMode === true).
    // Jika masuk lewat halaman aktivasi/login desa, sesi TERKUNCI KETAT ke 1 desa tersebut saja.
    const grantSuperAdminSession = Boolean(superAdminMode && record.isSuperAdmin);

    const user = {
      email: record.email,
      nama: record.nama,
      peran: record.peran,
      isSuperAdmin: grantSuperAdminSession,
      tenantId: tenant.id,
    };
    const token = signSessionToken(user);

    res.json({
      ok: true,
      message: `Selamat datang, ${user.nama} (${user.isSuperAdmin ? 'Super Admin' : user.peran === 'admin' ? 'Admin Desa' : 'Operator Desa'} — Desa ${tenant.namaDesa}).`,
      token,
      user,
      activeTenant: toActiveTenant(tenant),
    });
  });

  // 7. Cek sesi aktif
  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res: Response) => {
    const s = req.authSession!;
    const tenant = tenantsStore.get(s.tenantId);
    res.json({
      ok: true,
      user: {
        email: s.sub,
        nama: s.nama,
        peran: s.peran,
        isSuperAdmin: s.isSuperAdmin,
        tenantId: s.tenantId,
      },
      activeTenant: tenant ? toActiveTenant(tenant) : null,
    });
  });

  // 8. Logout (cabut token di server)
  app.post('/api/auth/logout', requireAuth, (req: AuthedRequest, res: Response) => {
    const s = req.authSession!;
    cleanupRevokedTokens();
    revokedTokenIds.set(s.jti, s.exp);
    res.json({ ok: true, message: 'Berhasil keluar dari sesi.' });
  });

  // 9. Ubah kata sandi (Administrator Desa atau Super Admin)
  app.post('/api/auth/change-password', requireAdmin, (req: AuthedRequest, res: Response) => {
    const target = String(req.body?.target || 'admin_self');
    const currentPassword = String(req.body?.currentPassword || '');
    const newPassword = String(req.body?.newPassword || '');

    if (newPassword.length < 6) {
      res.status(400).json({ ok: false, message: 'Kata sandi baru minimal 6 karakter.' });
      return;
    }

    const session = req.authSession!;
    const tenant = tenantsStore.get(session.tenantId);
    const key = userStoreKey(session.tenantId, session.sub);
    const adminRecord = usersStore.get(key);

    if (target === 'admin_self') {
      if (session.isSuperAdmin) {
        const envAdminPass = getEnvAdminPasscode();
        if (envAdminPass) {
          res.status(400).json({
            ok: false,
            message:
              'Kata sandi Super Admin saat ini dikunci oleh variabel lingkungan ADMIN_PASSCODE di panel Secrets.',
          });
          return;
        }
        const activeHash = adminRecord?.passwordHash || claimedAdminPasswordHash;
        if (!activeHash || !verifyPasswordHash(currentPassword, activeHash)) {
          res.status(401).json({ ok: false, message: 'Kata sandi Administrator saat ini tidak cocok.' });
          return;
        }
        const nextHash = hashPassword(newPassword);
        claimedAdminPasswordHash = nextHash;
        usersStore.set(key, {
          email: session.sub,
          nama: adminRecord?.nama || session.nama,
          peran: 'admin',
          passwordHash: nextHash,
        });
        res.json({ ok: true, message: 'Kata sandi Super Admin berhasil diperbarui.' });
        return;
      }

      const nextHash = hashPassword(newPassword);
      usersStore.set(key, {
        email: session.sub,
        nama: adminRecord?.nama || session.nama,
        peran: 'admin',
        passwordHash: nextHash,
      });
      res.json({ ok: true, message: 'Kata sandi Admin Desa berhasil diperbarui.' });
      return;
    }

    if (target === 'operator_shared') {
      if (tenant && !tenant.isDefault) {
        tenant.operatorPasscodeHash = hashPassword(newPassword);
        tenant.updatedAt = new Date().toISOString();
        tenantsStore.set(tenant.id, tenant);
        persistTenantsToDisk();
        res.json({ ok: true, message: `Kata sandi Operator Desa ${tenant.namaDesa} berhasil diperbarui.` });
        return;
      }

      if (getEnvOperatorPasscode()) {
        res.status(400).json({
          ok: false,
          message:
            'Kata sandi Operator saat ini dikunci oleh variabel lingkungan OPERATOR_PASSCODE di panel Secrets.',
        });
        return;
      }

      claimedOperatorPasscodeHash = hashPassword(newPassword);
      res.json({ ok: true, message: 'Kata sandi akses Operator berhasil diperbarui.' });
      return;
    }

    res.status(400).json({ ok: false, message: 'Target perubahan kata sandi tidak dikenali.' });
  });

  // 10. Sinkronkan & atur kredensial pengguna (scoped strictly ke tenantId aktif!)
  app.post('/api/auth/users', requireAdmin, (req: AuthedRequest, res: Response) => {
    const tenantId = req.authSession!.tenantId;
    const email = normalizeEmail(req.body?.email);
    const nama = String(req.body?.nama || '').trim().slice(0, 80);
    const peran: UserRole = req.body?.peran === 'admin' ? 'admin' : 'operator';
    const password = String(req.body?.password || '');

    if (!EMAIL_REGEX.test(email)) {
      res.status(400).json({ ok: false, message: 'Format email pengguna tidak valid.' });
      return;
    }
    if (!nama) {
      res.status(400).json({ ok: false, message: 'Nama lengkap pengguna wajib diisi.' });
      return;
    }
    if (password && password.length < 6) {
      res.status(400).json({ ok: false, message: 'Kata sandi akun minimal 6 karakter.' });
      return;
    }

    const key = userStoreKey(tenantId, email);
    const existing = usersStore.get(key);
    const updated: StoredAuthUser = {
      email,
      nama,
      peran,
      passwordHash: password ? hashPassword(password) : existing?.passwordHash,
    };
    usersStore.set(key, updated);
    remoteUsersCacheByTenant.delete(tenantId);

    res.json({
      ok: true,
      message: password
        ? `Akun ${nama} dan kata sandi login berhasil disimpan.`
        : `Data akses akun ${nama} berhasil diperbarui.`,
      user: {
        email: updated.email,
        nama: updated.nama,
        peran: updated.peran,
        hasCustomPassword: Boolean(updated.passwordHash),
      },
    });
  });

  app.delete('/api/auth/users/:email', requireAdmin, (req: AuthedRequest, res: Response) => {
    const tenantId = req.authSession!.tenantId;
    const email = normalizeEmail(req.params.email);
    if (!email || isSuperAdminEmail(email)) {
      res.status(400).json({ ok: false, message: 'Akun Administrator utama tidak dapat dihapus.' });
      return;
    }
    usersStore.delete(userStoreKey(tenantId, email));
    remoteUsersCacheByTenant.delete(tenantId);
    res.json({ ok: true, message: 'Kredensial pengguna dihapus dari layanan autentikasi desa.' });
  });

  // ============================================================================
  // RUTE MANAJEMEN MULTI-DESA & LICENSE KEY (KHUSUS SUPER ADMIN)
  // ============================================================================

  app.get('/api/tenants/registry-status', requireSuperAdmin, (_req: AuthedRequest, res: Response) => {
    const configured = Boolean(getSuperAdminWebhookUrl());
    res.json({
      ok: true,
      mode: configured ? 'cloud' : 'local',
      configured,
      hasRegistryKey: Boolean(getSuperAdminRegistryKey()),
      spreadsheetTitle: registrySyncState.spreadsheetTitle || '',
      lastSyncedAt: registrySyncState.lastSyncedAt || '',
      lastError: registrySyncState.lastError || '',
      totalTenants: tenantsStore.size,
    });
  });

  app.post('/api/tenants/registry-init', requireSuperAdmin, async (_req: AuthedRequest, res: Response) => {
    const result = await initSuperAdminRegistryCloud();
    if (!result.ok) {
      res.status(400).json({ ok: false, message: result.message });
      return;
    }
    const list = Array.from(tenantsStore.values())
      .sort((a, b) => {
        if (a.isDefault) return -1;
        if (b.isDefault) return 1;
        return a.namaDesa.localeCompare(b.namaDesa, 'id');
      })
      .map(toManageTenant);

    res.json({
      ok: true,
      message: result.message,
      spreadsheetTitle: registrySyncState.spreadsheetTitle || '',
      lastSyncedAt: registrySyncState.lastSyncedAt || '',
      tenants: list,
    });
  });

  app.post('/api/tenants/registry-sync', requireSuperAdmin, async (_req: AuthedRequest, res: Response) => {
    const result = await syncTenantsFromSuperAdminCloud({ pushIfRemoteEmpty: true });
    if (!result.ok) {
      res.status(502).json({ ok: false, message: result.message });
      return;
    }
    const list = Array.from(tenantsStore.values())
      .sort((a, b) => {
        if (a.isDefault) return -1;
        if (b.isDefault) return 1;
        return a.namaDesa.localeCompare(b.namaDesa, 'id');
      })
      .map(toManageTenant);

    res.json({
      ok: true,
      message: result.message,
      spreadsheetTitle: registrySyncState.spreadsheetTitle || '',
      lastSyncedAt: registrySyncState.lastSyncedAt || '',
      tenants: list,
    });
  });

  app.get('/api/tenants/manage', requireSuperAdmin, async (_req: AuthedRequest, res: Response) => {
    if (getSuperAdminWebhookUrl() && Date.now() - registrySyncState.lastAttemptMs > 60000) {
      await syncTenantsFromSuperAdminCloud({ pushIfRemoteEmpty: false });
    }

    const list = Array.from(tenantsStore.values())
      .sort((a, b) => {
        if (a.isDefault) return -1;
        if (b.isDefault) return 1;
        return a.namaDesa.localeCompare(b.namaDesa, 'id');
      })
      .map(toManageTenant);

    res.json({ ok: true, tenants: list });
  });

  app.post('/api/tenants', requireSuperAdmin, async (req: AuthedRequest, res: Response) => {
    const rawId = normalizeTenantId(req.body?.id || req.body?.namaDesa);
    const kodeDesa = String(req.body?.kodeDesa || '').trim().slice(0, 40);
    const namaDesa = String(req.body?.namaDesa || '').trim().slice(0, 80);
    const kecamatan = String(req.body?.kecamatan || '').trim().slice(0, 80);
    const kabupaten = String(req.body?.kabupaten || '').trim().slice(0, 80);
    const spreadsheetId = String(req.body?.spreadsheetId || '').trim().slice(0, 120);
    const webhookUrl = String(req.body?.webhookUrl || '').trim();
    const logoUrl = String(req.body?.logoUrl || '').trim();
    const adminEmail = normalizeEmail(req.body?.adminEmail || '');
    const adminPassword = String(req.body?.adminPassword || '');
    const operatorPassword = String(req.body?.operatorPassword || '');
    const licenseExpiresAt = String(req.body?.licenseExpiresAt || '').trim();
    const aktif = req.body?.aktif !== false;

    if (!rawId || !TENANT_ID_REGEX.test(rawId)) {
      res.status(400).json({
        ok: false,
        message: 'ID Desa harus terdiri dari 2–40 karakter huruf kecil, angka, tanda hubung (-), atau garis bawah (_).',
      });
      return;
    }
    if (tenantsStore.has(rawId)) {
      res.status(409).json({
        ok: false,
        message: `ID Desa "${rawId}" sudah terdaftar. Gunakan ID lain yang unik.`,
      });
      return;
    }
    if (!namaDesa) {
      res.status(400).json({ ok: false, message: 'Nama Desa wajib diisi.' });
      return;
    }
    if (!isAllowedAppsScriptWebhook(webhookUrl)) {
      res.status(400).json({
        ok: false,
        message: 'API Endpoint tidak valid. Harus berupa URL HTTPS resmi berawalan https://script.google.com/macros/s/...',
      });
      return;
    }
    if (!isSafeLogoUrl(logoUrl)) {
      res.status(400).json({
        ok: false,
        message: 'URL Logo tidak valid. Kosongkan atau gunakan tautan HTTPS yang valid.',
      });
      return;
    }
    if (!isValidExpiryDate(licenseExpiresAt)) {
      res.status(400).json({
        ok: false,
        message: 'Format tanggal masa berlaku lisensi tidak valid (gunakan YYYY-MM-DD).',
      });
      return;
    }
    if (adminEmail && !EMAIL_REGEX.test(adminEmail)) {
      res.status(400).json({ ok: false, message: 'Format email Admin Desa tidak valid.' });
      return;
    }
    if (adminPassword && adminPassword.length < 6) {
      res.status(400).json({ ok: false, message: 'Kata sandi khusus Admin Desa minimal 6 karakter.' });
      return;
    }
    if (operatorPassword && operatorPassword.length < 6) {
      res.status(400).json({ ok: false, message: 'Kata sandi khusus Operator Desa minimal 6 karakter.' });
      return;
    }

    const nowIso = new Date().toISOString();
    const created: TenantRecord = {
      id: rawId,
      kodeDesa,
      namaDesa,
      kecamatan,
      kabupaten,
      spreadsheetId,
      webhookUrl,
      logoUrl,
      adminEmail: adminEmail || undefined,
      adminPasscodeHash: adminPassword ? hashPassword(adminPassword) : undefined,
      operatorPasscodeHash: operatorPassword ? hashPassword(operatorPassword) : undefined,
      licenseKey: generateLicenseKey(rawId),
      licenseSalt: crypto.randomBytes(16).toString('hex'),
      licenseExpiresAt,
      aktif,
      isDefault: false,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    tenantsStore.set(created.id, created);
    persistTenantsToDisk();
    const cloudSync = await upsertTenantToSuperAdminCloud(created);

    const suffix =
      cloudSync.configured && !cloudSync.synced
        ? ' (Tersimpan lokal; sinkronisasi ke Basis Data Induk gagal — klik Sinkronkan Direktori.)'
        : cloudSync.synced
        ? ' Data tersimpan permanen di Basis Data Induk Super Admin.'
        : '';

    res.status(201).json({
      ok: true,
      cloudSynced: cloudSync.synced,
      message: `Desa ${created.namaDesa} berhasil ditambahkan dengan License Key ${created.licenseKey}.${suffix}`,
      tenant: toManageTenant(created),
    });
  });

  app.put('/api/tenants/:id', requireSuperAdmin, async (req: AuthedRequest, res: Response) => {
    const id = normalizeTenantId(req.params.id);
    const existing = tenantsStore.get(id);
    if (!existing) {
      res.status(404).json({ ok: false, message: 'Data desa tidak ditemukan.' });
      return;
    }

    const kodeDesa =
      req.body?.kodeDesa !== undefined
        ? String(req.body.kodeDesa).trim().slice(0, 40)
        : existing.kodeDesa;
    const namaDesa =
      req.body?.namaDesa !== undefined
        ? String(req.body.namaDesa).trim().slice(0, 80)
        : existing.namaDesa;
    const kecamatan =
      req.body?.kecamatan !== undefined
        ? String(req.body.kecamatan).trim().slice(0, 80)
        : existing.kecamatan;
    const kabupaten =
      req.body?.kabupaten !== undefined
        ? String(req.body.kabupaten).trim().slice(0, 80)
        : existing.kabupaten;
    const spreadsheetId =
      req.body?.spreadsheetId !== undefined
        ? String(req.body.spreadsheetId).trim().slice(0, 120)
        : existing.spreadsheetId;
    const webhookUrl =
      req.body?.webhookUrl !== undefined
        ? String(req.body.webhookUrl).trim()
        : existing.webhookUrl;
    const logoUrl =
      req.body?.logoUrl !== undefined
        ? String(req.body.logoUrl).trim()
        : existing.logoUrl || '';
    const adminEmail =
      req.body?.adminEmail !== undefined
        ? normalizeEmail(req.body.adminEmail)
        : existing.adminEmail || '';
    const licenseExpiresAt =
      req.body?.licenseExpiresAt !== undefined
        ? String(req.body.licenseExpiresAt).trim()
        : existing.licenseExpiresAt || '';
    const adminPassword = String(req.body?.adminPassword || '');
    const operatorPassword = String(req.body?.operatorPassword || '');
    const clearAdminPasscode = Boolean(req.body?.clearAdminPasscode);
    const clearOperatorPasscode = Boolean(req.body?.clearOperatorPasscode);
    const aktif = req.body?.aktif !== undefined ? Boolean(req.body.aktif) : existing.aktif;

    if (!namaDesa) {
      res.status(400).json({ ok: false, message: 'Nama Desa wajib diisi.' });
      return;
    }
    if (!isAllowedAppsScriptWebhook(webhookUrl)) {
      res.status(400).json({
        ok: false,
        message: 'API Endpoint tidak valid. Harus berupa URL HTTPS resmi berawalan https://script.google.com/macros/s/...',
      });
      return;
    }
    if (!isSafeLogoUrl(logoUrl)) {
      res.status(400).json({
        ok: false,
        message: 'URL Logo tidak valid. Kosongkan atau gunakan tautan HTTPS yang valid.',
      });
      return;
    }
    if (!isValidExpiryDate(licenseExpiresAt)) {
      res.status(400).json({
        ok: false,
        message: 'Format tanggal masa berlaku lisensi tidak valid (gunakan YYYY-MM-DD).',
      });
      return;
    }
    if (adminEmail && !EMAIL_REGEX.test(adminEmail)) {
      res.status(400).json({ ok: false, message: 'Format email Admin Desa tidak valid.' });
      return;
    }
    if (adminPassword && adminPassword.length < 6) {
      res.status(400).json({ ok: false, message: 'Kata sandi khusus Admin Desa minimal 6 karakter.' });
      return;
    }
    if (operatorPassword && operatorPassword.length < 6) {
      res.status(400).json({ ok: false, message: 'Kata sandi khusus Operator Desa minimal 6 karakter.' });
      return;
    }
    if (existing.isDefault && !aktif) {
      res.status(400).json({ ok: false, message: 'Desa utama bawaan tidak dapat dinonaktifkan.' });
      return;
    }

    const updated: TenantRecord = {
      ...existing,
      kodeDesa,
      namaDesa,
      kecamatan,
      kabupaten,
      spreadsheetId,
      webhookUrl,
      logoUrl,
      adminEmail: adminEmail || undefined,
      licenseExpiresAt,
      adminPasscodeHash: clearAdminPasscode
        ? undefined
        : adminPassword
        ? hashPassword(adminPassword)
        : existing.adminPasscodeHash,
      operatorPasscodeHash: clearOperatorPasscode
        ? undefined
        : operatorPassword
        ? hashPassword(operatorPassword)
        : existing.operatorPasscodeHash,
      aktif,
      updatedAt: new Date().toISOString(),
    };

    tenantsStore.set(updated.id, updated);
    remoteUsersCacheByTenant.delete(updated.id);
    persistTenantsToDisk();
    const cloudSync = await upsertTenantToSuperAdminCloud(updated);

    const suffix =
      cloudSync.configured && !cloudSync.synced
        ? ' (Tersimpan lokal; sinkronisasi ke Basis Data Induk gagal.)'
        : '';

    res.json({
      ok: true,
      cloudSynced: cloudSync.synced,
      message: `Konfigurasi Desa ${updated.namaDesa} berhasil diperbarui.${suffix}`,
      tenant: toManageTenant(updated),
    });
  });

  // Reset / Generate ulang License Key desa (otomatis memutus aktivasi perangkat lama!)
  app.post('/api/tenants/:id/regenerate-license', requireSuperAdmin, async (req: AuthedRequest, res: Response) => {
    const id = normalizeTenantId(req.params.id);
    const existing = tenantsStore.get(id);
    if (!existing) {
      res.status(404).json({ ok: false, message: 'Data desa tidak ditemukan.' });
      return;
    }

    const updated: TenantRecord = {
      ...existing,
      licenseKey: generateLicenseKey(existing.id),
      licenseSalt: crypto.randomBytes(16).toString('hex'),
      updatedAt: new Date().toISOString(),
    };

    tenantsStore.set(updated.id, updated);
    persistTenantsToDisk();
    const cloudSync = await upsertTenantToSuperAdminCloud(updated);

    const suffix =
      cloudSync.configured && !cloudSync.synced
        ? ' (Tersimpan lokal; sinkronisasi ke Basis Data Induk gagal.)'
        : '';

    res.json({
      ok: true,
      cloudSynced: cloudSync.synced,
      message: `License Key baru untuk Desa ${updated.namaDesa} berhasil dibuat. Perangkat lama harus diaktivasi ulang.${suffix}`,
      tenant: toManageTenant(updated),
    });
  });

  app.delete('/api/tenants/:id', requireSuperAdmin, async (req: AuthedRequest, res: Response) => {
    const id = normalizeTenantId(req.params.id);
    const existing = tenantsStore.get(id);
    if (!existing) {
      res.status(404).json({ ok: false, message: 'Data desa tidak ditemukan.' });
      return;
    }
    if (existing.isDefault || id === DEFAULT_TENANT_ID) {
      res.status(400).json({ ok: false, message: 'Desa utama bawaan tidak dapat dihapus.' });
      return;
    }
    if (req.authSession?.tenantId === id) {
      res.status(400).json({
        ok: false,
        message: 'Pindah terlebih dahulu ke desa lain sebelum menghapus desa yang sedang aktif.',
      });
      return;
    }

    tenantsStore.delete(id);
    remoteUsersCacheByTenant.delete(id);
    persistTenantsToDisk();
    const cloudSync = await deleteTenantFromSuperAdminCloud(id);

    const suffix =
      cloudSync.configured && !cloudSync.synced
        ? ' (Terhapus lokal; sinkronisasi hapus ke Basis Data Induk gagal.)'
        : '';

    res.json({
      ok: true,
      cloudSynced: cloudSync.synced,
      message: `Desa ${existing.namaDesa} dihapus dari direktori. Basis Data Cloud desa tetap aman dan tidak terhapus.${suffix}`,
    });
  });

  app.post('/api/tenants/switch', requireSuperAdmin, (req: AuthedRequest, res: Response) => {
    const targetId = normalizeTenantId(req.body?.tenantId);
    const target = tenantsStore.get(targetId);
    if (!target || !target.aktif) {
      res.status(404).json({ ok: false, message: 'Desa tujuan tidak ditemukan atau sedang nonaktif.' });
      return;
    }

    const s = req.authSession!;
    cleanupRevokedTokens();
    revokedTokenIds.set(s.jti, s.exp);

    const nextUser = {
      email: s.sub,
      nama: s.nama,
      peran: 'admin' as UserRole,
      isSuperAdmin: true,
      tenantId: target.id,
    };
    const nextToken = signSessionToken(nextUser);

    res.json({
      ok: true,
      message: `Berhasil beralih ke ruang kerja Desa ${target.namaDesa}.`,
      token: nextToken,
      user: nextUser,
      activeTenant: toActiveTenant(target),
    });
  });

  app.post('/api/tenants/test', requireSuperAdmin, async (req: AuthedRequest, res: Response) => {
    const webhookUrl = String(req.body?.webhookUrl || '').trim();
    if (!isAllowedAppsScriptWebhook(webhookUrl)) {
      res.status(400).json({
        ok: false,
        message: 'API Endpoint harus menggunakan tautan HTTPS resmi https://script.google.com/macros/s/...',
      });
      return;
    }

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 10000);
      const pingRes = await fetch(`${webhookUrl}?action=ping`, {
        method: 'GET',
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      if (!pingRes.ok) {
        res.status(502).json({
          ok: false,
          message: `Endpoint merespons HTTP ${pingRes.status}. Pastikan deployment diizinkan untuk akses "Anyone".`,
        });
        return;
      }

      const json = (await pingRes.json().catch(() => null)) as {
        status?: string;
        ok?: boolean;
        message?: string;
        spreadsheetTitle?: string;
      } | null;

      if (json && (json.status === 'success' || json.ok)) {
        res.json({
          ok: true,
          message: 'Koneksi ke Basis Data Cloud berhasil diverifikasi!',
          title: json.spreadsheetTitle || '',
        });
        return;
      }

      res.status(400).json({
        ok: false,
        message: json?.message || 'Endpoint merespons, namun format jawaban tidak sesuai skema PANDAWA.',
      });
    } catch (err: any) {
      res.status(502).json({
        ok: false,
        message: `Gagal menghubungi Basis Data Cloud: ${err?.name === 'AbortError' ? 'Waktu koneksi habis (timeout)' : 'Periksa URL endpoint dan izin akses.'}`,
      });
    }
  });

  return app;
}

export const apiApp = createApiApp();
export default apiApp;

// ============================================================================
// SERVER STANDALONE (DEV / PRODUKSI NODE.JS — TIDAK DIJALANKAN DI VERCEL)
// ============================================================================

async function startServer() {
  const app = apiApp;
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
      plugins: [
        {
          name: 'disable-vite-client-ws-when-hmr-off',
          enforce: 'post',
          transform(code, id) {
            if (id.includes('vite/dist/client/client.mjs') || id.endsWith('/@vite/client')) {
              return code
                .replace(/await wsTransport\.connect\(handlers\);/g, 'return;')
                .replace(/await wsTransport\.disconnect\(\);/g, 'return;')
                .replace(/wsTransport\.send\(data\);/g, 'return;');
            }
            return null;
          },
        },
      ],
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`PANDAWA server aktif pada http://0.0.0.0:${PORT}`);
    if (getSuperAdminWebhookUrl()) {
      void syncTenantsFromSuperAdminCloud({ pushIfRemoteEmpty: false }).then(() => {
        const defaultTenant = getDefaultTenant();
        void fetchRemoteUsersForTenant(defaultTenant);
      });
    } else {
      const defaultTenant = getDefaultTenant();
      void fetchRemoteUsersForTenant(defaultTenant);
    }
  });
}

if (!IS_SERVERLESS) {
  startServer().catch((err) => {
    console.error('Gagal menjalankan server PANDAWA:', err);
    process.exit(1);
  });
}

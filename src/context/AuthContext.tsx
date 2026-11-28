/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import {
  User,
  TenantPublicInfo,
  ActivatedVillageInfo,
  ActiveTenantInfo,
  TenantManageRecord,
} from '../types/pbj';
import { spreadsheetService } from '../services/spreadsheet';

export interface AuthStatusInfo {
  initialized: boolean;
  envAdminConfigured: boolean;
  envOperatorConfigured: boolean;
  operatorEnabled: boolean;
  primaryAdminEmail: string;
}

interface BootstrapPayload {
  adminEmail: string;
  adminName: string;
  adminPassword: string;
  operatorPassword?: string;
}

interface ChangePasswordPayload {
  target: 'admin_self' | 'operator_shared';
  currentPassword?: string;
  newPassword: string;
}

interface SyncUserCredentialPayload {
  email: string;
  nama: string;
  peran: 'admin' | 'operator';
  password?: string;
}

export interface UpsertTenantPayload {
  id?: string;
  kodeDesa: string;
  namaDesa: string;
  kecamatan: string;
  kabupaten: string;
  spreadsheetId: string;
  webhookUrl: string;
  logoUrl?: string;
  adminEmail?: string;
  adminPassword?: string;
  operatorPassword?: string;
  licenseExpiresAt?: string;
  clearAdminPasscode?: boolean;
  clearOperatorPasscode?: boolean;
  aktif?: boolean;
}

export interface RegistryStatusInfo {
  mode: 'cloud' | 'local';
  configured: boolean;
  hasRegistryKey: boolean;
  spreadsheetTitle: string;
  lastSyncedAt: string;
  lastError: string;
  totalTenants: number;
}

interface AuthContextType {
  currentUser: User | null;
  isAuthenticated: boolean;
  isAdmin: boolean;
  isSuperAdmin: boolean;
  isOperator: boolean;
  enteredViaSuperAdminPortal: boolean;
  isAuthLoading: boolean;
  authStatus: AuthStatusInfo;
  tenants: TenantPublicInfo[];
  activeTenant: ActiveTenantInfo | null;
  activatedVillage: ActivatedVillageInfo | null;
  urlDesaSlug: string;
  activationNotice: string;
  refreshAuthStatus: () => Promise<void>;
  refreshTenants: () => Promise<void>;
  activateWithLicenseKey: (licenseKey: string) => Promise<{ success: boolean; message: string }>;
  clearVillageActivation: () => void;
  bootstrapAdmin: (payload: BootstrapPayload) => Promise<{ success: boolean; message: string }>;
  loginWithCredentials: (
    email: string,
    password: string,
    roleMode: 'admin' | 'operator',
    options?: { superAdminMode?: boolean }
  ) => Promise<{ success: boolean; message: string; suggestedRole?: 'admin' | 'operator' }>;
  logout: () => Promise<void>;
  switchTenant: (tenantId: string) => Promise<{ success: boolean; message: string }>;
  changePassword: (payload: ChangePasswordPayload) => Promise<{ success: boolean; message: string }>;
  syncUserCredential: (
    payload: SyncUserCredentialPayload
  ) => Promise<{ success: boolean; message: string }>;
  removeUserCredential: (email: string) => Promise<{ success: boolean; message: string }>;
  listManagedTenants: () => Promise<{
    success: boolean;
    tenants: TenantManageRecord[];
    message?: string;
  }>;
  createTenant: (
    payload: UpsertTenantPayload
  ) => Promise<{ success: boolean; message: string; tenant?: TenantManageRecord }>;
  updateTenant: (
    id: string,
    payload: Partial<UpsertTenantPayload>
  ) => Promise<{ success: boolean; message: string; tenant?: TenantManageRecord }>;
  regenerateTenantLicense: (
    id: string
  ) => Promise<{ success: boolean; message: string; tenant?: TenantManageRecord }>;
  deleteTenant: (id: string) => Promise<{ success: boolean; message: string }>;
  testTenantWebhook: (
    webhookUrl: string
  ) => Promise<{ success: boolean; message: string; title?: string }>;
  getRegistryStatus: () => Promise<{
    success: boolean;
    status?: RegistryStatusInfo;
    message?: string;
  }>;
  initSuperAdminRegistry: () => Promise<{
    success: boolean;
    message: string;
    tenants?: TenantManageRecord[];
  }>;
  syncSuperAdminRegistry: () => Promise<{
    success: boolean;
    message: string;
    tenants?: TenantManageRecord[];
  }>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

// Menyimpan HANYA status aktivasi perangkat desa (bukan token sesi / bukan kata sandi)
const ACTIVATED_VILLAGE_STORAGE_KEY = 'pbj_activated_village_v1';

const DEFAULT_AUTH_STATUS: AuthStatusInfo = {
  initialized: false,
  envAdminConfigured: false,
  envOperatorConfigured: false,
  operatorEnabled: false,
  primaryAdminEmail: 'arunkacreatif@gmail.com',
};

function readUrlDesaSlug(): string {
  try {
    const params = new URLSearchParams(window.location.search);
    const raw = params.get('desa') || '';
    return raw
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '');
  } catch {
    return '';
  }
}

async function safeFetchAuthJson(
  url: string,
  init: RequestInit,
  allowRetry = false
): Promise<{ ok: boolean; status: number; data: Record<string, any> }> {
  const execute = async () => {
    const res = await fetch(url, init);
    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      const data = (await res.json()) as Record<string, any>;
      return { ok: res.ok, status: res.status, data };
    }
    if (res.status === 403) {
      return {
        ok: false,
        status: 403,
        data: { ok: false, message: 'Akses ditolak. Fitur ini khusus Administrator / Super Admin.' },
      };
    }
    throw new Error(`HTTP_${res.status}`);
  };

  try {
    return await execute();
  } catch (err) {
    if (allowRetry) {
      await new Promise((resolve) => setTimeout(resolve, 1000));
      return await execute();
    }
    throw err;
  }
}

function applyTenantToSpreadsheet(tenant: ActiveTenantInfo | null): void {
  if (!tenant) return;
  spreadsheetService.setActiveTenant(tenant.id, {
    spreadsheetId: tenant.spreadsheetId,
    webhookUrl: tenant.webhookUrl,
    namaDesa: tenant.namaDesa,
    kecamatan: tenant.kecamatan,
    kabupaten: tenant.kabupaten,
    kodeDesa: tenant.kodeDesa,
    logoUrl: tenant.logoUrl,
  });
}

function saveDeviceActivation(tenantId: string, grant: string): void {
  try {
    localStorage.setItem(ACTIVATED_VILLAGE_STORAGE_KEY, JSON.stringify({ tenantId, grant }));
  } catch {
    // ignore
  }
}

function clearDeviceActivationStorage(): void {
  try {
    localStorage.removeItem(ACTIVATED_VILLAGE_STORAGE_KEY);
    localStorage.removeItem('pbj_selected_tenant_id');
  } catch {
    // ignore
  }
}

function readDeviceActivationStorage(): { tenantId: string; grant: string } | null {
  try {
    const raw = localStorage.getItem(ACTIVATED_VILLAGE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.tenantId === 'string' && typeof parsed.grant === 'string') {
      return { tenantId: parsed.tenantId, grant: parsed.grant };
    }
  } catch {
    // ignore
  }
  return null;
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Token sesi dan data pengguna disimpan HANYA di memori React (tidak pernah di localStorage/sessionStorage)
  const [sessionToken, setSessionToken] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [authStatus, setAuthStatus] = useState<AuthStatusInfo>(DEFAULT_AUTH_STATUS);
  const [tenants, setTenants] = useState<TenantPublicInfo[]>([]);
  const [activeTenant, setActiveTenant] = useState<ActiveTenantInfo | null>(null);
  const [activatedVillage, setActivatedVillage] = useState<ActivatedVillageInfo | null>(null);
  const [activationNotice, setActivationNotice] = useState<string>('');
  const [urlDesaSlug] = useState<string>(() => readUrlDesaSlug());
  const [enteredViaSuperAdminPortal, setEnteredViaSuperAdminPortal] = useState<boolean>(false);
  const [isAuthLoading, setIsAuthLoading] = useState<boolean>(true);

  const refreshAuthStatus = useCallback(async () => {
    try {
      const { ok, data } = await safeFetchAuthJson('/api/auth/status', { method: 'GET' }, true);
      if (ok && data) {
        setAuthStatus({
          initialized: Boolean(data.initialized),
          envAdminConfigured: Boolean(data.envAdminConfigured),
          envOperatorConfigured: Boolean(data.envOperatorConfigured),
          operatorEnabled: Boolean(data.operatorEnabled),
          primaryAdminEmail: String(data.primaryAdminEmail || 'arunkacreatif@gmail.com'),
        });
      }
    } catch {
      // Abaikan jika server sedang memulai ulang
    }
  }, []);

  const fetchTenantsForSuperAdmin = useCallback(async (tokenOverride?: string) => {
    const activeTok = tokenOverride || sessionToken;
    if (!activeTok) {
      setTenants([]);
      return;
    }
    try {
      const { ok, data } = await safeFetchAuthJson(
        '/api/tenants',
        {
          method: 'GET',
          headers: { Authorization: `Bearer ${activeTok}` },
        },
        true
      );
      if (ok && Array.isArray(data.tenants)) {
        setTenants(data.tenants as TenantPublicInfo[]);
      }
    } catch {
      // Abaikan
    }
  }, [sessionToken]);

  const refreshTenants = useCallback(async () => {
    await fetchTenantsForSuperAdmin();
  }, [fetchTenantsForSuperAdmin]);

  useEffect(() => {
    // Bersihkan kunci sesi lama dari localStorage bila masih tersisa
    try {
      localStorage.removeItem('pbj_current_user');
    } catch {
      // ignore
    }

    const verifySavedVillage = async () => {
      const saved = readDeviceActivationStorage();
      if (!saved) return;

      // Jika tautan membawa ?desa=slug yang berbeda dari aktivasi tersimpan, minta aktivasi desa tautan tersebut
      if (urlDesaSlug && saved.tenantId !== urlDesaSlug) {
        clearDeviceActivationStorage();
        setActivatedVillage(null);
        return;
      }

      try {
        const { ok, data } = await safeFetchAuthJson(
          '/api/tenants/verify-activation',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(saved),
          },
          true
        );
        if (ok && data.ok && data.tenant) {
          setActivatedVillage({
            ...(data.tenant as TenantPublicInfo),
            grant: saved.grant,
          });
          setActivationNotice('');
        } else {
          clearDeviceActivationStorage();
          setActivatedVillage(null);
          if (data?.message) {
            setActivationNotice(String(data.message));
          }
        }
      } catch {
        // Biarkan halaman aktivasi tampil jika server tidak terjangkau
      }
    };

    Promise.all([refreshAuthStatus(), verifySavedVillage()]).finally(() => {
      setIsAuthLoading(false);
    });
  }, [refreshAuthStatus, urlDesaSlug]);

  const activateWithLicenseKey = useCallback(
    async (licenseKey: string): Promise<{ success: boolean; message: string }> => {
      try {
        const { ok, data } = await safeFetchAuthJson(
          '/api/tenants/activate',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              licenseKey: licenseKey.trim(),
              desaSlug: urlDesaSlug || undefined,
            }),
          },
          true
        );
        if (!ok || !data.ok || !data.tenant || !data.grant) {
          return {
            success: false,
            message: data.message || 'License Key tidak valid.',
          };
        }
        const tenant = data.tenant as TenantPublicInfo;
        const grant = String(data.grant);
        saveDeviceActivation(tenant.id, grant);
        setActivatedVillage({ ...tenant, grant });
        setActivationNotice('');
        return {
          success: true,
          message: data.message || `Lisensi Desa ${tenant.namaDesa} berhasil diaktifkan.`,
        };
      } catch {
        return {
          success: false,
          message: 'Gagal terhubung ke server verifikasi lisensi. Coba beberapa saat lagi.',
        };
      }
    },
    [urlDesaSlug]
  );

  const clearVillageActivation = useCallback(() => {
    clearDeviceActivationStorage();
    setActivatedVillage(null);
    setActivationNotice('');
  }, []);

  const bootstrapAdmin = useCallback(
    async (payload: BootstrapPayload): Promise<{ success: boolean; message: string }> => {
      try {
        const { ok, data } = await safeFetchAuthJson(
          '/api/auth/bootstrap',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          },
          true
        );
        if (!ok || !data.ok) {
          return {
            success: false,
            message: data.message || 'Gagal melakukan aktivasi awal Administrator.',
          };
        }
        const tenantInfo = (data.activeTenant || null) as ActiveTenantInfo | null;
        applyTenantToSpreadsheet(tenantInfo);
        setActiveTenant(tenantInfo);
        setSessionToken(data.token);
        setCurrentUser(data.user);
        await Promise.all([refreshAuthStatus(), fetchTenantsForSuperAdmin(data.token)]);
        return {
          success: true,
          message: data.message || 'Aktivasi Administrator berhasil.',
        };
      } catch {
        return {
          success: false,
          message: 'Tidak dapat terhubung ke layanan autentikasi server.',
        };
      }
    },
    [refreshAuthStatus, fetchTenantsForSuperAdmin]
  );

  const loginWithCredentials = useCallback(
    async (
      email: string,
      password: string,
      roleMode: 'admin' | 'operator',
      options?: { superAdminMode?: boolean }
    ): Promise<{ success: boolean; message: string; suggestedRole?: 'admin' | 'operator' }> => {
      const superAdminMode = Boolean(options?.superAdminMode);

      if (!superAdminMode && !activatedVillage) {
        return {
          success: false,
          message: 'Silakan aktifkan License Key desa terlebih dahulu sebelum masuk.',
        };
      }

      try {
        const { ok, data } = await safeFetchAuthJson(
          '/api/auth/login',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              email: email.trim().toLowerCase(),
              password,
              roleMode: superAdminMode ? 'admin' : roleMode,
              superAdminMode,
              tenantId: superAdminMode
                ? urlDesaSlug || activatedVillage?.id || 'poncol'
                : activatedVillage!.id,
              licenseGrant: superAdminMode ? undefined : activatedVillage!.grant,
            }),
          },
          true
        );
        if (!ok || !data.ok) {
          if (data.licenseInvalid) {
            clearDeviceActivationStorage();
            setActivatedVillage(null);
            setActivationNotice(String(data.message || 'Lisensi desa perlu diaktifkan ulang.'));
          }
          return {
            success: false,
            message: data.message || 'Email atau kata sandi tidak valid.',
            suggestedRole:
              data.suggestedRole === 'admin' || data.suggestedRole === 'operator'
                ? data.suggestedRole
                : undefined,
          };
        }

        const tenantInfo = (data.activeTenant || null) as ActiveTenantInfo | null;
        applyTenantToSpreadsheet(tenantInfo);
        setActiveTenant(tenantInfo);
        setEnteredViaSuperAdminPortal(Boolean(superAdminMode && data.user?.isSuperAdmin));
        setSessionToken(data.token);
        setCurrentUser(data.user);

        if (data.user?.isSuperAdmin) {
          void fetchTenantsForSuperAdmin(data.token);
        } else {
          setTenants([]);
        }

        return {
          success: true,
          message: data.message || 'Berhasil masuk.',
        };
      } catch {
        return {
          success: false,
          message: 'Gagal terhubung ke server autentikasi. Coba beberapa saat lagi.',
        };
      }
    },
    [activatedVillage, urlDesaSlug, fetchTenantsForSuperAdmin]
  );

  const logout = useCallback(async () => {
    const activeToken = sessionToken;
    setSessionToken(null);
    setCurrentUser(null);
    setActiveTenant(null);
    setEnteredViaSuperAdminPortal(false);
    setTenants([]);

    if (activeToken) {
      try {
        await fetch('/api/auth/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${activeToken}` },
        });
      } catch {
        // Sesi memori sudah dibersihkan
      }
    }
  }, [sessionToken]);

  const switchTenant = useCallback(
    async (tenantId: string): Promise<{ success: boolean; message: string }> => {
      if (!sessionToken) {
        return { success: false, message: 'Sesi tidak aktif. Silakan masuk kembali.' };
      }
      try {
        const { ok, data } = await safeFetchAuthJson('/api/tenants/switch', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${sessionToken}`,
          },
          body: JSON.stringify({ tenantId }),
        });
        if (!ok || !data.ok) {
          return {
            success: false,
            message: data.message || 'Gagal berpindah desa.',
          };
        }
        const tenantInfo = (data.activeTenant || null) as ActiveTenantInfo | null;
        applyTenantToSpreadsheet(tenantInfo);
        setSessionToken(data.token);
        setCurrentUser(data.user);
        setActiveTenant(tenantInfo);
        return {
          success: true,
          message: data.message || 'Berhasil beralih desa.',
        };
      } catch {
        return {
          success: false,
          message: 'Gagal menghubungi server untuk berpindah desa.',
        };
      }
    },
    [sessionToken]
  );

  const changePassword = useCallback(
    async (payload: ChangePasswordPayload): Promise<{ success: boolean; message: string }> => {
      if (!sessionToken) {
        return { success: false, message: 'Sesi tidak aktif. Silakan masuk kembali.' };
      }
      try {
        const { ok, data } = await safeFetchAuthJson('/api/auth/change-password', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${sessionToken}`,
          },
          body: JSON.stringify(payload),
        });
        if (!ok || !data.ok) {
          return {
            success: false,
            message: data.message || 'Gagal memperbarui kata sandi.',
          };
        }
        await refreshAuthStatus();
        return {
          success: true,
          message: data.message || 'Kata sandi berhasil diperbarui.',
        };
      } catch {
        return {
          success: false,
          message: 'Tidak dapat terhubung ke layanan autentikasi server.',
        };
      }
    },
    [sessionToken, refreshAuthStatus]
  );

  const syncUserCredential = useCallback(
    async (payload: SyncUserCredentialPayload): Promise<{ success: boolean; message: string }> => {
      if (!sessionToken) {
        return { success: false, message: 'Sesi Administrator tidak aktif.' };
      }
      try {
        const { ok, data } = await safeFetchAuthJson('/api/auth/users', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${sessionToken}`,
          },
          body: JSON.stringify(payload),
        });
        if (!ok || !data.ok) {
          return {
            success: false,
            message: data.message || 'Gagal menyinkronkan kredensial pengguna.',
          };
        }
        await refreshAuthStatus();
        return {
          success: true,
          message: data.message || 'Kredensial pengguna berhasil diperbarui.',
        };
      } catch {
        return {
          success: false,
          message: 'Gagal menghubungi server autentikasi.',
        };
      }
    },
    [sessionToken, refreshAuthStatus]
  );

  const removeUserCredential = useCallback(
    async (email: string): Promise<{ success: boolean; message: string }> => {
      if (!sessionToken) {
        return { success: false, message: 'Sesi Administrator tidak aktif.' };
      }
      try {
        const { ok, data } = await safeFetchAuthJson(
          `/api/auth/users/${encodeURIComponent(email.trim().toLowerCase())}`,
          {
            method: 'DELETE',
            headers: {
              Authorization: `Bearer ${sessionToken}`,
            },
          }
        );
        if (!ok || !data.ok) {
          return {
            success: false,
            message: data.message || 'Gagal menghapus kredensial pengguna.',
          };
        }
        return { success: true, message: data.message || 'Kredensial dihapus.' };
      } catch {
        return { success: false, message: 'Gagal menghubungi server autentikasi.' };
      }
    },
    [sessionToken]
  );

  const listManagedTenants = useCallback(async () => {
    if (!sessionToken) {
      return { success: false, tenants: [] as TenantManageRecord[], message: 'Sesi Super Admin tidak aktif.' };
    }
    try {
      const { ok, data } = await safeFetchAuthJson('/api/tenants/manage', {
        method: 'GET',
        headers: { Authorization: `Bearer ${sessionToken}` },
      });
      if (!ok || !data.ok) {
        return {
          success: false,
          tenants: [] as TenantManageRecord[],
          message: data.message || 'Gagal memuat daftar desa.',
        };
      }
      return {
        success: true,
        tenants: (data.tenants || []) as TenantManageRecord[],
      };
    } catch {
      return {
        success: false,
        tenants: [] as TenantManageRecord[],
        message: 'Gagal menghubungi server direktori desa.',
      };
    }
  }, [sessionToken]);

  const createTenant = useCallback(
    async (payload: UpsertTenantPayload) => {
      if (!sessionToken) {
        return { success: false, message: 'Sesi Super Admin tidak aktif.' };
      }
      try {
        const { ok, data } = await safeFetchAuthJson('/api/tenants', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${sessionToken}`,
          },
          body: JSON.stringify(payload),
        });
        if (!ok || !data.ok) {
          return { success: false, message: data.message || 'Gagal menambahkan desa baru.' };
        }
        await fetchTenantsForSuperAdmin();
        return {
          success: true,
          message: data.message || 'Desa baru berhasil ditambahkan.',
          tenant: data.tenant as TenantManageRecord,
        };
      } catch {
        return { success: false, message: 'Gagal menghubungi server direktori desa.' };
      }
    },
    [sessionToken, fetchTenantsForSuperAdmin]
  );

  const updateTenant = useCallback(
    async (id: string, payload: Partial<UpsertTenantPayload>) => {
      if (!sessionToken) {
        return { success: false, message: 'Sesi Super Admin tidak aktif.' };
      }
      try {
        const { ok, data } = await safeFetchAuthJson(`/api/tenants/${encodeURIComponent(id)}`, {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${sessionToken}`,
          },
          body: JSON.stringify(payload),
        });
        if (!ok || !data.ok) {
          return { success: false, message: data.message || 'Gagal memperbarui data desa.' };
        }
        const updated = data.tenant as TenantManageRecord;
        if (activeTenant && activeTenant.id === updated.id) {
          const nextActive: ActiveTenantInfo = {
            id: updated.id,
            kodeDesa: updated.kodeDesa,
            namaDesa: updated.namaDesa,
            kecamatan: updated.kecamatan,
            kabupaten: updated.kabupaten,
            logoUrl: updated.logoUrl,
            aktif: updated.aktif,
            licenseExpiresAt: updated.licenseExpiresAt,
            spreadsheetId: updated.spreadsheetId,
            webhookUrl: updated.webhookUrl,
          };
          applyTenantToSpreadsheet(nextActive);
          setActiveTenant(nextActive);
        }
        await fetchTenantsForSuperAdmin();
        return {
          success: true,
          message: data.message || 'Data desa berhasil diperbarui.',
          tenant: updated,
        };
      } catch {
        return { success: false, message: 'Gagal menghubungi server direktori desa.' };
      }
    },
    [sessionToken, activeTenant, fetchTenantsForSuperAdmin]
  );

  const regenerateTenantLicense = useCallback(
    async (id: string) => {
      if (!sessionToken) {
        return { success: false, message: 'Sesi Super Admin tidak aktif.' };
      }
      try {
        const { ok, data } = await safeFetchAuthJson(
          `/api/tenants/${encodeURIComponent(id)}/regenerate-license`,
          {
            method: 'POST',
            headers: { Authorization: `Bearer ${sessionToken}` },
          }
        );
        if (!ok || !data.ok) {
          return { success: false, message: data.message || 'Gagal mereset License Key.' };
        }
        return {
          success: true,
          message: data.message || 'License Key baru berhasil dibuat.',
          tenant: data.tenant as TenantManageRecord,
        };
      } catch {
        return { success: false, message: 'Gagal menghubungi server direktori desa.' };
      }
    },
    [sessionToken]
  );

  const deleteTenant = useCallback(
    async (id: string) => {
      if (!sessionToken) {
        return { success: false, message: 'Sesi Super Admin tidak aktif.' };
      }
      try {
        const { ok, data } = await safeFetchAuthJson(`/api/tenants/${encodeURIComponent(id)}`, {
          method: 'DELETE',
          headers: {
            Authorization: `Bearer ${sessionToken}`,
          },
        });
        if (!ok || !data.ok) {
          return { success: false, message: data.message || 'Gagal menghapus desa.' };
        }
        await fetchTenantsForSuperAdmin();
        return { success: true, message: data.message || 'Desa berhasil dihapus dari direktori.' };
      } catch {
        return { success: false, message: 'Gagal menghubungi server direktori desa.' };
      }
    },
    [sessionToken, fetchTenantsForSuperAdmin]
  );

  const testTenantWebhook = useCallback(
    async (webhookUrl: string) => {
      if (!sessionToken) {
        return { success: false, message: 'Sesi Super Admin tidak aktif.' };
      }
      try {
        const { ok, data } = await safeFetchAuthJson('/api/tenants/test', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${sessionToken}`,
          },
          body: JSON.stringify({ webhookUrl }),
        });
        if (!ok || !data.ok) {
          return {
            success: false,
            message: data.message || 'Gagal menguji koneksi Basis Data Cloud.',
          };
        }
        return {
          success: true,
          message: data.message || 'Koneksi berhasil diverifikasi!',
          title: data.title ? String(data.title) : undefined,
        };
      } catch {
        return { success: false, message: 'Gagal menghubungi server pengujian koneksi.' };
      }
    },
    [sessionToken]
  );

  const getRegistryStatus = useCallback(async () => {
    if (!sessionToken) {
      return { success: false, message: 'Sesi Super Admin tidak aktif.' };
    }
    try {
      const { ok, data } = await safeFetchAuthJson('/api/tenants/registry-status', {
        method: 'GET',
        headers: { Authorization: `Bearer ${sessionToken}` },
      });
      if (!ok || !data.ok) {
        return {
          success: false,
          message: data.message || 'Gagal membaca status Basis Data Induk.',
        };
      }
      return {
        success: true,
        status: {
          mode: data.mode === 'cloud' ? 'cloud' : 'local',
          configured: Boolean(data.configured),
          hasRegistryKey: Boolean(data.hasRegistryKey),
          spreadsheetTitle: String(data.spreadsheetTitle || ''),
          lastSyncedAt: String(data.lastSyncedAt || ''),
          lastError: String(data.lastError || ''),
          totalTenants: Number(data.totalTenants || 0),
        } as RegistryStatusInfo,
      };
    } catch {
      return { success: false, message: 'Gagal menghubungi server status Basis Data Induk.' };
    }
  }, [sessionToken]);

  const initSuperAdminRegistry = useCallback(async () => {
    if (!sessionToken) {
      return { success: false, message: 'Sesi Super Admin tidak aktif.' };
    }
    try {
      const { ok, data } = await safeFetchAuthJson('/api/tenants/registry-init', {
        method: 'POST',
        headers: { Authorization: `Bearer ${sessionToken}` },
      });
      if (!ok || !data.ok) {
        return {
          success: false,
          message: data.message || 'Gagal menginisialisasi tabel DIREKTORI_DESA.',
        };
      }
      await fetchTenantsForSuperAdmin();
      return {
        success: true,
        message: data.message || 'Tabel DIREKTORI_DESA siap digunakan.',
        tenants: Array.isArray(data.tenants) ? (data.tenants as TenantManageRecord[]) : undefined,
      };
    } catch {
      return { success: false, message: 'Gagal menghubungi server inisialisasi Basis Data Induk.' };
    }
  }, [sessionToken, fetchTenantsForSuperAdmin]);

  const syncSuperAdminRegistry = useCallback(async () => {
    if (!sessionToken) {
      return { success: false, message: 'Sesi Super Admin tidak aktif.' };
    }
    try {
      const { ok, data } = await safeFetchAuthJson('/api/tenants/registry-sync', {
        method: 'POST',
        headers: { Authorization: `Bearer ${sessionToken}` },
      });
      if (!ok || !data.ok) {
        return {
          success: false,
          message: data.message || 'Gagal menyinkronkan Basis Data Induk.',
        };
      }
      await fetchTenantsForSuperAdmin();
      return {
        success: true,
        message: data.message || 'Direktori desa berhasil disinkronkan.',
        tenants: Array.isArray(data.tenants) ? (data.tenants as TenantManageRecord[]) : undefined,
      };
    } catch {
      return { success: false, message: 'Gagal menghubungi server sinkronisasi Basis Data Induk.' };
    }
  }, [sessionToken, fetchTenantsForSuperAdmin]);

  const isAdmin = currentUser?.peran === 'admin';
  const isSuperAdmin = Boolean(currentUser?.isSuperAdmin && currentUser?.peran === 'admin');
  const isOperator = currentUser?.peran === 'operator';

  return (
    <AuthContext.Provider
      value={{
        currentUser,
        isAuthenticated: Boolean(currentUser && sessionToken),
        isAdmin,
        isSuperAdmin,
        isOperator,
        enteredViaSuperAdminPortal,
        isAuthLoading,
        authStatus,
        tenants,
        activeTenant,
        activatedVillage,
        urlDesaSlug,
        activationNotice,
        refreshAuthStatus,
        refreshTenants,
        activateWithLicenseKey,
        clearVillageActivation,
        bootstrapAdmin,
        loginWithCredentials,
        logout,
        switchTenant,
        changePassword,
        syncUserCredential,
        removeUserCredential,
        listManagedTenants,
        createTenant,
        updateTenant,
        regenerateTenantLicense,
        deleteTenant,
        testTenantWebhook,
        getRegistryStatus,
        initSuperAdminRegistry,
        syncSuperAdminRegistry,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

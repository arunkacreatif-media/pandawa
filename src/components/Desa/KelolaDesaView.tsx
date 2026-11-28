/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useAuth, UpsertTenantPayload, RegistryStatusInfo } from '../../context/AuthContext';
import { TenantManageRecord } from '../../types/pbj';
import { APPS_SCRIPT_CODE } from '../../services/scriptTemplate';
import { SUPER_ADMIN_REGISTRY_SCRIPT } from '../../services/superAdminScriptTemplate';
import { useToast } from '../ui/ToastContext';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import {
  Building2,
  Plus,
  Search,
  Edit3,
  Trash2,
  ArrowRightCircle,
  CheckCircle2,
  XCircle,
  Loader2,
  RefreshCw,
  Copy,
  Check,
  Database,
  ShieldCheck,
  KeyRound,
  X,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Globe,
  Eye,
  EyeOff,
  Share2,
  RotateCcw,
  Calendar,
  Cloud,
  HardDrive,
  AlertTriangle,
} from 'lucide-react';

interface KelolaDesaViewProps {
  onTenantSwitched?: () => void;
}

function slugifyDesa(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/^desa\s+/i, '')
    .replace(/[^a-z0-9\s_-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 38);
}

function maskLicenseKey(key: string): string {
  const parts = String(key || '').split('-');
  if (parts.length === 4) {
    return `${parts[0]}-••••-••••-${parts[3]}`;
  }
  return '••••••••••••';
}

function isExpiredDate(expiresAt?: string): boolean {
  if (!expiresAt || !/^\d{4}-\d{2}-\d{2}$/.test(expiresAt)) return false;
  const endWib = new Date(`${expiresAt}T23:59:59+07:00`).getTime();
  return Date.now() > endWib;
}

const EMPTY_FORM: UpsertTenantPayload = {
  id: '',
  kodeDesa: '',
  namaDesa: '',
  kecamatan: '',
  kabupaten: '',
  spreadsheetId: '',
  webhookUrl: '',
  logoUrl: '',
  adminEmail: '',
  adminPassword: '',
  operatorPassword: '',
  licenseExpiresAt: '',
  aktif: true,
};

export const KelolaDesaView: React.FC<KelolaDesaViewProps> = ({ onTenantSwitched }) => {
  const {
    isSuperAdmin,
    activeTenant,
    listManagedTenants,
    createTenant,
    updateTenant,
    regenerateTenantLicense,
    deleteTenant,
    switchTenant,
    testTenantWebhook,
    getRegistryStatus,
    initSuperAdminRegistry,
    syncSuperAdminRegistry,
  } = useAuth();
  const { toastSuccess, toastError } = useToast();

  const [rows, setRows] = useState<TenantManageRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [switchingId, setSwitchingId] = useState<string | null>(null);
  const [copiedScript, setCopiedScript] = useState(false);
  const [copiedMasterScript, setCopiedMasterScript] = useState(false);
  const [registryStatus, setRegistryStatus] = useState<RegistryStatusInfo | null>(null);
  const [syncingRegistry, setSyncingRegistry] = useState(false);
  const [initializingRegistry, setInitializingRegistry] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const [revealedKeys, setRevealedKeys] = useState<Record<string, boolean>>({});
  const [copiedKeyId, setCopiedKeyId] = useState<string | null>(null);
  const [copiedHandoverId, setCopiedHandoverId] = useState<string | null>(null);

  // Modal Tambah / Edit Desa
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<TenantManageRecord | null>(null);
  const [form, setForm] = useState<UpsertTenantPayload>(EMPTY_FORM);
  const [idManuallyEdited, setIdManuallyEdited] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testingUrl, setTestingUrl] = useState(false);
  const [testResult, setTestResult] = useState<{
    success: boolean;
    message: string;
    title?: string;
  } | null>(null);

  // Konfirmasi hapus & reset lisensi
  const [deleteTarget, setDeleteTarget] = useState<TenantManageRecord | null>(null);
  const [resetLicenseTarget, setResetLicenseTarget] = useState<TenantManageRecord | null>(null);

  const loadRegistryStatus = useCallback(async () => {
    const res = await getRegistryStatus();
    if (res.success && res.status) {
      setRegistryStatus(res.status);
    }
  }, [getRegistryStatus]);

  const loadTenants = useCallback(async () => {
    setLoading(true);
    const [res] = await Promise.all([listManagedTenants(), loadRegistryStatus()]);
    if (res.success) {
      setRows(res.tenants);
    } else if (res.message) {
      toastError(res.message);
    }
    setLoading(false);
  }, [listManagedTenants, loadRegistryStatus, toastError]);

  useEffect(() => {
    if (isSuperAdmin) {
      void loadTenants();
    }
  }, [isSuperAdmin, loadTenants]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(
      (r) =>
        r.namaDesa.toLowerCase().includes(q) ||
        r.id.toLowerCase().includes(q) ||
        r.kodeDesa.toLowerCase().includes(q) ||
        r.kecamatan.toLowerCase().includes(q) ||
        r.kabupaten.toLowerCase().includes(q) ||
        (r.adminEmail || '').toLowerCase().includes(q)
    );
  }, [rows, searchQuery]);

  const activeCount = useMemo(
    () => rows.filter((r) => r.aktif && !isExpiredDate(r.licenseExpiresAt)).length,
    [rows]
  );

  const openCreateModal = () => {
    setEditingRecord(null);
    setForm(EMPTY_FORM);
    setIdManuallyEdited(false);
    setTestResult(null);
    setIsModalOpen(true);
  };

  const openEditModal = (rec: TenantManageRecord) => {
    setEditingRecord(rec);
    setForm({
      id: rec.id,
      kodeDesa: rec.kodeDesa || '',
      namaDesa: rec.namaDesa || '',
      kecamatan: rec.kecamatan || '',
      kabupaten: rec.kabupaten || '',
      spreadsheetId: rec.spreadsheetId || '',
      webhookUrl: rec.webhookUrl || '',
      logoUrl: rec.logoUrl || '',
      adminEmail: rec.adminEmail || '',
      adminPassword: '',
      operatorPassword: '',
      licenseExpiresAt: rec.licenseExpiresAt || '',
      aktif: rec.aktif,
    });
    setIdManuallyEdited(true);
    setTestResult(null);
    setIsModalOpen(true);
  };

  const handleCopyScript = async () => {
    try {
      await navigator.clipboard.writeText(APPS_SCRIPT_CODE);
      setCopiedScript(true);
      toastSuccess('Skrip Basis Data Desa (15 tabel) berhasil disalin ke clipboard.');
      setTimeout(() => setCopiedScript(false), 2500);
    } catch {
      toastError('Gagal menyalin skrip otomatis. Salin melalui menu Pengaturan.');
    }
  };

  const handleCopyMasterScript = async () => {
    try {
      await navigator.clipboard.writeText(SUPER_ADMIN_REGISTRY_SCRIPT);
      setCopiedMasterScript(true);
      toastSuccess('Skrip Basis Data Induk Super Admin (DIREKTORI_DESA) berhasil disalin.');
      setTimeout(() => setCopiedMasterScript(false), 2500);
    } catch {
      toastError('Gagal menyalin skrip Basis Data Induk ke clipboard.');
    }
  };

  const handleInitMasterRegistry = async () => {
    setInitializingRegistry(true);
    const res = await initSuperAdminRegistry();
    setInitializingRegistry(false);
    if (res.success) {
      toastSuccess(res.message);
      if (res.tenants) setRows(res.tenants);
      await loadRegistryStatus();
    } else {
      toastError(res.message);
      await loadRegistryStatus();
    }
  };

  const handleSyncMasterRegistry = async () => {
    setSyncingRegistry(true);
    const res = await syncSuperAdminRegistry();
    setSyncingRegistry(false);
    if (res.success) {
      toastSuccess(res.message);
      if (res.tenants) setRows(res.tenants);
      await loadRegistryStatus();
    } else {
      toastError(res.message);
      await loadRegistryStatus();
    }
  };

  const handleCopyLicenseKey = async (rec: TenantManageRecord) => {
    try {
      await navigator.clipboard.writeText(rec.licenseKey);
      setCopiedKeyId(rec.id);
      toastSuccess(`License Key Desa ${rec.namaDesa} berhasil disalin.`);
      setTimeout(() => setCopiedKeyId(null), 2000);
    } catch {
      toastError('Gagal menyalin License Key ke clipboard.');
    }
  };

  const handleCopyHandoverMessage = async (rec: TenantManageRecord) => {
    const villageLink = `${window.location.origin}/?desa=${encodeURIComponent(rec.id)}`;
    const masaBerlaku = rec.licenseExpiresAt ? `Berlaku s.d. ${rec.licenseExpiresAt}` : 'Aktif';
    const message = [
      `*AKSES APLIKASI PANDAWA — DESA ${rec.namaDesa.toUpperCase()}*`,
      rec.kecamatan || rec.kabupaten
        ? `Wilayah: ${rec.kecamatan ? `Kec. ${rec.kecamatan}` : ''}${
            rec.kecamatan && rec.kabupaten ? ', ' : ''
          }${rec.kabupaten ? `Kab. ${rec.kabupaten}` : ''}`
        : '',
      '',
      `1. Tautan Khusus Desa:`,
      villageLink,
      '',
      `2. License Key Desa (${masaBerlaku}):`,
      rec.licenseKey,
      '',
      `Cara Masuk Pertama Kali:`,
      `- Buka tautan di atas pada browser kantor desa`,
      `- Masukkan License Key di atas lalu klik "Aktifkan Lisensi Desa"`,
      `- Setelah aktif, masuk menggunakan Email & Kata Sandi Operator/Administrator desa Anda.`,
      rec.adminEmail ? `- Email Admin Desa terdaftar: ${rec.adminEmail}` : '',
    ]
      .filter((line) => line !== undefined)
      .join('\n')
      .replace(/\n{3,}/g, '\n\n');

    try {
      await navigator.clipboard.writeText(message);
      setCopiedHandoverId(rec.id);
      toastSuccess(`Paket Tautan & License Key Desa ${rec.namaDesa} siap ditempel ke WhatsApp.`);
      setTimeout(() => setCopiedHandoverId(null), 2500);
    } catch {
      toastError('Gagal menyalin pesan serah terima.');
    }
  };

  const handleTestEndpoint = async () => {
    if (!form.webhookUrl.trim()) {
      setTestResult({ success: false, message: 'Masukkan API Endpoint terlebih dahulu.' });
      return;
    }
    setTestingUrl(true);
    setTestResult(null);
    const res = await testTenantWebhook(form.webhookUrl.trim());
    setTestResult(res);
    setTestingUrl(false);
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editingRecord) {
        const res = await updateTenant(editingRecord.id, {
          kodeDesa: form.kodeDesa,
          namaDesa: form.namaDesa,
          kecamatan: form.kecamatan,
          kabupaten: form.kabupaten,
          spreadsheetId: form.spreadsheetId,
          webhookUrl: form.webhookUrl,
          logoUrl: form.logoUrl,
          adminEmail: form.adminEmail,
          adminPassword: form.adminPassword || undefined,
          operatorPassword: form.operatorPassword || undefined,
          licenseExpiresAt: form.licenseExpiresAt || '',
          aktif: form.aktif,
        });
        if (res.success) {
          toastSuccess(res.message);
          setIsModalOpen(false);
          await loadTenants();
        } else {
          toastError(res.message);
        }
      } else {
        const res = await createTenant(form);
        if (res.success) {
          toastSuccess(res.message);
          setIsModalOpen(false);
          await loadTenants();
        } else {
          toastError(res.message);
        }
      }
    } finally {
      setSaving(false);
    }
  };

  const handleSwitchVillage = async (rec: TenantManageRecord) => {
    if (!rec.aktif) {
      toastError(`Desa ${rec.namaDesa} sedang nonaktif. Aktifkan terlebih dahulu untuk membuka ruang kerjanya.`);
      return;
    }
    setSwitchingId(rec.id);
    const res = await switchTenant(rec.id);
    setSwitchingId(null);
    if (res.success) {
      toastSuccess(res.message);
      if (onTenantSwitched) onTenantSwitched();
    } else {
      toastError(res.message);
    }
  };

  const handleConfirmResetLicense = async () => {
    if (!resetLicenseTarget) return;
    const targetId = resetLicenseTarget.id;
    const res = await regenerateTenantLicense(targetId);
    setResetLicenseTarget(null);
    if (res.success) {
      toastSuccess(res.message);
      setRevealedKeys((prev) => ({ ...prev, [targetId]: true }));
      await loadTenants();
    } else {
      toastError(res.message);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    const res = await deleteTenant(deleteTarget.id);
    setDeleteTarget(null);
    if (res.success) {
      toastSuccess(res.message);
      await loadTenants();
    } else {
      toastError(res.message);
    }
  };

  if (!isSuperAdmin) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center">
        <ShieldCheck className="w-10 h-10 text-slate-400 mx-auto mb-3" />
        <h2 className="text-lg font-bold text-slate-900">Akses Khusus Super Admin</h2>
        <p className="text-sm text-slate-600 mt-1">
          Pengelolaan direktori Multi-Desa &amp; License Key hanya tersedia untuk akun Super Admin PANDAWA.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#1B4D3E] mb-1">
            <Building2 className="w-4 h-4" aria-hidden="true" />
            <span>Multi-Desa Privat · Tautan Khusus &amp; License Key</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
            Direktori Desa &amp; Lisensi
          </h1>
          <p className="text-sm text-slate-600 mt-1 max-w-2xl">
            Setiap desa memperoleh <strong>Tautan Khusus</strong> dan <strong>License Key</strong> unik tanpa
            dropdown desa lain. Data 15 tabel tiap desa terisolasi penuh pada Basis Data Cloud masing-masing.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => void handleCopyScript()}
            className="inline-flex items-center gap-2 min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-sm font-semibold transition cursor-pointer"
          >
            {copiedScript ? (
              <Check className="w-4 h-4 text-[#15803D]" aria-hidden="true" />
            ) : (
              <Copy className="w-4 h-4 text-slate-600" aria-hidden="true" />
            )}
            <span>{copiedScript ? 'Skrip Desa Disalin' : 'Salin Skrip Desa (15 Tabel)'}</span>
          </button>

          <button
            type="button"
            onClick={openCreateModal}
            className="btn-primary min-h-[42px]"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Tambah Desa Baru</span>
          </button>
        </div>
      </div>

      {/* Ringkasan Statistik */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-[#E6F0EC] text-[#1B4D3E] flex items-center justify-center shrink-0">
            <Building2 className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Total Desa Terdaftar</p>
            <p className="text-2xl font-extrabold text-slate-900 num-tabular mt-0.5">{rows.length}</p>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-[#ECFDF5] text-[#15803D] flex items-center justify-center shrink-0">
            <KeyRound className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Lisensi Aktif</p>
            <p className="text-2xl font-extrabold text-slate-900 num-tabular mt-0.5">{activeCount}</p>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-[#0F172A] text-white flex items-center justify-center shrink-0">
            <Globe className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Ruang Kerja Aktif</p>
            <p className="text-base font-extrabold text-slate-900 truncate mt-0.5">
              Desa {activeTenant?.namaDesa || 'Poncol'}
            </p>
          </div>
        </div>
      </div>

      {/* Basis Data Induk Super Admin (DIREKTORI_DESA) */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div
              className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
                registryStatus?.configured
                  ? 'bg-[#ECFDF5] text-[#15803D] border border-[#A7F3D0]'
                  : 'bg-amber-50 text-amber-700 border border-amber-200'
              }`}
            >
              {registryStatus?.configured ? (
                <Cloud className="w-5 h-5" aria-hidden="true" />
              ) : (
                <HardDrive className="w-5 h-5" aria-hidden="true" />
              )}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm sm:text-base font-bold text-slate-900">
                  Basis Data Induk Super Admin (<span className="font-mono text-xs">DIREKTORI_DESA</span>)
                </h2>
                {registryStatus?.configured ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[11px] font-bold bg-[#ECFDF5] text-[#15803D] border border-[#A7F3D0]">
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                    Tersambung Permanen (Cloud)
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[11px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                    Penyimpanan Lokal Server
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-600 mt-1">
                {registryStatus?.configured
                  ? `Menyimpan daftar desa, License Key, ID Spreadsheet, dan endpoint tiap desa secara permanen.${
                      registryStatus.spreadsheetTitle
                        ? ` Sumber aktif: ${registryStatus.spreadsheetTitle}.`
                        : ''
                    }`
                  : 'Saat ini daftar desa & License Key disimpan di penyimpanan lokal server. Hubungkan 1 file Basis Data Cloud khusus Super Admin agar direktori tetap aman dan permanen.'}
              </p>
              {registryStatus?.configured && registryStatus.lastSyncedAt && (
                <p className="text-[11px] text-slate-500 mt-1">
                  Sinkronisasi terakhir:{' '}
                  {new Date(registryStatus.lastSyncedAt).toLocaleString('id-ID', {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                  })}
                  {registryStatus.hasRegistryKey ? ' · Dilindungi kunci akses induk' : ''}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handleCopyMasterScript()}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold transition cursor-pointer"
            >
              {copiedMasterScript ? (
                <Check className="w-3.5 h-3.5 text-[#15803D]" aria-hidden="true" />
              ) : (
                <Copy className="w-3.5 h-3.5 text-slate-600" aria-hidden="true" />
              )}
              <span>{copiedMasterScript ? 'Skrip Induk Disalin' : 'Salin Skrip Induk (DIREKTORI_DESA)'}</span>
            </button>

            {registryStatus?.configured && (
              <>
                <button
                  type="button"
                  disabled={initializingRegistry}
                  onClick={() => void handleInitMasterRegistry()}
                  className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-2 rounded-xl border border-[#1B4D3E] bg-white hover:bg-[#E6F0EC] text-[#1B4D3E] text-xs font-bold transition cursor-pointer disabled:opacity-50"
                >
                  {initializingRegistry ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Database className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>Inisialisasi Tabel Induk</span>
                </button>

                <button
                  type="button"
                  disabled={syncingRegistry}
                  onClick={() => void handleSyncMasterRegistry()}
                  className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-2 rounded-xl bg-[#1B4D3E] hover:bg-[#153D31] text-white text-xs font-bold transition cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${syncingRegistry ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  <span>Sinkronkan Direktori</span>
                </button>
              </>
            )}
          </div>
        </div>

        {registryStatus?.lastError && (
          <div className="p-3 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B] flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{registryStatus.lastError}</span>
          </div>
        )}

        {!registryStatus?.configured && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1 text-xs text-slate-700">
            <div className="p-3 rounded-xl bg-[#F4F7F6] border border-slate-200">
              <p className="font-bold text-[#1B4D3E] mb-1">1. Buat 1 Basis Data Khusus Super Admin</p>
              <p>
                Buat 1 file Google Spreadsheet baru khusus Super Admin (terpisah dari Spreadsheet 15 tabel
                milik masing-masing desa).
              </p>
            </div>
            <div className="p-3 rounded-xl bg-[#F4F7F6] border border-slate-200">
              <p className="font-bold text-[#1B4D3E] mb-1">2. Pasang Skrip Induk (DIREKTORI_DESA)</p>
              <p>
                Klik <strong>Salin Skrip Induk</strong>, tempel di <em>Extensions → Apps Script</em>, lalu
                Deploy sebagai <strong>Web App</strong> (Execute as: Me, Who has access: Anyone).
              </p>
            </div>
            <div className="p-3 rounded-xl bg-[#F4F7F6] border border-slate-200">
              <p className="font-bold text-[#1B4D3E] mb-1">3. Simpan URL di Settings → Secrets</p>
              <p>
                Tambahkan rahasia <code className="font-mono font-bold">SUPER_ADMIN_WEBHOOK_URL</code> berisi
                URL Web App tersebut (dan opsional{' '}
                <code className="font-mono font-bold">SUPER_ADMIN_REGISTRY_KEY</code>).
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Panduan Onboarding Desa Baru */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <button
          type="button"
          onClick={() => setShowGuide((v) => !v)}
          className="w-full px-5 py-3.5 flex items-center justify-between text-left hover:bg-slate-50 transition cursor-pointer"
        >
          <div className="flex items-center gap-2.5">
            <BookOpen className="w-4 h-4 text-[#1B4D3E]" aria-hidden="true" />
            <span className="text-sm font-bold text-slate-900">
              Panduan Serah Terima Desa Baru (Tautan Khusus + License Key)
            </span>
          </div>
          {showGuide ? (
            <ChevronUp className="w-4 h-4 text-slate-500" />
          ) : (
            <ChevronDown className="w-4 h-4 text-slate-500" />
          )}
        </button>

        {showGuide && (
          <div className="px-5 pb-5 pt-2 border-t border-slate-100 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs text-slate-700 leading-relaxed">
            <div className="p-3.5 rounded-xl bg-[#F4F7F6] border border-slate-200">
              <p className="font-bold text-[#1B4D3E] mb-1">1. Siapkan Basis Data Cloud Desa</p>
              <p>
                Buat file Basis Data Cloud baru untuk desa tersebut, pasang skrip backend (klik{' '}
                <strong>Salin Skrip Basis Data</strong>), lalu deploy sebagai Web App dengan akses{' '}
                <strong>Anyone</strong>.
              </p>
            </div>
            <div className="p-3.5 rounded-xl bg-[#F4F7F6] border border-slate-200">
              <p className="font-bold text-[#1B4D3E] mb-1">2. Daftarkan Desa &amp; Terbitkan Lisensi</p>
              <p>
                Klik <strong>Tambah Desa Baru</strong>, isi identitas &amp; API Endpoint, lalu simpan. Sistem otomatis
                menerbitkan <strong>License Key</strong> unik (<span className="font-mono">PNDW-...</span>) untuk desa
                tersebut.
              </p>
            </div>
            <div className="p-3.5 rounded-xl bg-[#F4F7F6] border border-slate-200">
              <p className="font-bold text-[#1B4D3E] mb-1">3. Kirim Paket Akses ke Desa</p>
              <p>
                Klik tombol <strong>Salin Link &amp; Lisensi</strong> lalu kirim ke perangkat desa lewat WhatsApp.
                Saat dibuka, desa cukup aktivasi License Key sekali dan langsung melihat halaman login khusus desanya.
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Daftar Desa */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama desa, kecamatan, kode desa, atau email admin..."
              className="w-full min-h-[42px] pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 placeholder:text-slate-500 focus:bg-white focus:border-[#1B4D3E]"
            />
          </div>

          <button
            type="button"
            onClick={() => void loadTenants()}
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>Muat Ulang</span>
          </button>
        </div>

        {loading ? (
          <div className="p-12 flex flex-col items-center justify-center gap-2 text-slate-500">
            <Loader2 className="w-6 h-6 animate-spin text-[#1B4D3E]" />
            <p className="text-sm font-medium">Memuat direktori desa...</p>
          </div>
        ) : filteredRows.length === 0 ? (
          <div className="p-12 text-center text-slate-500">
            <Building2 className="w-8 h-8 mx-auto mb-2 text-slate-300" />
            <p className="text-sm font-semibold text-slate-700">Tidak ada desa yang cocok dengan pencarian.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-bold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4">Desa &amp; Wilayah</th>
                  <th className="py-3 px-4">License Key &amp; Masa Berlaku</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {filteredRows.map((rec) => {
                  const isCurrent = activeTenant?.id === rec.id;
                  const isRevealed = Boolean(revealedKeys[rec.id]);
                  const expired = isExpiredDate(rec.licenseExpiresAt);

                  return (
                    <tr
                      key={rec.id}
                      className={`transition-colors ${
                        isCurrent ? 'bg-[#F0FDF4]/60' : 'hover:bg-slate-50/70'
                      }`}
                    >
                      <td className="py-3.5 px-4 align-top">
                        <div className="flex items-start gap-2.5">
                          <div className="w-9 h-9 rounded-lg bg-[#E6F0EC] text-[#1B4D3E] flex items-center justify-center shrink-0 font-bold text-xs uppercase overflow-hidden border border-[#CBE0D7]">
                            {rec.logoUrl ? (
                              <img
                                src={rec.logoUrl}
                                alt={`Logo Desa ${rec.namaDesa}`}
                                className="w-full h-full object-contain p-0.5 bg-white"
                              />
                            ) : (
                              rec.namaDesa.slice(0, 2)
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-bold text-slate-900">Desa {rec.namaDesa}</span>
                              {isCurrent && (
                                <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold bg-[#1B4D3E] text-white">
                                  Aktif Dibuka
                                </span>
                              )}
                              {rec.isDefault && (
                                <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold bg-slate-200 text-slate-700">
                                  Utama
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-slate-600 mt-0.5">
                              Kec. {rec.kecamatan || '-'} · Kab. {rec.kabupaten || '-'}
                            </p>
                            <p className="text-[11px] text-slate-500 mt-0.5 font-mono">
                              /?desa={rec.id}
                              {rec.kodeDesa ? ` · Kode: ${rec.kodeDesa}` : ''}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-4 align-top">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <code className="px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 text-xs font-mono font-bold text-slate-900 tracking-wide">
                            {isRevealed ? rec.licenseKey : maskLicenseKey(rec.licenseKey)}
                          </code>
                          <button
                            type="button"
                            onClick={() =>
                              setRevealedKeys((prev) => ({ ...prev, [rec.id]: !prev[rec.id] }))
                            }
                            title={isRevealed ? 'Sembunyikan License Key' : 'Tampilkan License Key'}
                            className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 cursor-pointer"
                          >
                            {isRevealed ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleCopyLicenseKey(rec)}
                            title="Salin License Key"
                            className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 cursor-pointer"
                          >
                            {copiedKeyId === rec.id ? (
                              <Check className="w-3.5 h-3.5 text-[#15803D]" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => setResetLicenseTarget(rec)}
                            title="Reset / buat ulang License Key"
                            className="p-1.5 rounded-lg border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-800 cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-600">
                          <span className="inline-flex items-center gap-1">
                            <Calendar className="w-3 h-3 text-slate-400" aria-hidden="true" />
                            {rec.licenseExpiresAt ? `Berlaku s.d. ${rec.licenseExpiresAt}` : 'Tanpa batas waktu'}
                          </span>
                          {rec.adminEmail && (
                            <span className="text-slate-500 truncate max-w-[200px]">
                              · Admin: {rec.adminEmail}
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 align-top">
                        {!rec.aktif ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-slate-100 text-slate-600 border border-slate-200">
                            <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                            Nonaktif
                          </span>
                        ) : expired ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-[#FEF2F2] text-[#B91C1C] border border-[#FECACA]">
                            <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                            Kedaluwarsa
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-[#ECFDF5] text-[#15803D] border border-[#A7F3D0]">
                            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                            Aktif
                          </span>
                        )}
                      </td>

                      <td className="py-3.5 px-4 align-top">
                        <div className="flex flex-wrap items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleCopyHandoverMessage(rec)}
                            title="Salin Tautan Khusus & License Key siap kirim ke WhatsApp"
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#CBE0D7] bg-[#E6F0EC] hover:bg-[#D4E6DF] text-[#1B4D3E] text-xs font-bold transition cursor-pointer"
                          >
                            {copiedHandoverId === rec.id ? (
                              <Check className="w-3.5 h-3.5" />
                            ) : (
                              <Share2 className="w-3.5 h-3.5" />
                            )}
                            <span>{copiedHandoverId === rec.id ? 'Tersalin' : 'Link & Lisensi'}</span>
                          </button>

                          <button
                            type="button"
                            disabled={!rec.aktif || switchingId === rec.id}
                            onClick={() => {
                              if (isCurrent) {
                                if (onTenantSwitched) onTenantSwitched();
                              } else {
                                void handleSwitchVillage(rec);
                              }
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1B4D3E] hover:bg-[#153D31] text-white text-xs font-semibold transition cursor-pointer disabled:opacity-50"
                          >
                            {switchingId === rec.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <ArrowRightCircle className="w-3.5 h-3.5" />
                            )}
                            <span>{isCurrent ? 'Buka Dasbor' : 'Buka'}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => openEditModal(rec)}
                            title="Ubah konfigurasi desa"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>Ubah</span>
                          </button>

                          {!rec.isDefault && !isCurrent && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(rec)}
                              title="Hapus desa dari direktori"
                              className="inline-flex items-center justify-center p-1.5 rounded-lg border border-[#FECACA] bg-[#FEF2F2] hover:bg-[#FEE2E2] text-[#B91C1C] transition cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal Tambah / Edit Desa */}
      {isModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[1px] flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-desa-title"
        >
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-2xl my-8 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#1B4D3E] text-white flex items-center justify-center">
                  <Building2 className="w-4 h-4" />
                </div>
                <div>
                  <h2 id="modal-desa-title" className="text-base font-bold text-slate-900">
                    {editingRecord ? `Ubah Desa ${editingRecord.namaDesa}` : 'Tambah Desa Baru (Multi-Desa)'}
                  </h2>
                  <p className="text-xs text-slate-500">
                    License Key unik akan diterbitkan otomatis oleh server saat disimpan.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                aria-label="Tutup modal"
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitForm} className="p-6 space-y-5 max-h-[78vh] overflow-y-auto">
              {/* Bagian 1: Identitas Desa */}
              <div className="space-y-3.5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5" />
                  Identitas Wilayah Desa
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Nama Desa <span className="text-[#B91C1C]">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={form.namaDesa}
                      onChange={(e) => {
                        const nextName = e.target.value;
                        setForm((prev) => ({
                          ...prev,
                          namaDesa: nextName,
                          id: !editingRecord && !idManuallyEdited ? slugifyDesa(nextName) : prev.id,
                        }));
                      }}
                      placeholder="Contoh: Plangkrongan"
                      className="w-full min-h-[40px] px-3 py-2 border border-slate-300 rounded-xl text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      ID Tautan Desa (Slug) <span className="text-[#B91C1C]">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      disabled={Boolean(editingRecord)}
                      value={form.id || ''}
                      onChange={(e) => {
                        setIdManuallyEdited(true);
                        setForm((prev) => ({ ...prev, id: slugifyDesa(e.target.value) }));
                      }}
                      placeholder="contoh: plangkrongan"
                      className="w-full min-h-[40px] px-3 py-2 border border-slate-300 rounded-xl text-sm font-mono disabled:bg-slate-100 disabled:text-slate-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Kecamatan</label>
                    <input
                      type="text"
                      value={form.kecamatan}
                      onChange={(e) => setForm((prev) => ({ ...prev, kecamatan: e.target.value }))}
                      placeholder="Contoh: Poncol"
                      className="w-full min-h-[40px] px-3 py-2 border border-slate-300 rounded-xl text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Kabupaten</label>
                    <input
                      type="text"
                      value={form.kabupaten}
                      onChange={(e) => setForm((prev) => ({ ...prev, kabupaten: e.target.value }))}
                      placeholder="Contoh: Magetan"
                      className="w-full min-h-[40px] px-3 py-2 border border-slate-300 rounded-xl text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Kode Klasifikasi / Kode Desa
                    </label>
                    <input
                      type="text"
                      value={form.kodeDesa}
                      onChange={(e) => setForm((prev) => ({ ...prev, kodeDesa: e.target.value }))}
                      placeholder="Contoh: 403.401.03"
                      className="w-full min-h-[40px] px-3 py-2 border border-slate-300 rounded-xl text-sm font-mono"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      URL Logo Kabupaten/Desa (Opsional)
                    </label>
                    <input
                      type="url"
                      value={form.logoUrl || ''}
                      onChange={(e) => setForm((prev) => ({ ...prev, logoUrl: e.target.value }))}
                      placeholder="https://..."
                      className="w-full min-h-[40px] px-3 py-2 border border-slate-300 rounded-xl text-sm"
                    />
                  </div>
                </div>
              </div>

              {/* Bagian 2: Koneksi Basis Data Cloud */}
              <div className="space-y-3.5 pt-4 border-t border-slate-200">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                  <Database className="w-3.5 h-3.5" />
                  Koneksi Basis Data Cloud (Skema 15 Tabel)
                </h3>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    API Endpoint Basis Data Cloud <span className="text-[#B91C1C]">*</span>
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="url"
                      required
                      value={form.webhookUrl}
                      onChange={(e) => {
                        setForm((prev) => ({ ...prev, webhookUrl: e.target.value }));
                        setTestResult(null);
                      }}
                      placeholder="https://script.google.com/macros/s/.../exec"
                      className="flex-1 min-h-[40px] px-3 py-2 border border-slate-300 rounded-xl text-sm font-mono"
                    />
                    <button
                      type="button"
                      disabled={testingUrl || !form.webhookUrl.trim()}
                      onClick={() => void handleTestEndpoint()}
                      className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-xl border border-[#1B4D3E] text-[#1B4D3E] hover:bg-[#E6F0EC] text-xs font-bold transition cursor-pointer disabled:opacity-50 shrink-0"
                    >
                      {testingUrl ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      )}
                      <span>Uji Koneksi</span>
                    </button>
                  </div>

                  {testResult && (
                    <div
                      className={`mt-2 p-2.5 rounded-xl text-xs border flex items-start gap-2 ${
                        testResult.success
                          ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#15803D]'
                          : 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
                      }`}
                    >
                      {testResult.success ? (
                        <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                      ) : (
                        <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      )}
                      <div>
                        <p className="font-semibold">{testResult.message}</p>
                        {testResult.title && (
                          <p className="text-[11px] opacity-85 mt-0.5">Basis Data: {testResult.title}</p>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Database ID (Opsional)
                  </label>
                  <input
                    type="text"
                    value={form.spreadsheetId}
                    onChange={(e) => setForm((prev) => ({ ...prev, spreadsheetId: e.target.value }))}
                    placeholder="ID unik Basis Data Cloud desa"
                    className="w-full min-h-[40px] px-3 py-2 border border-slate-300 rounded-xl text-sm font-mono"
                  />
                </div>
              </div>

              {/* Bagian 3: Lisensi & Kredensial Khusus Desa */}
              <div className="space-y-3.5 pt-4 border-t border-slate-200">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5" />
                  Masa Berlaku Lisensi &amp; Akses Akun Desa
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Masa Berlaku Lisensi (Opsional)
                    </label>
                    <input
                      type="date"
                      value={form.licenseExpiresAt || ''}
                      onChange={(e) => setForm((prev) => ({ ...prev, licenseExpiresAt: e.target.value }))}
                      className="w-full min-h-[40px] px-3 py-2 border border-slate-300 rounded-xl text-sm"
                    />
                    <p className="text-[11px] text-slate-500 mt-1">
                      Kosongkan jika lisensi aktif tanpa batas waktu.
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Email Admin Desa Utama
                    </label>
                    <input
                      type="email"
                      value={form.adminEmail || ''}
                      onChange={(e) => setForm((prev) => ({ ...prev, adminEmail: e.target.value }))}
                      placeholder="admindesa@gmail.com (opsional)"
                      className="w-full min-h-[40px] px-3 py-2 border border-slate-300 rounded-xl text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Kata Sandi Khusus Admin Desa
                    </label>
                    <input
                      type="password"
                      minLength={6}
                      autoComplete="new-password"
                      value={form.adminPassword || ''}
                      onChange={(e) => setForm((prev) => ({ ...prev, adminPassword: e.target.value }))}
                      placeholder={
                        editingRecord?.hasCustomAdminPasscode
                          ? 'Kosongkan jika tidak diubah'
                          : 'Minimal 6 karakter (opsional)'
                      }
                      className="w-full min-h-[40px] px-3 py-2 border border-slate-300 rounded-xl text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Kata Sandi Khusus Operator Desa
                    </label>
                    <input
                      type="password"
                      minLength={6}
                      autoComplete="new-password"
                      value={form.operatorPassword || ''}
                      onChange={(e) => setForm((prev) => ({ ...prev, operatorPassword: e.target.value }))}
                      placeholder={
                        editingRecord?.hasCustomOperatorPasscode
                          ? 'Kosongkan jika tidak diubah'
                          : 'Minimal 6 karakter (opsional)'
                      }
                      className="w-full min-h-[40px] px-3 py-2 border border-slate-300 rounded-xl text-sm"
                    />
                  </div>
                </div>

                {!editingRecord?.isDefault && (
                  <label className="inline-flex items-center gap-2.5 text-sm font-semibold text-slate-800 cursor-pointer pt-1">
                    <input
                      type="checkbox"
                      checked={form.aktif !== false}
                      onChange={(e) => setForm((prev) => ({ ...prev, aktif: e.target.checked }))}
                      className="w-4 h-4 rounded border-slate-300 text-[#1B4D3E]"
                    />
                    <span>Lisensi desa aktif (diizinkan masuk)</span>
                  </label>
                )}
              </div>

              <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-50 text-sm font-semibold cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="btn-primary min-h-[42px]"
                >
                  {saving ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Menyimpan...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4" />
                      <span>{editingRecord ? 'Simpan Perubahan' : 'Simpan & Terbitkan Lisensi'}</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Dialog Konfirmasi Reset License Key */}
      <ConfirmDialog
        open={Boolean(resetLicenseTarget)}
        title={`Reset License Key Desa ${resetLicenseTarget?.namaDesa || ''}?`}
        description="License Key lama akan langsung dicabut dan semua perangkat desa yang sudah teraktivasi harus memasukkan License Key baru."
        confirmLabel="Ya, Buat License Key Baru"
        variant="warning"
        onConfirm={handleConfirmResetLicense}
        onCancel={() => setResetLicenseTarget(null)}
      />

      {/* Dialog Konfirmasi Hapus */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Hapus Desa ${deleteTarget?.namaDesa || ''}?`}
        description="Desa dan License Key ini akan dihapus dari direktori. Basis Data Cloud 15 tabel milik desa tetap aman dan tidak akan terhapus."
        confirmLabel="Ya, Hapus dari Direktori"
        variant="danger"
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};

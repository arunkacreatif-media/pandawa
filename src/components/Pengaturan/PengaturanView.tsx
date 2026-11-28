/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { spreadsheetService, SpreadsheetConfig } from '../../services/spreadsheet';
import { APPS_SCRIPT_CODE } from '../../services/scriptTemplate';
import {
  CheckCircle2,
  Copy,
  RefreshCw,
  Sliders,
  AlertCircle,
  AlertTriangle,
  Trash2,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  ShieldAlert,
  Database,
  KeyRound,
  Lock,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { StatusBadge } from '../ui/StatusBadge';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { useToast } from '../ui/ToastContext';

interface PengaturanViewProps {
  onConfigUpdated?: () => void;
}

const maskSecretText = (val: string): string => {
  const trimmed = String(val || '').trim();
  if (!trimmed) return '(Belum diisi)';
  if (trimmed.length <= 10) return '••••••••••';
  return `${trimmed.slice(0, 6)}••••••••••••${trimmed.slice(-4)}`;
};

export const PengaturanView: React.FC<PengaturanViewProps> = ({ onConfigUpdated }) => {
  const { isAdmin, isSuperAdmin, activeTenant, authStatus, changePassword } = useAuth();
  const { toastSuccess, toastError } = useToast();

  const [config, setConfig] = useState<SpreadsheetConfig>({
    spreadsheetId: '',
    webhookUrl: '',
  });

  const [nomorUrutPenawaran, setNomorUrutPenawaran] = useState('1');
  const [nomorUrutPerbandingan, setNomorUrutPerbandingan] = useState('1');
  const [nomorUrutNotulen, setNomorUrutNotulen] = useState('1');
  const [tarifPphDefault, setTarifPphDefault] = useState('5');

  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ success: boolean; message: string; title?: string } | null>(null);
  const [initLoading, setInitLoading] = useState(false);
  const [savingNomor, setSavingNomor] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  // Pengaturan Kata Sandi Administrator & Operator
  const [adminCurrentPass, setAdminCurrentPass] = useState('');
  const [adminNewPass, setAdminNewPass] = useState('');
  const [adminConfirmPass, setAdminConfirmPass] = useState('');
  const [savingAdminPass, setSavingAdminPass] = useState(false);

  const [operatorNewPass, setOperatorNewPass] = useState('');
  const [operatorConfirmPass, setOperatorConfirmPass] = useState('');
  const [savingOperatorPass, setSavingOperatorPass] = useState(false);

  // Bagian Pengaturan Lanjutan — tertutup secara bawaan
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [revealSpreadsheetId, setRevealSpreadsheetId] = useState(false);
  const [revealWebhookUrl, setRevealWebhookUrl] = useState(false);

  // Dialog konfirmasi tindakan berisiko
  const [confirmAction, setConfirmAction] = useState<'init_schema' | 'clear_cache' | null>(null);

  const loadSettings = async () => {
    try {
      const currentConfig = spreadsheetService.getConfig();
      setConfig(currentConfig);

      const [uPen, uPer, uNot, tPph] = await Promise.all([
        spreadsheetService.getPengaturan('urut_surat_penawaran', '1'),
        spreadsheetService.getPengaturan('urut_perbandingan', '1'),
        spreadsheetService.getPengaturan('urut_notulen', '1'),
        spreadsheetService.getPengaturan('tarif_pph21_default', '5'),
      ]);

      setNomorUrutPenawaran(uPen);
      setNomorUrutPerbandingan(uPer);
      setNomorUrutNotulen(uNot);
      setTarifPphDefault(tPph);
    } catch (err: any) {
      toastError(err?.message || 'Gagal memuat nilai pengaturan.', loadSettings);
    }
  };

  useEffect(() => {
    loadSettings();
  }, []);

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSuperAdmin) {
      toastError('Perubahan alamat Basis Data Cloud hanya dapat dilakukan oleh Super Admin.');
      return;
    }
    spreadsheetService.saveConfig(config);
    toastSuccess('Konfigurasi koneksi Basis Data Cloud berhasil disimpan.');
    if (onConfigUpdated) onConfigUpdated();
  };

  const handleTestConnection = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await spreadsheetService.testConnection(config.webhookUrl);
      setTestResult(res);
      if (res.success) {
        toastSuccess(res.message || 'Koneksi ke Basis Data Cloud berhasil.');
      } else {
        toastError(res.message || 'Koneksi ke Basis Data Cloud gagal.');
      }
    } catch (err: any) {
      toastError(err?.message || 'Gagal menguji koneksi Basis Data Cloud.');
    } finally {
      setTesting(false);
    }
  };

  const executeInitRemoteSchema = async () => {
    setInitLoading(true);
    try {
      const res = await spreadsheetService.initRemoteSchema();
      if (res.success) {
        toastSuccess('Skema 15 tabel PBJ Desa berhasil diinisialisasi pada Basis Data Cloud.');
      } else {
        toastError(res.message || 'Gagal menginisialisasi skema 15 tabel.');
      }
    } catch (err: any) {
      toastError(err?.message || 'Gagal menginisialisasi skema 15 tabel.');
    } finally {
      setInitLoading(false);
      setConfirmAction(null);
    }
  };

  const handleSaveNomorUrut = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingNomor(true);
    try {
      await Promise.all([
        spreadsheetService.setPengaturan('urut_surat_penawaran', nomorUrutPenawaran),
        spreadsheetService.setPengaturan('urut_perbandingan', nomorUrutPerbandingan),
        spreadsheetService.setPengaturan('urut_notulen', nomorUrutNotulen),
        spreadsheetService.setPengaturan('tarif_pph21_default', tarifPphDefault),
      ]);
      toastSuccess('Nomor urut dokumen dan tarif PPh 21 berhasil diperbarui.');
    } catch (err: any) {
      toastError(err?.message || 'Gagal menyimpan nomor urut dan tarif PPh 21.');
    } finally {
      setSavingNomor(false);
    }
  };

  const handleCopyCode = () => {
    navigator.clipboard.writeText(APPS_SCRIPT_CODE);
    setCopiedCode(true);
    toastSuccess('Kode layanan API berhasil disalin.');
    setTimeout(() => setCopiedCode(false), 2500);
  };

  const handleSyncFromRemote = async () => {
    setInitLoading(true);
    try {
      const res = await spreadsheetService.syncFromRemote();
      if (res.success) {
        toastSuccess(res.message || 'Data berhasil disinkronkan dari Basis Data Cloud.');
        await loadSettings();
        if (onConfigUpdated) onConfigUpdated();
      } else {
        toastError(res.message || 'Gagal menyinkronkan data.');
      }
    } catch (err: any) {
      toastError(err?.message || 'Gagal menyinkronkan data.');
    } finally {
      setInitLoading(false);
    }
  };

  const executeClearCacheAndReload = async () => {
    setInitLoading(true);
    try {
      const res = await spreadsheetService.clearCacheAndSync();
      if (res.success) {
        toastSuccess('Cache lokal dibersihkan dan seluruh data telah disinkronkan ulang dari Basis Data Cloud.');
        await loadSettings();
        if (onConfigUpdated) onConfigUpdated();
      } else {
        toastError(res.message || 'Gagal menghapus cache dan memuat ulang data.');
      }
    } catch (err: any) {
      toastError(err?.message || 'Gagal menghapus cache dan memuat ulang data.');
    } finally {
      setInitLoading(false);
      setConfirmAction(null);
    }
  };

  const handleUpdateAdminPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (adminNewPass.length < 6) {
      toastError('Kata sandi baru Administrator minimal 6 karakter.');
      return;
    }
    if (adminNewPass !== adminConfirmPass) {
      toastError('Konfirmasi kata sandi baru Administrator tidak cocok.');
      return;
    }
    setSavingAdminPass(true);
    try {
      const res = await changePassword({
        target: 'admin_self',
        currentPassword: adminCurrentPass,
        newPassword: adminNewPass,
      });
      if (res.success) {
        toastSuccess(res.message);
        setAdminCurrentPass('');
        setAdminNewPass('');
        setAdminConfirmPass('');
      } else {
        toastError(res.message);
      }
    } finally {
      setSavingAdminPass(false);
    }
  };

  const handleUpdateOperatorPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (operatorNewPass.length < 6) {
      toastError('Kata sandi akses Operator minimal 6 karakter.');
      return;
    }
    if (operatorNewPass !== operatorConfirmPass) {
      toastError('Konfirmasi kata sandi Operator tidak cocok.');
      return;
    }
    setSavingOperatorPass(true);
    try {
      const res = await changePassword({
        target: 'operator_shared',
        newPassword: operatorNewPass,
      });
      if (res.success) {
        toastSuccess(res.message);
        setOperatorNewPass('');
        setOperatorConfirmPass('');
      } else {
        toastError(res.message);
      }
    } finally {
      setSavingOperatorPass(false);
    }
  };

  if (!isAdmin) {
    return (
      <div className="pdw-card p-6 max-w-2xl">
        <div className="flex items-start gap-3 text-[#92400E]">
          <ShieldAlert className="w-6 h-6 text-[#B45309] shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <h2 className="text-base font-bold text-[#0F172A]">Akses Khusus Administrator</h2>
            <p className="text-sm text-[#475569] mt-1">
              Halaman Pengaturan Sistem, Kata Sandi, dan Basis Data Cloud hanya dapat diakses oleh akun dengan peran
              Administrator.
            </p>
          </div>
        </div>
      </div>
    );
  }

  const isConnected = Boolean(config.webhookUrl);

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Header */}
      <div className="pdw-card p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-[#0F172A]">
            Pengaturan Sistem &amp; Basis Data Cloud
          </h2>
          <p className="text-sm text-[#475569] mt-0.5">
            Atur penomoran otomatis, tarif PPh 21 bawaan, dan koneksi ke Basis Data Cloud Desa.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <StatusBadge
            tone={isConnected ? 'success' : 'warning'}
            label={isConnected ? 'Basis Data Terhubung' : 'Belum Terhubung'}
          />
        </div>
      </div>

      {/* Ringkasan Cepat Koneksi & Sinkronisasi */}
      {isConnected && (
        <div className="pdw-card p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-xl bg-[#E6F0EC] text-[#1B4D3E] shrink-0">
              <Database className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#0F172A]">Sinkronisasi Basis Data Cloud</h3>
              <p className="text-sm text-[#475569] mt-0.5">
                Perbarui data terbaru dari Basis Data Cloud atau periksa status koneksi server secara langsung.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleTestConnection}
              disabled={testing}
              className="btn-secondary px-3.5 py-2 min-h-[44px] text-sm font-semibold disabled:opacity-50"
            >
              {testing ? 'Menguji...' : 'Uji Koneksi'}
            </button>
            <button
              type="button"
              onClick={handleSyncFromRemote}
              disabled={initLoading}
              className="btn-primary inline-flex items-center gap-2 px-4 py-2 min-h-[44px] text-sm font-semibold disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${initLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>Sinkronkan Data</span>
            </button>
          </div>
        </div>
      )}

      {testResult && (
        <div
          className={`p-4 rounded-xl border text-sm flex items-start gap-2.5 ${
            testResult.success
              ? 'bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0]'
              : 'bg-[#FEF2F2] text-[#991B1B] border-[#FECACA]'
          }`}
        >
          {testResult.success ? (
            <CheckCircle2 className="w-5 h-5 text-[#15803D] shrink-0 mt-0.5" aria-hidden="true" />
          ) : (
            <AlertCircle className="w-5 h-5 text-[#B91C1C] shrink-0 mt-0.5" aria-hidden="true" />
          )}
          <div>
            <p className="font-bold">{testResult.message}</p>
            {testResult.title && (
              <p className="mt-0.5">
                Repositori Basis Data: <strong>{testResult.title}</strong>
              </p>
            )}
          </div>
        </div>
      )}

      {/* Pengaturan Nomor Urut Dokumen & Tarif Pajak */}
      <div className="pdw-card p-5 sm:p-6">
        <div className="flex items-center gap-3 mb-5 pb-4 border-b border-[#E2E8F0]">
          <div className="p-2 rounded-lg bg-[#F1F5F9] text-[#334155]">
            <Sliders className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <h3 className="text-base font-bold text-[#0F172A]">
              Format Nomor Urut &amp; Tarif PPh 21
            </h3>
            <p className="text-sm text-[#475569] mt-0.5">
              Nomor urut otomatis bertambah satu setiap kali transaksi disimpan.
            </p>
          </div>
        </div>

        <form onSubmit={handleSaveNomorUrut} className="space-y-4 text-sm">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="set-urut-penawaran" className="block font-semibold text-[#0F172A] mb-1.5">
                Urut Surat Penawaran
              </label>
              <input
                id="set-urut-penawaran"
                type="number"
                min="1"
                required
                value={nomorUrutPenawaran}
                onChange={(e) => setNomorUrutPenawaran(e.target.value)}
                className="w-full px-3 py-2.5 min-h-[44px] border border-[#CBD5E1] rounded-lg text-sm font-bold num-tabular bg-white"
              />
              <span className="text-xs text-[#475569] mt-1 block num-tabular">
                900/PL-PKA/ID-{String(nomorUrutPenawaran).padStart(3, '0')}/...
              </span>
            </div>

            <div>
              <label htmlFor="set-urut-perbandingan" className="block font-semibold text-[#0F172A] mb-1.5">
                Urut Perbandingan Penawaran
              </label>
              <input
                id="set-urut-perbandingan"
                type="number"
                min="1"
                required
                value={nomorUrutPerbandingan}
                onChange={(e) => setNomorUrutPerbandingan(e.target.value)}
                className="w-full px-3 py-2.5 min-h-[44px] border border-[#CBD5E1] rounded-lg text-sm font-bold num-tabular bg-white"
              />
              <span className="text-xs text-[#475569] mt-1 block num-tabular">
                0{String(nomorUrutPerbandingan).padStart(2, '0')}/PP-PK/...
              </span>
            </div>

            <div>
              <label htmlFor="set-urut-notulen" className="block font-semibold text-[#0F172A] mb-1.5">
                Urut Notulensi Rapat
              </label>
              <input
                id="set-urut-notulen"
                type="number"
                min="1"
                required
                value={nomorUrutNotulen}
                onChange={(e) => setNomorUrutNotulen(e.target.value)}
                className="w-full px-3 py-2.5 min-h-[44px] border border-[#CBD5E1] rounded-lg text-sm font-bold num-tabular bg-white"
              />
              <span className="text-xs text-[#475569] mt-1 block num-tabular">
                0{String(nomorUrutNotulen).padStart(2, '0')}/Note/...
              </span>
            </div>
          </div>

          <div>
            <label htmlFor="set-tarif-pph" className="block font-semibold text-[#0F172A] mb-1.5">
              Tarif Bawaan PPh 21 (%)
            </label>
            <input
              id="set-tarif-pph"
              type="number"
              min="0"
              max="100"
              step="0.1"
              required
              value={tarifPphDefault}
              onChange={(e) => setTarifPphDefault(e.target.value)}
              className="w-full sm:w-48 px-3 py-2.5 min-h-[44px] border border-[#CBD5E1] rounded-lg text-sm font-bold num-tabular bg-white"
            />
            <span className="text-xs text-[#475569] mt-1 block">
              Bawaan aturan PBJ Desa: 5% (penerimaan bersih = penerimaan - PPh 21).
            </span>
          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={savingNomor}
              className="btn-primary px-5 py-2.5 min-h-[44px] text-sm font-semibold disabled:opacity-50 w-full sm:w-auto"
            >
              {savingNomor ? 'Menyimpan...' : 'Simpan Nilai Pengaturan'}
            </button>
          </div>
        </form>
      </div>

      {/* Keamanan Login & Kata Sandi Administrator / Operator */}
      <div className="pdw-card p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5 pb-4 border-b border-[#E2E8F0]">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-[#E6F0EC] text-[#1B4D3E]">
              <KeyRound className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h3 className="text-base font-bold text-[#0F172A]">Keamanan Akses &amp; Kata Sandi Login</h3>
              <p className="text-sm text-[#475569] mt-0.5">
                Kelola kata sandi masuk untuk Administrator dan Operator. Anda juga dapat mengatur sandi per akun di
                Master Data &gt; Pengguna Sistem.
              </p>
            </div>
          </div>
          <StatusBadge
            tone={authStatus.operatorEnabled ? 'success' : 'warning'}
            label={authStatus.operatorEnabled ? 'Login Operator Aktif' : 'Sandi Operator Belum Diatur'}
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-sm">
          {/* Form Ubah Kata Sandi Administrator */}
          <div className="p-4 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] space-y-3">
            <div className="flex items-center gap-2 font-bold text-[#0F172A]">
              <Lock className="w-4 h-4 text-[#0F172A]" aria-hidden="true" />
              <span>Kata Sandi Administrator</span>
            </div>
            {authStatus.envAdminConfigured ? (
              <p className="text-xs text-[#475569] leading-relaxed">
                Kata sandi Administrator saat ini diatur melalui variabel rahasia server <code>ADMIN_PASSCODE</code>{' '}
                di panel Secrets.
              </p>
            ) : (
              <form onSubmit={handleUpdateAdminPassword} className="space-y-3">
                <div>
                  <label htmlFor="sec-admin-cur" className="block text-xs font-semibold text-[#334155] mb-1">
                    Kata Sandi Saat Ini
                  </label>
                  <input
                    id="sec-admin-cur"
                    type="password"
                    required
                    autoComplete="current-password"
                    value={adminCurrentPass}
                    onChange={(e) => setAdminCurrentPass(e.target.value)}
                    placeholder="Kata sandi Administrator aktif"
                    className="w-full px-3 py-2 min-h-[40px] border border-[#CBD5E1] rounded-lg text-sm bg-white"
                  />
                </div>
                <div>
                  <label htmlFor="sec-admin-new" className="block text-xs font-semibold text-[#334155] mb-1">
                    Kata Sandi Baru (min. 6 karakter)
                  </label>
                  <input
                    id="sec-admin-new"
                    type="password"
                    required
                    minLength={6}
                    autoComplete="new-password"
                    value={adminNewPass}
                    onChange={(e) => setAdminNewPass(e.target.value)}
                    placeholder="Kata sandi baru"
                    className="w-full px-3 py-2 min-h-[40px] border border-[#CBD5E1] rounded-lg text-sm bg-white"
                  />
                </div>
                <div>
                  <label htmlFor="sec-admin-conf" className="block text-xs font-semibold text-[#334155] mb-1">
                    Ulangi Kata Sandi Baru
                  </label>
                  <input
                    id="sec-admin-conf"
                    type="password"
                    required
                    minLength={6}
                    autoComplete="new-password"
                    value={adminConfirmPass}
                    onChange={(e) => setAdminConfirmPass(e.target.value)}
                    placeholder="Konfirmasi kata sandi baru"
                    className="w-full px-3 py-2 min-h-[40px] border border-[#CBD5E1] rounded-lg text-sm bg-white"
                  />
                </div>
                <button
                  type="submit"
                  disabled={savingAdminPass}
                  className="btn-secondary w-full min-h-[42px] text-xs sm:text-sm font-semibold disabled:opacity-50"
                >
                  {savingAdminPass ? 'Menyimpan...' : 'Perbarui Sandi Administrator'}
                </button>
              </form>
            )}
          </div>

          {/* Form Atur / Rotasi Kata Sandi Akses Operator */}
          <div className="p-4 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] space-y-3">
            <div className="flex items-center gap-2 font-bold text-[#0F172A]">
              <KeyRound className="w-4 h-4 text-[#1B4D3E]" aria-hidden="true" />
              <span>Kata Sandi Akses Operator</span>
            </div>
            {authStatus.envOperatorConfigured ? (
              <p className="text-xs text-[#475569] leading-relaxed">
                Kata sandi Operator saat ini diatur melalui variabel rahasia server <code>OPERATOR_PASSCODE</code> di
                panel Secrets.
              </p>
            ) : (
              <form onSubmit={handleUpdateOperatorPassword} className="space-y-3">
                <p className="text-xs text-[#475569] leading-relaxed">
                  Berlaku untuk seluruh akun Operator terdaftar yang belum diberi kata sandi khusus per akun.
                </p>
                <div>
                  <label htmlFor="sec-op-new" className="block text-xs font-semibold text-[#334155] mb-1">
                    Kata Sandi Operator Baru (min. 6 karakter)
                  </label>
                  <input
                    id="sec-op-new"
                    type="password"
                    required
                    minLength={6}
                    autoComplete="new-password"
                    value={operatorNewPass}
                    onChange={(e) => setOperatorNewPass(e.target.value)}
                    placeholder="Masukkan kata sandi Operator"
                    className="w-full px-3 py-2 min-h-[40px] border border-[#CBD5E1] rounded-lg text-sm bg-white"
                  />
                </div>
                <div>
                  <label htmlFor="sec-op-conf" className="block text-xs font-semibold text-[#334155] mb-1">
                    Ulangi Kata Sandi Operator
                  </label>
                  <input
                    id="sec-op-conf"
                    type="password"
                    required
                    minLength={6}
                    autoComplete="new-password"
                    value={operatorConfirmPass}
                    onChange={(e) => setOperatorConfirmPass(e.target.value)}
                    placeholder="Konfirmasi kata sandi Operator"
                    className="w-full px-3 py-2 min-h-[40px] border border-[#CBD5E1] rounded-lg text-sm bg-white"
                  />
                </div>
                <button
                  type="submit"
                  disabled={savingOperatorPass}
                  className="btn-primary w-full min-h-[42px] text-xs sm:text-sm font-semibold disabled:opacity-50"
                >
                  {savingOperatorPass ? 'Menyimpan...' : 'Simpan Sandi Akses Operator'}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>

      {/* ================================================================ */}
      {/* PENGATURAN LANJUTAN (TERTUTUP SECARA BAWAAN)                     */}
      {/* ================================================================ */}
      <div className="pdw-card overflow-hidden">
        <button
          type="button"
          onClick={() => setShowAdvanced((prev) => !prev)}
          aria-expanded={showAdvanced}
          aria-controls="pengaturan-lanjutan-panel"
          className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left bg-[#F8FAFC] hover:bg-[#F1F5F9] transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-[#FFFBEB] text-[#B45309] shrink-0">
              <ShieldAlert className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h3 className="text-base font-bold text-[#0F172A]">Pengaturan Lanjutan</h3>
              <p className="text-xs sm:text-sm text-[#475569] mt-0.5">
                Konfigurasi teknis Database ID, API Endpoint, pemeliharaan skema 15 tabel, dan cache lokal.
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#1B4D3E] shrink-0">
            <span>{showAdvanced ? 'Tutup' : 'Buka'}</span>
            {showAdvanced ? (
              <ChevronUp className="w-4 h-4" aria-hidden="true" />
            ) : (
              <ChevronDown className="w-4 h-4" aria-hidden="true" />
            )}
          </span>
        </button>

        {showAdvanced && (
          <div id="pengaturan-lanjutan-panel" className="p-5 sm:p-6 space-y-6 border-t border-[#E2E8F0]">
            {/* Peringatan keamanan akses */}
            <div className="p-3.5 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] text-[#92400E] text-sm flex items-start gap-2.5">
              <AlertTriangle className="w-5 h-5 text-[#B45309] shrink-0 mt-0.5" aria-hidden="true" />
              <p>
                <strong>Perhatian:</strong> Kredensial koneksi di bawah bersifat sensitif. Jangan membagikan{' '}
                <code>Database ID</code> maupun <code>API Endpoint</code> kepada pihak yang tidak berwenang.
              </p>
            </div>

            {/* Form Koneksi Teknis */}
            {isSuperAdmin ? (
              <form onSubmit={handleSaveConfig} className="space-y-4 text-sm">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label htmlFor="adv-spreadsheet-id" className="font-semibold text-[#0F172A]">
                      Database ID (Repositori Cloud)
                    </label>
                    <button
                      type="button"
                      onClick={() => setRevealSpreadsheetId((prev) => !prev)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-[#1B4D3E] bg-[#E6F0EC] hover:bg-[#D5E6DF] rounded-lg transition-colors cursor-pointer"
                    >
                      {revealSpreadsheetId ? (
                        <>
                          <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Sembunyikan</span>
                        </>
                      ) : (
                        <>
                          <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Tampilkan</span>
                        </>
                      )}
                    </button>
                  </div>

                  {revealSpreadsheetId ? (
                    <input
                      id="adv-spreadsheet-id"
                      type="text"
                      value={config.spreadsheetId}
                      onChange={(e) => setConfig({ ...config, spreadsheetId: e.target.value })}
                      placeholder="Contoh: 1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms"
                      className="w-full px-3 py-2.5 min-h-[44px] border border-[#CBD5E1] rounded-lg text-sm bg-white"
                    />
                  ) : (
                    <div
                      id="adv-spreadsheet-id"
                      className="w-full px-3 py-2.5 min-h-[44px] border border-[#E2E8F0] rounded-lg text-sm bg-[#F8FAFC] text-[#475569] flex items-center select-none"
                    >
                      {maskSecretText(config.spreadsheetId)}
                    </div>
                  )}
                  <span className="text-xs text-[#475569] mt-1 block">
                    Kode unik repositori basis data cloud (terletak di antara <code>/d/</code> dan <code>/edit</code> pada URL sumber). Klik &quot;Tampilkan&quot; untuk melihat atau mengubah.
                  </span>
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label htmlFor="adv-webhook-url" className="font-semibold text-[#0F172A]">
                      API Endpoint (Web App Gateway)
                    </label>
                    <button
                      type="button"
                      onClick={() => setRevealWebhookUrl((prev) => !prev)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold text-[#1B4D3E] bg-[#E6F0EC] hover:bg-[#D5E6DF] rounded-lg transition-colors cursor-pointer"
                    >
                      {revealWebhookUrl ? (
                        <>
                          <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Sembunyikan</span>
                        </>
                      ) : (
                        <>
                          <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Tampilkan</span>
                        </>
                      )}
                    </button>
                  </div>

                  {revealWebhookUrl ? (
                    <input
                      id="adv-webhook-url"
                      type="url"
                      value={config.webhookUrl}
                      onChange={(e) => setConfig({ ...config, webhookUrl: e.target.value })}
                      placeholder="https://script.google.com/macros/s/.../exec"
                      className="w-full px-3 py-2.5 min-h-[44px] border border-[#CBD5E1] rounded-lg text-sm bg-white"
                    />
                  ) : (
                    <div
                      id="adv-webhook-url"
                      className="w-full px-3 py-2.5 min-h-[44px] border border-[#E2E8F0] rounded-lg text-sm bg-[#F8FAFC] text-[#475569] flex items-center select-none"
                    >
                      {maskSecretText(config.webhookUrl)}
                    </div>
                  )}
                  <span className="text-xs text-[#475569] mt-1 block">
                    URL deployment layanan API untuk sinkronisasi otomatis dengan Basis Data Cloud.
                  </span>
                </div>

                <div className="pt-2 flex flex-wrap items-center gap-2">
                  <button
                    type="submit"
                    className="btn-primary px-4 py-2.5 min-h-[44px] text-sm font-semibold"
                  >
                    Simpan Pengaturan Koneksi
                  </button>
                  {config.webhookUrl && (
                    <button
                      type="button"
                      onClick={handleTestConnection}
                      disabled={testing}
                      className="btn-secondary px-4 py-2.5 min-h-[44px] text-sm font-semibold disabled:opacity-50"
                    >
                      {testing ? 'Menguji...' : 'Uji Koneksi Basis Data'}
                    </button>
                  )}
                </div>
              </form>
            ) : (
              <div className="p-4 rounded-xl bg-[#F4F7F6] border border-[#CBE0D7] text-xs sm:text-sm text-[#1B4D3E] flex items-start gap-3">
                <Lock className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <p className="font-bold">
                    Koneksi Basis Data Desa {activeTenant?.namaDesa || ''} Terkunci Otomatis
                  </p>
                  <p className="text-[#334155] mt-1">
                    Alamat Basis Data Cloud desa Anda dikelola langsung melalui Lisensi Desa oleh Super Admin PANDAWA agar data antar desa tetap terisolasi penuh. Anda tetap dapat menguji koneksi, menginisialisasi tabel, atau menyinkronkan data desa Anda di bawah ini.
                  </p>
                  {config.webhookUrl && (
                    <button
                      type="button"
                      onClick={handleTestConnection}
                      disabled={testing}
                      className="btn-secondary mt-3 px-3.5 py-2 min-h-[38px] text-xs font-semibold disabled:opacity-50"
                    >
                      {testing ? 'Menguji...' : 'Uji Koneksi Basis Data Desa'}
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Zona Tindakan Berisiko */}
            {config.webhookUrl && (
              <div className="p-4 sm:p-5 rounded-xl border border-[#FECACA] bg-[#FEF2F2]/60 space-y-4">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="w-5 h-5 text-[#B91C1C] shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <h4 className="text-sm font-bold text-[#991B1B]">
                      Pemeliharaan Basis Data (Tindakan Berisiko)
                    </h4>
                    <p className="text-xs sm:text-sm text-[#7F1D1D] mt-0.5">
                      Gunakan tombol di bawah hanya saat migrasi awal Basis Data Cloud atau ketika cache lokal perlu disinkronkan penuh.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="p-3.5 bg-white border border-[#E2E8F0] rounded-xl space-y-2.5 flex flex-col justify-between">
                    <div>
                      <div className="text-sm font-bold text-[#0F172A]">Inisialisasi Skema 15 Tabel</div>
                      <p className="text-xs text-[#475569] mt-1">
                        Membuat struktur skema 15 tabel bawaan PBJ Desa pada Basis Data Cloud yang masih kosong.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setConfirmAction('init_schema')}
                      disabled={initLoading}
                      className="btn-secondary inline-flex items-center justify-center gap-2 px-3.5 py-2 min-h-[44px] text-sm font-semibold w-full disabled:opacity-50"
                    >
                      <Database className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>{initLoading ? 'Memproses...' : 'Inisialisasi Skema Tabel'}</span>
                    </button>
                  </div>

                  <div className="p-3.5 bg-white border border-[#E2E8F0] rounded-xl space-y-2.5 flex flex-col justify-between">
                    <div>
                      <div className="text-sm font-bold text-[#0F172A]">Hapus Cache &amp; Sinkronisasi Ulang</div>
                      <p className="text-xs text-[#475569] mt-1">
                        Menghapus seluruh cache browser lokal lalu menarik ulang 100% data langsung dari Basis Data Cloud.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setConfirmAction('clear_cache')}
                      disabled={initLoading}
                      className="inline-flex items-center justify-center gap-2 px-3.5 py-2 min-h-[44px] text-sm font-semibold w-full bg-[#FEF2F2] hover:bg-[#FEE2E2] text-[#B91C1C] border border-[#FECACA] rounded-xl transition-colors disabled:opacity-50 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>{initLoading ? 'Memproses...' : 'Hapus Cache & Sinkronisasi Ulang'}</span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Dokumentasi Deployment Layanan API (Khusus Super Admin) */}
            {isSuperAdmin && (
              <div className="pt-4 border-t border-[#E2E8F0] space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h4 className="text-sm font-bold text-[#0F172A]">
                      Dokumentasi Deployment Layanan API Backend
                    </h4>
                    <p className="text-xs text-[#475569] mt-0.5">
                      Salin kode layanan API berikut untuk dipasang pada workspace Basis Data Cloud desa.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={handleCopyCode}
                    className="btn-secondary inline-flex items-center justify-center gap-2 px-3.5 py-2 min-h-[42px] text-xs sm:text-sm font-semibold shrink-0"
                  >
                    <Copy className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{copiedCode ? 'Tersalin!' : 'Salin Kode Layanan API'}</span>
                  </button>
                </div>

                <ol className="list-decimal list-inside space-y-1.5 text-sm text-[#334155] leading-relaxed">
                  <li>
                    Buat repositori dokumen Basis Data Cloud baru di workspace akun desa Anda (misalnya diberi nama <em>&quot;PBJ Desa 2026&quot;</em>).
                  </li>
                  <li>
                    Buka menu <strong className="text-[#0F172A]">Ekstensi</strong> &gt;{' '}
                    <strong className="text-[#0F172A]">Editor Skrip Layanan</strong>.
                  </li>
                  <li>
                    Hapus kode bawaan, lalu <strong>tempelkan seluruh kode layanan API</strong> di bawah ini.
                  </li>
                  <li>
                    Klik tombol <strong>Terapkan</strong> (Deploy) &gt; <strong>Deployment baru</strong> &gt; pilih jenis{' '}
                    <strong>Aplikasi Web (Web App)</strong>.
                  </li>
                  <li>
                    Pilih Akses: <strong>&quot;Siapa saja&quot;</strong> (Anyone), klik <strong>Terapkan</strong>, lalu salin URL Web App ke kolom API Endpoint di atas.
                  </li>
                </ol>

                <pre className="p-4 bg-[#0F172A] text-[#E2E8F0] rounded-xl text-xs font-mono max-h-56 overflow-y-auto leading-relaxed">
                  {APPS_SCRIPT_CODE}
                </pre>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Confirm Dialog: Inisialisasi Skema 15 Tabel */}
      <ConfirmDialog
        open={confirmAction === 'init_schema'}
        title="Konfirmasi Inisialisasi Skema Basis Data"
        description="Sistem akan memeriksa dan membuat skema 15 tabel PBJ Desa pada Basis Data Cloud terhubung. Pastikan Database ID dan API Endpoint sudah benar sebelum melanjutkan."
        itemName="Inisialisasi Skema 15 Tabel PBJ Desa"
        confirmLabel="Ya, Jalankan Inisialisasi"
        variant="warning"
        isLoading={initLoading}
        onConfirm={executeInitRemoteSchema}
        onCancel={() => setConfirmAction(null)}
      />

      {/* Confirm Dialog: Hapus Cache & Sinkronisasi Ulang */}
      <ConfirmDialog
        open={confirmAction === 'clear_cache'}
        title="Konfirmasi Hapus Cache & Sinkronisasi Ulang"
        description="Seluruh cache sesi dan penyimpanan lokal di peramban ini akan dihapus, lalu seluruh data akan dimuat ulang langsung dari Basis Data Cloud. Proses ini memerlukan koneksi internet aktif."
        itemName="Hapus Cache Lokal & Sinkronisasi Penuh Basis Data"
        confirmLabel="Ya, Hapus Cache & Sinkronkan"
        variant="danger"
        isLoading={initLoading}
        onConfirm={executeClearCacheAndReload}
        onCancel={() => setConfirmAction(null)}
      />
    </div>
  );
};

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { PANDAWA_LOGO_URL } from '../config/pengembang';
import {
  ShieldCheck,
  AlertCircle,
  UserCheck,
  Loader2,
  Eye,
  EyeOff,
  CheckCircle2,
  ArrowLeft,
  RefreshCw,
} from 'lucide-react';
import { DeveloperFooter } from './Footer/DeveloperFooter';
import { PWAInstallButton } from './ui/PWAInstallButton';

interface OutlinedInputProps {
  id: string;
  label: string;
  requiredMark?: boolean;
  accent?: 'emerald' | 'slate';
  hint?: string;
  children: React.ReactNode;
}

const OutlinedField: React.FC<OutlinedInputProps> = ({
  id,
  label,
  requiredMark = false,
  accent = 'emerald',
  hint,
  children,
}) => {
  return (
    <div>
      <div className="relative group">
        <label
          htmlFor={id}
          className={`pointer-events-none absolute -top-2.5 left-3.5 z-10 bg-white px-1.5 text-xs font-semibold transition-colors ${
            accent === 'slate'
              ? 'text-slate-600 group-focus-within:text-[#0F172A]'
              : 'text-slate-600 group-focus-within:text-[#1B4D3E]'
          }`}
        >
          {label}
          {requiredMark && <span className="ml-0.5 text-[#B91C1C]">*</span>}
        </label>
        {children}
      </div>
      {hint && <p className="mt-1.5 px-1 text-xs text-slate-500">{hint}</p>}
    </div>
  );
};

export const LoginScreen: React.FC = () => {
  const {
    authStatus,
    activatedVillage,
    urlDesaSlug,
    activationNotice,
    isAuthLoading,
    activateWithLicenseKey,
    clearVillageActivation,
    bootstrapAdmin,
    loginWithCredentials,
  } = useAuth();

  // Mode khusus Super Admin (tanpa perlu License Key desa)
  const [superAdminMode, setSuperAdminMode] = useState(false);

  // Input aktivasi License Key Desa
  const [licenseInput, setLicenseInput] = useState('');
  const [activatingLicense, setActivatingLicense] = useState(false);

  // Mode login desa: Operator vs Administrator
  const [roleMode, setRoleMode] = useState<'operator' | 'admin'>('operator');
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Form Aktivasi Awal (First-Run Admin Setup)
  const [setupEmail, setSetupEmail] = useState(authStatus.primaryAdminEmail || 'arunkacreatif@gmail.com');
  const [setupName, setSetupName] = useState('Administrator PBJ Desa');
  const [setupAdminPassword, setSetupAdminPassword] = useState('');
  const [setupAdminConfirm, setSetupAdminConfirm] = useState('');
  const [setupOperatorPassword, setSetupOperatorPassword] = useState('');
  const [showSetupPassword, setShowSetupPassword] = useState(false);

  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');
  const [suggestedRole, setSuggestedRole] = useState<'admin' | 'operator' | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (authStatus.primaryAdminEmail) {
      setSetupEmail(authStatus.primaryAdminEmail);
    }
  }, [authStatus.primaryAdminEmail]);

  const handleActivateLicense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!licenseInput.trim()) {
      setErrorMsg('Silakan masukkan License Key desa Anda.');
      return;
    }
    setErrorMsg('');
    setInfoMsg('');
    setActivatingLicense(true);
    const res = await activateWithLicenseKey(licenseInput.trim());
    setActivatingLicense(false);

    if (res.success) {
      setLicenseInput('');
      setInfoMsg(res.message);
    } else {
      setErrorMsg(res.message);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!emailInput.trim()) {
      setErrorMsg('Silakan masukkan alamat email akun Anda.');
      return;
    }
    if (!passwordInput) {
      setErrorMsg('Silakan masukkan kata sandi Anda.');
      return;
    }

    setErrorMsg('');
    setInfoMsg('');
    setSuggestedRole(null);
    setIsLoading(true);
    const result = await loginWithCredentials(emailInput, passwordInput, roleMode, {
      superAdminMode,
    });
    setIsLoading(false);

    if (!result.success) {
      setErrorMsg(result.message);
      setSuggestedRole(result.suggestedRole || null);
    }
  };

  const handleBootstrapSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!setupEmail.trim() || !setupEmail.includes('@')) {
      setErrorMsg('Masukkan alamat email Administrator yang valid.');
      return;
    }
    if (setupAdminPassword.length < 6) {
      setErrorMsg('Kata sandi Administrator minimal 6 karakter.');
      return;
    }
    if (setupAdminPassword !== setupAdminConfirm) {
      setErrorMsg('Konfirmasi kata sandi Administrator tidak cocok.');
      return;
    }
    if (setupOperatorPassword && setupOperatorPassword.length < 6) {
      setErrorMsg('Kata sandi akses Operator minimal 6 karakter (atau kosongkan sementara).');
      return;
    }

    setIsLoading(true);
    const result = await bootstrapAdmin({
      adminEmail: setupEmail.trim().toLowerCase(),
      adminName: setupName.trim() || 'Administrator PBJ Desa',
      adminPassword: setupAdminPassword,
      operatorPassword: setupOperatorPassword || undefined,
    });
    setIsLoading(false);

    if (!result.success) {
      setErrorMsg(result.message);
    }
  };

  const displayLogo =
    !superAdminMode && activatedVillage?.logoUrl ? activatedVillage.logoUrl : PANDAWA_LOGO_URL;

  const isDarkSlateAccent = superAdminMode || (Boolean(activatedVillage) && roleMode === 'admin');

  const inputBaseEmerald =
    'w-full min-h-[48px] px-4 py-3 bg-white border border-slate-300 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#1B4D3E] focus:ring-2 focus:ring-[#1B4D3E]/15 transition-colors';
  const inputBaseSlate =
    'w-full min-h-[48px] px-4 py-3 bg-white border border-slate-300 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0F172A] focus:ring-2 focus:ring-[#0F172A]/15 transition-colors';

  // Konten dinamis panel kiri (Brand / Welcome Panel)
  const welcomeHeading = !authStatus.initialized
    ? 'Aktivasi Keamanan Awal'
    : superAdminMode
      ? 'Portal Super Admin'
      : activatedVillage
        ? 'Selamat datang kembali'
        : 'Selamat datang di PANDAWA';

  const welcomeSubtext = !authStatus.initialized
    ? 'Tetapkan akun Administrator utama untuk mengunci dan mengamankan ruang kerja PBJ Desa.'
    : superAdminMode
      ? 'Kelola direktori multi-desa, penerbitan License Key, dan sinkronisasi basis data induk secara terpusat.'
      : activatedVillage
        ? `Masuk untuk melanjutkan administrasi PBJ, notulensi, dan cetak berkas A4 Desa ${activatedVillage.namaDesa}.`
        : 'Platform administrasi dan pengadaan barang/jasa desa dengan basis data terisolasi untuk tiap desa.';

  const villageLocationLine = activatedVillage
    ? [
        `Desa ${activatedVillage.namaDesa}`,
        activatedVillage.kecamatan ? `Kec. ${activatedVillage.kecamatan}` : '',
        activatedVillage.kabupaten ? `Kab. ${activatedVillage.kabupaten}` : '',
      ]
        .filter(Boolean)
        .join(' · ')
    : '';

  return (
    <div className="min-h-screen bg-[#F4F7F6] flex flex-col justify-between px-4 sm:px-6 lg:px-8 pt-6 sm:pt-10 pb-0">
      <main className="flex-1 flex flex-col items-center justify-center w-full">
        {/* Split-Screen Login Card */}
        <div className="w-full max-w-[920px] rounded-2xl bg-white shadow-lg border border-slate-200/90 overflow-hidden grid grid-cols-1 md:grid-cols-12 items-stretch">
          {/* PANEL KIRI: Brand & Welcome Panel */}
          <aside
            className={`relative md:col-span-5 px-7 py-8 sm:px-9 sm:py-10 text-white flex flex-col justify-between overflow-hidden transition-colors duration-200 ${
              superAdminMode
                ? 'bg-gradient-to-br from-[#1E293B] via-[#0F172A] to-[#090E1A]'
                : 'bg-gradient-to-br from-[#23644B] via-[#1B4D3E] to-[#113328]'
            }`}
          >
            {/* Aksen kedalaman geometris halus (tanpa watermark teks atau elemen norak) */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-20 -right-16 w-60 h-60 rounded-full bg-white/[0.06]"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-24 -left-16 w-72 h-72 rounded-full bg-black/[0.14]"
            />

            {/* Baris Atas: Logo & Wordmark */}
            <div className="relative z-10 flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-white/95 p-1 flex items-center justify-center shadow-xs shrink-0 overflow-hidden">
                <img
                  src={displayLogo}
                  alt={activatedVillage && !superAdminMode ? `Logo Desa ${activatedVillage.namaDesa}` : 'Logo PANDAWA'}
                  width={36}
                  height={36}
                  referrerPolicy="no-referrer"
                  className="w-9 h-9 object-contain rounded-lg"
                />
              </div>
              <div className="min-w-0">
                <p className="text-lg font-extrabold tracking-tight text-white leading-tight whitespace-nowrap">
                  PANDAWA
                </p>
                <p className="text-xs text-white/75 truncate">Administrasi PBJ Desa</p>
              </div>
            </div>

            {/* Bagian Tengah: Sapaan Utama */}
            <div className="relative z-10 my-8 md:my-10">
              <h1 className="text-2xl sm:text-3xl md:text-[32px] font-extrabold tracking-tight leading-[1.15] text-white text-balance">
                {welcomeHeading}
              </h1>
              <p className="mt-3.5 text-sm text-white/80 leading-relaxed max-w-[30ch]">
                {welcomeSubtext}
              </p>
            </div>

            {/* Baris Bawah: Identitas Ruang Kerja Desa (teks bersih tanpa pill) */}
            <div className="relative z-10 pt-5 border-t border-white/15">
              {!superAdminMode && activatedVillage ? (
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-white truncate">{villageLocationLine}</p>
                    <p className="mt-0.5 text-xs text-white/70 truncate">
                      Lisensi terverifikasi
                      {activatedVillage.kodeDesa ? ` · ${activatedVillage.kodeDesa}` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      clearVillageActivation();
                      setErrorMsg('');
                      setInfoMsg('');
                      setSuggestedRole(null);
                    }}
                    title="Ganti License Key desa"
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Ganti Desa</span>
                  </button>
                </div>
              ) : (
                <p className="text-xs text-white/70 leading-relaxed">
                  {superAdminMode
                    ? 'Akses khusus pengelola sistem · Direktori Multi-Desa'
                    : 'Satu desa · Satu lisensi · Basis data terisolasi'}
                </p>
              )}
            </div>
          </aside>

          {/* PANEL KANAN: Form Autentikasi / Aktivasi */}
          <section className="md:col-span-7 bg-white px-6 py-8 sm:px-10 sm:py-10 flex flex-col justify-center">
            {isAuthLoading ? (
              <div className="py-14 flex flex-col items-center justify-center gap-3 text-slate-600">
                <Loader2 className="w-7 h-7 text-[#1B4D3E] animate-spin" aria-hidden="true" />
                <p className="text-sm font-medium">Memeriksa layanan autentikasi...</p>
              </div>
            ) : !authStatus.initialized ? (
              /* ============================================================ */
              /* MODE 1: AKTIVASI AWAL KEAMANAN ADMINISTRATOR (FIRST-RUN)      */
              /* ============================================================ */
              <div>
                <div className="mb-6">
                  <h2 className="text-2xl font-extrabold tracking-tight text-slate-900">
                    Aktifkan Sistem
                  </h2>
                  <p className="mt-1 text-sm text-slate-600">
                    Tetapkan kata sandi Administrator untuk mulai menggunakan PANDAWA.
                  </p>
                </div>

                {errorMsg && (
                  <div
                    role="alert"
                    className="mb-5 p-3.5 bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] rounded-xl text-sm flex items-start gap-2.5"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#B91C1C]" aria-hidden="true" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                <form onSubmit={handleBootstrapSubmit} className="space-y-5">
                  <OutlinedField id="setup-admin-email" label="Email Administrator Utama" requiredMark>
                    <input
                      id="setup-admin-email"
                      type="email"
                      required
                      value={setupEmail}
                      onChange={(e) => setSetupEmail(e.target.value)}
                      placeholder="admin@desa.id"
                      className={inputBaseEmerald}
                    />
                  </OutlinedField>

                  <OutlinedField id="setup-admin-name" label="Nama Administrator" requiredMark>
                    <input
                      id="setup-admin-name"
                      type="text"
                      required
                      value={setupName}
                      onChange={(e) => setSetupName(e.target.value)}
                      placeholder="Administrator PBJ Desa"
                      className={inputBaseEmerald}
                    />
                  </OutlinedField>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <OutlinedField id="setup-admin-pass" label="Kata Sandi Admin" requiredMark>
                      <div className="relative">
                        <input
                          id="setup-admin-pass"
                          type={showSetupPassword ? 'text' : 'password'}
                          required
                          minLength={6}
                          autoComplete="new-password"
                          value={setupAdminPassword}
                          onChange={(e) => setSetupAdminPassword(e.target.value)}
                          placeholder="Min. 6 karakter"
                          className={`${inputBaseEmerald} pr-11`}
                        />
                        <button
                          type="button"
                          onClick={() => setShowSetupPassword((v) => !v)}
                          aria-label={showSetupPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                          className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-slate-500 hover:text-slate-800 cursor-pointer"
                        >
                          {showSetupPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </OutlinedField>

                    <OutlinedField id="setup-admin-confirm" label="Konfirmasi Sandi" requiredMark>
                      <input
                        id="setup-admin-confirm"
                        type={showSetupPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        autoComplete="new-password"
                        value={setupAdminConfirm}
                        onChange={(e) => setSetupAdminConfirm(e.target.value)}
                        placeholder="Ulangi kata sandi"
                        className={inputBaseEmerald}
                      />
                    </OutlinedField>
                  </div>

                  <OutlinedField
                    id="setup-op-pass"
                    label="Kata Sandi Operator (Opsional)"
                    hint="Minimal 6 karakter agar Operator dapat langsung masuk."
                  >
                    <input
                      id="setup-op-pass"
                      type={showSetupPassword ? 'text' : 'password'}
                      minLength={6}
                      autoComplete="new-password"
                      value={setupOperatorPassword}
                      onChange={(e) => setSetupOperatorPassword(e.target.value)}
                      placeholder="Kosongkan jika diatur nanti"
                      className={inputBaseEmerald}
                    />
                  </OutlinedField>

                  <button
                    type="submit"
                    disabled={isLoading}
                    className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold text-white bg-[#1B4D3E] hover:bg-[#153D31] transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {isLoading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                        <span>Mengaktifkan Keamanan...</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                        <span>Aktifkan &amp; Masuk</span>
                      </>
                    )}
                  </button>
                </form>
              </div>
            ) : superAdminMode ? (
              /* ============================================================ */
              /* MODE 2: PORTAL KHUSUS SUPER ADMIN (TANPA LICENSE KEY)        */
              /* ============================================================ */
              <div>
                <div className="mb-6">
                  <h2 className="text-2xl font-extrabold tracking-tight text-slate-900">
                    Masuk Super Admin
                  </h2>
                  <p className="mt-1 text-sm text-slate-600">
                    Pakai email dan kata sandi Super Admin terdaftar.
                  </p>
                </div>

                {errorMsg && (
                  <div
                    role="alert"
                    className="mb-5 p-3.5 bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] rounded-xl text-sm flex items-start gap-2.5"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#B91C1C]" aria-hidden="true" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                <form onSubmit={handleLoginSubmit} className="space-y-5">
                  <OutlinedField id="super-email" label="Email" accent="slate">
                    <input
                      id="super-email"
                      name="email"
                      type="email"
                      autoComplete="email"
                      required
                      value={emailInput}
                      onChange={(e) => setEmailInput(e.target.value)}
                      placeholder="superadmin@pandawa.id"
                      className={inputBaseSlate}
                    />
                  </OutlinedField>

                  <OutlinedField id="super-password" label="Kata Sandi" accent="slate">
                    <div className="relative">
                      <input
                        id="super-password"
                        name="password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="current-password"
                        required
                        value={passwordInput}
                        onChange={(e) => setPasswordInput(e.target.value)}
                        placeholder="Masukkan kata sandi Super Admin"
                        className={`${inputBaseSlate} pr-11`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                        className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-slate-500 hover:text-slate-800 cursor-pointer"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </OutlinedField>

                  <button
                    type="submit"
                    disabled={isLoading}
                    className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold text-white bg-[#0F172A] hover:bg-[#1E293B] transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {isLoading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                        <span>Memverifikasi Akses...</span>
                      </>
                    ) : (
                      <>
                        <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                        <span>Masuk</span>
                      </>
                    )}
                  </button>
                </form>

                <div className="mt-6 pt-5 border-t border-slate-100 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSuperAdminMode(false);
                      setErrorMsg('');
                      setSuggestedRole(null);
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#1B4D3E] transition-colors cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Kembali ke Login Desa</span>
                  </button>
                </div>
              </div>
            ) : !activatedVillage ? (
              /* ============================================================ */
              /* MODE 3: AKTIVASI LICENSE KEY DESA (PRIVAT, TANPA DROPDOWN)   */
              /* ============================================================ */
              <div>
                <div className="mb-6">
                  <h2 className="text-2xl font-extrabold tracking-tight text-slate-900">
                    Aktivasi Lisensi Desa
                  </h2>
                  <p className="mt-1 text-sm text-slate-600">
                    Masukkan License Key resmi desa Anda. Cukup dilakukan sekali pada perangkat ini.
                  </p>
                </div>

                {urlDesaSlug && (
                  <p className="mb-4 text-xs text-slate-600">
                    Tautan khusus terdeteksi:{' '}
                    <span className="font-mono font-bold text-slate-900">{urlDesaSlug}</span>
                  </p>
                )}

                {(errorMsg || activationNotice) && (
                  <div
                    role="alert"
                    className="mb-5 p-3.5 bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] rounded-xl text-sm flex items-start gap-2.5"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#B91C1C]" aria-hidden="true" />
                    <span>{errorMsg || activationNotice}</span>
                  </div>
                )}

                <form onSubmit={handleActivateLicense} className="space-y-5">
                  <OutlinedField
                    id="license-key-input"
                    label="License Key Desa"
                    hint="Setiap desa memiliki kode lisensi unik dan basis data terpisah."
                  >
                    <input
                      id="license-key-input"
                      type="text"
                      required
                      autoComplete="off"
                      spellCheck={false}
                      value={licenseInput}
                      onChange={(e) => setLicenseInput(e.target.value.toUpperCase())}
                      placeholder="PNDW-XXXX-XXXX-XXXX"
                      className={`${inputBaseEmerald} font-mono font-bold tracking-wider uppercase placeholder:font-sans placeholder:font-normal placeholder:tracking-normal`}
                    />
                  </OutlinedField>

                  <button
                    type="submit"
                    disabled={activatingLicense}
                    className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold text-white bg-[#1B4D3E] hover:bg-[#153D31] transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {activatingLicense ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                        <span>Memverifikasi Lisensi...</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                        <span>Aktifkan Lisensi</span>
                      </>
                    )}
                  </button>
                </form>

                <div className="mt-6 pt-5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                  <span>Belum punya kode lisensi? Hubungi Pengelola PANDAWA.</span>
                  <button
                    type="button"
                    onClick={() => {
                      setSuperAdminMode(true);
                      setErrorMsg('');
                      setInfoMsg('');
                    }}
                    className="inline-flex items-center gap-1.5 font-semibold text-slate-700 hover:text-[#0F172A] transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Portal Super Admin</span>
                  </button>
                </div>
              </div>
            ) : (
              /* ============================================================ */
              /* MODE 4: LOGIN KHUSUS DESA TERAKTIVASI (SPLIT-SCREEN LOGIN)   */
              /* ============================================================ */
              <div>
                <div className="mb-5">
                  <h2 className="text-2xl font-extrabold tracking-tight text-slate-900">Masuk</h2>
                  <p className="mt-1 text-sm text-slate-600">
                    {roleMode === 'admin'
                      ? `Masuk sebagai Administrator Desa ${activatedVillage.namaDesa} untuk Master Data & Pengaturan.`
                      : `Masuk sebagai Operator Desa ${activatedVillage.namaDesa} untuk kegiatan, PBJ & cetak A4.`}
                  </p>
                </div>

                {/* Pemilih Peran Login (Segmented Control bersih) */}
                <div
                  role="tablist"
                  aria-label="Pilih peran masuk"
                  className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl mb-6"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={roleMode === 'operator'}
                    onClick={() => {
                      setRoleMode('operator');
                      setErrorMsg('');
                      setSuggestedRole(null);
                    }}
                    className={`flex items-center justify-center gap-2 min-h-[40px] px-3 py-2 rounded-lg text-xs sm:text-sm font-bold transition-all whitespace-nowrap cursor-pointer ${
                      roleMode === 'operator'
                        ? 'bg-white text-[#1B4D3E] shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <UserCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Operator</span>
                  </button>

                  <button
                    type="button"
                    role="tab"
                    aria-selected={roleMode === 'admin'}
                    onClick={() => {
                      setRoleMode('admin');
                      setErrorMsg('');
                      setSuggestedRole(null);
                    }}
                    className={`flex items-center justify-center gap-2 min-h-[40px] px-3 py-2 rounded-lg text-xs sm:text-sm font-bold transition-all whitespace-nowrap cursor-pointer ${
                      roleMode === 'admin'
                        ? 'bg-white text-[#0F172A] shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Administrator</span>
                  </button>
                </div>

                {infoMsg && (
                  <div className="mb-5 p-3 bg-[#F0FDF4] border border-[#BBF7D0] text-[#166534] rounded-xl text-xs font-semibold flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0 text-[#15803D]" aria-hidden="true" />
                    <span>{infoMsg}</span>
                  </div>
                )}

                {errorMsg && (
                  <div
                    role="alert"
                    className="mb-5 p-3.5 bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] rounded-xl text-sm leading-relaxed flex items-start gap-2.5"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#B91C1C]" aria-hidden="true" />
                    <div className="space-y-2">
                      <div>
                        <p className="font-bold text-[#991B1B]">Gagal Masuk</p>
                        <p className="mt-0.5">{errorMsg}</p>
                      </div>
                      {suggestedRole && (
                        <button
                          type="button"
                          onClick={() => {
                            setRoleMode(suggestedRole);
                            setErrorMsg('');
                            setSuggestedRole(null);
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-[#FECACA] text-xs font-bold text-[#991B1B] hover:bg-[#FEE2E2] transition cursor-pointer"
                        >
                          <span>
                            Pindah ke Tab {suggestedRole === 'admin' ? 'Administrator' : 'Operator'}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>
                )}

                <form onSubmit={handleLoginSubmit} className="space-y-5">
                  <OutlinedField
                    id="login-email"
                    label="Email"
                    accent={isDarkSlateAccent ? 'slate' : 'emerald'}
                  >
                    <input
                      id="login-email"
                      name="email"
                      type="email"
                      autoComplete="email"
                      required
                      value={emailInput}
                      onChange={(e) => setEmailInput(e.target.value)}
                      placeholder={
                        roleMode === 'admin'
                          ? 'admin@desa.id'
                          : 'operator@desa.id'
                      }
                      className={isDarkSlateAccent ? inputBaseSlate : inputBaseEmerald}
                    />
                  </OutlinedField>

                  <OutlinedField
                    id="login-password"
                    label="Password"
                    accent={isDarkSlateAccent ? 'slate' : 'emerald'}
                  >
                    <div className="relative">
                      <input
                        id="login-password"
                        name="password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="current-password"
                        required
                        value={passwordInput}
                        onChange={(e) => setPasswordInput(e.target.value)}
                        placeholder="Masukkan kata sandi Anda"
                        className={`${isDarkSlateAccent ? inputBaseSlate : inputBaseEmerald} pr-11`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                        className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-slate-500 hover:text-slate-800 cursor-pointer"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </OutlinedField>

                  <div className="flex items-center justify-between text-xs text-slate-500 -mt-1 px-0.5">
                    <span>Email terdaftar di Master Data &gt; Pengguna</span>
                    <span className="font-medium text-slate-600">Lupa sandi? Hubungi Admin</span>
                  </div>

                  <button
                    type="submit"
                    disabled={isLoading}
                    className={`w-full min-h-[46px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-sm font-bold text-white transition-colors cursor-pointer disabled:opacity-60 ${
                      roleMode === 'admin'
                        ? 'bg-[#0F172A] hover:bg-[#1E293B]'
                        : 'bg-[#1B4D3E] hover:bg-[#153D31]'
                    }`}
                  >
                    {isLoading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                        <span>Memverifikasi Akses...</span>
                      </>
                    ) : (
                      <span>Masuk</span>
                    )}
                  </button>
                </form>

                <div className="mt-6 pt-5 border-t border-slate-100 flex items-center justify-between gap-2 text-xs">
                  <span className="text-slate-500">Pengelola multi-desa?</span>
                  <button
                    type="button"
                    onClick={() => {
                      setSuperAdminMode(true);
                      setErrorMsg('');
                      setInfoMsg('');
                      setSuggestedRole(null);
                    }}
                    className="inline-flex items-center gap-1.5 font-semibold text-slate-700 hover:text-[#0F172A] transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Masuk sebagai Super Admin</span>
                  </button>
                </div>
              </div>
            )}
          </section>
        </div>

        {/* Tombol Install PWA (otomatis tampil di browser yang mendukung & sembunyi saat sudah terpasang) */}
        <div className="mt-5 flex justify-center">
          <PWAInstallButton variant="login" />
        </div>
      </main>

      <DeveloperFooter className="bg-transparent border-t border-slate-200/80 py-4 mt-8" />
    </div>
  );
};

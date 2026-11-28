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
  Lock,
  KeyRound,
  CheckCircle2,
  Building2,
  ArrowLeft,
  RefreshCw,
} from 'lucide-react';
import { DeveloperFooter } from './Footer/DeveloperFooter';
import { PWAInstallButton } from './ui/PWAInstallButton';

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

  return (
    <div className="min-h-screen bg-[#F4F7F6] flex flex-col justify-between pt-8 sm:pt-10 pb-0 px-4 sm:px-6 lg:px-8">
      <main className="flex-1 flex flex-col justify-center">
        {/* Identitas Aplikasi / Desa Teraktivasi */}
        <div className="sm:mx-auto sm:w-full sm:max-w-md text-center">
          <div className="flex justify-center">
            <div className="w-20 h-20 rounded-2xl bg-white border border-slate-200 p-2 flex items-center justify-center shadow-xs overflow-hidden">
              <img
                src={displayLogo}
                alt={activatedVillage ? `Logo Desa ${activatedVillage.namaDesa}` : 'Logo PANDAWA'}
                width={72}
                height={72}
                className="w-16 h-16 object-contain rounded-xl"
              />
            </div>
          </div>
          <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-[#1B4D3E]">PANDAWA</h1>
          <p className="mt-1 text-sm text-slate-600 font-medium">
            {!superAdminMode && activatedVillage
              ? `Desa ${activatedVillage.namaDesa}${
                  activatedVillage.kecamatan ? ` · Kec. ${activatedVillage.kecamatan}` : ''
                }${activatedVillage.kabupaten ? `, Kab. ${activatedVillage.kabupaten}` : ''}`
              : 'Platform Administrasi dan Pengadaan Barang/Jasa Desa'}
          </p>
        </div>

        <div className="mt-6 sm:mx-auto sm:w-full sm:max-w-md">
          <div className="bg-white py-6 px-6 sm:px-7 shadow-sm border border-slate-200 rounded-2xl">
            {isAuthLoading ? (
              <div className="py-10 flex flex-col items-center justify-center gap-3 text-slate-600">
                <Loader2 className="w-7 h-7 text-[#1B4D3E] animate-spin" aria-hidden="true" />
                <p className="text-sm font-medium">Memeriksa layanan autentikasi...</p>
              </div>
            ) : !authStatus.initialized ? (
              /* ============================================================ */
              /* MODE 1: AKTIVASI AWAL KEAMANAN ADMINISTRATOR (FIRST-RUN)      */
              /* ============================================================ */
              <div>
                <div className="flex items-start gap-3 mb-5 pb-4 border-b border-slate-200">
                  <div className="w-10 h-10 rounded-xl bg-[#E6F0EC] text-[#1B4D3E] flex items-center justify-center shrink-0">
                    <KeyRound className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-slate-900">Aktivasi Keamanan Awal</h2>
                    <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                      Tetapkan kata sandi Administrator untuk mengunci akses sistem. Anda juga dapat langsung
                      menyiapkan kata sandi akses Operator.
                    </p>
                  </div>
                </div>

                {errorMsg && (
                  <div
                    role="alert"
                    className="mb-4 p-3.5 bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] rounded-xl text-sm flex items-start gap-2.5"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#B91C1C]" aria-hidden="true" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                <form onSubmit={handleBootstrapSubmit} className="space-y-4">
                  <div>
                    <label htmlFor="setup-admin-email" className="block text-sm font-semibold text-slate-800 mb-1">
                      Email Administrator Utama
                    </label>
                    <input
                      id="setup-admin-email"
                      type="email"
                      required
                      value={setupEmail}
                      onChange={(e) => setSetupEmail(e.target.value)}
                      placeholder="admin@desa.id"
                      className="w-full min-h-[44px] px-3.5 py-2 bg-white border border-slate-300 rounded-xl text-sm text-slate-900 focus:border-[#1B4D3E]"
                    />
                  </div>

                  <div>
                    <label htmlFor="setup-admin-name" className="block text-sm font-semibold text-slate-800 mb-1">
                      Nama Administrator
                    </label>
                    <input
                      id="setup-admin-name"
                      type="text"
                      required
                      value={setupName}
                      onChange={(e) => setSetupName(e.target.value)}
                      placeholder="Administrator PBJ Desa"
                      className="w-full min-h-[44px] px-3.5 py-2 bg-white border border-slate-300 rounded-xl text-sm text-slate-900 focus:border-[#1B4D3E]"
                    />
                  </div>

                  <div>
                    <label htmlFor="setup-admin-pass" className="block text-sm font-semibold text-slate-800 mb-1">
                      Kata Sandi Administrator <span className="text-[#B91C1C]">*</span>
                    </label>
                    <div className="relative">
                      <input
                        id="setup-admin-pass"
                        type={showSetupPassword ? 'text' : 'password'}
                        required
                        minLength={6}
                        autoComplete="new-password"
                        value={setupAdminPassword}
                        onChange={(e) => setSetupAdminPassword(e.target.value)}
                        placeholder="Minimal 6 karakter"
                        className="w-full min-h-[44px] pl-3.5 pr-11 py-2 bg-white border border-slate-300 rounded-xl text-sm text-slate-900 focus:border-[#1B4D3E]"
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
                  </div>

                  <div>
                    <label htmlFor="setup-admin-confirm" className="block text-sm font-semibold text-slate-800 mb-1">
                      Konfirmasi Kata Sandi Administrator <span className="text-[#B91C1C]">*</span>
                    </label>
                    <input
                      id="setup-admin-confirm"
                      type={showSetupPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      autoComplete="new-password"
                      value={setupAdminConfirm}
                      onChange={(e) => setSetupAdminConfirm(e.target.value)}
                      placeholder="Ulangi kata sandi Administrator"
                      className="w-full min-h-[44px] px-3.5 py-2 bg-white border border-slate-300 rounded-xl text-sm text-slate-900 focus:border-[#1B4D3E]"
                    />
                  </div>

                  <div className="pt-2 border-t border-slate-200">
                    <label htmlFor="setup-op-pass" className="block text-sm font-semibold text-slate-800 mb-1">
                      Kata Sandi Akses Operator <span className="text-xs font-normal text-slate-500">(Opsional)</span>
                    </label>
                    <input
                      id="setup-op-pass"
                      type={showSetupPassword ? 'text' : 'password'}
                      minLength={6}
                      autoComplete="new-password"
                      value={setupOperatorPassword}
                      onChange={(e) => setSetupOperatorPassword(e.target.value)}
                      placeholder="Minimal 6 karakter agar Operator bisa langsung masuk"
                      className="w-full min-h-[44px] px-3.5 py-2 bg-white border border-slate-300 rounded-xl text-sm text-slate-900 focus:border-[#1B4D3E]"
                    />
                  </div>

                  <button type="submit" disabled={isLoading} className="btn-primary w-full min-h-[44px]">
                    {isLoading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                        <span>Mengaktifkan Keamanan...</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                        <span>Aktifkan &amp; Masuk sebagai Administrator</span>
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
                <div className="flex items-start gap-3 mb-5 pb-4 border-b border-slate-200">
                  <div className="w-10 h-10 rounded-xl bg-[#0F172A] text-white flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-slate-900">Portal Super Admin</h2>
                    <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                      Masuk untuk mengelola direktori Multi-Desa, menerbitkan License Key, dan memantau ruang kerja desa.
                    </p>
                  </div>
                </div>

                {errorMsg && (
                  <div
                    role="alert"
                    className="mb-4 p-3.5 bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] rounded-xl text-sm flex items-start gap-2.5"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#B91C1C]" aria-hidden="true" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                <form onSubmit={handleLoginSubmit} className="space-y-4">
                  <div>
                    <label htmlFor="super-email" className="block text-sm font-semibold text-slate-800 mb-1.5">
                      Email Super Admin
                    </label>
                    <input
                      id="super-email"
                      name="email"
                      type="email"
                      autoComplete="email"
                      required
                      value={emailInput}
                      onChange={(e) => setEmailInput(e.target.value)}
                      placeholder="Masukkan email Super Admin terdaftar"
                      className="w-full min-h-[44px] px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-sm text-slate-900 placeholder:text-slate-500 focus:border-[#0F172A]"
                    />
                  </div>

                  <div>
                    <label htmlFor="super-password" className="block text-sm font-semibold text-slate-800 mb-1.5">
                      Kata Sandi Super Admin
                    </label>
                    <div className="relative">
                      <Lock
                        className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                        aria-hidden="true"
                      />
                      <input
                        id="super-password"
                        name="password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="current-password"
                        required
                        value={passwordInput}
                        onChange={(e) => setPasswordInput(e.target.value)}
                        placeholder="Masukkan kata sandi Super Admin"
                        className="w-full min-h-[44px] pl-10 pr-11 py-2.5 bg-white border border-slate-300 rounded-xl text-sm text-slate-900 placeholder:text-slate-500 focus:border-[#0F172A]"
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
                  </div>

                  <button
                    type="submit"
                    disabled={isLoading}
                    className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold text-white bg-[#0F172A] hover:bg-[#1E293B] transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {isLoading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                        <span>Memverifikasi Akses...</span>
                      </>
                    ) : (
                      <>
                        <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                        <span>Masuk sebagai Super Admin</span>
                      </>
                    )}
                  </button>
                </form>

                <div className="mt-5 pt-4 border-t border-slate-200 text-center">
                  <button
                    type="button"
                    onClick={() => {
                      setSuperAdminMode(false);
                      setErrorMsg('');
                      setSuggestedRole(null);
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#1B4D3E] transition cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Kembali ke Aktivasi / Login Desa</span>
                  </button>
                </div>
              </div>
            ) : !activatedVillage ? (
              /* ============================================================ */
              /* MODE 3: AKTIVASI LICENSE KEY DESA (PRIVAT, TANPA DROPDOWN)   */
              /* ============================================================ */
              <div>
                <div className="flex items-start gap-3 mb-5 pb-4 border-b border-slate-200">
                  <div className="w-10 h-10 rounded-xl bg-[#E6F0EC] text-[#1B4D3E] flex items-center justify-center shrink-0">
                    <KeyRound className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <div>
                    <h2 className="text-base font-bold text-slate-900">Aktivasi Lisensi Desa</h2>
                    <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                      Masukkan <strong>License Key</strong> resmi desa Anda yang diberikan oleh Super Admin PANDAWA.
                      Aktivasi cukup dilakukan sekali pada perangkat ini.
                    </p>
                  </div>
                </div>

                {urlDesaSlug && (
                  <div className="mb-4 px-3 py-2 rounded-xl bg-[#F4F7F6] border border-[#CBD5E1] text-xs text-slate-700 flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-[#1B4D3E] shrink-0" aria-hidden="true" />
                    <span>
                      Tautan khusus terdeteksi: <strong className="font-mono text-slate-900">{urlDesaSlug}</strong>
                    </span>
                  </div>
                )}

                {(errorMsg || activationNotice) && (
                  <div
                    role="alert"
                    className="mb-4 p-3.5 bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] rounded-xl text-sm flex items-start gap-2.5"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#B91C1C]" aria-hidden="true" />
                    <span>{errorMsg || activationNotice}</span>
                  </div>
                )}

                <form onSubmit={handleActivateLicense} className="space-y-4">
                  <div>
                    <label htmlFor="license-key-input" className="block text-sm font-semibold text-slate-800 mb-1.5">
                      License Key Desa
                    </label>
                    <div className="relative">
                      <KeyRound
                        className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                        aria-hidden="true"
                      />
                      <input
                        id="license-key-input"
                        type="text"
                        required
                        autoComplete="off"
                        spellCheck={false}
                        value={licenseInput}
                        onChange={(e) => setLicenseInput(e.target.value.toUpperCase())}
                        placeholder="PNDW-XXXX-XXXX-XXXX"
                        className="w-full min-h-[46px] pl-10 pr-4 py-2.5 bg-white border border-slate-300 rounded-xl text-sm font-mono font-bold tracking-wider uppercase text-slate-900 placeholder:text-slate-400 placeholder:font-normal placeholder:tracking-normal focus:border-[#1B4D3E]"
                      />
                    </div>
                    <p className="mt-1.5 text-xs text-slate-500">
                      Setiap desa memiliki kode lisensi unik dan basis data terpisah.
                    </p>
                  </div>

                  <button
                    type="submit"
                    disabled={activatingLicense}
                    className="btn-primary w-full min-h-[44px]"
                  >
                    {activatingLicense ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                        <span>Memverifikasi Lisensi...</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                        <span>Aktifkan Lisensi Desa</span>
                      </>
                    )}
                  </button>
                </form>

                <div className="mt-5 pt-4 border-t border-slate-200 text-center">
                  <button
                    type="button"
                    onClick={() => {
                      setSuperAdminMode(true);
                      setErrorMsg('');
                      setInfoMsg('');
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-[#0F172A] transition cursor-pointer"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Masuk sebagai Super Admin</span>
                  </button>
                </div>
              </div>
            ) : (
              /* ============================================================ */
              /* MODE 4: LOGIN KHUSUS DESA TERAKTIVASI (TANPA DROPDOWN LAIN)  */
              /* ============================================================ */
              <div>
                {/* Identitas Desa Terkunci */}
                <div className="mb-4 p-3 rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-[#1B4D3E] text-white flex items-center justify-center shrink-0">
                      <Building2 className="w-4 h-4" aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-[#14532D] truncate">
                        Desa {activatedVillage.namaDesa}
                      </p>
                      <p className="text-[11px] text-[#166534] truncate">
                        Lisensi Terverifikasi
                        {activatedVillage.kodeDesa ? ` · ${activatedVillage.kodeDesa}` : ''}
                      </p>
                    </div>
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
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-[#A7F3D0] text-[11px] font-bold text-[#15803D] hover:bg-[#D1FAE5] transition cursor-pointer shrink-0"
                  >
                    <RefreshCw className="w-3 h-3" aria-hidden="true" />
                    <span>Ganti</span>
                  </button>
                </div>

                {infoMsg && (
                  <div className="mb-4 p-3 bg-[#F0FDF4] border border-[#BBF7D0] text-[#166534] rounded-xl text-xs font-semibold flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0 text-[#15803D]" aria-hidden="true" />
                    <span>{infoMsg}</span>
                  </div>
                )}

                {/* Pemilih Peran Login */}
                <div
                  role="tablist"
                  aria-label="Pilih peran masuk"
                  className="grid grid-cols-2 gap-1.5 p-1 bg-slate-100 border border-slate-200 rounded-xl mb-5"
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
                    className={`flex items-center justify-center gap-2 min-h-[42px] px-3 py-2 rounded-lg text-sm font-bold transition-all cursor-pointer ${
                      roleMode === 'operator'
                        ? 'bg-[#1B4D3E] text-white shadow-xs'
                        : 'text-slate-700 hover:text-slate-900 hover:bg-white/60'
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
                    className={`flex items-center justify-center gap-2 min-h-[42px] px-3 py-2 rounded-lg text-sm font-bold transition-all cursor-pointer ${
                      roleMode === 'admin'
                        ? 'bg-[#0F172A] text-white shadow-xs'
                        : 'text-slate-700 hover:text-slate-900 hover:bg-white/60'
                    }`}
                  >
                    <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Administrator</span>
                  </button>
                </div>

                {/* Ringkasan Hak Akses Peran Terpilih */}
                <div
                  className={`mb-5 p-3 rounded-xl border text-xs leading-relaxed ${
                    roleMode === 'admin'
                      ? 'bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]'
                      : 'bg-[#F4F7F6] border-[#CBD5E1] text-slate-700'
                  }`}
                >
                  {roleMode === 'admin' ? (
                    <p>
                      <strong className="font-bold">Mode Administrator Desa:</strong> Akses penuh untuk mengelola
                      Master Data, akun pengguna, kata sandi akses, dan Pengaturan Basis Data desa.
                    </p>
                  ) : (
                    <p>
                      <strong className="font-bold">Mode Operator Desa:</strong> Akses operasional untuk mencatat
                      kegiatan, transaksi pengadaan PBJ, notulensi, penerimaan, dan cetak dokumen A4.
                    </p>
                  )}
                </div>

                {errorMsg && (
                  <div
                    role="alert"
                    className="mb-4 p-3.5 bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] rounded-xl text-sm leading-relaxed flex items-start gap-2.5"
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

                <form onSubmit={handleLoginSubmit} className="space-y-4">
                  <div>
                    <label
                      htmlFor="login-email"
                      className="block text-sm font-semibold text-slate-800 mb-1.5"
                    >
                      {roleMode === 'admin' ? 'Email Administrator' : 'Email Operator'}
                    </label>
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
                          ? 'Masukkan email Administrator terdaftar (Gmail)'
                          : 'Masukkan email Operator terdaftar (Gmail/Desa)'
                      }
                      className="w-full min-h-[44px] px-3.5 py-2.5 bg-white border border-slate-300 rounded-xl text-sm text-slate-900 placeholder:text-slate-500 focus:border-[#1B4D3E]"
                    />
                    <p className="mt-1 text-xs text-slate-500">
                      Gunakan alamat email yang terdaftar di Master Data &gt; Pengguna Sistem.
                    </p>
                  </div>

                  <div>
                    <label
                      htmlFor="login-password"
                      className="block text-sm font-semibold text-slate-800 mb-1.5"
                    >
                      Kata Sandi
                    </label>
                    <div className="relative">
                      <Lock
                        className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                        aria-hidden="true"
                      />
                      <input
                        id="login-password"
                        name="password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="current-password"
                        required
                        value={passwordInput}
                        onChange={(e) => setPasswordInput(e.target.value)}
                        placeholder="Masukkan kata sandi Anda"
                        className="w-full min-h-[44px] pl-10 pr-11 py-2.5 bg-white border border-slate-300 rounded-xl text-sm text-slate-900 placeholder:text-slate-500 focus:border-[#1B4D3E]"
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
                  </div>

                  <button
                    type="submit"
                    disabled={isLoading}
                    className={`w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold text-white transition-colors cursor-pointer disabled:opacity-60 ${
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
                    ) : roleMode === 'admin' ? (
                      <>
                        <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                        <span>Masuk sebagai Administrator</span>
                      </>
                    ) : (
                      <>
                        <UserCheck className="w-4 h-4" aria-hidden="true" />
                        <span>Masuk sebagai Operator</span>
                      </>
                    )}
                  </button>
                </form>

                <div className="mt-5 pt-4 border-t border-slate-200 text-center">
                  <button
                    type="button"
                    onClick={() => {
                      setSuperAdminMode(true);
                      setErrorMsg('');
                      setInfoMsg('');
                      setSuggestedRole(null);
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-[#0F172A] transition cursor-pointer"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Masuk sebagai Super Admin</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="mt-4 flex flex-col items-center gap-3 text-center">
            <PWAInstallButton variant="login" />
            <p className="text-xs text-slate-600 leading-relaxed">
              Belum memiliki License Key atau lupa kata sandi? Hubungi{' '}
              <strong className="text-slate-800">Super Admin / Pengelola PANDAWA</strong>.
            </p>
          </div>
        </div>
      </main>

      <DeveloperFooter className="bg-transparent border-t border-slate-200/80 py-4 mt-8" />
    </div>
  );
};

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { ProfilDesa } from '../types/pbj';
import { NavTab } from './Sidebar';
import { PANDAWA_LOGO_URL } from '../config/pengembang';
import { PWAInstallButton } from './ui/PWAInstallButton';
import {
  LogOut,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Home,
  ShoppingCart,
  Database,
  Menu,
  ShieldCheck,
  UserCheck,
  Building2,
  ChevronDown,
  Check,
  PlusCircle,
} from 'lucide-react';

interface NavbarProps {
  profilDesa: ProfilDesa;
  activeModuleTitle: string;
  hasSpreadsheetWebhook: boolean;
  lastSyncTime?: string;
  isBackgroundSyncing?: boolean;
  currentTab?: NavTab;
  isMobileSidebarOpen?: boolean;
  onSelectTab?: (tab: NavTab) => void;
  onOpenSettings: () => void;
  onToggleMobileSidebar: () => void;
}

function formatLastSyncShort(iso?: string): string {
  if (!iso) return '';
  try {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    return `${hh}.${mm} WIB`;
  } catch {
    return '';
  }
}

export const Navbar: React.FC<NavbarProps> = ({
  profilDesa,
  activeModuleTitle,
  hasSpreadsheetWebhook,
  lastSyncTime,
  isBackgroundSyncing = false,
  currentTab,
  isMobileSidebarOpen = false,
  onSelectTab,
  onOpenSettings,
  onToggleMobileSidebar,
}) => {
  const {
    currentUser,
    isAdmin,
    isSuperAdmin,
    tenants,
    activeTenant,
    switchTenant,
    logout,
  } = useAuth();
  const formattedSync = formatLastSyncShort(lastSyncTime);
  const [isVillageMenuOpen, setIsVillageMenuOpen] = useState(false);
  const [isSwitchingVillage, setIsSwitchingVillage] = useState(false);
  const villageMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isVillageMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (villageMenuRef.current && !villageMenuRef.current.contains(e.target as Node)) {
        setIsVillageMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [isVillageMenuOpen]);

  const activeVillageLabel = activeTenant?.namaDesa || profilDesa.nama_desa || 'Poncol';

  const handleQuickSwitch = async (tenantId: string) => {
    setIsVillageMenuOpen(false);
    if (tenantId === activeTenant?.id) return;
    setIsSwitchingVillage(true);
    await switchTenant(tenantId);
    setIsSwitchingVillage(false);
  };

  const quickNavItems: Array<{ id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'dashboard', label: 'Dasbor', icon: Home },
    { id: 'pengadaan', label: 'Pengadaan', icon: ShoppingCart },
    { id: 'master', label: 'Master Data', icon: Database },
  ];

  return (
    <header className="h-16 bg-white border-b border-slate-200 px-3 sm:px-5 flex items-center justify-between gap-3 sticky top-0 z-30 print:hidden">
      {/* Zona 1: Tombol Laci Mobile & Identitas Aplikasi */}
      <div className="flex items-center gap-2.5 min-w-0">
        <button
          type="button"
          onClick={onToggleMobileSidebar}
          className="lg:hidden min-w-[44px] min-h-[44px] inline-flex items-center justify-center text-slate-700 hover:text-slate-900 rounded-xl hover:bg-slate-100 transition-colors cursor-pointer"
          aria-label={isMobileSidebarOpen ? 'Tutup menu navigasi' : 'Buka menu navigasi'}
          aria-expanded={isMobileSidebarOpen}
          aria-controls="sidebar-nav"
        >
          <Menu className="w-5 h-5" aria-hidden="true" />
        </button>

        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-white border border-slate-200 p-0.5 flex items-center justify-center shrink-0 overflow-hidden">
            <img
              src={PANDAWA_LOGO_URL}
              alt="Logo PANDAWA"
              width={36}
              height={36}
              className="w-9 h-9 object-contain rounded-lg"
            />
          </div>
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-base sm:text-lg font-extrabold text-[#1B4D3E] tracking-tight whitespace-nowrap">
              PANDAWA
            </span>

            {isSuperAdmin ? (
              <div className="relative" ref={villageMenuRef}>
                <button
                  type="button"
                  disabled={isSwitchingVillage}
                  onClick={() => setIsVillageMenuOpen((v) => !v)}
                  title="Pindah ruang kerja desa atau kelola Multi-Desa"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold bg-[#E6F0EC] text-[#1B4D3E] hover:bg-[#D4E6DF] border border-[#CBE0D7] transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Building2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span className="max-w-[130px] truncate">Desa {activeVillageLabel}</span>
                  <ChevronDown className="w-3.5 h-3.5 shrink-0 opacity-75" aria-hidden="true" />
                </button>

                {isVillageMenuOpen && (
                  <div className="absolute left-0 mt-1.5 w-64 bg-white rounded-xl shadow-lg border border-slate-200 py-1.5 z-50">
                    <div className="px-3 py-1.5 border-b border-slate-100">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        Pindah Ruang Kerja Desa
                      </p>
                    </div>
                    <div className="max-h-56 overflow-y-auto py-1">
                      {tenants.map((t) => {
                        const isSelected = t.id === activeTenant?.id;
                        return (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => void handleQuickSwitch(t.id)}
                            className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                              isSelected
                                ? 'bg-[#E6F0EC] text-[#1B4D3E] font-bold'
                                : 'text-slate-700 hover:bg-slate-50 font-medium'
                            }`}
                          >
                            <div className="min-w-0">
                              <p className="truncate">Desa {t.namaDesa}</p>
                              {(t.kecamatan || t.kabupaten) && (
                                <p className="text-[11px] text-slate-500 truncate font-normal">
                                  {t.kecamatan ? `Kec. ${t.kecamatan}` : ''}
                                  {t.kecamatan && t.kabupaten ? ', ' : ''}
                                  {t.kabupaten ? `Kab. ${t.kabupaten}` : ''}
                                </p>
                              )}
                            </div>
                            {isSelected && <Check className="w-3.5 h-3.5 shrink-0 text-[#1B4D3E]" />}
                          </button>
                        );
                      })}
                    </div>
                    <div className="border-t border-slate-100 pt-1 px-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setIsVillageMenuOpen(false);
                          onSelectTab?.('kelola_desa');
                        }}
                        className="w-full px-2.5 py-2 rounded-lg text-left text-xs font-bold text-[#1B4D3E] hover:bg-[#F4F7F6] flex items-center gap-2 cursor-pointer"
                      >
                        <PlusCircle className="w-3.5 h-3.5 shrink-0" />
                        <span>Kelola &amp; Tambah Desa Baru</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <span className="hidden md:inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-semibold bg-[#E6F0EC] text-[#1B4D3E] whitespace-nowrap">
                Desa {activeVillageLabel}
              </span>
            )}

            <span className="hidden xl:inline text-slate-400" aria-hidden="true">
              /
            </span>
            <span className="hidden xl:inline text-sm font-medium text-slate-600 truncate max-w-[210px]">
              {activeModuleTitle}
            </span>
          </div>
        </div>
      </div>

      {/* Zona 2: Pintasan Berlabel & 1 Indikator Tunggal Status Spreadsheet */}
      <div className="hidden md:flex items-center gap-2.5">
        <nav aria-label="Pintasan cepat" className="hidden xl:flex items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200">
          {quickNavItems.map((item) => {
            const Icon = item.icon;
            const isActive = currentTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab?.(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-[#1B4D3E] text-white shadow-2xs'
                    : 'text-slate-700 hover:text-[#1B4D3E] hover:bg-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Indikator Tunggal Koneksi Basis Data Cloud (klik ke Pengaturan hanya untuk Admin) */}
        {isAdmin ? (
          <button
            type="button"
            onClick={onOpenSettings}
            aria-label={
              hasSpreadsheetWebhook
                ? `Terhubung ke Basis Data Cloud${formattedSync ? `, dimuat pukul ${formattedSync}` : ''}. Buka Pengaturan.`
                : 'Basis Data Cloud belum terhubung. Buka Pengaturan.'
            }
            title={
              hasSpreadsheetWebhook
                ? `Terhubung ke Basis Data Cloud${formattedSync ? ` · Terakhir dimuat ${formattedSync}` : ''}`
                : 'Klik untuk menghubungkan Basis Data Cloud di Pengaturan'
            }
            className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
              hasSpreadsheetWebhook
                ? 'bg-[#ECFDF5] text-[#15803D] border-[#A7F3D0] hover:bg-[#D1FAE5]'
                : 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A] hover:bg-[#FEF3C7]'
            }`}
          >
            {isBackgroundSyncing ? (
              <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden="true" />
            ) : hasSpreadsheetWebhook ? (
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            ) : (
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            )}
            <span>
              {hasSpreadsheetWebhook ? 'Basis Data Terhubung' : 'Belum Terhubung'}
            </span>
            {hasSpreadsheetWebhook && formattedSync && (
              <span className="text-[#15803D]/85 font-medium num-tabular border-l border-[#A7F3D0] pl-2">
                {formattedSync}
              </span>
            )}
          </button>
        ) : (
          <div
            title={
              hasSpreadsheetWebhook
                ? `Terhubung ke Basis Data Cloud${formattedSync ? ` · Terakhir dimuat ${formattedSync}` : ''}`
                : 'Basis Data Cloud belum terhubung (hubungi Administrator)'
            }
            className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-semibold border whitespace-nowrap ${
              hasSpreadsheetWebhook
                ? 'bg-[#ECFDF5] text-[#15803D] border-[#A7F3D0]'
                : 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]'
            }`}
          >
            {isBackgroundSyncing ? (
              <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" aria-hidden="true" />
            ) : hasSpreadsheetWebhook ? (
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            ) : (
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            )}
            <span>
              {hasSpreadsheetWebhook ? 'Basis Data Terhubung' : 'Belum Terhubung'}
            </span>
            {hasSpreadsheetWebhook && formattedSync && (
              <span className="text-[#15803D]/85 font-medium num-tabular border-l border-[#A7F3D0] pl-2">
                {formattedSync}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Zona 3: Install PWA, Informasi Pengguna & Keluar */}
      <div className="flex items-center gap-2 shrink-0">
        <PWAInstallButton variant="navbar" />

        <div
          className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200"
          title={`Akun aktif: ${currentUser?.email || '-'} (${isAdmin ? 'Administrator' : 'Operator'})`}
        >
          <span className="text-sm font-semibold text-slate-800 max-w-[140px] truncate">
            {currentUser?.nama || 'Pengguna'}
          </span>
          <span
            className={`inline-flex items-center gap-1 text-xs font-bold uppercase tracking-wide px-2 py-0.5 rounded-md ${
              isAdmin
                ? 'bg-[#0F172A] text-white'
                : 'bg-[#E6F0EC] text-[#1B4D3E]'
            }`}
          >
            {isAdmin ? (
              <ShieldCheck className="w-3 h-3 shrink-0" aria-hidden="true" />
            ) : (
              <UserCheck className="w-3 h-3 shrink-0" aria-hidden="true" />
            )}
            <span>{isSuperAdmin ? 'Super Admin' : isAdmin ? 'Admin' : 'Operator'}</span>
          </span>
        </div>

        <button
          type="button"
          onClick={() => {
            void logout();
          }}
          aria-label="Keluar dari aplikasi"
          title="Keluar dari aplikasi"
          className="inline-flex items-center justify-center gap-1.5 min-h-[44px] sm:min-h-[38px] px-2.5 sm:px-3 text-slate-700 hover:text-[#B91C1C] hover:bg-[#FEF2F2] border border-transparent hover:border-[#FECACA] rounded-xl text-sm font-semibold transition-colors cursor-pointer"
        >
          <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span className="hidden sm:inline">Keluar</span>
        </button>
      </div>
    </header>
  );
};

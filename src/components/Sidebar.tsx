/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { PANDAWA_LOGO_URL } from '../config/pengembang';
import {
  LayoutDashboard,
  Database,
  FolderKanban,
  ShoppingCart,
  FileText,
  Printer,
  Settings,
  X,
  FileCheck2,
  Info,
  ShieldCheck,
  UserCheck,
  Building2,
} from 'lucide-react';

export type NavTab =
  | 'dashboard'
  | 'master'
  | 'kegiatan'
  | 'pengadaan'
  | 'notulen'
  | 'penerimaan'
  | 'cetak'
  | 'pengaturan'
  | 'kelola_desa'
  | 'tentang';

interface SidebarProps {
  currentTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  isOpenMobile: boolean;
  onCloseMobile: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentTab,
  onSelectTab,
  isOpenMobile,
  onCloseMobile,
}) => {
  const { isAdmin, isSuperAdmin } = useAuth();

  // Tutup laci navigasi mobile saat tombol Escape ditekan
  useEffect(() => {
    if (!isOpenMobile) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCloseMobile();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpenMobile, onCloseMobile]);

  const navItems = [
    {
      id: 'dashboard' as NavTab,
      label: 'Dasbor',
      icon: LayoutDashboard,
      description: 'Ringkasan & prioritas',
    },
    {
      id: 'kegiatan' as NavTab,
      label: 'Kegiatan & Pagu',
      icon: FolderKanban,
      description: 'Kegiatan & rincian belanja',
    },
    {
      id: 'pengadaan' as NavTab,
      label: 'Pengadaan Barang/Jasa',
      icon: ShoppingCart,
      description: 'Transaksi & rincian item',
    },
    {
      id: 'notulen' as NavTab,
      label: 'Notulensi & Hadir',
      icon: FileCheck2,
      description: 'SPJ kegiatan desa (4-in-1)',
    },
    {
      id: 'penerimaan' as NavTab,
      label: 'Daftar Penerimaan',
      icon: FileText,
      description: 'Honorarium & PPh 21 (5%)',
    },
    {
      id: 'cetak' as NavTab,
      label: 'Dokumen Cetak A4',
      icon: Printer,
      description: 'Surat penawaran & berkas',
    },
    {
      id: 'master' as NavTab,
      label: 'Master Data',
      icon: Database,
      description: isAdmin ? 'Kelola data master & akun' : 'Lihat referensi data master',
    },
    ...(isAdmin
      ? [
          {
            id: 'pengaturan' as NavTab,
            label: 'Pengaturan',
            icon: Settings,
            description: 'Format nomor, sandi & basis data',
          },
        ]
      : []),
    ...(isSuperAdmin
      ? [
          {
            id: 'kelola_desa' as NavTab,
            label: 'Kelola Multi-Desa',
            icon: Building2,
            description: 'Direktori & tambah desa baru',
          },
        ]
      : []),
    {
      id: 'tentang' as NavTab,
      label: 'Tentang',
      icon: Info,
      description: 'Informasi aplikasi & pengembang',
    },
  ];

  const handleNavClick = (tab: NavTab) => {
    onSelectTab(tab);
    onCloseMobile();
  };

  return (
    <>
      {/* Lapisan latar belakang laci mobile */}
      {isOpenMobile && (
        <div
          className="fixed inset-0 bg-slate-900/50 backdrop-blur-[1px] z-40 lg:hidden print:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      {/* Kontainer Sidebar / Laci Mobile */}
      <aside
        id="sidebar-nav"
        aria-label="Menu navigasi utama"
        className={`sidebar fixed inset-y-0 left-0 z-50 w-72 lg:w-64 bg-white border-r border-slate-200 transform transition-transform duration-200 ease-in-out lg:translate-x-0 lg:static lg:z-auto flex flex-col print:hidden ${
          isOpenMobile ? 'translate-x-0 shadow-xl lg:shadow-none' : '-translate-x-full'
        }`}
      >
        {/* Header laci mobile */}
        <div className="lg:hidden flex items-center justify-between px-4 py-3 border-b border-slate-200">
          <div className="flex items-center gap-2.5">
            <img
              src={PANDAWA_LOGO_URL}
              alt="Logo PANDAWA"
              width={28}
              height={28}
              className="w-7 h-7 object-contain rounded-md"
            />
            <span className="font-bold text-slate-900 text-sm">Menu Navigasi</span>
          </div>
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Tutup menu navigasi"
            className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center text-slate-600 hover:text-slate-900 rounded-xl hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Daftar Menu */}
        <nav className="p-3 space-y-1 overflow-y-auto flex-1">
          <p className="px-3 py-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
            Menu Utama
          </p>

          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = currentTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`w-full min-h-[46px] flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-medium transition-colors text-left cursor-pointer ${
                  isActive
                    ? 'bg-[#1B4D3E] text-white shadow-xs font-semibold'
                    : 'text-slate-800 hover:bg-[#F4F7F6] hover:text-[#1B4D3E]'
                }`}
              >
                <div
                  className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                    isActive ? 'bg-white/20 text-white' : 'bg-[#E6F0EC] text-[#1B4D3E]'
                  }`}
                  aria-hidden="true"
                >
                  <Icon className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <span className="block truncate leading-tight">{item.label}</span>
                  <span
                    className={`block text-xs font-normal truncate mt-0.5 ${
                      isActive ? 'text-white/85' : 'text-slate-600'
                    }`}
                  >
                    {item.description}
                  </span>
                </div>
              </button>
            );
          })}
        </nav>

        {/* Footer Identitas & Peran Sesi Aktif */}
        <div className="p-4 border-t border-slate-200 bg-slate-50/80 space-y-2.5">
          <div
            className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-xs font-semibold ${
              isAdmin
                ? 'bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]'
                : 'bg-[#E6F0EC] border-[#A7F3D0] text-[#1B4D3E]'
            }`}
          >
            {isAdmin ? (
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            ) : (
              <UserCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            )}
            <span className="truncate">
              {isSuperAdmin
                ? 'Super Admin · Multi-Desa'
                : isAdmin
                ? 'Administrator Desa'
                : 'Akses Operator Desa'}
            </span>
          </div>
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-white border border-slate-200 p-0.5 flex items-center justify-center shrink-0 overflow-hidden">
              <img
                src={PANDAWA_LOGO_URL}
                alt="Logo PANDAWA"
                width={28}
                height={28}
                className="w-7 h-7 object-contain rounded-md"
              />
            </div>
            <div className="min-w-0">
              <p className="font-extrabold text-[#1B4D3E] text-xs leading-tight">PANDAWA</p>
              <p className="text-xs text-slate-600 leading-snug truncate">
                Administrasi PBJ Desa
              </p>
            </div>
          </div>
        </div>
      </aside>
    </>
  );
};

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback, useRef, Suspense, lazy } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { LoginScreen } from './components/LoginScreen';
import { Navbar } from './components/Navbar';
import { Sidebar, NavTab } from './components/Sidebar';
import { Dashboard } from './components/Dashboard';
import { DeveloperFooter } from './components/Footer/DeveloperFooter';
import { DashboardSkeleton, PageSkeleton } from './components/ui/Skeleton';
import { OfflineIndicator } from './components/ui/OfflineIndicator';
import type { DocType } from './components/Cetak/PrintModal';
import {
  ProfilDesa,
  Kegiatan,
  KegiatanBelanja,
  Pengadaan,
  PengadaanItem,
  Penyedia,
  Pka,
  Notulen,
  DaftarHadir,
  Penerimaan,
  PenerimaanPeserta,
} from './types/pbj';
import { spreadsheetService, DEFAULT_PROFIL_DESA } from './services/spreadsheet';

// Pemuatan malas (lazy loading) untuk halaman sekunder & modal cetak agar muat awal cepat
const MasterDataView = lazy(() =>
  import('./components/MasterData/MasterDataView').then((m) => ({ default: m.MasterDataView }))
);
const KegiatanView = lazy(() =>
  import('./components/Kegiatan/KegiatanView').then((m) => ({ default: m.KegiatanView }))
);
const PengadaanView = lazy(() =>
  import('./components/Pengadaan/PengadaanView').then((m) => ({ default: m.PengadaanView }))
);
const NotulenView = lazy(() =>
  import('./components/Notulen/NotulenView').then((m) => ({ default: m.NotulenView }))
);
const PenerimaanView = lazy(() =>
  import('./components/Penerimaan/PenerimaanView').then((m) => ({ default: m.PenerimaanView }))
);
const CetakCenterView = lazy(() =>
  import('./components/Cetak/CetakCenterView').then((m) => ({ default: m.CetakCenterView }))
);
const PengaturanView = lazy(() =>
  import('./components/Pengaturan/PengaturanView').then((m) => ({ default: m.PengaturanView }))
);
const TentangView = lazy(() =>
  import('./components/Tentang/TentangView').then((m) => ({ default: m.TentangView }))
);
const KelolaDesaView = lazy(() =>
  import('./components/Desa/KelolaDesaView').then((m) => ({ default: m.KelolaDesaView }))
);
const PrintModal = lazy(() =>
  import('./components/Cetak/PrintModal').then((m) => ({ default: m.PrintModal }))
);

const AppContent: React.FC = () => {
  const { isAuthenticated, isAdmin, isSuperAdmin, enteredViaSuperAdminPortal, activeTenant } = useAuth();
  const [currentTab, setCurrentTab] = useState<NavTab>('dashboard');
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const wasAuthenticatedRef = useRef<boolean>(false);

  // Saat masuk lewat Portal Super Admin, langsung arahkan ke pusat Kelola Multi-Desa & Lisensi
  useEffect(() => {
    if (isAuthenticated && !wasAuthenticatedRef.current) {
      if (isSuperAdmin && enteredViaSuperAdminPortal) {
        setCurrentTab('kelola_desa');
      } else {
        setCurrentTab('dashboard');
      }
    } else if (!isAuthenticated && wasAuthenticatedRef.current) {
      setCurrentTab('dashboard');
    }
    wasAuthenticatedRef.current = isAuthenticated;
  }, [isAuthenticated, isSuperAdmin, enteredViaSuperAdminPortal]);

  // Pastikan Operator tidak berada di tab Pengaturan & non-SuperAdmin tidak berada di tab Kelola Multi-Desa
  useEffect(() => {
    if (!isAuthenticated) return;
    if (!isAdmin && currentTab === 'pengaturan') {
      setCurrentTab('dashboard');
    } else if (!isSuperAdmin && currentTab === 'kelola_desa') {
      setCurrentTab('dashboard');
    }
  }, [isAuthenticated, isAdmin, isSuperAdmin, currentTab]);

  // Status pemuatan awal (stale-while-revalidate: tampilkan cache dulu, segarkan di latar belakang)
  const [isInitialLoading, setIsInitialLoading] = useState<boolean>(
    () => !spreadsheetService.hasCachedData()
  );
  const [isBackgroundSyncing, setIsBackgroundSyncing] = useState<boolean>(false);
  const [lastSyncTime, setLastSyncTime] = useState<string | undefined>(
    () => spreadsheetService.getConfig().lastSync
  );

  // App Data Cache
  const [profilDesa, setProfilDesa] = useState<ProfilDesa>(DEFAULT_PROFIL_DESA);

  const [kegiatanList, setKegiatanList] = useState<Kegiatan[]>([]);
  const [_belanjaList, setBelanjaList] = useState<KegiatanBelanja[]>([]);
  const [pengadaanList, setPengadaanList] = useState<Pengadaan[]>([]);
  const [pengadaanItemList, setPengadaanItemList] = useState<PengadaanItem[]>([]);
  const [penyediaList, setPenyediaList] = useState<Penyedia[]>([]);
  const [pkaList, setPkaList] = useState<Pka[]>([]);
  const [notulenList, setNotulenList] = useState<Notulen[]>([]);
  const [daftarHadirList, setDaftarHadirList] = useState<DaftarHadir[]>([]);
  const [penerimaanList, setPenerimaanList] = useState<Penerimaan[]>([]);
  const [penerimaanPesertaList, setPenerimaanPesertaList] = useState<PenerimaanPeserta[]>([]);

  // Print Modal State
  const [activePrintModal, setActivePrintModal] = useState<{
    isOpen: boolean;
    docType: DocType;
    pengadaan?: Pengadaan;
    items?: PengadaanItem[];
    kegiatan?: Kegiatan;
    penyedia?: Penyedia;
    pka?: Pka;
    penerimaan?: Penerimaan;
    penerimaanPeserta?: PenerimaanPeserta[];
  }>({
    isOpen: false,
    docType: 'surat_penawaran',
  });

  const reloadAllData = useCallback(async () => {
    try {
      const [
        prof,
        keg,
        bel,
        peng,
        items,
        peny,
        pka,
        not,
        had,
        penr,
        pes,
      ] = await Promise.all([
        spreadsheetService.getProfilDesa(),
        spreadsheetService.read<Kegiatan>('KEGIATAN'),
        spreadsheetService.read<KegiatanBelanja>('KEGIATAN_BELANJA'),
        spreadsheetService.read<Pengadaan>('PENGADAAN'),
        spreadsheetService.read<PengadaanItem>('PENGADAAN_ITEM'),
        spreadsheetService.read<Penyedia>('PENYEDIA'),
        spreadsheetService.read<Pka>('PKA'),
        spreadsheetService.read<Notulen>('NOTULEN'),
        spreadsheetService.read<DaftarHadir>('DAFTAR_HADIR'),
        spreadsheetService.read<Penerimaan>('PENERIMAAN'),
        spreadsheetService.read<PenerimaanPeserta>('PENERIMAAN_PESERTA'),
      ]);

      if (prof) setProfilDesa(prof);
      setKegiatanList(keg);
      setBelanjaList(bel);
      setPengadaanList(peng);
      setPengadaanItemList(items);
      setPenyediaList(peny);
      setPkaList(pka);
      setNotulenList(not);
      setDaftarHadirList(had);
      setPenerimaanList(penr);
      setPenerimaanPesertaList(pes);
      setLastSyncTime(spreadsheetService.getConfig().lastSync);
    } catch (err) {
      console.warn('Error reloading data:', err);
    }
  }, []);

  useEffect(() => {
    if (!isAuthenticated) {
      setProfilDesa(DEFAULT_PROFIL_DESA);
      setKegiatanList([]);
      setBelanjaList([]);
      setPengadaanList([]);
      setPengadaanItemList([]);
      setPenyediaList([]);
      setPkaList([]);
      setNotulenList([]);
      setDaftarHadirList([]);
      setPenerimaanList([]);
      setPenerimaanPesertaList([]);
      setLastSyncTime(undefined);
      return;
    }

    let cancelled = false;
    const hasCache = spreadsheetService.hasCachedData();
    if (!hasCache) {
      // Kosongkan tampilan desa sebelumnya agar tidak ada data desa lain yang sempat tampil
      setProfilDesa({
        ...DEFAULT_PROFIL_DESA,
        nama_desa: activeTenant?.namaDesa || '',
        kecamatan: activeTenant?.kecamatan || '',
        kabupaten: activeTenant?.kabupaten || '',
        kode_desa: activeTenant?.kodeDesa || '',
        logo_url: activeTenant?.logoUrl || '',
      });
      setKegiatanList([]);
      setBelanjaList([]);
      setPengadaanList([]);
      setPengadaanItemList([]);
      setPenyediaList([]);
      setPkaList([]);
      setNotulenList([]);
      setDaftarHadirList([]);
      setPenerimaanList([]);
      setPenerimaanPesertaList([]);
      setIsInitialLoading(true);
    }

    // 1. Stale-while-revalidate: segera tampilkan data dari cache memori/lokal desa aktif
    reloadAllData().then(() => {
      if (!cancelled && hasCache) {
        setIsInitialLoading(false);
      }
    });

    // 2. Perbarui data terbaru dari Basis Data Cloud desa aktif di latar belakang
    if (spreadsheetService.getConfig().webhookUrl) {
      setIsBackgroundSyncing(true);
      spreadsheetService
        .syncFromRemote()
        .then(async () => {
          if (!cancelled) {
            await reloadAllData();
          }
        })
        .catch((err) => {
          console.warn('Sync latar belakang dari remote:', err);
        })
        .finally(() => {
          if (!cancelled) {
            setIsBackgroundSyncing(false);
            setIsInitialLoading(false);
          }
        });
    } else {
      setIsInitialLoading(false);
    }

    return () => {
      cancelled = true;
    };
  }, [
    isAuthenticated,
    activeTenant?.id,
    activeTenant?.webhookUrl,
    activeTenant?.namaDesa,
    activeTenant?.kecamatan,
    activeTenant?.kabupaten,
    activeTenant?.kodeDesa,
    activeTenant?.logoUrl,
    reloadAllData,
  ]);

  useEffect(() => {
    if (currentTab === 'kelola_desa' && isSuperAdmin) {
      document.title = 'PANDAWA | Portal Super Admin';
      return;
    }
    const desa = profilDesa?.nama_desa ? `Desa ${profilDesa.nama_desa}` : 'Pemerintah Desa';
    document.title = `PANDAWA | ${desa}`;
  }, [profilDesa?.nama_desa, currentTab, isSuperAdmin]);

  const handlePrintPengadaan = useCallback(
    (p: Pengadaan) => {
      const items = pengadaanItemList.filter((i) => i.pengadaan_id === p.id);
      const keg = kegiatanList.find((k) => k.id === p.kegiatan_id);
      const peny = penyediaList.find((py) => py.id === p.penyedia_id);
      const pka = keg ? pkaList.find((pk) => pk.nama === keg.pka) : pkaList[0];

      setActivePrintModal({
        isOpen: true,
        docType: 'surat_penawaran',
        pengadaan: p,
        items,
        kegiatan: keg,
        penyedia: peny,
        pka,
      });
    },
    [pengadaanItemList, kegiatanList, penyediaList, pkaList]
  );

  const handlePrintPenerimaan = useCallback(
    (pen: Penerimaan, pes: PenerimaanPeserta[]) => {
      const keg = kegiatanList.find((k) => k.nama_kegiatan === pen.kegiatan);
      const pka = keg ? pkaList.find((pk) => pk.nama === keg.pka) : pkaList[0];

      setActivePrintModal({
        isOpen: true,
        docType: 'daftar_penerimaan',
        kegiatan: keg,
        pka,
        penerimaan: pen,
        penerimaanPeserta: pes,
      });
    },
    [kegiatanList, pkaList]
  );

  if (!isAuthenticated) {
    return <LoginScreen />;
  }

  const config = spreadsheetService.getConfig();
  const hasSpreadsheetWebhook = !!config.webhookUrl;

  const getModuleTitle = () => {
    switch (currentTab) {
      case 'dashboard':
        return 'Dasbor Pengadaan';
      case 'kegiatan':
        return 'Kegiatan & Rincian Belanja';
      case 'pengadaan':
        return 'Transaksi Pengadaan PBJ';
      case 'notulen':
        return 'Notulensi & Daftar Hadir';
      case 'penerimaan':
        return 'Daftar Penerimaan & PPh 21';
      case 'cetak':
        return 'Pusat Cetak Dokumen A4';
      case 'master':
        return 'Kelola Master Data';
      case 'pengaturan':
        return 'Pengaturan Basis Data';
      case 'kelola_desa':
        return 'Kelola Multi-Desa';
      case 'tentang':
        return 'Tentang PANDAWA';
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F7F6] text-slate-900 flex flex-col font-sans">
      <a href="#main-content" className="skip-link">
        Langsung ke konten utama
      </a>

      {/* Top Navbar */}
      <Navbar
        profilDesa={profilDesa}
        activeModuleTitle={getModuleTitle()}
        hasSpreadsheetWebhook={hasSpreadsheetWebhook}
        lastSyncTime={lastSyncTime}
        isBackgroundSyncing={isBackgroundSyncing}
        currentTab={currentTab}
        isMobileSidebarOpen={isMobileSidebarOpen}
        onSelectTab={(tab) => {
          if (tab === 'pengaturan' && !isAdmin) return;
          if (tab === 'kelola_desa' && !isSuperAdmin) return;
          setCurrentTab(tab);
        }}
        onOpenSettings={() => {
          if (isAdmin) setCurrentTab('pengaturan');
        }}
        onToggleMobileSidebar={() => setIsMobileSidebarOpen((prev) => !prev)}
      />

      {/* Main Body with Sidebar */}
      <div className="flex-1 flex overflow-hidden">
        <Sidebar
          currentTab={currentTab}
          onSelectTab={setCurrentTab}
          isOpenMobile={isMobileSidebarOpen}
          onCloseMobile={() => setIsMobileSidebarOpen(false)}
        />

        {/* Content Viewport with Reusable Sticky/Bottom Developer Footer */}
        <div className="flex-1 flex flex-col overflow-y-auto min-h-0">
          <main
            id="main-content"
            data-syncing={isBackgroundSyncing ? 'true' : 'false'}
            data-last-sync={lastSyncTime || ''}
            className={
              currentTab === 'dashboard'
                ? 'flex-1 p-3 sm:px-5 sm:py-4 lg:px-6 lg:py-4 max-w-7xl mx-auto w-full'
                : 'flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto w-full'
            }
          >
            {currentTab === 'dashboard' &&
              (isInitialLoading ? (
                <DashboardSkeleton />
              ) : (
                <Dashboard
                  kegiatanList={kegiatanList}
                  pengadaanList={pengadaanList}
                  notulenList={notulenList}
                  penerimaanList={penerimaanList}
                  profilDesa={profilDesa}
                  onNavigate={setCurrentTab}
                  onOpenCreateKegiatan={() => setCurrentTab('kegiatan')}
                  onOpenCreatePengadaan={() => setCurrentTab('pengadaan')}
                  onPrintPengadaan={handlePrintPengadaan}
                />
              ))}

            <Suspense fallback={<PageSkeleton />}>
              {currentTab === 'kegiatan' && (
                <KegiatanView onRefreshData={reloadAllData} />
              )}

              {currentTab === 'pengadaan' && (
                <PengadaanView
                  profilDesa={profilDesa}
                  onPrintPengadaan={handlePrintPengadaan}
                  onRefreshData={reloadAllData}
                />
              )}

              {currentTab === 'cetak' && (
                <CetakCenterView
                  profilDesa={profilDesa}
                  pengadaanList={pengadaanList}
                  pengadaanItemList={pengadaanItemList}
                  kegiatanList={kegiatanList}
                  penyediaList={penyediaList}
                  pkaList={pkaList}
                  notulenList={notulenList}
                  daftarHadirList={daftarHadirList}
                  penerimaanList={penerimaanList}
                  penerimaanPesertaList={penerimaanPesertaList}
                />
              )}

              {currentTab === 'notulen' && (
                <NotulenView
                  profilDesa={profilDesa}
                  kegiatanList={kegiatanList}
                  onRefreshData={reloadAllData}
                />
              )}

              {currentTab === 'penerimaan' && (
                <PenerimaanView
                  profilDesa={profilDesa}
                  kegiatanList={kegiatanList}
                  onPrintPenerimaan={handlePrintPenerimaan}
                  onRefreshData={reloadAllData}
                />
              )}

              {currentTab === 'master' && (
                <MasterDataView onProfilUpdated={reloadAllData} />
              )}

              {currentTab === 'pengaturan' && isAdmin && (
                <PengaturanView onConfigUpdated={reloadAllData} />
              )}

              {currentTab === 'kelola_desa' && isSuperAdmin && (
                <KelolaDesaView
                  onTenantSwitched={() => {
                    setCurrentTab('dashboard');
                  }}
                />
              )}

              {currentTab === 'tentang' && (
                <TentangView profilDesa={profilDesa} />
              )}
            </Suspense>
          </main>
          <DeveloperFooter onNavigateTentang={() => setCurrentTab('tentang')} />
        </div>
      </div>

      {/* Global Print Modal (Lazy-loaded saat dibutuhkan) */}
      {activePrintModal.isOpen && (
        <Suspense fallback={null}>
          <PrintModal
            docType={activePrintModal.docType}
            profilDesa={profilDesa}
            pengadaan={activePrintModal.pengadaan}
            items={activePrintModal.items}
            kegiatan={activePrintModal.kegiatan}
            penyedia={activePrintModal.penyedia}
            pka={activePrintModal.pka}
            notulen={notulenList[0]}
            daftarHadirList={daftarHadirList}
            penerimaan={activePrintModal.penerimaan}
            penerimaanPesertaList={activePrintModal.penerimaanPeserta}
            onClose={() => setActivePrintModal((prev) => ({ ...prev, isOpen: false }))}
          />
        </Suspense>
      )}
    </div>
  );
};

export default function App() {
  return (
    <AuthProvider>
      <AppContent />
      <OfflineIndicator />
    </AuthProvider>
  );
}

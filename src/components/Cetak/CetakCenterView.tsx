/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo, Suspense, lazy } from 'react';
import {
  ProfilDesa,
  Pengadaan,
  PengadaanItem,
  Kegiatan,
  Penyedia,
  Pka,
  Notulen,
  DaftarHadir,
  Penerimaan,
  PenerimaanPeserta,
  Transaksi,
  TransaksiItem,
  Pejabat,
  Libur,
} from '../../types/pbj';
import { spreadsheetService } from '../../services/spreadsheet';
import { formatRupiah, tgl } from '../../utils/formatters';
import {
  PenerimaanPrintModal,
  inferKategoriPenerimaan,
  getKategoriPenerimaanLabel,
  getKategoriPenerimaanTone,
} from './PenerimaanPrintModal';
import {
  Printer,
  Search,
  ShoppingBag,
  FileCheck2,
  ClipboardList,
  Wallet,
  X,
} from 'lucide-react';
import { useDebounce } from '../../hooks/useDebounce';
import { StatusBadge } from '../ui/StatusBadge';
import { EmptyState } from '../ui/EmptyState';
import { Pagination } from '../ui/Pagination';
import { useToast } from '../ui/ToastContext';

const PembelianLangsungPrintModal = lazy(() =>
  import('./PembelianLangsungPrint').then((m) => ({ default: m.PembelianLangsungPrintModal }))
);
const PermintaanPenawaranPrintModal = lazy(() =>
  import('./PermintaanPenawaranPrint').then((m) => ({ default: m.PermintaanPenawaranPrintModal }))
);
const NotulensiPrintModal = lazy(() =>
  import('./NotulensiPrintModal').then((m) => ({ default: m.NotulensiPrintModal }))
);

interface CetakCenterViewProps {
  profilDesa: ProfilDesa;
  pengadaanList: Pengadaan[];
  pengadaanItemList: PengadaanItem[];
  kegiatanList: Kegiatan[];
  penyediaList: Penyedia[];
  pkaList: Pka[];
  notulenList: Notulen[];
  daftarHadirList: DaftarHadir[];
  penerimaanList: Penerimaan[];
  penerimaanPesertaList: PenerimaanPeserta[];
}

type KategoriDokumenTab =
  | 'SEMUA'
  | 'PENGADAAN_LANGSUNG'
  | 'PERMINTAAN_PENAWARAN'
  | 'SPJ_KEGIATAN'
  | 'BERKAS_PENERIMAAN';

const SECTION_PAGE_SIZE = 10;

export const CetakCenterView: React.FC<CetakCenterViewProps> = ({
  profilDesa,
  pengadaanList,
  pengadaanItemList,
  kegiatanList,
  penyediaList,
  pkaList,
  notulenList,
  daftarHadirList,
  penerimaanList,
  penerimaanPesertaList,
}) => {
  const { toastError } = useToast();

  const [activeTab, setActiveTab] = useState<KategoriDokumenTab>('SEMUA');
  const [searchQuery, setSearchQuery] = useState('');
  const debouncedSearch = useDebounce(searchQuery, 250);

  // Per-section pagination
  const [pagePl, setPagePl] = useState(1);
  const [pagePp, setPagePp] = useState(1);
  const [pageSpj, setPageSpj] = useState(1);
  const [pagePen, setPagePen] = useState(1);

  // Data tambahan yang dibutuhkan modal cetak resmi (Transaksi, Pejabat, Libur)
  const [transaksiList, setTransaksiList] = useState<Transaksi[]>([]);
  const [transaksiItemList, setTransaksiItemList] = useState<TransaksiItem[]>([]);
  const [pejabatList, setPejabatList] = useState<Pejabat[]>([]);
  const [liburList, setLiburList] = useState<Libur[]>([]);

  // Modal cetak aktif per jenis dokumen
  const [plPrintTarget, setPlPrintTarget] = useState<Pengadaan | null>(null);
  const [ppPrintTarget, setPpPrintTarget] = useState<Pengadaan | null>(null);
  const [notulenPrintTarget, setNotulenPrintTarget] = useState<Notulen | null>(null);
  const [penerimaanPrintTarget, setPenerimaanPrintTarget] = useState<{
    penerimaan: Penerimaan;
    peserta: PenerimaanPeserta[];
  } | null>(null);

  const loadSupplementaryData = () => {
    Promise.all([
      spreadsheetService.read<Transaksi>('TRANSAKSI'),
      spreadsheetService.read<TransaksiItem>('PENGADAAN_ITEM'),
      spreadsheetService.read<Pejabat>('PEJABAT'),
      spreadsheetService.read<Libur>('LIBUR'),
      spreadsheetService.read('PENGATURAN'),
    ])
      .then(([tx, txItems, pej, lib]) => {
        setTransaksiList(tx);
        setTransaksiItemList(txItems);
        setPejabatList(pej);
        setLiburList(lib);
      })
      .catch((err) => {
        toastError(
          err?.message || 'Gagal memuat data pelengkap cetak dokumen.',
          loadSupplementaryData,
          'Data Pelengkap Cetak'
        );
      });
  };

  useEffect(() => {
    let mounted = true;
    Promise.all([
      spreadsheetService.read<Transaksi>('TRANSAKSI'),
      spreadsheetService.read<TransaksiItem>('PENGADAAN_ITEM'),
      spreadsheetService.read<Pejabat>('PEJABAT'),
      spreadsheetService.read<Libur>('LIBUR'),
      spreadsheetService.read('PENGATURAN'),
    ])
      .then(([tx, txItems, pej, lib]) => {
        if (!mounted) return;
        setTransaksiList(tx);
        setTransaksiItemList(txItems);
        setPejabatList(pej);
        setLiburList(lib);
      })
      .catch((err) => {
        if (!mounted) return;
        toastError(
          err?.message || 'Gagal memuat data pelengkap cetak dokumen.',
          loadSupplementaryData,
          'Data Pelengkap Cetak'
        );
      });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    setPagePl(1);
    setPagePp(1);
    setPageSpj(1);
    setPagePen(1);
  }, [debouncedSearch, activeTab]);

  // O(1) lookup maps (ID di-trim agar pencocokan tidak meleset akibat spasi)
  const kegiatanMap = useMemo(() => {
    const map = new Map<string, Kegiatan>();
    for (const k of kegiatanList) map.set(String(k.id || '').trim(), k);
    return map;
  }, [kegiatanList]);

  const penyediaMap = useMemo(() => {
    const map = new Map<string, Penyedia>();
    for (const py of penyediaList) map.set(String(py.id || '').trim(), py);
    return map;
  }, [penyediaList]);

  const transaksiMap = useMemo(() => {
    const map = new Map<string, Transaksi>();
    for (const t of transaksiList) map.set(String(t.id || '').trim(), t);
    return map;
  }, [transaksiList]);

  const pejabatMap = useMemo(() => {
    const map = new Map<string, Pejabat>();
    for (const pj of pejabatList) map.set(String(pj.id || '').trim(), pj);
    return map;
  }, [pejabatList]);

  const pkaTableMap = useMemo(() => {
    const map = new Map<string, Pejabat>();
    for (const pk of pkaList) {
      map.set(String(pk.id || '').trim(), {
        id: pk.id,
        nama: pk.nama,
        jabatan: pk.jabatan,
        peran: 'KASI_KAUR',
        aktif: true,
      });
    }
    return map;
  }, [pkaList]);

  const resolvePrintEntities = (target: Pengadaan) => {
    const targetId = String(target.id || '').trim();
    const tx = transaksiMap.get(targetId);
    const kegId = String(tx?.kegiatan_id || target.kegiatan_id || '').trim();
    const penyId = String(tx?.penyedia_id || target.penyedia_id || '').trim();
    const pkaId = String(tx?.pka_id || target.pka_id || '').trim();
    const kadesId = String(tx?.kepala_desa_id || target.kepala_desa_id || '').trim();

    const kegiatan = kegiatanMap.get(kegId) || null;
    const penyedia =
      penyediaMap.get(penyId) ||
      penyediaList.find((p) => {
        const ref = penyId.toLowerCase();
        return (
          Boolean(ref) &&
          (String(p.perusahaan || '').trim().toLowerCase() === ref ||
            String(p.nama_usaha || '').trim().toLowerCase() === ref ||
            String(p.nama || '').trim().toLowerCase() === ref)
        );
      }) ||
      null;
    const pka =
      pejabatMap.get(pkaId) ||
      pkaTableMap.get(pkaId) ||
      null;
    const kepalaDesa =
      pejabatMap.get(kadesId) ||
      pejabatList.find((p) => p.peran === 'KEPALA_DESA') ||
      null;

    return {
      transaksi: tx || (target as any),
      kegiatan,
      penyedia,
      pka,
      kepalaDesa,
    };
  };

  const pesertaByPenerimaanId = useMemo(() => {
    const map = new Map<string, PenerimaanPeserta[]>();
    for (const ps of penerimaanPesertaList) {
      const arr = map.get(ps.penerimaan_id) || [];
      arr.push(ps);
      map.set(ps.penerimaan_id, arr);
    }
    return map;
  }, [penerimaanPesertaList]);

  const q = debouncedSearch.trim().toLowerCase();

  // 1. Dokumen Pengadaan Langsung
  const pengadaanLangsungList = useMemo(() => {
    return pengadaanList
      .filter((p) => p.metode === 'PEMBELIAN_LANGSUNG' || p.jenis === 'langsung')
      .filter((p) => {
        if (!q) return true;
        const keg = kegiatanMap.get(p.kegiatan_id)?.nama_kegiatan || '';
        const peny = penyediaMap.get(p.penyedia_id)?.perusahaan || '';
        return (
          String(p.nomor_surat || '').toLowerCase().includes(q) ||
          String(p.nama_pekerjaan || '').toLowerCase().includes(q) ||
          keg.toLowerCase().includes(q) ||
          peny.toLowerCase().includes(q)
        );
      });
  }, [pengadaanList, kegiatanMap, penyediaMap, q]);

  // 2. Dokumen Pengadaan dengan Permintaan Penawaran
  const permintaanPenawaranList = useMemo(() => {
    return pengadaanList
      .filter((p) => p.metode !== 'PEMBELIAN_LANGSUNG' && p.jenis !== 'langsung')
      .filter((p) => {
        if (!q) return true;
        const keg = kegiatanMap.get(p.kegiatan_id)?.nama_kegiatan || '';
        const peny = penyediaMap.get(p.penyedia_id)?.perusahaan || '';
        return (
          String(p.nomor_surat || '').toLowerCase().includes(q) ||
          String(p.nama_pekerjaan || '').toLowerCase().includes(q) ||
          keg.toLowerCase().includes(q) ||
          peny.toLowerCase().includes(q)
        );
      });
  }, [pengadaanList, kegiatanMap, penyediaMap, q]);

  // 3. Daftar Berkas Pertanggungjawaban Kegiatan Desa (4-in-1 Notulensi & Hadir)
  const spjKegiatanList = useMemo(() => {
    return notulenList.filter((n) => {
      if (!q) return true;
      return (
        String(n.kegiatan || '').toLowerCase().includes(q) ||
        String(n.nomor_undangan || n.nomor || '').toLowerCase().includes(q) ||
        String(n.tempat || '').toLowerCase().includes(q) ||
        String(n.pimpinan || '').toLowerCase().includes(q)
      );
    });
  }, [notulenList, q]);

  // 4. Berkas Penerimaan (Transport & Honorarium)
  const berkasPenerimaanList = useMemo(() => {
    return penerimaanList.filter((p) => {
      if (!q) return true;
      return (
        String(p.kegiatan || '').toLowerCase().includes(q) ||
        String(p.jenis || '').toLowerCase().includes(q) ||
        String(p.sub_judul || '').toLowerCase().includes(q)
      );
    });
  }, [penerimaanList, q]);

  const paginatedPl = useMemo(() => {
    const start = (pagePl - 1) * SECTION_PAGE_SIZE;
    return pengadaanLangsungList.slice(start, start + SECTION_PAGE_SIZE);
  }, [pengadaanLangsungList, pagePl]);

  const paginatedPp = useMemo(() => {
    const start = (pagePp - 1) * SECTION_PAGE_SIZE;
    return permintaanPenawaranList.slice(start, start + SECTION_PAGE_SIZE);
  }, [permintaanPenawaranList, pagePp]);

  const paginatedSpj = useMemo(() => {
    const start = (pageSpj - 1) * SECTION_PAGE_SIZE;
    return spjKegiatanList.slice(start, start + SECTION_PAGE_SIZE);
  }, [spjKegiatanList, pageSpj]);

  const paginatedPen = useMemo(() => {
    const start = (pagePen - 1) * SECTION_PAGE_SIZE;
    return berkasPenerimaanList.slice(start, start + SECTION_PAGE_SIZE);
  }, [berkasPenerimaanList, pagePen]);

  const getItemsForPengadaan = (pengadaanId: string): TransaksiItem[] => {
    const fromTxItems = transaksiItemList.filter(
      (i) => i.transaksi_id === pengadaanId || (i as any).pengadaan_id === pengadaanId
    );
    if (fromTxItems.length > 0) return fromTxItems;
    return pengadaanItemList
      .filter((i) => i.pengadaan_id === pengadaanId || (i as any).transaksi_id === pengadaanId)
      .map((i, idx) => ({
        id: i.id,
        transaksi_id: pengadaanId,
        urutan: i.urutan || idx + 1,
        uraian: i.uraian_barang,
        volume: i.volume,
        satuan: i.satuan,
        spesifikasi: i.spesifikasi || '',
        harga_satuan: i.harga,
        harga_negosiasi: i.harga_negosiasi || i.harga,
        minggu_kirim: i.minggu_kirim || '1',
      }));
  };

  const tabItems: Array<{ id: KategoriDokumenTab; label: string; count: number }> = [
    {
      id: 'SEMUA',
      label: 'Semua Jenis',
      count:
        pengadaanLangsungList.length +
        permintaanPenawaranList.length +
        spjKegiatanList.length +
        berkasPenerimaanList.length,
    },
    {
      id: 'PENGADAAN_LANGSUNG',
      label: '1. Pengadaan Langsung',
      count: pengadaanLangsungList.length,
    },
    {
      id: 'PERMINTAAN_PENAWARAN',
      label: '2. Permintaan Penawaran',
      count: permintaanPenawaranList.length,
    },
    {
      id: 'SPJ_KEGIATAN',
      label: '3. Berkas SPJ Kegiatan',
      count: spjKegiatanList.length,
    },
    {
      id: 'BERKAS_PENERIMAAN',
      label: '4. Berkas Penerimaan',
      count: berkasPenerimaanList.length,
    },
  ];

  const showSection = (tab: Exclude<KategoriDokumenTab, 'SEMUA'>) =>
    activeTab === 'SEMUA' || activeTab === tab;

  const renderPengadaanSection = (
    title: string,
    subtitle: string,
    items: Pengadaan[],
    paginatedItems: Pengadaan[],
    page: number,
    setPage: (p: number) => void,
    iconNode: React.ReactNode,
    iconBgClass: string,
    emptyText: string,
    onPrint: (p: Pengadaan) => void
  ) => (
    <div className="pdw-card overflow-hidden">
      <div className="px-4 sm:px-5 py-3.5 border-b border-[#E2E8F0] flex items-center justify-between gap-3 bg-[#F8FAFC]">
        <div className="flex items-center gap-3 min-w-0">
          <div className={`p-2 rounded-lg shrink-0 ${iconBgClass}`}>{iconNode}</div>
          <div className="min-w-0">
            <h3 className="text-sm sm:text-base font-bold text-[#0F172A]">{title}</h3>
            <p className="text-xs text-[#475569] mt-0.5">{subtitle}</p>
          </div>
        </div>
        <span className="text-xs font-semibold text-[#475569] num-tabular shrink-0">
          {items.length} dokumen
        </span>
      </div>

      {items.length === 0 ? (
        <div className="p-6">
          <EmptyState
            icon={<Printer className="w-6 h-6" aria-hidden="true" />}
            title={emptyText}
            description="Data yang sudah tersimpan di menu terkait akan otomatis muncul di sini."
          />
        </div>
      ) : (
        <>
          {/* Desktop Sticky Table (6 compact columns — no horizontal scroll on laptops) */}
          <div className="hidden md:block max-h-[52vh] overflow-y-auto">
            <table className="w-full text-left text-sm border-collapse">
              <thead className="bg-white text-[#334155] border-b border-[#E2E8F0] font-bold text-xs uppercase sticky top-0 z-10">
                <tr>
                  <th className="px-4 py-3 w-[19%]">Nomor &amp; Tanggal</th>
                  <th className="px-4 py-3 w-[29%]">Kegiatan / Pekerjaan</th>
                  <th className="px-4 py-3 w-[18%]">Penyedia</th>
                  <th className="px-4 py-3 text-right w-[14%]">Nilai Total</th>
                  <th className="px-4 py-3 text-center w-[10%]">Status</th>
                  <th className="px-4 py-3 text-center w-[10%]">Cetak A4</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {paginatedItems.map((p) => {
                  const keg = kegiatanMap.get(p.kegiatan_id);
                  const peny = penyediaMap.get(p.penyedia_id);
                  const isBatal = p.status === 'BATAL';
                  return (
                    <tr
                      key={p.id}
                      className={`hover:bg-[#F8FAFC] transition-colors ${
                        isBatal ? 'opacity-65 bg-[#F8FAFC]' : ''
                      }`}
                    >
                      <td className="px-4 py-3.5">
                        <div
                          className={`font-semibold num-tabular ${
                            isBatal ? 'line-through text-[#64748B]' : 'text-[#0F172A]'
                          }`}
                        >
                          {p.nomor_surat || '-'}
                        </div>
                        <div className="text-xs text-[#475569] mt-0.5 num-tabular">
                          {tgl(p.tanggal)}
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <div
                          className="font-semibold text-[#0F172A] leading-snug"
                          title={p.nama_pekerjaan || keg?.nama_kegiatan || '-'}
                        >
                          {p.nama_pekerjaan || keg?.nama_kegiatan || '-'}
                        </div>
                        {keg?.nama_kegiatan &&
                          p.nama_pekerjaan &&
                          keg.nama_kegiatan !== p.nama_pekerjaan && (
                            <div className="text-xs text-[#475569] mt-0.5 truncate max-w-sm">
                              {keg.nama_kegiatan}
                            </div>
                          )}
                      </td>
                      <td className="px-4 py-3.5 text-[#334155]">
                        {peny?.perusahaan || (peny as any)?.nama_usaha || '-'}
                      </td>
                      <td className="px-4 py-3.5 text-right font-bold text-[#0F172A] num-tabular whitespace-nowrap">
                        {formatRupiah(p.total)}
                      </td>
                      <td className="px-4 py-3.5 text-center">
                        <StatusBadge
                          tone={isBatal ? 'danger' : 'success'}
                          label={isBatal ? 'Dibatalkan' : 'Aktif'}
                          size="sm"
                        />
                      </td>
                      <td className="px-4 py-3.5 text-center">
                        <button
                          type="button"
                          onClick={() => onPrint(p)}
                          aria-label={`Cetak dokumen A4 ${p.nomor_surat || p.nama_pekerjaan}`}
                          className="btn-primary inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold whitespace-nowrap"
                        >
                          <Printer className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>Cetak A4</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Cards */}
          <div className="md:hidden divide-y divide-[#E2E8F0]">
            {paginatedItems.map((p) => {
              const keg = kegiatanMap.get(p.kegiatan_id);
              const peny = penyediaMap.get(p.penyedia_id);
              const isBatal = p.status === 'BATAL';
              return (
                <div
                  key={p.id}
                  className={`p-4 space-y-2.5 ${isBatal ? 'bg-[#F8FAFC] opacity-75' : 'bg-white'}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div
                        className={`text-xs font-semibold num-tabular ${
                          isBatal ? 'line-through text-[#64748B]' : 'text-[#475569]'
                        }`}
                      >
                        {p.nomor_surat || '-'} · {tgl(p.tanggal)}
                      </div>
                      <h4 className="text-sm font-bold text-[#0F172A] mt-0.5 leading-snug">
                        {p.nama_pekerjaan || keg?.nama_kegiatan || '-'}
                      </h4>
                    </div>
                    <StatusBadge
                      tone={isBatal ? 'danger' : 'success'}
                      label={isBatal ? 'Dibatalkan' : 'Aktif'}
                      size="sm"
                    />
                  </div>
                  <div className="flex items-center justify-between text-sm text-[#334155]">
                    <span className="truncate pr-2">
                      {peny?.perusahaan || (peny as any)?.nama_usaha || '-'}
                    </span>
                    <strong className="text-[#0F172A] num-tabular shrink-0">
                      {formatRupiah(p.total)}
                    </strong>
                  </div>
                  <button
                    type="button"
                    onClick={() => onPrint(p)}
                    className="btn-primary inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-semibold w-full"
                  >
                    <Printer className="w-4 h-4" aria-hidden="true" />
                    <span>Cetak Dokumen A4</span>
                  </button>
                </div>
              );
            })}
          </div>

          {items.length > SECTION_PAGE_SIZE && (
            <Pagination
              currentPage={page}
              totalItems={items.length}
              pageSize={SECTION_PAGE_SIZE}
              onPageChange={setPage}
              itemLabel="dokumen"
            />
          )}
        </>
      )}
    </div>
  );

  return (
    <div className="space-y-6">
      {/* Header + Pencarian */}
      <div className="pdw-card p-4 sm:p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-[#0F172A]">
              Pusat Dokumen Cetak A4 Administrasi PBJ Desa
            </h2>
            <p className="text-sm text-[#475569] mt-0.5">
              Daftar dokumen siap cetak Pemerintah Desa {profilDesa.nama_desa} dikelompokkan berdasarkan jenis dokumen resmi.
            </p>
          </div>

          <div className="relative w-full md:w-80 shrink-0">
            <label htmlFor="cetak-search" className="sr-only">
              Cari nomor surat, nama kegiatan, atau penyedia
            </label>
            <Search
              className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="cetak-search"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nomor surat, kegiatan, penyedia..."
              className="w-full pl-9 pr-9 py-2.5 min-h-[44px] border border-[#CBD5E1] rounded-xl text-sm bg-white text-[#0F172A] placeholder:text-[#64748B]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Hapus kata pencarian"
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-[#64748B] hover:text-[#0F172A] rounded"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Navigasi Filter Jenis Dokumen */}
        <div
          className="flex flex-wrap gap-2 pt-3 border-t border-[#E2E8F0]"
          role="tablist"
          aria-label="Filter kategori dokumen cetak"
        >
          {tabItems.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 min-h-[40px] rounded-lg text-xs sm:text-sm font-medium border transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-[#1B4D3E] text-white border-[#1B4D3E] font-semibold'
                    : 'bg-white text-[#334155] border-[#CBD5E1] hover:bg-[#F8FAFC]'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`text-xs num-tabular ${
                    isActive ? 'text-emerald-100' : 'text-[#475569]'
                  }`}
                >
                  ({tab.count})
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 1. TABEL DOKUMEN PENGADAAN LANGSUNG */}
      {showSection('PENGADAAN_LANGSUNG') &&
        renderPengadaanSection(
          '1. Dokumen Pengadaan Langsung',
          'Surat Pembelian Langsung & Berita Acara Negosiasi (Format A4 2 Halaman)',
          pengadaanLangsungList,
          paginatedPl,
          pagePl,
          setPagePl,
          <ShoppingBag className="w-4 h-4" aria-hidden="true" />,
          'bg-[#E6F0EC] text-[#1B4D3E]',
          'Belum ada dokumen Pengadaan Langsung',
          setPlPrintTarget
        )}

      {/* 2. TABEL DOKUMEN PENGADAAN DENGAN PERMINTAAN PENAWARAN */}
      {showSection('PERMINTAAN_PENAWARAN') &&
        renderPengadaanSection(
          '2. Dokumen Pengadaan dengan Permintaan Penawaran',
          'Paket lengkap Permintaan Penawaran hingga BAST & Berita Acara Pembayaran (11 Dokumen A4)',
          permintaanPenawaranList,
          paginatedPp,
          pagePp,
          setPagePp,
          <FileCheck2 className="w-4 h-4" aria-hidden="true" />,
          'bg-[#FFFBEB] text-[#B45309]',
          'Belum ada dokumen Permintaan Penawaran',
          setPpPrintTarget
        )}

      {/* 3. DAFTAR BERKAS PERTANGGUNGJAWABAN KEGIATAN DESA */}
      {showSection('SPJ_KEGIATAN') && (
        <div className="pdw-card overflow-hidden">
          <div className="px-4 sm:px-5 py-3.5 border-b border-[#E2E8F0] flex items-center justify-between gap-3 bg-[#F8FAFC]">
            <div className="flex items-center gap-3 min-w-0">
              <div className="p-2 rounded-lg bg-[#E6F0EC] text-[#1B4D3E] shrink-0">
                <ClipboardList className="w-4 h-4" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm sm:text-base font-bold text-[#0F172A]">
                  3. Daftar Berkas Pertanggungjawaban Kegiatan Desa
                </h3>
                <p className="text-xs text-[#475569] mt-0.5">
                  Undangan Kegiatan, Daftar Hadir, Notulensi, dan Dokumentasi Foto (4-in-1 A4 Portrait)
                </p>
              </div>
            </div>
            <span className="text-xs font-semibold text-[#475569] num-tabular shrink-0">
              {spjKegiatanList.length} berkas
            </span>
          </div>

          {spjKegiatanList.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={<ClipboardList className="w-6 h-6" aria-hidden="true" />}
                title="Belum ada berkas pertanggungjawaban kegiatan desa"
                description="Berkas dari menu Notulensi & Hadir akan tampil di sini siap cetak."
              />
            </div>
          ) : (
            <>
              <div className="hidden md:block max-h-[52vh] overflow-y-auto">
                <table className="w-full text-left text-sm border-collapse">
                  <thead className="bg-white text-[#334155] border-b border-[#E2E8F0] font-bold text-xs uppercase sticky top-0 z-10">
                    <tr>
                      <th className="px-4 py-3 w-[20%]">Nomor &amp; Tanggal</th>
                      <th className="px-4 py-3 w-[32%]">Nama Kegiatan &amp; Lokasi</th>
                      <th className="px-4 py-3 w-[24%]">Pimpinan &amp; Notulis</th>
                      <th className="px-4 py-3 text-center w-[12%]">Baris Hadir</th>
                      <th className="px-4 py-3 text-center w-[12%]">Cetak A4</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {paginatedSpj.map((n) => (
                      <tr key={n.id} className="hover:bg-[#F8FAFC] transition-colors">
                        <td className="px-4 py-3.5">
                          <div className="font-semibold text-[#0F172A] num-tabular">
                            {n.nomor_undangan || n.nomor || '-'}
                          </div>
                          <div className="text-xs text-[#475569] mt-0.5 num-tabular">
                            {tgl(n.tgl_kegiatan)}
                          </div>
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="font-semibold text-[#0F172A] leading-snug" title={n.kegiatan}>
                            {n.kegiatan || '-'}
                          </div>
                          <div className="text-xs text-[#475569] mt-0.5">{n.tempat || '-'}</div>
                        </td>
                        <td className="px-4 py-3.5 text-[#334155]">
                          <div className="font-medium text-[#0F172A]">{n.pimpinan || '-'}</div>
                          <div className="text-xs text-[#475569] mt-0.5">
                            Notulis: {n.notulis || '-'}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-center font-medium text-[#334155] num-tabular">
                          {n.jumlah_baris_hadir || n.jumlah_peserta || 15} baris
                        </td>
                        <td className="px-4 py-3.5 text-center">
                          <button
                            type="button"
                            onClick={() => setNotulenPrintTarget(n)}
                            aria-label={`Cetak berkas A4 ${n.kegiatan}`}
                            className="btn-primary inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold whitespace-nowrap"
                          >
                            <Printer className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>Cetak A4</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="md:hidden divide-y divide-[#E2E8F0]">
                {paginatedSpj.map((n) => (
                  <div key={n.id} className="p-4 space-y-2.5 bg-white">
                    <div>
                      <div className="text-xs font-semibold text-[#475569] num-tabular">
                        {n.nomor_undangan || n.nomor || '-'} · {tgl(n.tgl_kegiatan)}
                      </div>
                      <h4 className="text-sm font-bold text-[#0F172A] mt-0.5 leading-snug">
                        {n.kegiatan || '-'}
                      </h4>
                      <p className="text-xs text-[#475569] mt-0.5">
                        {n.tempat || '-'} · {n.jumlah_baris_hadir || n.jumlah_peserta || 15} baris hadir
                      </p>
                    </div>
                    <div className="text-xs text-[#334155]">
                      Pimpinan: <strong>{n.pimpinan || '-'}</strong> · Notulis: {n.notulis || '-'}
                    </div>
                    <button
                      type="button"
                      onClick={() => setNotulenPrintTarget(n)}
                      className="btn-primary inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-semibold w-full"
                    >
                      <Printer className="w-4 h-4" aria-hidden="true" />
                      <span>Cetak Berkas A4</span>
                    </button>
                  </div>
                ))}
              </div>

              {spjKegiatanList.length > SECTION_PAGE_SIZE && (
                <Pagination
                  currentPage={pageSpj}
                  totalItems={spjKegiatanList.length}
                  pageSize={SECTION_PAGE_SIZE}
                  onPageChange={setPageSpj}
                  itemLabel="berkas"
                />
              )}
            </>
          )}
        </div>
      )}

      {/* 4. BERKAS PENERIMAAN */}
      {showSection('BERKAS_PENERIMAAN') && (
        <div className="pdw-card overflow-hidden">
          <div className="px-4 sm:px-5 py-3.5 border-b border-[#E2E8F0] flex items-center justify-between gap-3 bg-[#F8FAFC]">
            <div className="flex items-center gap-3 min-w-0">
              <div className="p-2 rounded-lg bg-[#E6F0EC] text-[#1B4D3E] shrink-0">
                <Wallet className="w-4 h-4" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm sm:text-base font-bold text-[#0F172A]">
                  4. Berkas Penerimaan
                </h3>
                <p className="text-xs text-[#475569] mt-0.5">
                  Daftar Penerimaan Bantuan Transport &amp; Honorarium beserta perhitungan PPh 21 (A4 Landscape / Portrait)
                </p>
              </div>
            </div>
            <span className="text-xs font-semibold text-[#475569] num-tabular shrink-0">
              {berkasPenerimaanList.length} berkas
            </span>
          </div>

          {berkasPenerimaanList.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={<Wallet className="w-6 h-6" aria-hidden="true" />}
                title="Belum ada berkas Daftar Penerimaan"
                description="Berkas dari menu Daftar Penerimaan akan tampil di sini siap cetak."
              />
            </div>
          ) : (
            <>
              <div className="hidden md:block max-h-[52vh] overflow-y-auto">
                <table className="w-full text-left text-sm border-collapse">
                  <thead className="bg-white text-[#334155] border-b border-[#E2E8F0] font-bold text-xs uppercase sticky top-0 z-10">
                    <tr>
                      <th className="px-4 py-3 w-[18%]">Jenis &amp; Tanggal</th>
                      <th className="px-4 py-3 w-[38%]">Kegiatan / Peruntukan</th>
                      <th className="px-4 py-3 text-center w-[12%]">Jml Baris</th>
                      <th className="px-4 py-3 text-right w-[18%]">Total Bersih</th>
                      <th className="px-4 py-3 text-center w-[14%]">Cetak A4</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {paginatedPen.map((pen) => {
                      const kat = inferKategoriPenerimaan(pen);
                      const rows = pesertaByPenerimaanId.get(pen.id) || [];
                      const tarif = Number(pen.tarif_pph21 ?? 0);
                      const totalBersih = rows.reduce((sum, r) => {
                        const bruto = Math.round(Number(r.nominal) || 0);
                        const pph = bruto > 0 && tarif > 0 ? Math.round((bruto * tarif) / 100) : 0;
                        return sum + (bruto > 0 ? bruto - pph : 0);
                      }, 0);

                      return (
                        <tr key={pen.id} className="hover:bg-[#F8FAFC] transition-colors">
                          <td className="px-4 py-3.5">
                            <StatusBadge
                              tone={getKategoriPenerimaanTone(kat)}
                              label={getKategoriPenerimaanLabel(kat)}
                              size="sm"
                            />
                            <div className="text-xs text-[#475569] mt-1 num-tabular">
                              {tgl(pen.tanggal)}
                            </div>
                          </td>
                          <td className="px-4 py-3.5">
                            <div
                              className="font-semibold text-[#0F172A] leading-snug"
                              title={pen.kegiatan || pen.jenis}
                            >
                              {pen.kegiatan || pen.jenis || '-'}
                            </div>
                            <div className="text-xs text-[#475569] mt-0.5 num-tabular">
                              {kat === 'DAFTAR_HADIR'
                                ? 'Formulir Daftar Hadir (tanpa undangan/notulensi/foto)'
                                : `${kat !== 'TRANSPORT' && pen.sub_judul ? `${pen.sub_judul} · ` : ''}Tarif PPh 21: ${tarif}%`}
                            </div>
                          </td>
                          <td className="px-4 py-3.5 text-center font-medium text-[#334155] num-tabular">
                            {rows.length} baris
                          </td>
                          <td className="px-4 py-3.5 text-right font-bold text-[#0F172A] num-tabular whitespace-nowrap">
                            {kat === 'DAFTAR_HADIR' ? '-' : totalBersih > 0 ? formatRupiah(totalBersih) : '-'}
                          </td>
                          <td className="px-4 py-3.5 text-center">
                            <button
                              type="button"
                              onClick={() =>
                                setPenerimaanPrintTarget({ penerimaan: pen, peserta: rows })
                              }
                              aria-label={`Cetak daftar penerimaan ${pen.kegiatan || pen.jenis}`}
                              className="btn-primary inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold whitespace-nowrap"
                            >
                              <Printer className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              <span>Cetak A4</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="md:hidden divide-y divide-[#E2E8F0]">
                {paginatedPen.map((pen) => {
                  const kat = inferKategoriPenerimaan(pen);
                  const rows = pesertaByPenerimaanId.get(pen.id) || [];
                  const tarif = Number(pen.tarif_pph21 ?? 0);
                  const totalBersih = rows.reduce((sum, r) => {
                    const bruto = Math.round(Number(r.nominal) || 0);
                    const pph = bruto > 0 && tarif > 0 ? Math.round((bruto * tarif) / 100) : 0;
                    return sum + (bruto > 0 ? bruto - pph : 0);
                  }, 0);

                  return (
                    <div key={pen.id} className="p-4 space-y-2.5 bg-white">
                      <div className="flex items-start justify-between gap-2">
                        <StatusBadge
                          tone={getKategoriPenerimaanTone(kat)}
                          label={getKategoriPenerimaanLabel(kat)}
                          size="sm"
                        />
                        <span className="text-xs text-[#475569] num-tabular">{tgl(pen.tanggal)}</span>
                      </div>
                      <h4 className="text-sm font-bold text-[#0F172A] leading-snug">
                        {pen.kegiatan || pen.jenis || '-'}
                      </h4>
                      <div className="flex items-center justify-between text-xs text-[#475569] num-tabular">
                        <span>
                          {kat === 'DAFTAR_HADIR'
                            ? `${rows.length} baris · Tanpa PPh`
                            : `${rows.length} baris · PPh ${tarif}%`}
                        </span>
                        <strong className="text-sm text-[#1B4D3E]">
                          {kat === 'DAFTAR_HADIR'
                            ? 'A4 Portrait'
                            : totalBersih > 0
                            ? formatRupiah(totalBersih)
                            : '-'}
                        </strong>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setPenerimaanPrintTarget({ penerimaan: pen, peserta: rows })
                        }
                        className="btn-primary inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] text-sm font-semibold w-full"
                      >
                        <Printer className="w-4 h-4" aria-hidden="true" />
                        <span>Cetak Dokumen A4</span>
                      </button>
                    </div>
                  );
                })}
              </div>

              {berkasPenerimaanList.length > SECTION_PAGE_SIZE && (
                <Pagination
                  currentPage={pagePen}
                  totalItems={berkasPenerimaanList.length}
                  pageSize={SECTION_PAGE_SIZE}
                  onPageChange={setPagePen}
                  itemLabel="berkas"
                />
              )}
            </>
          )}
        </div>
      )}

      {/* MODAL CETAK 1: PENGADAAN LANGSUNG */}
      {plPrintTarget && (() => {
        const resolved = resolvePrintEntities(plPrintTarget);
        return (
          <Suspense fallback={null}>
            <PembelianLangsungPrintModal
              transaksiId={plPrintTarget.id}
              transaksi={resolved.transaksi}
              items={getItemsForPengadaan(plPrintTarget.id)}
              kegiatan={resolved.kegiatan}
              penyedia={resolved.penyedia}
              pka={resolved.pka}
              desa={profilDesa}
              profilDesa={profilDesa}
              onClose={() => setPlPrintTarget(null)}
            />
          </Suspense>
        );
      })()}

      {/* MODAL CETAK 2: PERMINTAAN PENAWARAN */}
      {ppPrintTarget && (() => {
        const resolved = resolvePrintEntities(ppPrintTarget);
        return (
          <Suspense fallback={null}>
            <PermintaanPenawaranPrintModal
              transaksiId={ppPrintTarget.id}
              transaksi={resolved.transaksi}
              items={getItemsForPengadaan(ppPrintTarget.id)}
              kegiatan={resolved.kegiatan}
              penyedia={resolved.penyedia}
              pka={resolved.pka}
              kepalaDesa={resolved.kepalaDesa}
              desa={profilDesa}
              profilDesa={profilDesa}
              onClose={() => setPpPrintTarget(null)}
            />
          </Suspense>
        );
      })()}

      {/* MODAL CETAK 3: BERKAS PERTANGGUNGJAWABAN KEGIATAN DESA */}
      {notulenPrintTarget && (
        <Suspense fallback={null}>
          <NotulensiPrintModal
            isOpen={true}
            onClose={() => setNotulenPrintTarget(null)}
            notulen={notulenPrintTarget}
            daftarHadirList={daftarHadirList}
            pejabatList={pejabatList}
            liburList={liburList}
            profilDesa={profilDesa}
            initialDoc="SEMUA"
          />
        </Suspense>
      )}

      {/* MODAL CETAK 4: BERKAS PENERIMAAN */}
      {penerimaanPrintTarget && (
        <PenerimaanPrintModal
          isOpen={true}
          onClose={() => setPenerimaanPrintTarget(null)}
          penerimaan={penerimaanPrintTarget.penerimaan}
          pesertaList={penerimaanPrintTarget.peserta}
          profilDesa={profilDesa}
          pejabatList={pejabatList}
        />
      )}
    </div>
  );
};

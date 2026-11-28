/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useAuth } from '../../context/AuthContext';
import {
  Kegiatan,
  KegiatanBelanja,
  Bidang,
  Pka,
  KodeBelanja,
} from '../../types/pbj';
import { spreadsheetService, formatKodeIfDate } from '../../services/spreadsheet';
import { formatRupiah, toDdMmYyyy } from '../../utils/formatters';
import {
  FolderKanban,
  Plus,
  Trash2,
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  Receipt,
  CheckCircle2,
  Search,
  X,
  FileSpreadsheet,
} from 'lucide-react';
import { StatusBadge } from '../ui/StatusBadge';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { useToast } from '../ui/ToastContext';
import { TableSkeleton } from '../ui/Skeleton';
import { EmptyState, ErrorState } from '../ui/EmptyState';
import { Pagination } from '../ui/Pagination';
import { useDebounce } from '../../hooks/useDebounce';
import { KegiatanImportModal } from './KegiatanImportModal';

interface KegiatanViewProps {
  onRefreshData?: () => void;
}

const PAGE_SIZE = 10;

export const KegiatanView: React.FC<KegiatanViewProps> = ({ onRefreshData }) => {
  const { currentUser } = useAuth();
  const { toastSuccess, toastError } = useToast();
  const [kegiatanList, setKegiatanList] = useState<Kegiatan[]>([]);
  const [belanjaList, setBelanjaList] = useState<KegiatanBelanja[]>([]);
  const [bidangList, setBidangList] = useState<Bidang[]>([]);
  const [pkaList, setPkaList] = useState<Pka[]>([]);
  const [kodeBelanjaList, setKodeBelanjaList] = useState<KodeBelanja[]>([]);

  const [searchQuery, setSearchQuery] = useState('');
  const debouncedSearch = useDebounce(searchQuery, 250);
  const [currentPage, setCurrentPage] = useState(1);
  const [expandedKegiatanId, setExpandedKegiatanId] = useState<string | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Kegiatan | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Form State
  const [formKegiatan, setFormKegiatan] = useState<{
    id: string;
    kode_kegiatan: string;
    nama_kegiatan: string;
    pagu: number;
    pka: string;
    ketua_tpk: string;
    anggota_tpk_1: string;
    anggota_tpk_2: string;
  }>({
    id: '',
    kode_kegiatan: '',
    nama_kegiatan: '',
    pagu: 0,
    pka: '',
    ketua_tpk: '',
    anggota_tpk_1: '',
    anggota_tpk_2: '',
  });

  const [formBelanjaItems, setFormBelanjaItems] = useState<
    Array<{
      id: string;
      kode_belanja: string;
      jenis_belanja: string;
      uraian_belanja: string;
      nilai: number;
    }>
  >([]);

  // Dropdown & Search states for Code-only pickers
  const [isBidangDropdownOpen, setIsBidangDropdownOpen] = useState(false);
  const [bidangSearch, setBidangSearch] = useState('');
  const [openBelanjaDropdownIndex, setOpenBelanjaDropdownIndex] = useState<number | null>(null);
  const [belanjaSearch, setBelanjaSearch] = useState('');

  // Close dropdown popovers when clicking outside
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (!target.closest('.code-dropdown-container')) {
        setIsBidangDropdownOpen(false);
        setOpenBelanjaDropdownIndex(null);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  // Close modal with Escape key
  useEffect(() => {
    if (!isModalOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSaving) {
        setIsModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isModalOpen, isSaving]);

  // Reset pagination when search changes
  useEffect(() => {
    setCurrentPage(1);
  }, [debouncedSearch]);

  const loadAllData = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const [keg, bel, bid, pka, kod] = await Promise.all([
        spreadsheetService.read<Kegiatan>('KEGIATAN'),
        spreadsheetService.read<KegiatanBelanja>('KEGIATAN_BELANJA'),
        spreadsheetService.read<Bidang>('BIDANG'),
        spreadsheetService.read<Pka>('PKA'),
        spreadsheetService.read<KodeBelanja>('KODE_BELANJA'),
      ]);
      setKegiatanList(
        keg.map((k) => ({
          ...k,
          kode_kegiatan: formatKodeIfDate(k.kode_kegiatan),
        }))
      );
      setBelanjaList(
        bel.map((b) => ({
          ...b,
          kode_belanja: formatKodeIfDate(b.kode_belanja),
        }))
      );
      setBidangList(
        bid.map((b) => ({
          ...b,
          kode: formatKodeIfDate(b.kode),
        }))
      );
      setPkaList(pka);
      setKodeBelanjaList(
        kod.map((k) => ({
          ...k,
          kode: formatKodeIfDate(k.kode),
        }))
      );
    } catch (err: any) {
      const msg = `Gagal memuat daftar kegiatan: ${err?.message || 'Koneksi terputus.'}`;
      setLoadError(msg);
      toastError(msg, () => {
        void loadAllData();
      });
    } finally {
      setIsLoading(false);
    }
  }, [toastError]);

  useEffect(() => {
    void loadAllData();
  }, [loadAllData]);

  // Kelompokkan data master bidang berdasarkan kolom 'bidang' APBDes
  const bidangGrouped = useMemo(() => {
    const groups: { [key: string]: Bidang[] } = {};
    bidangList.forEach((b) => {
      const cleanKode = formatKodeIfDate(b.kode);
      const bClean = { ...b, kode: cleanKode };
      const groupName = b.bidang || 'Bidang Pemerintahan Desa';
      if (!groups[groupName]) {
        groups[groupName] = [];
      }
      groups[groupName].push(bClean);
    });
    return groups;
  }, [bidangList]);

  // Filtered lists for popup search
  const filteredBidangList = useMemo(() => {
    if (!bidangSearch.trim()) return bidangList;
    const q = bidangSearch.toLowerCase().trim();
    return bidangList.filter(
      (b) =>
        formatKodeIfDate(b.kode).toLowerCase().includes(q) ||
        (b.kegiatan && b.kegiatan.toLowerCase().includes(q)) ||
        (b.bidang && b.bidang.toLowerCase().includes(q)) ||
        (b.sub_bidang && b.sub_bidang.toLowerCase().includes(q))
    );
  }, [bidangList, bidangSearch]);

  const filteredBidangGrouped = useMemo(() => {
    const groups: { [key: string]: Bidang[] } = {};
    filteredBidangList.forEach((b) => {
      const cleanKode = formatKodeIfDate(b.kode);
      const bClean = { ...b, kode: cleanKode };
      const groupName = b.bidang || 'Bidang Pemerintahan Desa';
      if (!groups[groupName]) {
        groups[groupName] = [];
      }
      groups[groupName].push(bClean);
    });
    return groups;
  }, [filteredBidangList]);

  const filteredKodeBelanjaList = useMemo(() => {
    if (!belanjaSearch.trim()) return kodeBelanjaList;
    const q = belanjaSearch.toLowerCase().trim();
    return kodeBelanjaList.filter(
      (k) =>
        formatKodeIfDate(k.kode).toLowerCase().includes(q) ||
        (k.uraian_belanja && k.uraian_belanja.toLowerCase().includes(q)) ||
        (k.jenis_belanja && k.jenis_belanja.toLowerCase().includes(q))
    );
  }, [kodeBelanjaList, belanjaSearch]);

  const filteredBelanjaGrouped = useMemo(() => {
    const groups: { [key: string]: KodeBelanja[] } = {};
    filteredKodeBelanjaList.forEach((k) => {
      const cleanKode = formatKodeIfDate(k.kode);
      const kClean = { ...k, kode: cleanKode };
      const groupName = k.jenis_belanja || 'Belanja Barang dan Jasa';
      if (!groups[groupName]) {
        groups[groupName] = [];
      }
      groups[groupName].push(kClean);
    });
    return groups;
  }, [filteredKodeBelanjaList]);

  const handleOpenAddModal = () => {
    const newId = `KEG-${Date.now().toString().slice(-4)}`;
    const initialBidang = bidangList[0];
    const initialKode = initialBidang ? formatKodeIfDate(initialBidang.kode) : '01.01.01';
    setFormKegiatan({
      id: newId,
      kode_kegiatan: initialKode,
      nama_kegiatan: initialBidang?.kegiatan || '',
      pagu: 0,
      pka: pkaList[0]?.nama || '',
      ketua_tpk: '',
      anggota_tpk_1: '',
      anggota_tpk_2: '',
    });
    const def = kodeBelanjaList[0];
    setFormBelanjaItems([
      {
        id: `BEL-${Date.now().toString().slice(-4)}-1`,
        kode_belanja: def ? formatKodeIfDate(def.kode) : '5.2.1.01',
        jenis_belanja: def?.jenis_belanja || 'Belanja Barang dan Jasa',
        uraian_belanja: def?.uraian_belanja || 'Belanja ATK dan Bahan Kantor',
        nilai: 0,
      },
    ]);
    setIsBidangDropdownOpen(false);
    setOpenBelanjaDropdownIndex(null);
    setBidangSearch('');
    setBelanjaSearch('');
    setFormError(null);
    setIsModalOpen(true);
  };

  // Pilih kode bidang: simpan hanya kodenya & isi otomatis nama kegiatan
  const handleSelectBidangItem = (b: Bidang) => {
    const cleanKode = formatKodeIfDate(b.kode);
    setFormKegiatan((prev) => ({
      ...prev,
      kode_kegiatan: cleanKode,
      nama_kegiatan: b.kegiatan || prev.nama_kegiatan,
    }));
    setIsBidangDropdownOpen(false);
    setBidangSearch('');
  };

  const handleAddBelanjaItem = () => {
    const def = kodeBelanjaList[0];
    setFormBelanjaItems((prev) => [
      ...prev,
      {
        id: `BEL-${Date.now().toString().slice(-4)}-${prev.length + 1}`,
        kode_belanja: def ? formatKodeIfDate(def.kode) : '',
        jenis_belanja: def?.jenis_belanja || '',
        uraian_belanja: def?.uraian_belanja || '',
        nilai: 0,
      },
    ]);
  };

  const handleRemoveBelanjaItem = (index: number) => {
    setFormBelanjaItems((prev) => prev.filter((_, i) => i !== index));
    if (openBelanjaDropdownIndex === index) {
      setOpenBelanjaDropdownIndex(null);
    }
  };

  // Pilih kode belanja: simpan kodenya & isi otomatis uraian belanja serta jenis belanja
  const handleSelectKodeBelanjaItem = (index: number, k: KodeBelanja) => {
    const cleanKode = formatKodeIfDate(k.kode);
    setFormBelanjaItems((prev) => {
      const copy = [...prev];
      copy[index] = {
        ...copy[index],
        kode_belanja: cleanKode,
        jenis_belanja: k.jenis_belanja || '',
        uraian_belanja: k.uraian_belanja || '',
      };
      return copy;
    });
    setOpenBelanjaDropdownIndex(null);
    setBelanjaSearch('');
  };

  const handleItemValueChange = (index: number, val: number) => {
    setFormBelanjaItems((prev) => {
      const copy = [...prev];
      copy[index].nilai = val;
      return copy;
    });
  };

  const totalFormBelanja = formBelanjaItems.reduce((acc, curr) => acc + (Number(curr.nilai) || 0), 0);
  const isOverPagu = totalFormBelanja > formKegiatan.pagu && formKegiatan.pagu > 0;
  const selisihLebih = totalFormBelanja - formKegiatan.pagu;

  const handleSaveKegiatan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formKegiatan.nama_kegiatan.trim()) {
      setFormError('Nama kegiatan wajib diisi.');
      return;
    }
    if (formKegiatan.pagu <= 0) {
      setFormError('Pagu anggaran harus lebih besar dari 0.');
      return;
    }

    setIsSaving(true);
    setFormError(null);

    try {
      const newKegiatan: Kegiatan = {
        id: formKegiatan.id,
        kode_kegiatan: formKegiatan.kode_kegiatan,
        nama_kegiatan: formKegiatan.nama_kegiatan,
        pagu: Number(formKegiatan.pagu),
        pka: formKegiatan.pka,
        ketua_tpk: formKegiatan.ketua_tpk,
        anggota_tpk_1: formKegiatan.anggota_tpk_1,
        anggota_tpk_2: formKegiatan.anggota_tpk_2,
        dibuat_oleh: currentUser?.nama || 'Operator PBJ',
        dibuat_pada: toDdMmYyyy(),
      };

      // 1. Simpan ke tab KEGIATAN
      await spreadsheetService.append('KEGIATAN', newKegiatan);

      // 2. Simpan setiap baris belanja ke tab KEGIATAN_BELANJA
      for (const item of formBelanjaItems) {
        if (item.nilai > 0 || item.uraian_belanja) {
          const belanjaRow: KegiatanBelanja = {
            id: item.id,
            kegiatan_id: newKegiatan.id,
            kode_belanja: item.kode_belanja,
            jenis_belanja: item.jenis_belanja,
            uraian_belanja: item.uraian_belanja,
            nilai: Number(item.nilai),
          };
          await spreadsheetService.append('KEGIATAN_BELANJA', belanjaRow);
        }
      }

      toastSuccess(
        `Kegiatan "${newKegiatan.nama_kegiatan}" dan ${formBelanjaItems.length} rincian belanja berhasil disimpan.`,
        'Kegiatan Tersimpan'
      );

      setIsModalOpen(false);
      await loadAllData();
      if (onRefreshData) onRefreshData();
    } catch (err: any) {
      const msg = `Gagal menyimpan kegiatan: ${err?.message || 'Koneksi terputus.'}`;
      setFormError(msg);
      toastError(msg);
    } finally {
      setIsSaving(false);
    }
  };

  const executeDeleteKegiatan = async (keg: Kegiatan) => {
    setIsDeleting(true);
    try {
      await spreadsheetService.delete('KEGIATAN', keg.id);
      // Delete child belanja items
      const childItems = belanjaList.filter((b) => b.kegiatan_id === keg.id);
      for (const child of childItems) {
        await spreadsheetService.delete('KEGIATAN_BELANJA', child.id);
      }
      setDeleteTarget(null);
      if (expandedKegiatanId === keg.id) {
        setExpandedKegiatanId(null);
      }
      toastSuccess(`Kegiatan "${keg.nama_kegiatan}" berhasil dihapus.`, 'Kegiatan Dihapus');
      await loadAllData();
      if (onRefreshData) onRefreshData();
    } catch (err: any) {
      toastError(
        `Gagal menghapus kegiatan "${keg.nama_kegiatan}": ${err?.message || 'Terjadi kesalahan.'}`,
        () => {
          void executeDeleteKegiatan(keg);
        }
      );
    } finally {
      setIsDeleting(false);
    }
  };

  const filteredKegiatan = useMemo(() => {
    if (!debouncedSearch.trim()) return kegiatanList;
    const q = debouncedSearch.toLowerCase().trim();
    return kegiatanList.filter(
      (k) =>
        k.nama_kegiatan.toLowerCase().includes(q) ||
        k.kode_kegiatan.toLowerCase().includes(q) ||
        (k.pka && k.pka.toLowerCase().includes(q)) ||
        (k.ketua_tpk && k.ketua_tpk.toLowerCase().includes(q))
    );
  }, [kegiatanList, debouncedSearch]);

  const totalPages = Math.max(1, Math.ceil(filteredKegiatan.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedKegiatan = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredKegiatan.slice(start, start + PAGE_SIZE);
  }, [filteredKegiatan, safePage]);

  const belanjaByKegiatanId = useMemo(() => {
    const map = new Map<string, KegiatanBelanja[]>();
    belanjaList.forEach((b) => {
      const existing = map.get(b.kegiatan_id) || [];
      existing.push(b);
      map.set(b.kegiatan_id, existing);
    });
    return map;
  }, [belanjaList]);

  return (
    <div className="space-y-5">
      {/* Header Bar */}
      <div className="pdw-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Kegiatan &amp; Rincian Belanja Desa</h2>
          <p className="text-sm text-slate-600 mt-1">
            Daftar kegiatan APBDes beserta pagu anggaran, Pejabat PKA, TPK, dan rincian belanja per rekening.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto shrink-0">
          <button
            type="button"
            onClick={() => setIsImportModalOpen(true)}
            className="btn-secondary"
          >
            <FileSpreadsheet className="w-4 h-4 text-[#1B4D3E]" aria-hidden="true" />
            <span>Impor Excel</span>
          </button>
          <button
            type="button"
            onClick={handleOpenAddModal}
            className="btn-primary"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Tambah Kegiatan Baru</span>
          </button>
        </div>
      </div>

      {/* Error State Banner */}
      {loadError && (
        <ErrorState
          title="Gagal Memuat Daftar Kegiatan"
          message={loadError}
          onRetry={() => {
            void loadAllData();
          }}
        />
      )}

      {/* Kegiatan List Card */}
      {isLoading && kegiatanList.length === 0 ? (
        <TableSkeleton rows={6} cols={5} />
      ) : (
        <div className="pdw-card overflow-hidden">
          {/* Toolbar Pencarian */}
          <div className="p-4 border-b border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <label htmlFor="kegiatan-search" className="sr-only">
                Cari kegiatan APBDes, kode kegiatan, atau nama PKA
              </label>
              <Search
                className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="kegiatan-search"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari kode, nama kegiatan, atau nama PKA..."
                className="w-full min-h-[44px] sm:min-h-[40px] pl-10 pr-9 py-2 bg-white border border-slate-300 rounded-[10px] text-sm text-slate-900 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#1B4D3E]/25 focus:border-[#1B4D3E] transition"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Hapus kata pencarian"
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-slate-500 hover:text-slate-800 rounded-md transition cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <p className="text-sm text-slate-600 num-tabular shrink-0">
              Total: <strong className="font-bold text-slate-900">{filteredKegiatan.length}</strong> kegiatan
            </p>
          </div>

          {filteredKegiatan.length === 0 ? (
            <EmptyState
              icon={<FolderKanban className="w-6 h-6" />}
              title={
                debouncedSearch.trim()
                  ? 'Kegiatan tidak ditemukan'
                  : 'Belum ada kegiatan yang tercatat'
              }
              description={
                debouncedSearch.trim()
                  ? `Tidak ada kegiatan yang cocok dengan kata kunci "${debouncedSearch}".`
                  : 'Silakan buat kegiatan pertama dengan memilih bidang APBDes dan menentukan pagu anggaran.'
              }
              action={
                debouncedSearch.trim() ? (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="btn-secondary"
                  >
                    Tampilkan Semua Kegiatan
                  </button>
                ) : (
                  <div className="flex flex-wrap items-center justify-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => setIsImportModalOpen(true)}
                      className="btn-secondary"
                    >
                      <FileSpreadsheet className="w-4 h-4 text-[#1B4D3E]" aria-hidden="true" />
                      <span>Impor dari Excel</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleOpenAddModal}
                      className="btn-primary"
                    >
                      <Plus className="w-4 h-4" aria-hidden="true" />
                      <span>Buat Kegiatan Sekarang</span>
                    </button>
                  </div>
                )
              }
            />
          ) : (
            <>
              {/* Tampilan Tabel Desktop (Sticky Header, Tanpa Scroll Mendatar di Laptop) */}
              <div className="hidden md:block max-h-[68vh] overflow-y-auto">
                <table className="w-full text-left border-collapse">
                  <thead className="sticky top-0 z-10 bg-slate-50 border-b border-slate-200 text-xs font-bold uppercase tracking-wide text-slate-600">
                    <tr>
                      <th className="px-4 py-3 w-[34%]">Kode &amp; Nama Kegiatan</th>
                      <th className="px-4 py-3 w-[20%]">PKA &amp; TPK</th>
                      <th className="px-4 py-3 text-right w-[15%]">Pagu Anggaran</th>
                      <th className="px-4 py-3 text-right w-[15%]">Rincian Belanja</th>
                      <th className="px-4 py-3 text-center w-[8%]">Status</th>
                      <th className="px-4 py-3 text-right w-[8%]">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-sm">
                    {paginatedKegiatan.map((keg) => {
                      const items = belanjaByKegiatanId.get(keg.id) || [];
                      const totalBelanjaKeg = items.reduce((acc, curr) => acc + (Number(curr.nilai) || 0), 0);
                      const isOver = totalBelanjaKeg > keg.pagu;
                      const isExpanded = expandedKegiatanId === keg.id;

                      return (
                        <React.Fragment key={keg.id}>
                          <tr className="hover:bg-slate-50/80 transition-colors align-top">
                            <td className="px-4 py-3.5">
                              <div className="flex flex-wrap items-center gap-2 mb-1">
                                <span className="px-2 py-0.5 bg-slate-100 border border-slate-200 rounded text-xs font-semibold text-slate-700 num-tabular">
                                  {formatKodeIfDate(keg.kode_kegiatan)}
                                </span>
                                <span className="text-xs text-slate-500">
                                  Dibuat {keg.dibuat_pada || '-'}
                                </span>
                              </div>
                              <p className="font-semibold text-slate-900 leading-snug">
                                {keg.nama_kegiatan}
                              </p>
                            </td>

                            <td className="px-4 py-3.5 text-sm">
                              <p className="text-slate-900 font-medium truncate" title={keg.pka || '-'}>
                                {keg.pka || '-'}
                              </p>
                              <p className="text-xs text-slate-600 mt-0.5 truncate" title={keg.ketua_tpk || '-'}>
                                TPK: {keg.ketua_tpk || '-'}
                              </p>
                            </td>

                            <td className="px-4 py-3.5 text-right font-bold text-slate-900 num-tabular whitespace-nowrap">
                              {formatRupiah(keg.pagu)}
                            </td>

                            <td className="px-4 py-3.5 text-right whitespace-nowrap">
                              <span
                                className={`font-bold num-tabular block ${
                                  isOver ? 'text-[#B91C1C]' : 'text-[#15803D]'
                                }`}
                              >
                                {formatRupiah(totalBelanjaKeg)}
                              </span>
                              <span className="text-xs text-slate-600 num-tabular">
                                {items.length} rekening
                              </span>
                            </td>

                            <td className="px-4 py-3.5 text-center">
                              {isOver ? (
                                <StatusBadge tone="danger" label="Melebihi Pagu" />
                              ) : (
                                <StatusBadge tone="success" label="Sesuai Pagu" />
                              )}
                            </td>

                            <td className="px-4 py-3.5">
                              <div className="flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setExpandedKegiatanId(isExpanded ? null : keg.id)}
                                  aria-expanded={isExpanded}
                                  aria-label={`${isExpanded ? 'Tutup' : 'Lihat'} rincian belanja ${keg.nama_kegiatan}`}
                                  title={isExpanded ? 'Tutup Rincian Belanja' : 'Lihat Rincian Belanja'}
                                  className="inline-flex items-center gap-1 min-h-[36px] px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold transition cursor-pointer whitespace-nowrap"
                                >
                                  <span>{isExpanded ? 'Tutup' : 'Rincian'}</span>
                                  {isExpanded ? (
                                    <ChevronDown className="w-3.5 h-3.5 text-slate-600" aria-hidden="true" />
                                  ) : (
                                    <ChevronRight className="w-3.5 h-3.5 text-slate-600" aria-hidden="true" />
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeleteTarget(keg)}
                                  aria-label={`Hapus kegiatan ${keg.nama_kegiatan}`}
                                  title={`Hapus kegiatan ${keg.nama_kegiatan}`}
                                  className="inline-flex items-center justify-center min-h-[36px] min-w-[36px] p-2 text-slate-600 hover:text-[#B91C1C] hover:bg-[#FEF2F2] border border-transparent hover:border-[#FECACA] rounded-lg transition cursor-pointer"
                                >
                                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                                </button>
                              </div>
                            </td>
                          </tr>

                          {/* Peringatan Melebihi Pagu */}
                          {isOver && (
                            <tr className="bg-[#FEF2F2]/70">
                              <td colSpan={6} className="px-4 py-2.5">
                                <div className="flex items-center gap-2 text-xs text-[#991B1B] font-medium">
                                  <AlertTriangle className="w-4 h-4 text-[#B91C1C] shrink-0" aria-hidden="true" />
                                  <span>
                                    Total rincian belanja ({formatRupiah(totalBelanjaKeg)}) melebihi pagu kegiatan (
                                    {formatRupiah(keg.pagu)}) sebesar{' '}
                                    <strong className="num-tabular">{formatRupiah(totalBelanjaKeg - keg.pagu)}</strong>.
                                  </span>
                                </div>
                              </td>
                            </tr>
                          )}

                          {/* Baris Rincian Belanja Terbuka */}
                          {isExpanded && (
                            <tr className="bg-slate-50/90">
                              <td colSpan={6} className="px-5 py-4">
                                <div className="bg-white border border-slate-200 rounded-xl p-4">
                                  <h4 className="text-sm font-bold text-slate-900 mb-3 flex items-center gap-2">
                                    <Receipt className="w-4 h-4 text-[#1B4D3E]" aria-hidden="true" />
                                    <span>Rincian Belanja Kegiatan</span>
                                    <span className="text-xs font-normal text-slate-600">
                                      ({items.length} rekening)
                                    </span>
                                  </h4>

                                  {items.length === 0 ? (
                                    <p className="text-sm text-slate-600 italic">
                                      Belum ada rincian belanja untuk kegiatan ini.
                                    </p>
                                  ) : (
                                    <table className="w-full text-sm">
                                      <thead className="text-xs uppercase text-slate-600 font-semibold border-b border-slate-200 bg-slate-50">
                                        <tr>
                                          <th className="py-2 px-3 text-left">Kode Rekening</th>
                                          <th className="py-2 px-3 text-left">Jenis Belanja</th>
                                          <th className="py-2 px-3 text-left">Uraian Rekening Belanja</th>
                                          <th className="py-2 px-3 text-right">Nilai Anggaran</th>
                                        </tr>
                                      </thead>
                                      <tbody className="divide-y divide-slate-100">
                                        {items.map((b) => (
                                          <tr key={b.id}>
                                            <td className="py-2.5 px-3 font-semibold text-slate-700 num-tabular whitespace-nowrap">
                                              {formatKodeIfDate(b.kode_belanja)}
                                            </td>
                                            <td className="py-2.5 px-3 text-slate-600">{b.jenis_belanja}</td>
                                            <td className="py-2.5 px-3 font-medium text-slate-900">{b.uraian_belanja}</td>
                                            <td className="py-2.5 px-3 text-right font-bold text-slate-900 num-tabular whitespace-nowrap">
                                              {formatRupiah(b.nilai)}
                                            </td>
                                          </tr>
                                        ))}
                                      </tbody>
                                    </table>
                                  )}
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Tampilan Kartu Mobile (< md) */}
              <div className="md:hidden divide-y divide-slate-200">
                {paginatedKegiatan.map((keg) => {
                  const items = belanjaByKegiatanId.get(keg.id) || [];
                  const totalBelanjaKeg = items.reduce((acc, curr) => acc + (Number(curr.nilai) || 0), 0);
                  const isOver = totalBelanjaKeg > keg.pagu;
                  const isExpanded = expandedKegiatanId === keg.id;

                  return (
                    <div key={keg.id} className="p-4 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <span className="inline-block px-2 py-0.5 bg-slate-100 border border-slate-200 rounded text-xs font-semibold text-slate-700 num-tabular mb-1">
                            {formatKodeIfDate(keg.kode_kegiatan)}
                          </span>
                          <h3 className="text-sm font-bold text-slate-900 leading-snug">
                            {keg.nama_kegiatan}
                          </h3>
                        </div>
                        {isOver ? (
                          <StatusBadge tone="danger" label="Melebihi Pagu" />
                        ) : (
                          <StatusBadge tone="success" label="Sesuai Pagu" />
                        )}
                      </div>

                      <div className="text-xs text-slate-600 space-y-1">
                        <p>
                          PKA: <strong className="text-slate-900">{keg.pka || '-'}</strong>
                        </p>
                        <p>
                          Ketua TPK: <strong className="text-slate-900">{keg.ketua_tpk || '-'}</strong>
                          {keg.anggota_tpk_1 ? ` · Anggota: ${keg.anggota_tpk_1}` : ''}
                        </p>
                      </div>

                      <div className="grid grid-cols-2 gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200">
                        <div>
                          <span className="text-xs text-slate-600 block">Pagu Anggaran</span>
                          <span className="text-sm font-bold text-slate-900 num-tabular">
                            {formatRupiah(keg.pagu)}
                          </span>
                        </div>
                        <div className="text-right">
                          <span className="text-xs text-slate-600 block">
                            Rincian ({items.length})
                          </span>
                          <span
                            className={`text-sm font-bold num-tabular ${
                              isOver ? 'text-[#B91C1C]' : 'text-[#15803D]'
                            }`}
                          >
                            {formatRupiah(totalBelanjaKeg)}
                          </span>
                        </div>
                      </div>

                      {isOver && (
                        <div className="p-3 bg-[#FEF2F2] border border-[#FECACA] rounded-xl text-xs text-[#991B1B] flex items-start gap-2">
                          <AlertTriangle className="w-4 h-4 text-[#B91C1C] shrink-0 mt-0.5" aria-hidden="true" />
                          <span>
                            Total rincian belanja melebihi pagu sebesar{' '}
                            <strong className="num-tabular">{formatRupiah(totalBelanjaKeg - keg.pagu)}</strong>.
                          </span>
                        </div>
                      )}

                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setExpandedKegiatanId(isExpanded ? null : keg.id)}
                          aria-expanded={isExpanded}
                          aria-label={`${isExpanded ? 'Tutup' : 'Lihat'} rincian belanja ${keg.nama_kegiatan}`}
                          className="btn-secondary flex-1 min-h-[44px]"
                        >
                          <span>{isExpanded ? 'Tutup Rincian' : 'Lihat Rincian'}</span>
                          {isExpanded ? (
                            <ChevronDown className="w-4 h-4" aria-hidden="true" />
                          ) : (
                            <ChevronRight className="w-4 h-4" aria-hidden="true" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(keg)}
                          aria-label={`Hapus kegiatan ${keg.nama_kegiatan}`}
                          className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3.5 rounded-[10px] border border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C] text-sm font-semibold hover:bg-[#FEE2E2] transition cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                          <span>Hapus</span>
                        </button>
                      </div>

                      {isExpanded && (
                        <div className="pt-2 space-y-2">
                          <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wide flex items-center gap-1.5">
                            <Receipt className="w-3.5 h-3.5 text-[#1B4D3E]" aria-hidden="true" />
                            <span>Rincian Belanja ({items.length})</span>
                          </h4>
                          {items.length === 0 ? (
                            <p className="text-sm text-slate-600 italic">Belum ada rincian belanja.</p>
                          ) : (
                            <div className="space-y-2">
                              {items.map((b) => (
                                <div
                                  key={b.id}
                                  className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-1"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="text-xs font-semibold text-slate-700 num-tabular">
                                      {formatKodeIfDate(b.kode_belanja)}
                                    </span>
                                    <span className="text-sm font-bold text-slate-900 num-tabular">
                                      {formatRupiah(b.nilai)}
                                    </span>
                                  </div>
                                  <p className="text-sm font-medium text-slate-900">{b.uraian_belanja}</p>
                                  <p className="text-xs text-slate-600">{b.jenis_belanja}</p>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <Pagination
                currentPage={safePage}
                totalItems={filteredKegiatan.length}
                pageSize={PAGE_SIZE}
                onPageChange={setCurrentPage}
                itemLabel="kegiatan"
              />
            </>
          )}
        </div>
      )}

      {/* Modal Tambah Kegiatan */}
      {isModalOpen && (
        <div
          className="fixed inset-0 bg-slate-900/60 backdrop-blur-[2px] flex items-center justify-center z-50 p-2 sm:p-4 md:p-6 overflow-hidden"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-kegiatan-title"
        >
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-4xl w-full max-h-[92vh] flex flex-col overflow-hidden">
            {/* Header */}
            <div className="px-5 sm:px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-white shrink-0">
              <div>
                <h3 id="modal-kegiatan-title" className="text-base sm:text-lg font-bold text-slate-900">
                  Input Kegiatan &amp; Pagu APBDes
                </h3>
                <p className="text-sm text-slate-600 mt-0.5">
                  Lengkapi data kegiatan APBDes dan rincian belanja per rekening.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                disabled={isSaving}
                aria-label="Tutup formulir kegiatan"
                className="min-w-[40px] min-h-[40px] rounded-lg flex items-center justify-center text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition cursor-pointer"
                title="Tutup"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveKegiatan} className="flex flex-col flex-1 min-h-0 overflow-hidden">
              <div className="p-5 sm:p-6 space-y-5 text-sm overflow-y-auto flex-1 overscroll-contain">
                {formError && (
                  <div
                    role="alert"
                    className="p-3.5 bg-[#FEF2F2] border border-[#FECACA] rounded-xl text-[#991B1B] text-sm flex items-start gap-2.5"
                  >
                    <AlertTriangle className="w-5 h-5 text-[#B91C1C] shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{formError}</span>
                  </div>
                )}

                {/* Over Pagu Real-Time Warning */}
                {isOverPagu && (
                  <div
                    role="alert"
                    className="p-3.5 bg-[#FEF2F2] border border-[#FECACA] rounded-xl text-[#991B1B] text-sm flex items-start gap-2.5"
                  >
                    <AlertTriangle className="w-5 h-5 text-[#B91C1C] shrink-0 mt-0.5" aria-hidden="true" />
                    <div>
                      <p className="font-bold text-[#991B1B]">Peringatan: Total Belanja Melebihi Pagu</p>
                      <p className="mt-0.5">
                        Total rincian belanja ({formatRupiah(totalFormBelanja)}) melebihi pagu kegiatan (
                        {formatRupiah(formKegiatan.pagu)}) sebesar{' '}
                        <strong className="num-tabular">{formatRupiah(selisihLebih)}</strong>.
                      </p>
                    </div>
                  </div>
                )}

                {/* Bidang & Nama Kegiatan */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
                  <div className="sm:col-span-4 relative code-dropdown-container">
                    <label htmlFor="keg-kode-btn" className="block text-sm font-semibold text-slate-700 mb-1.5">
                      Kode Bidang <span className="text-[#B91C1C]">*</span>
                    </label>
                    <button
                      id="keg-kode-btn"
                      type="button"
                      onClick={() => {
                        setIsBidangDropdownOpen(!isBidangDropdownOpen);
                        setOpenBelanjaDropdownIndex(null);
                      }}
                      aria-expanded={isBidangDropdownOpen}
                      className="w-full min-h-[44px] sm:min-h-[40px] px-3 py-2 border border-slate-300 rounded-[10px] text-sm bg-white flex items-center justify-between text-left hover:border-[#1B4D3E] focus:outline-none focus:ring-2 focus:ring-[#1B4D3E]/25 transition cursor-pointer"
                    >
                      <span className="font-bold text-slate-900 num-tabular">
                        {formatKodeIfDate(formKegiatan.kode_kegiatan) || 'Pilih Kode'}
                      </span>
                      <ChevronDown
                        className={`w-4 h-4 text-slate-500 shrink-0 transition-transform ${
                          isBidangDropdownOpen ? 'rotate-180 text-[#1B4D3E]' : ''
                        }`}
                        aria-hidden="true"
                      />
                    </button>

                    {isBidangDropdownOpen && (
                      <div className="absolute left-0 mt-1 w-full sm:w-96 bg-white border border-slate-200 rounded-xl shadow-xl z-50 overflow-hidden text-sm">
                        <div className="p-2.5 border-b border-slate-200 bg-slate-50">
                          <div className="relative">
                            <Search
                              className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2"
                              aria-hidden="true"
                            />
                            <input
                              type="text"
                              autoFocus
                              value={bidangSearch}
                              onChange={(e) => setBidangSearch(e.target.value)}
                              placeholder="Cari kode atau nama kegiatan APBDes..."
                              aria-label="Cari kode bidang APBDes"
                              className="w-full pl-9 pr-3 py-2 bg-white border border-slate-300 rounded-lg text-sm text-slate-900 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#1B4D3E]/25"
                            />
                          </div>
                        </div>

                        <div className="max-h-60 overflow-y-auto divide-y divide-slate-100">
                          {filteredBidangList.length === 0 ? (
                            <div className="p-4 text-center text-slate-600">Tidak ada kode yang cocok</div>
                          ) : (
                            Object.entries(filteredBidangGrouped).map(([groupName, items]) => (
                              <div key={groupName}>
                                <div className="px-3 py-2 bg-slate-100 text-xs font-bold text-slate-700">
                                  {groupName}
                                </div>
                                {items.map((b, idx) => {
                                  const cleanKode = formatKodeIfDate(b.kode);
                                  const isSelected = formatKodeIfDate(formKegiatan.kode_kegiatan) === cleanKode;
                                  return (
                                    <button
                                      key={b.id || `${cleanKode}-${idx}`}
                                      type="button"
                                      onClick={() => handleSelectBidangItem(b)}
                                      className={`w-full text-left p-3 hover:bg-[#ECFDF5] flex items-start gap-2.5 transition cursor-pointer ${
                                        isSelected ? 'bg-[#ECFDF5] text-[#143E32] font-semibold' : 'text-slate-800'
                                      }`}
                                    >
                                      <span className="font-bold text-xs px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-900 shrink-0 num-tabular">
                                        {cleanKode}
                                      </span>
                                      <div className="flex-1 min-w-0">
                                        <p className="font-medium text-sm leading-snug line-clamp-2">{b.kegiatan}</p>
                                        {b.sub_bidang && (
                                          <p className="text-xs text-slate-600 mt-0.5 truncate">{b.sub_bidang}</p>
                                        )}
                                      </div>
                                      {isSelected && (
                                        <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0 mt-0.5" aria-hidden="true" />
                                      )}
                                    </button>
                                  );
                                })}
                              </div>
                            ))
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="sm:col-span-8">
                    <label htmlFor="keg-nama" className="block text-sm font-semibold text-slate-700 mb-1.5">
                      Nama Kegiatan APBDes <span className="text-[#B91C1C]">*</span>
                    </label>
                    <input
                      id="keg-nama"
                      type="text"
                      required
                      value={formKegiatan.nama_kegiatan}
                      onChange={(e) => setFormKegiatan({ ...formKegiatan, nama_kegiatan: e.target.value })}
                      placeholder="Nama kegiatan APBDes (terisi otomatis, tetap dapat diubah)"
                      className="w-full min-h-[44px] sm:min-h-[40px] px-3 py-2 border border-slate-300 rounded-[10px] text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-[#1B4D3E]/25 focus:border-[#1B4D3E]"
                    />
                  </div>
                </div>

                {/* Pagu & PKA */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="keg-pagu" className="block text-sm font-semibold text-slate-700 mb-1.5">
                      Pagu Anggaran Kegiatan (Rp) <span className="text-[#B91C1C]">*</span>
                    </label>
                    <input
                      id="keg-pagu"
                      type="number"
                      min="1"
                      required
                      value={formKegiatan.pagu || ''}
                      onChange={(e) => setFormKegiatan({ ...formKegiatan, pagu: Number(e.target.value) })}
                      placeholder="Contoh: 50000000"
                      className="w-full min-h-[44px] sm:min-h-[40px] px-3 py-2 border border-slate-300 rounded-[10px] text-sm font-bold text-slate-900 num-tabular bg-white focus:outline-none focus:ring-2 focus:ring-[#1B4D3E]/25 focus:border-[#1B4D3E]"
                    />
                    <span className="text-xs text-slate-600 mt-1 block num-tabular">
                      Pratinjau: {formatRupiah(formKegiatan.pagu)}
                    </span>
                  </div>

                  <div>
                    <label htmlFor="keg-pka" className="block text-sm font-semibold text-slate-700 mb-1.5">
                      PKA (Pelaksana Kegiatan Anggaran) <span className="text-[#B91C1C]">*</span>
                    </label>
                    <select
                      id="keg-pka"
                      value={formKegiatan.pka}
                      onChange={(e) => setFormKegiatan({ ...formKegiatan, pka: e.target.value })}
                      className="w-full min-h-[44px] sm:min-h-[40px] px-3 py-2 border border-slate-300 rounded-[10px] text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-[#1B4D3E]/25 focus:border-[#1B4D3E]"
                    >
                      {pkaList.map((p) => (
                        <option key={p.id} value={p.nama}>
                          {p.nama} ({p.jabatan})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* TPK Section */}
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
                  <h4 className="font-bold text-slate-800 text-xs uppercase tracking-wider">
                    Tim Pelaksana Kegiatan (TPK)
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label htmlFor="keg-ketua-tpk" className="block text-xs font-semibold text-slate-700 mb-1">
                        Ketua TPK
                      </label>
                      <input
                        id="keg-ketua-tpk"
                        type="text"
                        value={formKegiatan.ketua_tpk}
                        onChange={(e) => setFormKegiatan({ ...formKegiatan, ketua_tpk: e.target.value })}
                        placeholder="Nama Ketua TPK"
                        className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white text-slate-900"
                      />
                    </div>
                    <div>
                      <label htmlFor="keg-anggota-1" className="block text-xs font-semibold text-slate-700 mb-1">
                        Anggota TPK 1
                      </label>
                      <input
                        id="keg-anggota-1"
                        type="text"
                        value={formKegiatan.anggota_tpk_1}
                        onChange={(e) => setFormKegiatan({ ...formKegiatan, anggota_tpk_1: e.target.value })}
                        placeholder="Nama Anggota 1"
                        className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white text-slate-900"
                      />
                    </div>
                    <div>
                      <label htmlFor="keg-anggota-2" className="block text-xs font-semibold text-slate-700 mb-1">
                        Anggota TPK 2
                      </label>
                      <input
                        id="keg-anggota-2"
                        type="text"
                        value={formKegiatan.anggota_tpk_2}
                        onChange={(e) => setFormKegiatan({ ...formKegiatan, anggota_tpk_2: e.target.value })}
                        placeholder="Nama Anggota 2"
                        className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white text-slate-900"
                      />
                    </div>
                  </div>
                </div>

                {/* Dynamic Belanja Rows */}
                <div className="pt-1 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <h4 className="font-bold text-slate-900 text-sm">Rincian Belanja Kegiatan</h4>
                      <p className="text-xs text-slate-600">
                        Pilih kode rekening belanja (uraian terisi otomatis) lalu masukkan nominal pagu.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleAddBelanjaItem}
                      className="btn-secondary self-start sm:self-auto text-xs"
                    >
                      <Plus className="w-4 h-4" aria-hidden="true" />
                      <span>Tambah Baris Belanja</span>
                    </button>
                  </div>

                  {/* Header kolom rincian belanja (desktop) */}
                  <div className="hidden sm:grid sm:grid-cols-[28px_140px_1fr_160px_40px] gap-2.5 px-3 py-2 text-xs font-semibold text-slate-600 bg-slate-100 rounded-t-xl border border-b-0 border-slate-200">
                    <div className="text-center">#</div>
                    <div>Kode Rekening</div>
                    <div>Uraian Belanja</div>
                    <div>Nominal (Rp)</div>
                    <div className="text-center">Aksi</div>
                  </div>

                  <div className="space-y-2.5">
                    {formBelanjaItems.map((item, idx) => (
                      <div
                        key={item.id}
                        className="p-3 bg-slate-50/70 border border-slate-200 rounded-xl flex flex-col sm:grid sm:grid-cols-[28px_140px_1fr_160px_40px] sm:items-center gap-2.5"
                      >
                        <span className="text-slate-600 font-bold text-xs sm:text-center num-tabular">
                          {idx + 1}.
                        </span>

                        {/* Kode Belanja */}
                        <div className="relative code-dropdown-container w-full">
                          <label className="sm:hidden block text-xs font-semibold text-slate-700 mb-1">
                            Kode Rekening
                          </label>
                          <button
                            type="button"
                            onClick={() => {
                              setOpenBelanjaDropdownIndex(openBelanjaDropdownIndex === idx ? null : idx);
                              setIsBidangDropdownOpen(false);
                            }}
                            aria-label={`Pilih kode rekening belanja baris ${idx + 1}`}
                            className="w-full min-h-[44px] sm:min-h-[38px] px-2.5 py-1.5 border border-slate-300 rounded-lg text-sm bg-white flex items-center justify-between text-left hover:border-[#1B4D3E] focus:outline-none focus:ring-2 focus:ring-[#1B4D3E]/25 transition cursor-pointer"
                          >
                            <span className="font-bold text-slate-900 num-tabular">
                              {formatKodeIfDate(item.kode_belanja) || 'Pilih Kode'}
                            </span>
                            <ChevronDown
                              className={`w-4 h-4 text-slate-500 shrink-0 transition-transform ${
                                openBelanjaDropdownIndex === idx ? 'rotate-180 text-[#1B4D3E]' : ''
                              }`}
                              aria-hidden="true"
                            />
                          </button>

                          {openBelanjaDropdownIndex === idx && (
                            <div className="absolute left-0 mt-1 w-full sm:w-96 bg-white border border-slate-200 rounded-xl shadow-xl z-50 overflow-hidden text-sm">
                              <div className="p-2.5 border-b border-slate-200 bg-slate-50">
                                <div className="relative">
                                  <Search
                                    className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2"
                                    aria-hidden="true"
                                  />
                                  <input
                                    type="text"
                                    autoFocus
                                    value={belanjaSearch}
                                    onChange={(e) => setBelanjaSearch(e.target.value)}
                                    placeholder="Cari kode atau uraian belanja..."
                                    aria-label="Cari kode rekening belanja"
                                    className="w-full pl-9 pr-3 py-2 bg-white border border-slate-300 rounded-lg text-sm text-slate-900 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#1B4D3E]/25"
                                  />
                                </div>
                              </div>

                              <div className="max-h-56 overflow-y-auto divide-y divide-slate-100">
                                {filteredKodeBelanjaList.length === 0 ? (
                                  <div className="p-4 text-center text-slate-600">Tidak ada kode yang cocok</div>
                                ) : (
                                  Object.entries(filteredBelanjaGrouped).map(([groupName, items]) => (
                                    <div key={groupName}>
                                      <div className="px-3 py-1.5 bg-slate-100 text-xs font-bold text-slate-700">
                                        {groupName}
                                      </div>
                                      {items.map((k, kIdx) => {
                                        const cleanKode = formatKodeIfDate(k.kode);
                                        const isSelected = formatKodeIfDate(item.kode_belanja) === cleanKode;
                                        return (
                                          <button
                                            key={k.id || `${cleanKode}-${kIdx}`}
                                            type="button"
                                            onClick={() => handleSelectKodeBelanjaItem(idx, k)}
                                            className={`w-full text-left p-2.5 hover:bg-[#ECFDF5] flex items-start gap-2.5 transition cursor-pointer ${
                                              isSelected
                                                ? 'bg-[#ECFDF5] text-[#143E32] font-semibold'
                                                : 'text-slate-800'
                                            }`}
                                          >
                                            <span className="font-bold text-xs px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-900 shrink-0 num-tabular">
                                              {cleanKode}
                                            </span>
                                            <div className="flex-1 min-w-0">
                                              <p className="font-medium text-sm leading-snug line-clamp-2">
                                                {k.uraian_belanja}
                                              </p>
                                            </div>
                                            {isSelected && (
                                              <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0 mt-0.5" aria-hidden="true" />
                                            )}
                                          </button>
                                        );
                                      })}
                                    </div>
                                  ))
                                )}
                              </div>
                            </div>
                          )}
                        </div>

                        {/* Uraian Belanja */}
                        <div className="w-full">
                          <label htmlFor={`bel-uraian-${idx}`} className="sm:hidden block text-xs font-semibold text-slate-700 mb-1">
                            Uraian Belanja
                          </label>
                          <input
                            id={`bel-uraian-${idx}`}
                            type="text"
                            value={item.uraian_belanja}
                            onChange={(e) => {
                              const copy = [...formBelanjaItems];
                              copy[idx].uraian_belanja = e.target.value;
                              setFormBelanjaItems(copy);
                            }}
                            placeholder="Uraian rekening belanja"
                            className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-1.5 border border-slate-300 rounded-lg text-sm bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#1B4D3E]/25"
                          />
                        </div>

                        {/* Nominal */}
                        <div className="w-full">
                          <label htmlFor={`bel-nilai-${idx}`} className="sm:hidden block text-xs font-semibold text-slate-700 mb-1">
                            Nominal (Rp)
                          </label>
                          <input
                            id={`bel-nilai-${idx}`}
                            type="number"
                            min="0"
                            value={item.nilai || ''}
                            onChange={(e) => handleItemValueChange(idx, Number(e.target.value))}
                            placeholder="Nilai (Rp)"
                            className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-1.5 border border-slate-300 rounded-lg text-sm font-bold bg-white text-slate-900 num-tabular focus:outline-none focus:ring-2 focus:ring-[#1B4D3E]/25"
                          />
                        </div>

                        {/* Tombol Hapus Baris */}
                        <div className="flex justify-end sm:justify-center">
                          {formBelanjaItems.length > 1 ? (
                            <button
                              type="button"
                              onClick={() => handleRemoveBelanjaItem(idx)}
                              aria-label={`Hapus baris belanja nomor ${idx + 1}`}
                              title="Hapus baris belanja"
                              className="min-w-[40px] min-h-[40px] sm:min-w-[36px] sm:min-h-[36px] inline-flex items-center justify-center text-slate-500 hover:text-[#B91C1C] hover:bg-[#FEF2F2] rounded-lg transition cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" aria-hidden="true" />
                            </button>
                          ) : (
                            <div className="w-8" />
                          )}
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Subtotal summary */}
                  <div className="p-3.5 bg-slate-100 border border-slate-200 rounded-xl flex items-center justify-between text-sm">
                    <span className="font-semibold text-slate-700">Total Rincian Belanja:</span>
                    <div className="text-right">
                      <span
                        className={`text-base font-bold num-tabular block ${
                          isOverPagu ? 'text-[#B91C1C]' : 'text-slate-900'
                        }`}
                      >
                        {formatRupiah(totalFormBelanja)}
                      </span>
                      <span className="text-xs text-slate-600 block num-tabular">
                        dari Pagu {formatRupiah(formKegiatan.pagu)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Form Footer */}
              <div className="px-5 sm:px-6 py-4 border-t border-slate-200 bg-slate-50 shrink-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="text-sm text-slate-600">
                  <span>Pagu: </span>
                  <strong className="text-[#1B4D3E] font-bold num-tabular">
                    {formatRupiah(formKegiatan.pagu)}
                  </strong>
                </div>
                <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    disabled={isSaving}
                    className="btn-secondary"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={isSaving}
                    className="btn-primary"
                  >
                    <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                    <span>{isSaving ? 'Menyimpan...' : 'Simpan Kegiatan & Belanja'}</span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Dialog Konfirmasi Hapus Kegiatan */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus Kegiatan APBDes?"
        description="Kegiatan beserta seluruh rincian belanjanya akan dihapus dari Basis Data Cloud. Tindakan ini tidak dapat dibatalkan."
        itemName={
          deleteTarget
            ? `${formatKodeIfDate(deleteTarget.kode_kegiatan)} — ${deleteTarget.nama_kegiatan}`
            : undefined
        }
        confirmLabel="Ya, Hapus Kegiatan"
        cancelLabel="Batal"
        variant="danger"
        isLoading={isDeleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            void executeDeleteKegiatan(deleteTarget);
          }
        }}
      />

      {/* Modal Impor Kegiatan & Pagu dari Excel */}
      <KegiatanImportModal
        open={isImportModalOpen}
        existingKegiatan={kegiatanList}
        bidangList={bidangList}
        pkaList={pkaList}
        kodeBelanjaList={kodeBelanjaList}
        createdBy={currentUser?.nama || 'Operator PBJ'}
        onClose={() => setIsImportModalOpen(false)}
        onImported={async () => {
          await loadAllData();
          if (onRefreshData) onRefreshData();
        }}
      />
    </div>
  );
};

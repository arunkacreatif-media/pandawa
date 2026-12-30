/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo, useCallback, lazy, Suspense } from 'react';
import {
  Kegiatan,
  KegiatanBelanja,
  Penyedia,
  KodeBelanja,
  Satuan,
  Pejabat,
  Transaksi,
  TransaksiItem,
  Pengadaan,
  ProfilDesa,
  Desa,
  MetodePengadaan,
} from '../../types/pbj';
import { spreadsheetService, formatKodeIfDate } from '../../services/spreadsheet';
import {
  formatRupiah,
  formatRibuan,
  parseRupiah,
  namaHari,
  tanggalHuruf,
  formatTanggalIndonesia,
  toDdMmYyyy,
  isoToDdMmYyyy,
  ddMmYyyyToIso,
  isTanggalLebihLampau,
  hitungJadwalDokumenPp,
} from '../../utils/formatters';
import {
  ShoppingCart,
  Plus,
  Trash2,
  Printer,
  CheckCircle2,
  AlertTriangle,
  Search,
  FileText,
  UserCheck,
  Clock,
  Sparkles,
  Layers,
  X,
} from 'lucide-react';
import { DetailTransaksiView } from './DetailTransaksiView';
import { StatusBadge } from '../ui/StatusBadge';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { useToast } from '../ui/ToastContext';
import { TableSkeleton } from '../ui/Skeleton';
import { EmptyState, ErrorState } from '../ui/EmptyState';
import { Pagination } from '../ui/Pagination';
import { useDebounce } from '../../hooks/useDebounce';

const PembelianLangsungPrintModal = lazy(() =>
  import('../Cetak/PembelianLangsungPrint').then((m) => ({ default: m.PembelianLangsungPrintModal }))
);
const PermintaanPenawaranPrintModal = lazy(() =>
  import('../Cetak/PermintaanPenawaranPrint').then((m) => ({
    default: m.PermintaanPenawaranPrintModal,
  }))
);

interface PengadaanViewProps {
  profilDesa: ProfilDesa;
  onPrintPengadaan: (pengadaan: Pengadaan) => void;
  onRefreshData?: () => void;
}

const PAGE_SIZE = 10;

export const PengadaanView: React.FC<PengadaanViewProps> = ({
  profilDesa,
  onPrintPengadaan,
  onRefreshData,
}) => {
  const { toastSuccess, toastError } = useToast();
  const [pengadaanList, setPengadaanList] = useState<Pengadaan[]>([]);
  const [transaksiList, setTransaksiList] = useState<Transaksi[]>([]);
  const [pengadaanItemList, setPengadaanItemList] = useState<TransaksiItem[]>([]);
  const [kegiatanList, setKegiatanList] = useState<Kegiatan[]>([]);
  const [kegiatanBelanjaList, setKegiatanBelanjaList] = useState<KegiatanBelanja[]>([]);
  const [kodeBelanjaList, setKodeBelanjaList] = useState<KodeBelanja[]>([]);
  const [penyediaList, setPenyediaList] = useState<Penyedia[]>([]);
  const [satuanList, setSatuanList] = useState<Satuan[]>([]);
  const [pejabatList, setPejabatList] = useState<Pejabat[]>([]);
  const [desaInfo, setDesaInfo] = useState<Desa | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const debouncedSearch = useDebounce(searchQuery, 250);
  const [currentPage, setCurrentPage] = useState(1);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [selectedPengadaanDetail, setSelectedPengadaanDetail] = useState<Pengadaan | null>(null);
  const [activeDetailTransaksiId, setActiveDetailTransaksiId] = useState<string | null>(null);
  const [plPrintPengadaan, setPlPrintPengadaan] = useState<Pengadaan | null>(null);
  const [ppPrintPengadaan, setPpPrintPengadaan] = useState<Pengadaan | null>(null);
  const [voidTarget, setVoidTarget] = useState<Pengadaan | null>(null);
  const [isVoiding, setIsVoiding] = useState(false);

  // Form State for Modal Overhaul (14 Points)
  const [metode, setMetode] = useState<MetodePengadaan>('PERMINTAAN_PENAWARAN');
  const [nomorPreview, setNomorPreview] = useState<string>('');
  const [nomorUrutPreview, setNomorUrutPreview] = useState<number>(1);
  const [tanggalPengadaan, setTanggalPengadaan] = useState<string>(toDdMmYyyy());
  const [selectedKegiatanId, setSelectedKegiatanId] = useState<string>('');
  const [selectedRekeningId, setSelectedRekeningId] = useState<string>('');
  const [namaPekerjaan, setNamaPekerjaan] = useState<string>('');
  const [uraianJenisBelanja, setUraianJenisBelanja] = useState<string>('');
  const [jenisBelanja, setJenisBelanja] = useState<string>('Belanja Modal');
  const [batasPutusHari, setBatasPutusHari] = useState<number>(15);
  const [selectedPenyediaId, setSelectedPenyediaId] = useState<string>('');
  const [selectedPkaId, setSelectedPkaId] = useState<string>('');
  const [selectedKepalaDesaId, setSelectedKepalaDesaId] = useState<string>('');
  const [selectedKetuaTpkId, setSelectedKetuaTpkId] = useState<string>('');
  const [selectedSekretarisTpkId, setSelectedSekretarisTpkId] = useState<string>('');
  const [anggotaTpkIds, setAnggotaTpkIds] = useState<string[]>(['']);
  const [nomorSkTpk, setNomorSkTpk] = useState<string>('');
  const [tanggalSkTpk, setTanggalSkTpk] = useState<string>('');
  const [jangkaWaktuHari, setJangkaWaktuHari] = useState<number>(30);
  const [dendaPersen, setDendaPersen] = useState<number>(0.1);
  const [dendaMode, setDendaMode] = useState<'PERMIL' | 'PERSEN'>('PERMIL');
  const [dendaNilai, setDendaNilai] = useState<number>(1);

  // Dynamic Items State
  const [formItems, setFormItems] = useState<
    Array<{
      id: string;
      uraian: string;
      volume: number;
      satuan: string;
      harga_satuan_str: string;
      harga_negosiasi_str: string;
      spesifikasi: string;
      minggu_kirim: string[]; // e.g. ['1', '2']
    }>
  >([]);

  // Load master data
  const loadAllData = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const [peng, trans, items, keg, kegBel, peny, sat, kod, pej, desa] = await Promise.all([
        spreadsheetService.read<Pengadaan>('PENGADAAN'),
        spreadsheetService.read<Transaksi>('TRANSAKSI'),
        spreadsheetService.read<TransaksiItem>('PENGADAAN_ITEM'),
        spreadsheetService.read<Kegiatan>('KEGIATAN'),
        spreadsheetService.read<KegiatanBelanja>('KEGIATAN_BELANJA'),
        spreadsheetService.read<Penyedia>('PENYEDIA'),
        spreadsheetService.read<Satuan>('SATUAN'),
        spreadsheetService.read<KodeBelanja>('KODE_BELANJA'),
        spreadsheetService.read<Pejabat>('PEJABAT'),
        spreadsheetService.read<Desa>('DESA'),
      ]);

      setPengadaanList(peng);
      setTransaksiList(trans);
      setPengadaanItemList(items);
      setKegiatanList(keg);
      setKegiatanBelanjaList(kegBel);
      setPenyediaList(peny);
      setSatuanList(sat);
      setKodeBelanjaList(kod);
      setPejabatList(pej);
      if (desa && desa.length > 0) {
        setDesaInfo(desa[0]);
      }
    } catch (err: any) {
      const msg = `Gagal memuat data pengadaan: ${err?.message || 'Koneksi terputus.'}`;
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

  // Reset pagination when debounced search changes
  useEffect(() => {
    setCurrentPage(1);
  }, [debouncedSearch]);

  // Close modals on Escape key
  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (selectedPengadaanDetail) {
        setSelectedPengadaanDetail(null);
      } else if (isModalOpen && !isSaving) {
        setIsModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isModalOpen, isSaving, selectedPengadaanDetail]);

  // Filter officials by role
  const pkaOfficials = useMemo(() => {
    return pejabatList.filter((p) => p.peran === 'KASI_KAUR');
  }, [pejabatList]);

  const kadesOfficials = useMemo(() => {
    return pejabatList.filter((p) => p.peran === 'KEPALA_DESA');
  }, [pejabatList]);

  const tpkOfficials = useMemo(() => {
    return pejabatList.filter((p) => p.peran === 'TPK');
  }, [pejabatList]);

  // Filter accounts by selected Kegiatan APBDes (Point 4)
  const availableAccounts = useMemo(() => {
    if (!selectedKegiatanId) return [];
    // Prioritize accounts registered under this Kegiatan in KEGIATAN_BELANJA
    const attached = kegiatanBelanjaList.filter((kb) => kb.kegiatan_id === selectedKegiatanId);
    if (attached.length > 0) {
      return attached.map((kb) => ({
        id: kb.id,
        kode: formatKodeIfDate(kb.kode_belanja),
        nama: kb.uraian_belanja || kb.jenis_belanja,
      }));
    }
    // Fallback to master KODE_BELANJA if none configured in KEGIATAN_BELANJA
    return kodeBelanjaList.map((kb) => ({
      id: kb.id || kb.kode,
      kode: formatKodeIfDate(kb.kode),
      nama: kb.uraian_belanja,
    }));
  }, [selectedKegiatanId, kegiatanBelanjaList, kodeBelanjaList]);

  // Update preview number whenever metode, tanggal, or desa info changes (Point 2)
  const updateNumberPreview = async (targetMetode: MetodePengadaan, dateStr: string) => {
    let year = new Date().getFullYear();
    const parts = dateStr.split('/');
    if (parts.length === 3 && parseInt(parts[2], 10) > 2000) {
      year = parseInt(parts[2], 10);
    }
    const preview = await spreadsheetService.getCounterPreview(year, targetMetode);
    setNomorPreview(preview.nomorFormatted);
    setNomorUrutPreview(preview.nomorUrut);
  };

  useEffect(() => {
    if (isModalOpen) {
      updateNumberPreview(metode, tanggalPengadaan);
    }
  }, [metode, tanggalPengadaan, isModalOpen]);

  // Latest active transaction check (Point 3)
  const lastActiveTransaction = useMemo(() => {
    const active = [...transaksiList].filter((t) => t.status === 'AKTIF');
    if (active.length === 0) return null;
    // Sort descending by nomor_urut or id
    return active.sort((a, b) => (b.nomor_urut || 0) - (a.nomor_urut || 0))[0];
  }, [transaksiList]);

  const isTanggalLampau = useMemo(() => {
    if (!lastActiveTransaction || !lastActiveTransaction.tanggal_pengadaan) return false;
    return isTanggalLebihLampau(tanggalPengadaan, lastActiveTransaction.tanggal_pengadaan);
  }, [tanggalPengadaan, lastActiveTransaction]);

  // Calculate remaining pagu (Point 6)
  const sisaPaguInfo = useMemo(() => {
    if (!selectedKegiatanId) return { pagu: 0, terpakai: 0, sisa: 0 };
    return spreadsheetService.getSisaPagu(selectedKegiatanId);
  }, [selectedKegiatanId, transaksiList, pengadaanList, pengadaanItemList]);

  // Open Add Modal
  const handleOpenAddModal = async () => {
    if (kegiatanList.length === 0) {
      toastError('Belum ada Kegiatan APBDes. Silakan input Kegiatan terlebih dahulu.');
      return;
    }
    if (penyediaList.length === 0) {
      toastError('Belum ada data Penyedia. Silakan input Penyedia pada menu Master Data.');
      return;
    }
    setFormError(null);

    const initialKeg = kegiatanList[0]?.id || '';
    const initialPeny = penyediaList[0]?.id || '';
    const initialPka = pkaOfficials[0]?.id || pejabatList[0]?.id || '';
    const initialKades = kadesOfficials[0]?.id || pejabatList[0]?.id || '';
    const initialKetuaTpk = tpkOfficials[0]?.id || '';
    const initialSekretarisTpk = tpkOfficials[1]?.id || tpkOfficials[0]?.id || '';
    const initialAnggotaTpk = [tpkOfficials[2]?.id || tpkOfficials[0]?.id || ''];

    setSelectedKegiatanId(initialKeg);
    setSelectedPenyediaId(initialPeny);
    setSelectedPkaId(initialPka);
    setSelectedKepalaDesaId(initialKades);
    setSelectedKetuaTpkId(initialKetuaTpk);
    setSelectedSekretarisTpkId(initialSekretarisTpk);
    setAnggotaTpkIds(initialAnggotaTpk);

    // Initial SK TPK
    const currentYear = new Date().getFullYear();
    setNomorSkTpk(`188.4/01/KEP/403.401.02/${currentYear}`);
    setTanggalSkTpk(`02/01/${currentYear}`);
    setJangkaWaktuHari(30);
    setDendaMode('PERMIL');
    setDendaNilai(1);
    setDendaPersen(0.1);
    setMetode('PERMINTAAN_PENAWARAN');

    const todayStr = toDdMmYyyy();
    setTanggalPengadaan(todayStr);

    const initialKegObj = kegiatanList.find((k) => k.id === initialKeg);
    setNamaPekerjaan(initialKegObj?.nama_kegiatan || 'Pembangunan Sarana dan Prasarana Lingkungan Pemukiman Masyarakat Desa');

    // Available accounts
    const initialAccounts = kegiatanBelanjaList.filter((kb) => kb.kegiatan_id === initialKeg);
    const firstAcc = initialAccounts[0] || kodeBelanjaList[0];
    if (firstAcc) {
      const accKode = formatKodeIfDate((firstAcc as any).kode_belanja || (firstAcc as any).kode);
      setSelectedRekeningId(accKode);
      setJenisBelanja((firstAcc as any).jenis_belanja || 'Belanja Modal');
      setUraianJenisBelanja((firstAcc as any).uraian_belanja || 'Belanja Modal Bahan Baku');
    } else {
      setSelectedRekeningId('');
      setJenisBelanja('Belanja Modal');
      setUraianJenisBelanja('Belanja Modal Bahan Baku');
    }

    // Default 3 sample items with clean thousands formatting
    const defaultSat = satuanList[0]?.nama || 'Unit';
    setFormItems([
      {
        id: `ITM-1`,
        uraian: 'Semen Portland Komposit (PCC)',
        volume: 50,
        satuan: 'Zak',
        harga_satuan_str: '75.000',
        harga_negosiasi_str: '73.000',
        spesifikasi: 'Kemasan 50 Kg, SNI 7064:2014',
        minggu_kirim: ['1', '2'],
      },
      {
        id: `ITM-2`,
        uraian: 'Pasir Beton Bersih',
        volume: 12,
        satuan: 'M3',
        harga_satuan_str: '280.000',
        harga_negosiasi_str: '270.000',
        spesifikasi: 'Pasir hitam vulkanik bebas lumpur',
        minggu_kirim: ['2', '3'],
      },
      {
        id: `ITM-3`,
        uraian: 'Batu Belah Pondasi',
        volume: 10,
        satuan: 'M3',
        harga_satuan_str: '250.000',
        harga_negosiasi_str: '240.000',
        spesifikasi: 'Batu kali ukuran 15/20 cm padat keras',
        minggu_kirim: ['1', '2', '3'],
      },
    ]);

    await updateNumberPreview('PERMINTAAN_PENAWARAN', todayStr);
    setIsModalOpen(true);
  };

  // Handle Kegiatan change: reset Rekening Belanja & auto-fill (Points 4 & 5)
  const handleKegiatanChange = (kegId: string) => {
    setSelectedKegiatanId(kegId);
    const relatedKeg = kegiatanList.find((k) => k.id === kegId);
    if (relatedKeg) {
      setNamaPekerjaan(relatedKeg.nama_kegiatan);
    }
    const relatedAccounts = kegiatanBelanjaList.filter((kb) => kb.kegiatan_id === kegId);
    if (relatedAccounts.length > 0) {
      const first = relatedAccounts[0];
      const kode = formatKodeIfDate(first.kode_belanja);
      setSelectedRekeningId(kode);
      setJenisBelanja(first.jenis_belanja || 'Belanja Modal');
      setUraianJenisBelanja(first.uraian_belanja || 'Belanja Modal Bahan Baku');
    } else if (kodeBelanjaList.length > 0) {
      const first = kodeBelanjaList[0];
      const kode = formatKodeIfDate(first.kode);
      setSelectedRekeningId(kode);
      setJenisBelanja(first.jenis_belanja || 'Belanja Modal');
      setUraianJenisBelanja(first.uraian_belanja || 'Belanja Modal Bahan Baku');
    } else {
      setSelectedRekeningId('');
      setJenisBelanja('Belanja Modal');
      setUraianJenisBelanja('Belanja Modal Bahan Baku');
    }
  };

  // Handle Rekening change: auto-fill nama pekerjaan and uraian belanja (Point 5)
  const handleRekeningChange = (rekeningKode: string) => {
    setSelectedRekeningId(rekeningKode);
    const foundInKeg = kegiatanBelanjaList.find(
      (kb) => kb.kegiatan_id === selectedKegiatanId && formatKodeIfDate(kb.kode_belanja) === rekeningKode
    );
    if (foundInKeg) {
      if (foundInKeg.jenis_belanja) setJenisBelanja(foundInKeg.jenis_belanja);
      if (foundInKeg.uraian_belanja) setUraianJenisBelanja(foundInKeg.uraian_belanja);
      return;
    }
    const foundMaster = kodeBelanjaList.find((kb) => formatKodeIfDate(kb.kode) === rekeningKode);
    if (foundMaster) {
      if (foundMaster.jenis_belanja) setJenisBelanja(foundMaster.jenis_belanja);
      if (foundMaster.uraian_belanja) setUraianJenisBelanja(foundMaster.uraian_belanja);
    }
  };

  // Add Item
  const handleAddItem = () => {
    setFormItems((prev) => [
      ...prev,
      {
        id: `ITM-${Date.now()}-${prev.length + 1}`,
        uraian: '',
        volume: 1,
        satuan: satuanList[0]?.nama || 'Unit',
        harga_satuan_str: '',
        harga_negosiasi_str: '',
        spesifikasi: '',
        minggu_kirim: ['1'],
      },
    ]);
  };

  // Remove Item
  const handleRemoveItem = (index: number) => {
    if (formItems.length <= 1) return;
    setFormItems((prev) => prev.filter((_, i) => i !== index));
  };

  // Item Field Change
  const handleItemFieldChange = (index: number, field: string, val: any) => {
    setFormItems((prev) => {
      const copy = [...prev];
      if (field === 'harga_satuan_str' || field === 'harga_negosiasi_str') {
        copy[index] = { ...copy[index], [field]: formatRibuan(val) };
      } else {
        copy[index] = { ...copy[index], [field]: val };
      }
      return copy;
    });
  };

  // Toggle Item Delivery Schedule (Point 9: Minggu I s/d V)
  const handleToggleMinggu = (itemIndex: number, week: string) => {
    setFormItems((prev) => {
      const copy = [...prev];
      const current = copy[itemIndex].minggu_kirim || [];
      const updated = current.includes(week) ? current.filter((w) => w !== week) : [...current, week].sort();
      copy[itemIndex] = { ...copy[itemIndex], minggu_kirim: updated };
      return copy;
    });
  };

  // Add / Remove Anggota TPK (Point 7: 1 to 3 dynamic members)
  const handleAddAnggotaTpk = () => {
    if (anggotaTpkIds.length >= 3) return;
    const available = tpkOfficials.find((t) => !anggotaTpkIds.includes(t.id));
    setAnggotaTpkIds((prev) => [...prev, available ? available.id : tpkOfficials[0]?.id || '']);
  };

  const handleRemoveAnggotaTpk = (idx: number) => {
    if (anggotaTpkIds.length <= 1) return;
    setAnggotaTpkIds((prev) => prev.filter((_, i) => i !== idx));
  };

  // Item parsed values & validations
  const calculatedItems = useMemo(() => {
    return formItems.map((item) => {
      const vol = Number(item.volume) || 0;
      const hrgSat = parseRupiah(item.harga_satuan_str);
      const hrgNego = parseRupiah(item.harga_negosiasi_str);
      const isNegoExceeding = hrgNego > hrgSat;
      const subtotalPenawaran = vol * hrgSat;
      const effectiveNego = hrgNego > 0 ? hrgNego : hrgSat;
      const subtotalNegosiasi = vol * effectiveNego;

      return {
        ...item,
        hrgSat,
        hrgNego,
        isNegoExceeding,
        subtotalPenawaran,
        subtotalNegosiasi,
      };
    });
  }, [formItems]);

  // Dual Totals & Hemat difference (Point 11)
  const totalPenawaran = useMemo(() => {
    return calculatedItems.reduce((acc, curr) => acc + curr.subtotalPenawaran, 0);
  }, [calculatedItems]);

  const totalNegosiasi = useMemo(() => {
    return calculatedItems.reduce((acc, curr) => acc + curr.subtotalNegosiasi, 0);
  }, [calculatedItems]);

  const selisihHemat = useMemo(() => {
    return Math.max(0, totalPenawaran - totalNegosiasi);
  }, [totalPenawaran, totalNegosiasi]);

  const persenHemat = useMemo(() => {
    if (totalPenawaran <= 0 || selisihHemat <= 0) return '0.0';
    return ((selisihHemat / totalPenawaran) * 100).toFixed(1);
  }, [totalPenawaran, selisihHemat]);

  const isExceedingSisaPagu = useMemo(() => {
    if (!selectedKegiatanId) return false;
    return totalNegosiasi > sisaPaguInfo.sisa;
  }, [selectedKegiatanId, totalNegosiasi, sisaPaguInfo]);

  // Simulasi 8 Dokumen & Penanggalan Otomatis (Hari Kerja & Masa Kontrak)
  const previewJadwalPp = useMemo(() => {
    if (metode !== 'PERMINTAAN_PENAWARAN' || !tanggalPengadaan) return null;
    return hitungJadwalDokumenPp(tanggalPengadaan, Number(jangkaWaktuHari) || 30);
  }, [metode, tanggalPengadaan, jangkaWaktuHari]);

  // Validation before submit (Point 12)
  const validationError = useMemo(() => {
    if (calculatedItems.length === 0) return 'Minimal satu item rincian belanja harus diinput.';
    for (let i = 0; i < calculatedItems.length; i++) {
      const it = calculatedItems[i];
      if (!it.uraian.trim()) return `Uraian barang/jasa pada Item #${i + 1} belum diisi.`;
      if (it.volume <= 0) return `Volume pada Item #${i + 1} harus lebih besar dari 0.`;
      if (!it.satuan) return `Satuan pada Item #${i + 1} belum dipilih.`;
      if (it.hrgSat <= 0) return `Harga satuan pada Item #${i + 1} harus lebih besar dari 0.`;
      if (it.isNegoExceeding) {
        return `Harga negosiasi pada Item #${i + 1} (Rp ${formatRibuan(it.hrgNego)}) tidak boleh melebihi harga satuan penawaran (Rp ${formatRibuan(it.hrgSat)}).`;
      }
    }
    return null;
  }, [calculatedItems]);

  // Handle Save Transaction (Point 14)
  const handleSaveTransaksi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (validationError) {
      setFormError(validationError);
      return;
    }
    if (!selectedKegiatanId) {
      setFormError('Pilih Kegiatan APBDes.');
      return;
    }
    if (!selectedPenyediaId) {
      setFormError('Pilih Penyedia Barang/Jasa.');
      return;
    }

    setIsSaving(true);
    setFormError(null);

    try {
      // Assemble TPK officials list
      const tpkPayload: Array<{ pejabat_id: string; peran_tpk: 'KETUA' | 'SEKRETARIS' | 'ANGGOTA' }> = [];
      if (selectedKetuaTpkId) tpkPayload.push({ pejabat_id: selectedKetuaTpkId, peran_tpk: 'KETUA' });
      if (selectedSekretarisTpkId) tpkPayload.push({ pejabat_id: selectedSekretarisTpkId, peran_tpk: 'SEKRETARIS' });
      for (const aId of anggotaTpkIds) {
        if (aId) tpkPayload.push({ pejabat_id: aId, peran_tpk: 'ANGGOTA' });
      }

      // Assemble items payload (WITHOUT calculated columns)
      const itemsPayload = calculatedItems.map((it) => ({
        uraian: it.uraian.trim(),
        volume: it.volume,
        satuan: it.satuan,
        spesifikasi: it.spesifikasi.trim(),
        harga_satuan: it.hrgSat,
        harga_negosiasi: it.hrgNego > 0 ? it.hrgNego : it.hrgSat,
        minggu_kirim: (it.minggu_kirim || []).join(','),
      }));

      const res = await spreadsheetService.saveTransaksi({
        metode,
        tanggal_pengadaan: tanggalPengadaan,
        kegiatan_id: selectedKegiatanId,
        rekening_id: selectedRekeningId,
        penyedia_id: selectedPenyediaId,
        nama_pekerjaan: namaPekerjaan.trim(),
        uraian_jenis_belanja: uraianJenisBelanja.trim(),
        jenis_belanja: jenisBelanja.trim() || 'Belanja Modal',
        uraian_belanja: uraianJenisBelanja.trim() || 'Belanja Modal Bahan Baku',
        batas_putus_hari: batasPutusHari || 15,
        pka_id: selectedPkaId,
        kepala_desa_id: selectedKepalaDesaId,
        jangka_waktu_hari: metode === 'PERMINTAAN_PENAWARAN' ? jangkaWaktuHari : 0,
        denda_persen: metode === 'PERMINTAAN_PENAWARAN' ? (dendaMode === 'PERSEN' ? dendaNilai : dendaNilai / 10) : 0,
        denda_mode: dendaMode,
        denda_nilai: dendaNilai,
        nomor_sk_tpk: nomorSkTpk.trim(),
        tanggal_sk_tpk: tanggalSkTpk.trim(),
        tpk: tpkPayload,
        items: itemsPayload,
        dibuat_oleh: 'Operator Desa',
      });

      if (res.success) {
        // Pembaruan UI instan (optimistic update 0 detik)
        if (res.pengadaan) {
          setPengadaanList((prev) => [res.pengadaan!, ...prev.filter((p) => p.id !== res.pengadaan!.id)]);
        }
        if (res.transaksi) {
          setTransaksiList((prev) => [res.transaksi!, ...prev.filter((t) => t.id !== res.transaksi!.id)]);
        }
        if (res.items && res.items.length > 0) {
          setPengadaanItemList((prev) => [
            ...prev.filter((i) => (i.transaksi_id || (i as any).pengadaan_id) !== res.transaksi!.id),
            ...res.items!,
          ]);
        }

        setIsModalOpen(false);
        setIsSaving(false);
        toastSuccess(
          `Transaksi PBJ #${String(res.nomorUrut).padStart(3, '0')} berhasil disimpan ke Basis Data Cloud.`,
          'Transaksi Tersimpan'
        );

        if (onRefreshData) onRefreshData();
      } else {
        const msg = res.message || 'Gagal menyimpan transaksi.';
        setFormError(msg);
        toastError(msg);
      }
    } catch (err: any) {
      const msg = `Terjadi kesalahan: ${err?.message || 'Koneksi terputus.'}`;
      setFormError(msg);
      toastError(msg);
    } finally {
      setIsSaving(false);
    }
  };

  // Void/Cancel transaction (called from ConfirmDialog)
  const executeBatalkanTransaksi = async (target: Pengadaan) => {
    setIsVoiding(true);
    try {
      const res = await spreadsheetService.batalkanTransaksi(target.id);
      if (res.success) {
        setPengadaanList((prev) => prev.map((p) => (p.id === target.id ? { ...p, status: 'BATAL' } : p)));
        setTransaksiList((prev) => prev.map((t) => (t.id === target.id ? { ...t, status: 'BATAL' } : t)));
        setVoidTarget(null);
        toastSuccess(res.message || 'Transaksi berhasil dibatalkan.', 'Transaksi Dibatalkan');
        if (onRefreshData) onRefreshData();
      } else {
        toastError(res.message || 'Gagal membatalkan transaksi.', () => {
          void executeBatalkanTransaksi(target);
        });
      }
    } catch (err: any) {
      toastError(err?.message || 'Gagal membatalkan transaksi.', () => {
        void executeBatalkanTransaksi(target);
      });
    } finally {
      setIsVoiding(false);
    }
  };

  // Lookup maps for O(1) table rendering
  const kegiatanMap = useMemo(() => new Map(kegiatanList.map((k) => [k.id, k])), [kegiatanList]);
  const penyediaMap = useMemo(() => new Map(penyediaList.map((py) => [py.id, py])), [penyediaList]);
  const itemCountByTransaksi = useMemo(() => {
    const map = new Map<string, number>();
    pengadaanItemList.forEach((it) => {
      const key = it.transaksi_id || (it as any).pengadaan_id;
      if (key) map.set(key, (map.get(key) || 0) + 1);
    });
    return map;
  }, [pengadaanItemList]);

  // Filtered Pengadaan list for table (debounced 250 ms)
  const filteredList = useMemo(() => {
    if (!debouncedSearch.trim()) return pengadaanList;
    const q = debouncedSearch.toLowerCase().trim();
    return pengadaanList.filter((p) => {
      const nomor = (p.nomor_surat || '').toLowerCase();
      const pekerjaan = (p.nama_pekerjaan || '').toLowerCase();
      const keg = kegiatanMap.get(p.kegiatan_id)?.nama_kegiatan.toLowerCase() || '';
      const peny = (
        penyediaMap.get(p.penyedia_id)?.perusahaan ||
        (penyediaMap.get(p.penyedia_id) as any)?.nama_usaha ||
        ''
      ).toLowerCase();
      return nomor.includes(q) || pekerjaan.includes(q) || keg.includes(q) || peny.includes(q);
    });
  }, [pengadaanList, debouncedSearch, kegiatanMap, penyediaMap]);

  const totalPages = Math.max(1, Math.ceil(filteredList.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedList = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredList.slice(start, start + PAGE_SIZE);
  }, [filteredList, safePage]);

  // If activeDetailTransaksiId is set, show DetailTransaksiView
  if (activeDetailTransaksiId) {
    return (
      <DetailTransaksiView
        transaksiId={activeDetailTransaksiId}
        profilDesa={profilDesa}
        onBack={() => setActiveDetailTransaksiId(null)}
        onPrintDokumen={(tx) => {
          onPrintPengadaan(tx as any);
        }}
        onRefreshData={loadAllData}
      />
    );
  }

  return (
    <div className="space-y-5">
      {/* Top Banner / Actions */}
      <div className="pdw-card p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-[#1B4D3E]">
            Transaksi PBJ Desa · Tahun Anggaran {profilDesa.tahun || '2026'}
          </p>
          <h2 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight mt-0.5">
            Pengadaan Barang &amp; Jasa
          </h2>
          <p className="text-sm text-slate-600 mt-1 max-w-2xl leading-relaxed">
            Kelola transaksi pengadaan metode <strong>Permintaan Penawaran</strong> dan{' '}
            <strong>Pembelian Langsung</strong>. Nomor dokumen dikunci otomatis saat transaksi disimpan.
          </p>
        </div>

        <button
          type="button"
          onClick={handleOpenAddModal}
          className="btn-primary self-start md:self-auto shrink-0"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>Input Transaksi Baru</span>
        </button>
      </div>

      {/* Error State */}
      {loadError && (
        <ErrorState
          title="Gagal Memuat Daftar Transaksi"
          message={loadError}
          onRetry={() => {
            void loadAllData();
          }}
        />
      )}

      {/* Main Table Card */}
      {isLoading && pengadaanList.length === 0 ? (
        <TableSkeleton rows={6} cols={6} />
      ) : (
        <div className="pdw-card overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/70">
            <div className="relative flex-1 max-w-md">
              <label htmlFor="pengadaan-search" className="sr-only">
                Cari nomor surat, kegiatan, atau nama penyedia
              </label>
              <Search
                className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="pengadaan-search"
                type="text"
                placeholder="Cari nomor surat, kegiatan, atau penyedia..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full min-h-[44px] sm:min-h-[40px] pl-10 pr-9 py-2 text-sm text-slate-900 placeholder:text-slate-500 border border-slate-300 rounded-[10px] bg-white focus:outline-none focus:ring-2 focus:ring-[#1B4D3E]/25 focus:border-[#1B4D3E] transition"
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
              Total: <strong className="font-bold text-slate-900">{filteredList.length}</strong> transaksi
            </p>
          </div>

          {filteredList.length === 0 ? (
            <EmptyState
              icon={<ShoppingCart className="w-6 h-6" />}
              title={
                debouncedSearch.trim()
                  ? 'Transaksi tidak ditemukan'
                  : 'Belum ada transaksi pengadaan'
              }
              description={
                debouncedSearch.trim()
                  ? `Tidak ada transaksi yang cocok dengan kata kunci "${debouncedSearch}".`
                  : 'Klik tombol "Input Transaksi Baru" untuk membuat transaksi pengadaan barang dan jasa.'
              }
              action={
                debouncedSearch.trim() ? (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="btn-secondary"
                  >
                    Tampilkan Semua Transaksi
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleOpenAddModal}
                    className="btn-primary"
                  >
                    <Plus className="w-4 h-4" aria-hidden="true" />
                    <span>Input Transaksi Baru</span>
                  </button>
                )
              }
            />
          ) : (
            <>
              {/* Tabel Desktop (Header Lengket, 6 Kolom Ringkas, Tanpa Scroll Mendatar) */}
              <div className="hidden md:block max-h-[68vh] overflow-y-auto">
                <table className="w-full text-left border-collapse">
                  <thead className="sticky top-0 z-10 bg-slate-50 border-b border-slate-200 text-xs font-bold uppercase tracking-wide text-slate-600">
                    <tr>
                      <th className="px-4 py-3 w-[22%]">Nomor &amp; Tanggal</th>
                      <th className="px-4 py-3 w-[23%]">Kegiatan APBDes</th>
                      <th className="px-4 py-3 w-[17%]">Penyedia</th>
                      <th className="px-4 py-3 text-right w-[13%]">Nilai Total</th>
                      <th className="px-4 py-3 text-center w-[9%]">Status</th>
                      <th className="px-4 py-3 text-right w-[16%]">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-sm">
                    {paginatedList.map((p, idx) => {
                      const keg = kegiatanMap.get(p.kegiatan_id);
                      const peny = penyediaMap.get(p.penyedia_id);
                      const itemCount = itemCountByTransaksi.get(p.id) || 0;
                      const isBatal = p.status === 'BATAL';
                      const isLangsung = p.metode === 'PEMBELIAN_LANGSUNG' || p.jenis === 'langsung';
                      const namaPekerjaanLabel = keg?.nama_kegiatan || p.nama_pekerjaan || '-';

                      return (
                        <tr
                          key={p.id}
                          className={`hover:bg-slate-50/80 transition-colors align-top ${
                            isBatal ? 'bg-slate-50/80 opacity-75' : ''
                          }`}
                        >
                          <td className="px-4 py-3.5">
                            <button
                              type="button"
                              onClick={() => setActiveDetailTransaksiId(p.id)}
                              className={`font-bold text-left block hover:text-[#1B4D3E] hover:underline transition cursor-pointer num-tabular break-all ${
                                isBatal ? 'line-through text-slate-500' : 'text-slate-900'
                              }`}
                              title="Buka rincian & alur tahapan dokumen"
                            >
                              {p.nomor_surat || `#${String(p.nomor_urut || idx + 1).padStart(3, '0')}`}
                            </button>
                            <span className="text-xs text-slate-600 block mt-0.5 num-tabular">
                              {formatTanggalIndonesia(p.tanggal, false)}
                            </span>
                            <span className="text-xs text-slate-600 block mt-0.5">
                              {isLangsung ? 'Pembelian Langsung' : 'Permintaan Penawaran'} · {itemCount} item
                            </span>
                          </td>

                          <td className="px-4 py-3.5">
                            <button
                              type="button"
                              onClick={() => setActiveDetailTransaksiId(p.id)}
                              className="font-semibold text-slate-900 line-clamp-2 text-left hover:text-[#1B4D3E] hover:underline transition cursor-pointer"
                              title={namaPekerjaanLabel}
                            >
                              {namaPekerjaanLabel}
                            </button>
                            <span className="text-xs text-slate-600 num-tabular block mt-0.5">
                              {keg?.kode_kegiatan ? formatKodeIfDate(keg.kode_kegiatan) : '-'}
                            </span>
                          </td>

                          <td className="px-4 py-3.5">
                            <span
                              className="font-medium text-slate-900 block line-clamp-1"
                              title={peny?.perusahaan || (peny as any)?.nama_usaha || '-'}
                            >
                              {peny?.perusahaan || (peny as any)?.nama_usaha || '-'}
                            </span>
                            <span className="text-xs text-slate-600 block mt-0.5 truncate">
                              {peny?.nama || (peny as any)?.nama_pimpinan || '-'}
                            </span>
                          </td>

                          <td className="px-4 py-3.5 text-right font-bold text-slate-900 num-tabular whitespace-nowrap">
                            {formatRupiah(p.total)}
                          </td>

                          <td className="px-4 py-3.5 text-center">
                            {isBatal ? (
                              <StatusBadge tone="danger" label="Dibatalkan" />
                            ) : (
                              <StatusBadge tone="success" label="Aktif" />
                            )}
                          </td>

                          <td className="px-4 py-3.5">
                            <div className="flex items-center justify-end gap-1.5 flex-wrap">
                              <button
                                type="button"
                                onClick={() => setActiveDetailTransaksiId(p.id)}
                                aria-label={`Buka tahapan dokumen ${p.nomor_surat || namaPekerjaanLabel}`}
                                title="Buka alur tahapan dokumen"
                                className="inline-flex items-center gap-1 min-h-[36px] px-2.5 py-1.5 text-xs font-semibold text-[#1B4D3E] bg-[#ECFDF5] hover:bg-[#D1FAE5] border border-[#A7F3D0] rounded-lg transition cursor-pointer"
                              >
                                <Layers className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Tahapan</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  if (isLangsung) {
                                    setPlPrintPengadaan(p);
                                  } else {
                                    setPpPrintPengadaan(p);
                                  }
                                }}
                                aria-label={`Cetak dokumen ${p.nomor_surat || namaPekerjaanLabel}`}
                                title="Cetak dokumen pengadaan"
                                className="inline-flex items-center gap-1 min-h-[36px] px-2.5 py-1.5 text-xs font-semibold text-white bg-[#1B4D3E] hover:bg-[#143E32] rounded-lg transition cursor-pointer"
                              >
                                <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Cetak</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => setSelectedPengadaanDetail(p)}
                                aria-label={`Lihat rincian item ${p.nomor_surat || namaPekerjaanLabel}`}
                                title="Lihat rincian item singkat"
                                className="inline-flex items-center justify-center min-h-[36px] min-w-[36px] p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 border border-slate-200 rounded-lg transition cursor-pointer"
                              >
                                <FileText className="w-4 h-4" aria-hidden="true" />
                              </button>
                              {!isBatal && (
                                <button
                                  type="button"
                                  onClick={() => setVoidTarget(p)}
                                  aria-label={`Batalkan transaksi ${p.nomor_surat || namaPekerjaanLabel}`}
                                  title="Batalkan transaksi"
                                  className="inline-flex items-center justify-center min-h-[36px] min-w-[36px] p-1.5 text-slate-600 hover:text-[#B91C1C] hover:bg-[#FEF2F2] border border-transparent hover:border-[#FECACA] rounded-lg transition cursor-pointer"
                                >
                                  <Trash2 className="w-4 h-4" aria-hidden="true" />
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

              {/* Tampilan Kartu Mobile (< md) */}
              <div className="md:hidden divide-y divide-slate-200">
                {paginatedList.map((p, idx) => {
                  const keg = kegiatanMap.get(p.kegiatan_id);
                  const peny = penyediaMap.get(p.penyedia_id);
                  const itemCount = itemCountByTransaksi.get(p.id) || 0;
                  const isBatal = p.status === 'BATAL';
                  const isLangsung = p.metode === 'PEMBELIAN_LANGSUNG' || p.jenis === 'langsung';
                  const namaPekerjaanLabel = keg?.nama_kegiatan || p.nama_pekerjaan || '-';

                  return (
                    <div
                      key={p.id}
                      className={`p-4 space-y-3 ${isBatal ? 'bg-slate-50/80 opacity-80' : ''}`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <button
                            type="button"
                            onClick={() => setActiveDetailTransaksiId(p.id)}
                            className={`text-sm font-bold text-left block num-tabular break-all ${
                              isBatal ? 'line-through text-slate-500' : 'text-[#1B4D3E]'
                            }`}
                          >
                            {p.nomor_surat || `#${String(p.nomor_urut || idx + 1).padStart(3, '0')}`}
                          </button>
                          <p className="text-xs text-slate-600 mt-0.5 num-tabular">
                            {formatTanggalIndonesia(p.tanggal, false)} ·{' '}
                            {isLangsung ? 'Pembelian Langsung' : 'Permintaan Penawaran'} ({itemCount} item)
                          </p>
                        </div>
                        {isBatal ? (
                          <StatusBadge tone="danger" label="Dibatalkan" />
                        ) : (
                          <StatusBadge tone="success" label="Aktif" />
                        )}
                      </div>

                      <div className="space-y-1 text-sm">
                        <p className="font-semibold text-slate-900 leading-snug">{namaPekerjaanLabel}</p>
                        <p className="text-xs text-slate-600">
                          Penyedia:{' '}
                          <strong className="text-slate-900">
                            {peny?.perusahaan || (peny as any)?.nama_usaha || '-'}
                          </strong>
                        </p>
                      </div>

                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between">
                        <span className="text-xs font-medium text-slate-600">Nilai Transaksi</span>
                        <span className="text-base font-bold text-slate-900 num-tabular">
                          {formatRupiah(p.total)}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setActiveDetailTransaksiId(p.id)}
                          aria-label={`Buka tahapan dokumen ${p.nomor_surat || namaPekerjaanLabel}`}
                          className="btn-secondary min-h-[44px]"
                        >
                          <Layers className="w-4 h-4 text-[#1B4D3E]" aria-hidden="true" />
                          <span>Tahapan</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (isLangsung) {
                              setPlPrintPengadaan(p);
                            } else {
                              setPpPrintPengadaan(p);
                            }
                          }}
                          aria-label={`Cetak dokumen ${p.nomor_surat || namaPekerjaanLabel}`}
                          className="btn-primary min-h-[44px]"
                        >
                          <Printer className="w-4 h-4" aria-hidden="true" />
                          <span>Cetak</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setSelectedPengadaanDetail(p)}
                          aria-label={`Lihat rincian item ${p.nomor_surat || namaPekerjaanLabel}`}
                          className={`btn-secondary min-h-[44px] ${isBatal ? 'col-span-2' : ''}`}
                        >
                          <FileText className="w-4 h-4" aria-hidden="true" />
                          <span>Rincian Item</span>
                        </button>
                        {!isBatal && (
                          <button
                            type="button"
                            onClick={() => setVoidTarget(p)}
                            aria-label={`Batalkan transaksi ${p.nomor_surat || namaPekerjaanLabel}`}
                            className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 rounded-[10px] border border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C] text-sm font-semibold hover:bg-[#FEE2E2] transition cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" aria-hidden="true" />
                            <span>Batalkan</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              <Pagination
                currentPage={safePage}
                totalItems={filteredList.length}
                pageSize={PAGE_SIZE}
                onPageChange={setCurrentPage}
                itemLabel="transaksi"
              />
            </>
          )}
        </div>
      )}

      {/* =========================================================================
          MODAL OVERHAUL: INPUT TRANSAKSI PENGADAAN & RINCIAN ITEM (PBJ)
          Memenuhi ke-14 poin spesifikasi Fase 1
          ========================================================================= */}
      {isModalOpen && (
        <div
          className="fixed inset-0 bg-slate-900/60 backdrop-blur-[2px] flex items-center justify-center z-50 p-2 sm:p-4 md:p-6 overflow-hidden"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-pengadaan-title"
        >
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-4xl w-full max-h-[92vh] flex flex-col overflow-hidden">
            {/* 13. Clean Header without technical jargon */}
            <div className="px-5 sm:px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-white shrink-0">
              <div>
                <h3 id="modal-pengadaan-title" className="text-base sm:text-lg font-bold text-slate-900">
                  Input Transaksi Pengadaan &amp; Rincian Item (PBJ)
                </h3>
                <p className="text-sm text-slate-600 mt-0.5">
                  Isi data transaksi pengadaan desa secara lengkap dan terstruktur.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                disabled={isSaving}
                aria-label="Tutup formulir transaksi pengadaan"
                className="min-w-[40px] min-h-[40px] rounded-lg flex items-center justify-center text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition cursor-pointer"
                title="Tutup"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveTransaksi} className="flex flex-col flex-1 min-h-0 overflow-hidden">
              {/* Scrollable Form Body */}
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
                {/* 1. METODE PENGADAAN */}
                <fieldset className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-2.5">
                  <legend className="text-sm font-bold text-slate-800 px-1">
                    Metode Pengadaan <span className="text-[#B91C1C]">*</span>
                  </legend>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setMetode('PERMINTAAN_PENAWARAN')}
                      aria-pressed={metode === 'PERMINTAAN_PENAWARAN'}
                      className={`flex items-start gap-3 p-3.5 rounded-xl border text-left transition cursor-pointer ${
                        metode === 'PERMINTAAN_PENAWARAN'
                          ? 'border-[#1B4D3E] bg-[#ECFDF5] text-slate-900 ring-1 ring-[#1B4D3E]'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <div
                        className={`mt-0.5 w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                          metode === 'PERMINTAAN_PENAWARAN' ? 'border-[#1B4D3E] bg-[#1B4D3E]' : 'border-slate-400'
                        }`}
                      >
                        {metode === 'PERMINTAAN_PENAWARAN' && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                      </div>
                      <div>
                        <span className="font-bold block text-sm">Permintaan Penawaran</span>
                        <span className="text-xs text-slate-600 block mt-0.5">
                          Metode standar PBJ Desa (11 dokumen termasuk Surat Perjanjian &amp; BA Negosiasi).
                        </span>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setMetode('PEMBELIAN_LANGSUNG')}
                      aria-pressed={metode === 'PEMBELIAN_LANGSUNG'}
                      className={`flex items-start gap-3 p-3.5 rounded-xl border text-left transition cursor-pointer ${
                        metode === 'PEMBELIAN_LANGSUNG'
                          ? 'border-[#1B4D3E] bg-[#ECFDF5] text-slate-900 ring-1 ring-[#1B4D3E]'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <div
                        className={`mt-0.5 w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                          metode === 'PEMBELIAN_LANGSUNG' ? 'border-[#1B4D3E] bg-[#1B4D3E]' : 'border-slate-400'
                        }`}
                      >
                        {metode === 'PEMBELIAN_LANGSUNG' && <div className="w-1.5 h-1.5 rounded-full bg-white" />}
                      </div>
                      <div>
                        <span className="font-bold block text-sm">Pembelian Langsung</span>
                        <span className="text-xs text-slate-600 block mt-0.5">
                          Pengadaan langsung ke penyedia (2 dokumen: Surat Pembelian Langsung &amp; BA Negosiasi).
                        </span>
                      </div>
                    </button>
                  </div>
                </fieldset>

                {/* 2 & 3. NOMOR DOKUMEN PRATINJAU & TANGGAL PENGADAAN */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
                  <div className="sm:col-span-7">
                    <label htmlFor="pbj-nomor-preview" className="block text-sm font-semibold text-slate-700 mb-1.5">
                      Pratinjau Nomor Dokumen Utama
                    </label>
                    <input
                      id="pbj-nomor-preview"
                      type="text"
                      readOnly
                      value={nomorPreview}
                      className="w-full min-h-[44px] sm:min-h-[40px] px-3 py-2 border border-slate-300 rounded-[10px] text-sm font-bold bg-slate-100 text-slate-900 select-all num-tabular"
                    />
                    <span className="text-xs text-slate-600 mt-1 block">
                      Nomor final dikunci otomatis oleh sistem saat transaksi disimpan.
                    </span>
                  </div>

                  <div className="sm:col-span-5">
                    <label htmlFor="pbj-tanggal" className="block text-sm font-semibold text-slate-700 mb-1.5">
                      Tanggal Pengadaan <span className="text-[#B91C1C]">*</span>
                    </label>
                    <input
                      id="pbj-tanggal"
                      type="date"
                      required
                      value={ddMmYyyyToIso(tanggalPengadaan)}
                      onChange={(e) => setTanggalPengadaan(isoToDdMmYyyy(e.target.value))}
                      className="w-full min-h-[44px] sm:min-h-[40px] px-3 py-2 border border-slate-300 rounded-[10px] text-sm text-slate-900 bg-white num-tabular focus:outline-none focus:ring-2 focus:ring-[#1B4D3E]/25 focus:border-[#1B4D3E]"
                    />
                    <div className="mt-1 space-y-1">
                      <span className="text-xs text-[#15803D] font-semibold block capitalize">
                        {namaHari(tanggalPengadaan)}, {tanggalHuruf(tanggalPengadaan)}
                      </span>
                      {isTanggalLampau && lastActiveTransaction && (
                        <div className="p-2.5 bg-[#FFFBEB] border border-[#FDE68A] rounded-lg text-xs text-[#92400E] flex items-start gap-1.5 mt-1">
                          <AlertTriangle className="w-4 h-4 text-[#B45309] shrink-0 mt-0.5" aria-hidden="true" />
                          <span>
                            Tanggal lebih lampau dari transaksi terakhir (no.{' '}
                            {String(lastActiveTransaction.nomor_urut).padStart(3, '0')} tanggal{' '}
                            {lastActiveTransaction.tanggal_pengadaan}).
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* 4 & 5. KEGIATAN APBDES & KODE REKENING */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
                  <div className="sm:col-span-6">
                    <label htmlFor="pbj-kegiatan" className="block text-sm font-semibold text-slate-700 mb-1.5">
                      Kegiatan APBDes <span className="text-[#B91C1C]">*</span>
                    </label>
                    <select
                      id="pbj-kegiatan"
                      value={selectedKegiatanId}
                      onChange={(e) => handleKegiatanChange(e.target.value)}
                      className="w-full min-h-[44px] sm:min-h-[40px] px-3 py-2 border border-slate-300 rounded-[10px] text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-[#1B4D3E]/25 focus:border-[#1B4D3E]"
                    >
                      {kegiatanList.map((k) => (
                        <option key={k.id} value={k.id}>
                          {k.kode_kegiatan} - {k.nama_kegiatan}
                        </option>
                      ))}
                    </select>

                    <div className="mt-1.5 flex items-center justify-between text-xs text-slate-600 num-tabular">
                      <span>Pagu: {formatRupiah(sisaPaguInfo.pagu)}</span>
                      <span className={`font-bold ${isExceedingSisaPagu ? 'text-[#B91C1C]' : 'text-[#15803D]'}`}>
                        Sisa Pagu: {formatRupiah(sisaPaguInfo.sisa)}
                      </span>
                    </div>
                    {isExceedingSisaPagu && (
                      <div className="mt-1.5 px-2.5 py-1.5 rounded-lg bg-[#FEF2F2] text-[#991B1B] text-xs font-semibold border border-[#FECACA] num-tabular">
                        Melebihi sisa pagu Rp {formatRibuan(sisaPaguInfo.sisa)}
                      </div>
                    )}
                  </div>

                  <div className="sm:col-span-6">
                    <label htmlFor="pbj-rekening" className="block text-sm font-semibold text-slate-700 mb-1.5">
                      Kode Rekening Belanja <span className="text-[#B91C1C]">*</span>
                    </label>
                    <select
                      id="pbj-rekening"
                      value={selectedRekeningId}
                      onChange={(e) => handleRekeningChange(e.target.value)}
                      className="w-full min-h-[44px] sm:min-h-[40px] px-3 py-2 border border-slate-300 rounded-[10px] text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-[#1B4D3E]/25 focus:border-[#1B4D3E]"
                    >
                      {availableAccounts.length === 0 ? (
                        <option value="">-- Tidak ada rekening belanja terkait --</option>
                      ) : (
                        availableAccounts.map((acc, idx) => (
                          <option key={`${acc.kode}-${idx}`} value={acc.kode}>
                            {acc.kode} - {acc.nama}
                          </option>
                        ))
                      )}
                    </select>
                  </div>
                </div>

                {/* 5. NAMA PEKERJAAN & URAIAN JENIS BELANJA */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="pbj-nama-pekerjaan" className="block text-sm font-semibold text-slate-700 mb-1.5">
                      Nama Pekerjaan <span className="text-[#B91C1C]">*</span>
                    </label>
                    <input
                      id="pbj-nama-pekerjaan"
                      type="text"
                      required
                      value={namaPekerjaan}
                      onChange={(e) => setNamaPekerjaan(e.target.value)}
                      placeholder="Contoh: Pembangunan Sarana dan Prasarana Lingkungan Desa"
                      className="w-full min-h-[44px] sm:min-h-[40px] px-3 py-2 border border-slate-300 rounded-[10px] text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-[#1B4D3E]/25 focus:border-[#1B4D3E]"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="pbj-jenis-belanja" className="block text-sm font-semibold text-slate-700 mb-1.5">
                        Jenis Belanja <span className="text-[#B91C1C]">*</span>
                      </label>
                      <input
                        id="pbj-jenis-belanja"
                        type="text"
                        required
                        value={jenisBelanja}
                        onChange={(e) => setJenisBelanja(e.target.value)}
                        placeholder="Contoh: Belanja Modal"
                        className="w-full min-h-[44px] sm:min-h-[40px] px-3 py-2 border border-slate-300 rounded-[10px] text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-[#1B4D3E]/25 focus:border-[#1B4D3E]"
                      />
                    </div>
                    <div>
                      <label htmlFor="pbj-uraian-belanja" className="block text-sm font-semibold text-slate-700 mb-1.5">
                        Uraian Belanja <span className="text-[#B91C1C]">*</span>
                      </label>
                      <input
                        id="pbj-uraian-belanja"
                        type="text"
                        required
                        value={uraianJenisBelanja}
                        onChange={(e) => setUraianJenisBelanja(e.target.value)}
                        placeholder="Contoh: Belanja Modal Bahan Baku"
                        className="w-full min-h-[44px] sm:min-h-[40px] px-3 py-2 border border-slate-300 rounded-[10px] text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-[#1B4D3E]/25 focus:border-[#1B4D3E]"
                      />
                    </div>
                  </div>
                </div>

                {/* PENYEDIA BARANG / JASA */}
                <div>
                  <label htmlFor="pbj-penyedia" className="block text-sm font-semibold text-slate-700 mb-1.5">
                    Penyedia Barang / Jasa <span className="text-[#B91C1C]">*</span>
                  </label>
                  <select
                    id="pbj-penyedia"
                    value={selectedPenyediaId}
                    onChange={(e) => setSelectedPenyediaId(e.target.value)}
                    className="w-full min-h-[44px] sm:min-h-[40px] px-3 py-2 border border-slate-300 rounded-[10px] text-sm text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-[#1B4D3E]/25 focus:border-[#1B4D3E]"
                  >
                    {penyediaList.map((py) => (
                      <option key={py.id} value={py.id}>
                        {py.perusahaan || (py as any).nama_usaha} (Pimpinan: {py.nama || (py as any).nama_pimpinan})
                      </option>
                    ))}
                  </select>
                </div>

                {/* 7. PEJABAT YANG TERLIBAT */}
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-4">
                  <div className="flex items-center gap-2 pb-2 border-b border-slate-200">
                    <UserCheck className="w-4 h-4 text-[#1B4D3E]" aria-hidden="true" />
                    <span className="font-bold text-slate-900 text-sm">Pejabat &amp; Tim Pengadaan</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label htmlFor="pbj-pka" className="block text-sm font-semibold text-slate-700 mb-1.5">
                        PKA (Pelaksana Kegiatan Anggaran) <span className="text-[#B91C1C]">*</span>
                      </label>
                      <select
                        id="pbj-pka"
                        value={selectedPkaId}
                        onChange={(e) => setSelectedPkaId(e.target.value)}
                        className="w-full min-h-[44px] sm:min-h-[40px] px-3 py-2 border border-slate-300 rounded-[10px] text-sm text-slate-900 bg-white"
                      >
                        {pkaOfficials.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.nama} ({p.jabatan})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label htmlFor="pbj-kades" className="block text-sm font-semibold text-slate-700 mb-1.5">
                        Kepala Desa <span className="text-[#B91C1C]">*</span>
                      </label>
                      <select
                        id="pbj-kades"
                        value={selectedKepalaDesaId}
                        onChange={(e) => setSelectedKepalaDesaId(e.target.value)}
                        className="w-full min-h-[44px] sm:min-h-[40px] px-3 py-2 border border-slate-300 rounded-[10px] text-sm text-slate-900 bg-white"
                      >
                        {kadesOfficials.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.nama} ({p.jabatan})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* TPK Section */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label htmlFor="pbj-ketua-tpk" className="block text-sm font-semibold text-slate-700 mb-1.5">
                        Ketua TPK
                      </label>
                      <select
                        id="pbj-ketua-tpk"
                        value={selectedKetuaTpkId}
                        onChange={(e) => setSelectedKetuaTpkId(e.target.value)}
                        className="w-full min-h-[44px] sm:min-h-[40px] px-3 py-2 border border-slate-300 rounded-[10px] text-sm text-slate-900 bg-white"
                      >
                        {tpkOfficials.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.nama} ({p.jabatan})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label htmlFor="pbj-sekretaris-tpk" className="block text-sm font-semibold text-slate-700 mb-1.5">
                        Sekretaris TPK
                      </label>
                      <select
                        id="pbj-sekretaris-tpk"
                        value={selectedSekretarisTpkId}
                        onChange={(e) => setSelectedSekretarisTpkId(e.target.value)}
                        className="w-full min-h-[44px] sm:min-h-[40px] px-3 py-2 border border-slate-300 rounded-[10px] text-sm text-slate-900 bg-white"
                      >
                        {tpkOfficials.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.nama} ({p.jabatan})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Dynamic Anggota TPK */}
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="block text-sm font-semibold text-slate-700">
                        Anggota TPK ({anggotaTpkIds.length} Orang)
                      </span>
                      {anggotaTpkIds.length < 3 && (
                        <button
                          type="button"
                          onClick={handleAddAnggotaTpk}
                          className="text-xs font-semibold text-[#1B4D3E] hover:underline inline-flex items-center gap-1 cursor-pointer py-1"
                        >
                          <Plus className="w-3.5 h-3.5" aria-hidden="true" /> Tambah Anggota
                        </button>
                      )}
                    </div>
                    <div className="space-y-2">
                      {anggotaTpkIds.map((memberId, idx) => (
                        <div key={idx} className="flex items-center gap-2">
                          <select
                            aria-label={`Anggota TPK nomor ${idx + 1}`}
                            value={memberId}
                            onChange={(e) => {
                              const newIds = [...anggotaTpkIds];
                              newIds[idx] = e.target.value;
                              setAnggotaTpkIds(newIds);
                            }}
                            className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-1.5 border border-slate-300 rounded-lg text-sm text-slate-900 bg-white"
                          >
                            {tpkOfficials.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.nama} ({p.jabatan})
                              </option>
                            ))}
                          </select>
                          {anggotaTpkIds.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleRemoveAnggotaTpk(idx)}
                              aria-label={`Hapus anggota TPK nomor ${idx + 1}`}
                              title="Hapus anggota TPK"
                              className="min-w-[40px] min-h-[40px] inline-flex items-center justify-center text-slate-500 hover:text-[#B91C1C] hover:bg-[#FEF2F2] rounded-lg transition cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* SK TPK */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label htmlFor="pbj-nomor-sk" className="block text-sm font-semibold text-slate-700 mb-1.5">
                        Nomor SK TPK
                      </label>
                      <input
                        id="pbj-nomor-sk"
                        type="text"
                        value={nomorSkTpk}
                        onChange={(e) => setNomorSkTpk(e.target.value)}
                        placeholder="Contoh: 188.4/01/KEP/403.401.02/2026"
                        className="w-full min-h-[44px] sm:min-h-[40px] px-3 py-2 border border-slate-300 rounded-[10px] text-sm text-slate-900 bg-white num-tabular"
                      />
                    </div>
                    <div>
                      <label htmlFor="pbj-tgl-sk" className="block text-sm font-semibold text-slate-700 mb-1.5">
                        Tanggal SK TPK
                      </label>
                      <input
                        id="pbj-tgl-sk"
                        type="text"
                        value={tanggalSkTpk}
                        onChange={(e) => setTanggalSkTpk(e.target.value)}
                        placeholder="dd/mm/yyyy"
                        className="w-full min-h-[44px] sm:min-h-[40px] px-3 py-2 border border-slate-300 rounded-[10px] text-sm text-slate-900 bg-white num-tabular"
                      />
                    </div>
                  </div>
                </div>

                {/* 8. JANGKA WAKTU & DENDA */}
                {metode === 'PERMINTAAN_PENAWARAN' && (
                  <div className="p-4 bg-[#ECFDF5]/60 border border-[#A7F3D0] rounded-xl space-y-3.5">
                    <div className="flex items-center gap-2">
                      <Clock className="w-4 h-4 text-[#1B4D3E]" aria-hidden="true" />
                      <span className="font-bold text-[#143E32] text-sm">
                        Syarat Kontrak Pelaksanaan &amp; Denda Keterlambatan
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <div>
                        <label htmlFor="pbj-jangka-waktu" className="block text-sm font-semibold text-slate-700 mb-1.5">
                          Jangka Waktu Pelaksanaan (Hari Kalender) <span className="text-[#B91C1C]">*</span>
                        </label>
                        <input
                          id="pbj-jangka-waktu"
                          type="number"
                          min="1"
                          required
                          value={jangkaWaktuHari || ''}
                          onChange={(e) => setJangkaWaktuHari(parseInt(e.target.value, 10) || 0)}
                          placeholder="30"
                          className="w-full min-h-[44px] sm:min-h-[40px] px-3 py-2 border border-slate-300 rounded-[10px] text-sm font-bold text-slate-900 num-tabular bg-white"
                        />
                      </div>
                      <div>
                        <label htmlFor="pbj-denda-mode" className="block text-sm font-semibold text-slate-700 mb-1.5">
                          Skema Denda Keterlambatan (Pasal 9)
                        </label>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <select
                            id="pbj-denda-mode"
                            value={dendaMode}
                            onChange={(e) => {
                              const mode = e.target.value as 'PERMIL' | 'PERSEN';
                              setDendaMode(mode);
                              setDendaPersen(mode === 'PERSEN' ? dendaNilai : dendaNilai / 10);
                            }}
                            className="w-full min-h-[44px] sm:min-h-[40px] px-2.5 py-2 border border-slate-300 rounded-[10px] text-sm text-slate-900 bg-white"
                          >
                            <option value="PERMIL">1/1000 (Permil) per Hari</option>
                            <option value="PERSEN">% (Persen) per Hari</option>
                          </select>
                          <div className="relative">
                            <input
                              type="number"
                              aria-label="Besaran denda keterlambatan"
                              step="0.01"
                              min="0"
                              value={dendaNilai}
                              onChange={(e) => {
                                const val = parseFloat(e.target.value) || 0;
                                setDendaNilai(val);
                                setDendaPersen(dendaMode === 'PERSEN' ? val : val / 10);
                              }}
                              className="w-full min-h-[44px] sm:min-h-[40px] px-3 py-2 border border-slate-300 rounded-[10px] text-sm text-slate-900 num-tabular bg-white pr-14"
                            />
                            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-600 font-semibold">
                              {dendaMode === 'PERMIL' ? 'permil' : '%'}
                            </span>
                          </div>
                        </div>
                        <span className="text-xs text-slate-600 mt-1 block">
                          {dendaMode === 'PERMIL'
                            ? `Acuan: ${dendaNilai}/1000 (permil) × Nilai Perjanjian per hari keterlambatan.`
                            : `Format persen: ${dendaNilai}% × Nilai Pekerjaan per hari keterlambatan.`}
                        </span>
                      </div>
                    </div>

                    {/* Preview Simulasi 8 Dokumen */}
                    {previewJadwalPp && (
                      <div className="mt-3 pt-3 border-t border-[#A7F3D0] space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-bold text-[#143E32] flex items-center gap-1.5">
                            <Sparkles className="w-4 h-4 text-[#15803D]" aria-hidden="true" />
                            Simulasi Alur Otomatis 8 Penanggalan Dokumen
                          </span>
                          <StatusBadge
                            tone="info"
                            label={`Masa Kontrak: ${jangkaWaktuHari || 30} Hari Kalender`}
                          />
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 text-xs">
                          <div className="p-2.5 bg-white rounded-lg border border-slate-200">
                            <span className="text-slate-600 block">Surat Perjanjian (SP):</span>
                            <strong className="text-[#143E32] num-tabular block mt-0.5">
                              {previewJadwalPp.tahapan['SURAT_PERJANJIAN']?.tanggal || '-'}
                            </strong>
                            <span className="text-[11px] text-slate-500">Tahap 5 (Hari Kerja)</span>
                          </div>
                          <div className="p-2.5 bg-white rounded-lg border border-slate-200">
                            <span className="text-slate-600 block">Batas Waktu Kontrak:</span>
                            <strong className="text-slate-900 num-tabular block mt-0.5">
                              {previewJadwalPp.batasAkhirKontrak.tanggal}
                            </strong>
                            <span className="text-[11px] text-slate-500">+{jangkaWaktuHari || 30} hari kalender</span>
                          </div>
                          <div className="p-2.5 bg-white rounded-lg border border-slate-200">
                            <span className="text-slate-600 block">Target BAST (Penyedia):</span>
                            <strong className="text-[#15803D] num-tabular block mt-0.5">
                              {previewJadwalPp.tahapan['BAST_HP']?.tanggal || '-'}
                            </strong>
                            <span className="text-[11px] text-[#15803D] font-semibold">Tepat waktu (Bebas Denda)</span>
                          </div>
                          <div className="p-2.5 bg-white rounded-lg border border-slate-200">
                            <span className="text-slate-600 block">Target BA Pembayaran:</span>
                            <strong className="text-[#143E32] num-tabular block mt-0.5">
                              {previewJadwalPp.tahapan['BA_PEMBAYARAN_PKP']?.tanggal || '-'}
                            </strong>
                            <span className="text-[11px] text-slate-500">Tahap 8 (+2 HK BAST)</span>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* 9, 10, 11, 12. RINCIAN ITEM PENGADAAN */}
                <div className="space-y-3 pt-1">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <h4 className="font-bold text-slate-900 text-sm">Rincian Barang &amp; Jasa</h4>
                      <p className="text-xs text-slate-600">
                        Input uraian, volume, satuan, harga satuan penawaran, dan harga negosiasi.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleAddItem}
                      className="btn-secondary self-start sm:self-auto text-xs"
                    >
                      <Plus className="w-4 h-4" aria-hidden="true" />
                      <span>Tambah Item</span>
                    </button>
                  </div>

                  <div className="space-y-3.5">
                    {calculatedItems.map((item, idx) => (
                      <div
                        key={item.id}
                        className={`p-4 bg-white border rounded-xl space-y-3.5 transition ${
                          item.isNegoExceeding ? 'border-[#FECACA] bg-[#FEF2F2]/40' : 'border-slate-200'
                        }`}
                      >
                        <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                          <div className="flex items-center gap-2">
                            <span className="px-2.5 py-0.5 bg-slate-100 text-slate-800 font-bold text-xs rounded-md num-tabular">
                              Item #{idx + 1}
                            </span>
                            <span className="text-xs text-slate-600">Rincian Barang / Jasa</span>
                          </div>
                          {formItems.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleRemoveItem(idx)}
                              aria-label={`Hapus baris item nomor ${idx + 1}`}
                              title="Hapus baris item"
                              className="min-w-[36px] min-h-[36px] inline-flex items-center justify-center text-slate-500 hover:text-[#B91C1C] hover:bg-[#FEF2F2] rounded-lg transition cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" aria-hidden="true" />
                            </button>
                          )}
                        </div>

                        {/* Row 1: Uraian, Volume, Satuan */}
                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                          <div className="sm:col-span-6">
                            <label htmlFor={`pbj-item-uraian-${idx}`} className="block text-xs font-semibold text-slate-700 mb-1">
                              Uraian Barang / Jasa <span className="text-[#B91C1C]">*</span>
                            </label>
                            <input
                              id={`pbj-item-uraian-${idx}`}
                              type="text"
                              required
                              value={item.uraian}
                              onChange={(e) => handleItemFieldChange(idx, 'uraian', e.target.value)}
                              placeholder="Contoh: Semen Portland Komposit (PCC)"
                              className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-1.5 border border-slate-300 rounded-lg text-sm text-slate-900 bg-white"
                            />
                          </div>

                          <div className="sm:col-span-3">
                            <label htmlFor={`pbj-item-vol-${idx}`} className="block text-xs font-semibold text-slate-700 mb-1">
                              Volume <span className="text-[#B91C1C]">*</span>
                            </label>
                            <input
                              id={`pbj-item-vol-${idx}`}
                              type="number"
                              min="0.01"
                              step="any"
                              required
                              value={item.volume || ''}
                              onChange={(e) => handleItemFieldChange(idx, 'volume', parseFloat(e.target.value) || 0)}
                              className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-1.5 border border-slate-300 rounded-lg text-sm font-bold text-slate-900 num-tabular bg-white"
                            />
                          </div>

                          <div className="sm:col-span-3">
                            <label htmlFor={`pbj-item-sat-${idx}`} className="block text-xs font-semibold text-slate-700 mb-1">
                              Satuan <span className="text-[#B91C1C]">*</span>
                            </label>
                            <select
                              id={`pbj-item-sat-${idx}`}
                              value={item.satuan}
                              onChange={(e) => handleItemFieldChange(idx, 'satuan', e.target.value)}
                              className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-1.5 border border-slate-300 rounded-lg text-sm text-slate-900 bg-white"
                            >
                              {satuanList.map((s) => (
                                <option key={s.id} value={s.nama}>
                                  {s.nama}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>

                        {/* Row 2: Harga Satuan & Harga Negosiasi */}
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div>
                            <label htmlFor={`pbj-item-hrgsat-${idx}`} className="block text-xs font-semibold text-slate-700 mb-1">
                              Harga Satuan Penawaran (Rp) <span className="text-[#B91C1C]">*</span>
                            </label>
                            <input
                              id={`pbj-item-hrgsat-${idx}`}
                              type="text"
                              required
                              value={item.harga_satuan_str}
                              onChange={(e) => handleItemFieldChange(idx, 'harga_satuan_str', e.target.value)}
                              placeholder="Contoh: 75.000"
                              className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-1.5 border border-slate-300 rounded-lg text-sm font-bold text-slate-900 num-tabular bg-white"
                            />
                          </div>

                          <div>
                            <label htmlFor={`pbj-item-hrgnego-${idx}`} className="block text-xs font-semibold text-slate-700 mb-1">
                              Harga Negosiasi (Rp)
                            </label>
                            <input
                              id={`pbj-item-hrgnego-${idx}`}
                              type="text"
                              value={item.harga_negosiasi_str}
                              onChange={(e) => handleItemFieldChange(idx, 'harga_negosiasi_str', e.target.value)}
                              placeholder="Contoh: 73.000"
                              className={`w-full min-h-[44px] sm:min-h-[38px] px-3 py-1.5 border rounded-lg text-sm font-bold text-slate-900 num-tabular bg-white ${
                                item.isNegoExceeding ? 'border-[#B91C1C] ring-1 ring-[#B91C1C]' : 'border-slate-300'
                              }`}
                            />
                            {item.isNegoExceeding && (
                              <span className="text-xs text-[#B91C1C] font-semibold mt-1 block">
                                Harga negosiasi tidak boleh lebih besar dari harga penawaran.
                              </span>
                            )}
                          </div>

                          <div>
                            <span className="block text-xs font-semibold text-slate-700 mb-1">
                              Subtotal Negosiasi
                            </span>
                            <div className="min-h-[44px] sm:min-h-[38px] px-3 py-1.5 bg-slate-100 border border-slate-200 rounded-lg text-sm font-bold text-slate-900 text-right num-tabular flex items-center justify-end">
                              {formatRupiah(item.subtotalNegosiasi)}
                            </div>
                          </div>
                        </div>

                        {/* Spesifikasi Teknis */}
                        <div>
                          <label htmlFor={`pbj-item-spek-${idx}`} className="block text-xs font-semibold text-slate-700 mb-1">
                            Spesifikasi Teknis
                          </label>
                          <input
                            id={`pbj-item-spek-${idx}`}
                            type="text"
                            value={item.spesifikasi}
                            onChange={(e) => handleItemFieldChange(idx, 'spesifikasi', e.target.value)}
                            placeholder="Merek, tipe, standar SNI, atau mutu bahan"
                            className="w-full min-h-[44px] sm:min-h-[38px] px-3 py-1.5 border border-slate-300 rounded-lg text-sm text-slate-900 bg-white"
                          />
                        </div>

                        {/* 9. Checkbox Jadwal Pengiriman */}
                        <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-2">
                          <span className="text-xs font-semibold text-slate-700 mr-1">
                            Jadwal Pengiriman:
                          </span>
                          {['1', '2', '3', '4', '5'].map((week) => {
                            const isChecked = item.minggu_kirim.includes(week);
                            const roman = week === '1' ? 'I' : week === '2' ? 'II' : week === '3' ? 'III' : week === '4' ? 'IV' : 'V';
                            return (
                              <label
                                key={week}
                                className={`inline-flex items-center gap-1.5 min-h-[36px] px-2.5 py-1 rounded-lg border text-xs cursor-pointer transition ${
                                  isChecked
                                    ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#143E32] font-semibold'
                                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={isChecked}
                                  onChange={() => handleToggleMinggu(idx, week)}
                                  className="w-3.5 h-3.5 accent-[#1B4D3E] rounded border-slate-300"
                                />
                                <span>Minggu {roman}</span>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* 11. RINGKASAN TOTAL DUAL DI SUB-BOX */}
                <div className="p-4 bg-[#ECFDF5] border border-[#A7F3D0] rounded-xl space-y-2 text-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-700">Total Penawaran:</span>
                    <span className="font-semibold text-slate-900 num-tabular">
                      {formatRupiah(totalPenawaran)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-700">Total Hasil Negosiasi:</span>
                    <span className="font-bold text-[#143E32] text-base num-tabular">
                      {formatRupiah(totalNegosiasi)}
                    </span>
                  </div>
                  <div className="pt-2 border-t border-[#A7F3D0] flex items-center justify-between">
                    <span className="text-[#15803D] font-bold flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4" aria-hidden="true" />
                      Efisiensi Anggaran (Hemat):
                    </span>
                    <span className="font-bold text-[#15803D] num-tabular">
                      {formatRupiah(selisihHemat)} ({persenHemat}%)
                    </span>
                  </div>
                </div>
              </div>

              {/* 11 & 14. PINNED FOOTER DENGAN RINGKASAN & TOMBOL SIMPAN */}
              <div className="px-5 sm:px-6 py-4 border-t border-slate-200 bg-slate-50 shrink-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="text-sm flex flex-wrap items-center gap-2.5">
                  <div>
                    <span className="text-slate-600">Total Akhir: </span>
                    <strong className="text-[#143E32] font-bold text-base num-tabular">
                      {formatRupiah(totalNegosiasi)}
                    </strong>
                  </div>
                  {selisihHemat > 0 && (
                    <StatusBadge tone="success" label={`Hemat ${formatRupiah(selisihHemat)}`} />
                  )}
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
                    disabled={isSaving || !!validationError}
                    className="btn-primary"
                  >
                    {isSaving ? (
                      <>
                        <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                        <span>Menyimpan Transaksi...</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                        <span>Simpan Transaksi Pengadaan</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Detail Item Modal */}
      {selectedPengadaanDetail && (
        <div
          className="fixed inset-0 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center z-50 p-3 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-rincian-item-title"
        >
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between shrink-0">
              <div className="min-w-0 pr-3">
                <h4 id="modal-rincian-item-title" className="text-base font-bold text-slate-900">
                  Rincian Barang / Jasa Pengadaan
                </h4>
                <p className="text-xs text-slate-600 num-tabular mt-0.5 truncate">
                  {selectedPengadaanDetail.nomor_surat}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPengadaanDetail(null)}
                aria-label="Tutup rincian barang"
                className="min-w-[40px] min-h-[40px] rounded-lg flex items-center justify-center text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto flex-1">
              {(() => {
                const detailItems = pengadaanItemList.filter(
                  (i) =>
                    i.transaksi_id === selectedPengadaanDetail.id ||
                    (i as any).pengadaan_id === selectedPengadaanDetail.id
                );

                return (
                  <>
                    {/* Tabel Desktop */}
                    <div className="hidden sm:block overflow-y-auto max-h-72 border border-slate-200 rounded-xl">
                      <table className="w-full text-left text-sm border-collapse">
                        <thead className="sticky top-0 bg-slate-50 font-semibold text-slate-600 border-b border-slate-200 text-xs uppercase">
                          <tr>
                            <th className="py-2.5 px-3 text-center w-10">No</th>
                            <th className="py-2.5 px-3">Uraian &amp; Spesifikasi</th>
                            <th className="py-2.5 px-3 text-center">Vol</th>
                            <th className="py-2.5 px-3 text-right">Harga Satuan</th>
                            <th className="py-2.5 px-3 text-right">Harga Nego</th>
                            <th className="py-2.5 px-3 text-right">Subtotal</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                          {detailItems.map((item, idx) => {
                            const hrg =
                              item.harga_negosiasi > 0
                                ? item.harga_negosiasi
                                : item.harga_satuan || (item as any).harga || 0;
                            const subtotal = (Number(item.volume) || 0) * hrg;
                            return (
                              <tr key={item.id || idx}>
                                <td className="py-2.5 px-3 text-center text-slate-500 num-tabular">
                                  {idx + 1}
                                </td>
                                <td className="py-2.5 px-3">
                                  <p className="font-semibold text-slate-900">
                                    {item.uraian || (item as any).uraian_barang}
                                  </p>
                                  {item.spesifikasi && (
                                    <p className="text-xs text-slate-600 mt-0.5">{item.spesifikasi}</p>
                                  )}
                                </td>
                                <td className="py-2.5 px-3 text-center font-semibold text-slate-800 num-tabular whitespace-nowrap">
                                  {item.volume} {item.satuan}
                                </td>
                                <td className="py-2.5 px-3 text-right text-slate-700 num-tabular whitespace-nowrap">
                                  {formatRupiah(item.harga_satuan || (item as any).harga || 0)}
                                </td>
                                <td className="py-2.5 px-3 text-right font-semibold text-[#15803D] num-tabular whitespace-nowrap">
                                  {formatRupiah(item.harga_negosiasi || 0)}
                                </td>
                                <td className="py-2.5 px-3 text-right font-bold text-slate-900 num-tabular whitespace-nowrap">
                                  {formatRupiah(subtotal)}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>

                    {/* Kartu Mobile */}
                    <div className="sm:hidden space-y-2.5">
                      {detailItems.map((item, idx) => {
                        const hrg =
                          item.harga_negosiasi > 0
                            ? item.harga_negosiasi
                            : item.harga_satuan || (item as any).harga || 0;
                        const subtotal = (Number(item.volume) || 0) * hrg;
                        return (
                          <div
                            key={item.id || idx}
                            className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5 text-sm"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <p className="font-semibold text-slate-900">
                                {idx + 1}. {item.uraian || (item as any).uraian_barang}
                              </p>
                              <span className="font-bold text-slate-900 num-tabular shrink-0">
                                {formatRupiah(subtotal)}
                              </span>
                            </div>
                            {item.spesifikasi && (
                              <p className="text-xs text-slate-600">{item.spesifikasi}</p>
                            )}
                            <p className="text-xs text-slate-600 num-tabular">
                              {item.volume} {item.satuan} × {formatRupiah(hrg)}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  </>
                );
              })()}

              <div className="mt-4 pt-3 border-t border-slate-200 flex items-center justify-between text-sm">
                <span className="font-bold text-slate-800">Total Transaksi:</span>
                <span className="text-base font-bold text-[#143E32] num-tabular">
                  {formatRupiah(selectedPengadaanDetail.total)}
                </span>
              </div>
            </div>

            <div className="px-5 py-4 border-t border-slate-200 bg-slate-50 flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setSelectedPengadaanDetail(null)}
                className="btn-secondary"
              >
                Tutup
              </button>
              <button
                type="button"
                onClick={() => {
                  const p = selectedPengadaanDetail;
                  setSelectedPengadaanDetail(null);
                  if (p.metode === 'PEMBELIAN_LANGSUNG' || p.jenis === 'langsung') {
                    setPlPrintPengadaan(p);
                  } else {
                    setPpPrintPengadaan(p);
                  }
                }}
                className="btn-primary"
              >
                <Printer className="w-4 h-4" aria-hidden="true" />
                <span>Cetak Dokumen Pengadaan</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Dialog Konfirmasi Batalkan Transaksi */}
      <ConfirmDialog
        open={Boolean(voidTarget)}
        title="Batalkan Transaksi Pengadaan?"
        description="Status transaksi akan diubah menjadi Dibatalkan dan nomor urut surat tidak dapat digunakan kembali."
        itemName={
          voidTarget
            ? `${voidTarget.nomor_surat || voidTarget.id} — ${
                kegiatanMap.get(voidTarget.kegiatan_id)?.nama_kegiatan ||
                voidTarget.nama_pekerjaan ||
                'Transaksi PBJ'
              }`
            : undefined
        }
        confirmLabel="Ya, Batalkan Transaksi"
        cancelLabel="Kembali"
        variant="danger"
        isLoading={isVoiding}
        onCancel={() => setVoidTarget(null)}
        onConfirm={() => {
          if (voidTarget) {
            void executeBatalkanTransaksi(voidTarget);
          }
        }}
      />

      {/* Pembelian Langsung Print Modal (Lazy-loaded, Isi Dokumen Tidak Diubah) */}
      {plPrintPengadaan && (() => {
        const targetId = String(plPrintPengadaan.id || '').trim();
        const tx = transaksiList.find((t) => String(t.id || '').trim() === targetId);
        const kegId = String(tx?.kegiatan_id || plPrintPengadaan.kegiatan_id || '').trim();
        const penyId = String(tx?.penyedia_id || plPrintPengadaan.penyedia_id || '').trim();
        const pkaId = String(tx?.pka_id || plPrintPengadaan.pka_id || '').trim();
        const kegiatan = kegiatanList.find((k) => String(k.id || '').trim() === kegId) || null;
        const penyedia = penyediaList.find((py) => String(py.id || '').trim() === penyId) || null;
        const pka = pejabatList.find((pj) => String(pj.id || '').trim() === pkaId) || null;
        return (
          <Suspense fallback={null}>
            <PembelianLangsungPrintModal
              transaksiId={plPrintPengadaan.id}
              transaksi={tx || (plPrintPengadaan as any)}
              items={pengadaanItemList.filter(
                (i) =>
                  String(i.transaksi_id || '').trim() === targetId ||
                  String((i as any).pengadaan_id || '').trim() === targetId
              )}
              kegiatan={kegiatan}
              penyedia={penyedia}
              pka={pka}
              desa={desaInfo || profilDesa}
              profilDesa={profilDesa}
              onClose={() => setPlPrintPengadaan(null)}
            />
          </Suspense>
        );
      })()}

      {/* Permintaan Penawaran Print Modal (Lazy-loaded, Isi Dokumen Tidak Diubah) */}
      {ppPrintPengadaan && (() => {
        const targetId = String(ppPrintPengadaan.id || '').trim();
        const tx = transaksiList.find((t) => String(t.id || '').trim() === targetId);
        const kegId = String(tx?.kegiatan_id || ppPrintPengadaan.kegiatan_id || '').trim();
        const penyId = String(tx?.penyedia_id || ppPrintPengadaan.penyedia_id || '').trim();
        const pkaId = String(tx?.pka_id || ppPrintPengadaan.pka_id || '').trim();
        const kadesId = String(tx?.kepala_desa_id || ppPrintPengadaan.kepala_desa_id || '').trim();
        const kegiatan = kegiatanList.find((k) => String(k.id || '').trim() === kegId) || null;
        const penyedia = penyediaList.find((py) => String(py.id || '').trim() === penyId) || null;
        const pka = pejabatList.find((pj) => String(pj.id || '').trim() === pkaId) || null;
        const kepalaDesa =
          pejabatList.find((pj) => String(pj.id || '').trim() === kadesId) ||
          pejabatList.find((pj) => pj.peran === 'KEPALA_DESA') ||
          null;
        return (
          <Suspense fallback={null}>
            <PermintaanPenawaranPrintModal
              transaksiId={ppPrintPengadaan.id}
              transaksi={tx || (ppPrintPengadaan as any)}
              items={pengadaanItemList.filter(
                (i) =>
                  String(i.transaksi_id || '').trim() === targetId ||
                  String((i as any).pengadaan_id || '').trim() === targetId
              )}
              kegiatan={kegiatan}
              penyedia={penyedia}
              pka={pka}
              kepalaDesa={kepalaDesa}
              desa={desaInfo || profilDesa}
              profilDesa={profilDesa}
              onClose={() => setPpPrintPengadaan(null)}
            />
          </Suspense>
        );
      })()}
    </div>
  );
};

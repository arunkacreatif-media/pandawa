/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo } from 'react';
import { useAuth } from '../../context/AuthContext';
import {
  TabName,
  ProfilDesa,
} from '../../types/pbj';
import { spreadsheetService, formatKodeIfDate } from '../../services/spreadsheet';
import {
  PENGATURAN_KEY_SEKDES,
  PENGATURAN_KEY_BENDAHARA,
} from '../Cetak/PenerimaanPrintModal';
import {
  Search,
  Plus,
  Pencil,
  Trash2,
  Download,
  Upload,
  AlertCircle,
  Building,
  Briefcase,
  Hash,
  Truck,
  Ruler,
  UserSquare2,
  Users,
  Image as ImageIcon,
  Loader2,
  RefreshCw,
  FileSpreadsheet,
  Eye,
  EyeOff,
  X,
} from 'lucide-react';
import { useDebounce } from '../../hooks/useDebounce';
import { StatusBadge } from '../ui/StatusBadge';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { useToast } from '../ui/ToastContext';
import { TableSkeleton } from '../ui/Skeleton';
import { EmptyState, ErrorState } from '../ui/EmptyState';
import { Pagination } from '../ui/Pagination';

// Pustaka Excel (xlsx) dimuat malas hanya saat tombol Ekspor/Unduh Format/Impor Excel digunakan
const loadXlsx = () => import('xlsx');

interface MasterDataViewProps {
  onProfilUpdated?: () => void;
}

type MasterTab = 'PROFIL_DESA' | 'BIDANG' | 'KODE_BELANJA' | 'PENYEDIA' | 'SATUAN' | 'PKA' | 'USERS';

const PAGE_SIZE = 15;

// Hanya untuk tampilan layar — TIDAK pernah ditulis balik ke spreadsheet
const formatTeleponDisplay = (raw: unknown): string => {
  const str = String(raw ?? '').trim();
  if (!str) return '-';
  if (str.startsWith('0') || str.startsWith('+')) return str;
  const digitsOnly = str.replace(/[\s-]/g, '');
  if (/^[1-9]\d{6,}$/.test(digitsOnly) && !digitsOnly.startsWith('62')) {
    return `0${str}`;
  }
  return str;
};

// Samarkan sebagian digit NPWP untuk keamanan tampilan
const maskNpwpDisplay = (raw: unknown): string => {
  const str = String(raw ?? '').trim();
  if (!str) return '-';
  const digitPositions: number[] = [];
  for (let i = 0; i < str.length; i++) {
    if (/\d/.test(str[i])) digitPositions.push(i);
  }
  if (digitPositions.length <= 5) {
    return str.replace(/\d/g, '•');
  }
  const visibleSet = new Set<number>([
    ...digitPositions.slice(0, 2),
    ...digitPositions.slice(-3),
  ]);
  return str
    .split('')
    .map((ch, idx) => (/\d/.test(ch) && !visibleSet.has(idx) ? '•' : ch))
    .join('');
};

const TAB_LABELS: Record<MasterTab, string> = {
  PENYEDIA: 'Penyedia Barang/Jasa',
  BIDANG: 'Bidang & Kegiatan',
  KODE_BELANJA: 'Kode Belanja',
  SATUAN: 'Satuan Barang',
  PKA: 'PKA (Pelaksana Kegiatan)',
  PROFIL_DESA: 'Profil Desa',
  USERS: 'Pengguna Sistem',
};

export const MasterDataView: React.FC<MasterDataViewProps> = ({ onProfilUpdated }) => {
  const { isAdmin, activeTenant, syncUserCredential, removeUserCredential } = useAuth();
  const { toastSuccess, toastError } = useToast();

  const [activeTab, setActiveTab] = useState<MasterTab>('PENYEDIA');
  const [searchQuery, setSearchQuery] = useState('');
  const debouncedSearch = useDebounce(searchQuery, 250);
  const [currentPage, setCurrentPage] = useState(1);

  const [dataList, setDataList] = useState<any[]>([]);
  const [_profilDesa, setProfilDesa] = useState<ProfilDesa | null>(null);
  const [sekretarisDesaDefault, setSekretarisDesaDefault] = useState('');
  const [bendaharaDesaDefault, setBendaharaDesaDefault] = useState('');
  const [isInitialLoading, setIsInitialLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // State untuk menampilkan NPWP penuh (hanya untuk admin)
  const [revealedNpwpMap, setRevealedNpwpMap] = useState<Record<string, boolean>>({});

  // Modal states
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<any | null>(null);
  const [formData, setFormData] = useState<Record<string, any>>({});
  const [accountPasswordInput, setAccountPasswordInput] = useState('');

  // Confirm delete dialog
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; label: string } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Excel Import states
  const [excelFile, setExcelFile] = useState<File | null>(null);
  const [parsedExcelRows, setParsedExcelRows] = useState<any[]>([]);
  const [isExcelModalOpen, setIsExcelModalOpen] = useState(false);
  const [excelImportMode, setExcelImportMode] = useState<'append' | 'replace'>('append');
  const [isImportingExcel, setIsImportingExcel] = useState(false);

  const loadData = async () => {
    setLoadError(null);
    setIsInitialLoading(true);
    try {
      if (activeTab === 'PROFIL_DESA') {
        const [profil] = await Promise.all([
          spreadsheetService.getProfilDesa(),
          spreadsheetService.read('PENGATURAN'),
        ]);
        setProfilDesa(profil);
        setFormData(profil);
        let fallbackLocal: { sekretaris_desa?: string; bendahara_desa?: string } = {};
        try {
          const raw = localStorage.getItem('pbj_desa_penerimaan_penandatangan');
          if (raw) fallbackLocal = JSON.parse(raw);
        } catch {
          // ignore
        }
        setSekretarisDesaDefault(
          spreadsheetService.getPengaturanSync(PENGATURAN_KEY_SEKDES, '') ||
            String(fallbackLocal.sekretaris_desa || '').trim()
        );
        setBendaharaDesaDefault(
          spreadsheetService.getPengaturanSync(PENGATURAN_KEY_BENDAHARA, '') ||
            String(fallbackLocal.bendahara_desa || '').trim()
        );
      } else {
        const rows = await spreadsheetService.read(activeTab as TabName);
        setDataList(rows);
      }
    } catch (err: any) {
      const msg = err?.message || `Gagal memuat data ${TAB_LABELS[activeTab]}.`;
      setLoadError(msg);
      toastError(msg, loadData, 'Gagal Memuat Data');
    } finally {
      setIsInitialLoading(false);
    }
  };

  useEffect(() => {
    setSearchQuery('');
    setCurrentPage(1);
    setRevealedNpwpMap({});
    loadData();
  }, [activeTab, activeTenant?.id]);

  useEffect(() => {
    setCurrentPage(1);
  }, [debouncedSearch]);

  useEffect(() => {
    if (!isModalOpen && !isExcelModalOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isModalOpen && !isSaving) setIsModalOpen(false);
        if (isExcelModalOpen && !isImportingExcel) {
          setIsExcelModalOpen(false);
          setParsedExcelRows([]);
          setExcelFile(null);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isModalOpen, isExcelModalOpen, isSaving, isImportingExcel]);

  const toggleRevealNpwp = (rowKey: string) => {
    if (!isAdmin) return;
    setRevealedNpwpMap((prev) => ({ ...prev, [rowKey]: !prev[rowKey] }));
  };

  const getItemDisplayLabel = (item: any): string => {
    if (activeTab === 'PENYEDIA') return item.perusahaan || item.nama || item.id || 'Penyedia';
    if (activeTab === 'BIDANG') return `${formatKodeIfDate(item.kode)} — ${item.kegiatan || item.bidang}`;
    if (activeTab === 'KODE_BELANJA') return `${formatKodeIfDate(item.kode)} — ${item.uraian_belanja}`;
    if (activeTab === 'SATUAN') return item.nama || item.id || 'Satuan';
    if (activeTab === 'PKA') return `${item.nama} (${item.jabatan || 'PKA'})`;
    if (activeTab === 'USERS') return `${item.nama} (${item.email})`;
    return item.id || item.kode || item.email || 'Data';
  };

  const handleOpenAdd = () => {
    setEditingItem(null);
    if (activeTab === 'PENYEDIA') {
      setFormData({
        id: `PENY-${Date.now().toString().slice(-4)}`,
        nama: '',
        jabatan: '',
        perusahaan: '',
        alamat_perusahaan: '',
        siup: '',
        npwp: '',
        no_telepon: '',
      });
    } else if (activeTab === 'BIDANG') {
      setFormData({
        kode: '',
        bidang: '',
        sub_bidang: '',
        kegiatan: '',
      });
    } else if (activeTab === 'KODE_BELANJA') {
      setFormData({
        kode: '',
        jenis_belanja: 'Belanja Barang dan Jasa',
        uraian_belanja: '',
      });
    } else if (activeTab === 'SATUAN') {
      setFormData({
        id: String(dataList.length + 1),
        nama: '',
        deskripsi: '',
      });
    } else if (activeTab === 'PKA') {
      setFormData({
        id: String(dataList.length + 1),
        nama: '',
        jabatan: '',
      });
    } else if (activeTab === 'USERS') {
      setFormData({
        email: '',
        nama: '',
        peran: 'operator',
      });
    }
    setAccountPasswordInput('');
    setIsModalOpen(true);
  };

  const handleOpenEdit = (item: any) => {
    setEditingItem(item);
    // Salin data apa adanya (tidak memodifikasi no_telepon dari spreadsheet)
    setFormData({ ...item });
    setAccountPasswordInput('');
    setIsModalOpen(true);
  };

  const handleLogoFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      toastError('Berkas yang dipilih harus berupa gambar (PNG, JPG, SVG, atau WebP).');
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const rawDataUrl = event.target?.result as string;
      const img = document.createElement('img');
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const maxDim = 260;
        let width = img.width;
        let height = img.height;
        if (width > height) {
          if (width > maxDim) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          }
        } else {
          if (height > maxDim) {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, width, height);
          const compressedDataUrl = canvas.toDataURL('image/png');
          setFormData((prev) => ({ ...prev, logo_url: compressedDataUrl }));
          toastSuccess('Logo desa berhasil dimuat. Klik "Simpan Profil Desa" untuk menyimpan ke Basis Data.');
        }
      };
      img.src = rawDataUrl;
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);

    try {
      if (activeTab === 'PROFIL_DESA') {
        const res = await spreadsheetService.saveProfilDesa(formData as ProfilDesa);
        const sekdesClean = sekretarisDesaDefault.trim();
        const bendaharaClean = bendaharaDesaDefault.trim();
        await Promise.all([
          spreadsheetService.setPengaturan(PENGATURAN_KEY_SEKDES, sekdesClean),
          spreadsheetService.setPengaturan(PENGATURAN_KEY_BENDAHARA, bendaharaClean),
        ]);
        try {
          localStorage.setItem(
            'pbj_desa_penerimaan_penandatangan',
            JSON.stringify({
              sekretaris_desa: sekdesClean,
              bendahara_desa: bendaharaClean,
            })
          );
        } catch {
          // ignore
        }
        if (res.success) {
          toastSuccess(res.message || 'Profil desa berhasil disimpan ke Basis Data Cloud.');
          if (onProfilUpdated) onProfilUpdated();
        } else {
          toastError(res.message || 'Gagal menyimpan profil desa.');
        }
      } else {
        if (activeTab === 'USERS' && accountPasswordInput && accountPasswordInput.length < 6) {
          toastError('Kata sandi login akun minimal 6 karakter (atau biarkan kosong).');
          setIsSaving(false);
          return;
        }

        // Pastikan skema tab USERS tetap 3 kolom persis (email, nama, peran) — kata sandi TIDAK pernah ditulis ke tabel USERS
        const payloadToSave =
          activeTab === 'USERS'
            ? {
                email: String(formData.email || '').trim().toLowerCase(),
                nama: String(formData.nama || '').trim(),
                peran: formData.peran === 'admin' ? 'admin' : 'operator',
              }
            : formData;

        if (editingItem) {
          const res = await spreadsheetService.update(activeTab as TabName, payloadToSave);
          if (res.success) {
            if (activeTab === 'USERS') {
              await syncUserCredential({
                email: payloadToSave.email,
                nama: payloadToSave.nama,
                peran: payloadToSave.peran,
                password: accountPasswordInput || undefined,
              });
            }
            toastSuccess('Data berhasil diperbarui di Basis Data.');
            setIsModalOpen(false);
            setAccountPasswordInput('');
            await loadData();
          } else {
            toastError(res.message || 'Gagal memperbarui data.');
          }
        } else {
          const res = await spreadsheetService.append(activeTab as TabName, payloadToSave);
          if (res.success) {
            if (activeTab === 'USERS') {
              await syncUserCredential({
                email: payloadToSave.email,
                nama: payloadToSave.nama,
                peran: payloadToSave.peran,
                password: accountPasswordInput || undefined,
              });
            }
            toastSuccess('Data baru berhasil ditambahkan ke Basis Data.');
            setIsModalOpen(false);
            setAccountPasswordInput('');
            await loadData();
          } else {
            toastError(res.message || 'Gagal menambahkan data.');
          }
        }
      }
    } catch (err: any) {
      toastError(err?.message || 'Terjadi kesalahan saat menyimpan data.');
    } finally {
      setIsSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    try {
      const res = await spreadsheetService.delete(activeTab as TabName, deleteTarget.id);
      if (res.success) {
        if (activeTab === 'USERS') {
          await removeUserCredential(deleteTarget.id);
        }
        toastSuccess(`Data "${deleteTarget.label}" berhasil dihapus.`);
        setDeleteTarget(null);
        await loadData();
      } else {
        toastError(res.message || 'Gagal menghapus data.', confirmDelete);
      }
    } catch (err: any) {
      toastError(err?.message || 'Gagal menghapus data.', confirmDelete);
    } finally {
      setIsDeleting(false);
    }
  };

  // Ekspor Data ke Excel (.xlsx)
  const handleExportExcel = async () => {
    try {
      if (!dataList || dataList.length === 0) {
        toastError(`Tidak ada data pada tab ${TAB_LABELS[activeTab]} untuk diekspor.`);
        return;
      }

      const XLSX = await loadXlsx();
      const wb = XLSX.utils.book_new();
      let exportRows: any[] = [];

      if (activeTab === 'PENYEDIA') {
        exportRows = dataList.map((item, idx) => ({
          No: idx + 1,
          'Nama Perusahaan / Usaha': item.perusahaan || '',
          'Nama Pimpinan': item.nama || '',
          Jabatan: item.jabatan || '',
          'Alamat Perusahaan': item.alamat_perusahaan || '',
          NPWP: item.npwp || '',
          'SIUP / NIB': item.siup || '',
          'No. Telepon': item.no_telepon || '',
        }));
      } else if (activeTab === 'BIDANG') {
        exportRows = dataList.map((item, idx) => ({
          No: idx + 1,
          Kode: item.kode || '',
          Bidang: item.bidang || '',
          'Sub Bidang': item.sub_bidang || '',
          Kegiatan: item.kegiatan || '',
        }));
      } else if (activeTab === 'KODE_BELANJA') {
        exportRows = dataList.map((item, idx) => ({
          No: idx + 1,
          Kode: item.kode || '',
          'Jenis Belanja': item.jenis_belanja || '',
          'Uraian Belanja': item.uraian_belanja || '',
        }));
      } else if (activeTab === 'SATUAN') {
        exportRows = dataList.map((item, idx) => ({
          No: idx + 1,
          'Nama Satuan': item.nama || '',
          'Deskripsi / Keterangan': item.deskripsi || '',
        }));
      } else if (activeTab === 'PKA') {
        exportRows = dataList.map((item, idx) => ({
          No: idx + 1,
          'Nama Lengkap & Gelar': item.nama || '',
          'Jabatan Kedinasan': item.jabatan || '',
        }));
      } else {
        exportRows = dataList;
      }

      const ws = XLSX.utils.json_to_sheet(exportRows);
      XLSX.utils.book_append_sheet(wb, ws, activeTab);
      XLSX.writeFile(wb, `Master_${activeTab}_Desa.xlsx`);
      toastSuccess(`Data ${TAB_LABELS[activeTab]} berhasil diekspor ke berkas Excel (.xlsx).`);
    } catch (err: any) {
      toastError(`Gagal mengekspor Excel: ${err?.message || 'kesalahan tidak diketahui'}`);
    }
  };

  // CSV Export (fallback untuk tab Pengguna)
  const handleExportCsv = () => {
    if (dataList.length === 0) {
      toastError(`Tidak ada data pada tab ${TAB_LABELS[activeTab]} untuk diekspor.`);
      return;
    }
    const headers = Object.keys(dataList[0]);
    const csvRows = [
      headers.join(','),
      ...dataList.map((row) =>
        headers
          .map((h) => {
            const val = row[h] !== undefined ? String(row[h]).replace(/"/g, '""') : '';
            return `"${val}"`;
          })
          .join(',')
      ),
    ];
    const blob = new Blob([csvRows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `Master_${activeTab}_Desa.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toastSuccess(`Data ${TAB_LABELS[activeTab]} berhasil diekspor ke berkas CSV.`);
  };

  // CSV Import (fallback)
  const handleImportCsv = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const text = event.target?.result as string;
        const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
        if (lines.length <= 1) {
          toastError('Berkas CSV tidak berisi data yang cukup.');
          return;
        }

        const headers = lines[0].split(',').map((h) => h.replace(/^"|"$/g, '').trim());
        let importedCount = 0;

        for (let i = 1; i < lines.length; i++) {
          const cols = lines[i].split(',').map((c) => c.replace(/^"|"$/g, '').trim());
          const obj: any = {};
          headers.forEach((h, index) => {
            obj[h] = cols[index] || '';
          });

          if (!obj.id && (activeTab === 'PENYEDIA' || activeTab === 'SATUAN' || activeTab === 'PKA')) {
            obj.id = `ID-${Date.now().toString().slice(-4)}-${i}`;
          }

          await spreadsheetService.append(activeTab as TabName, obj);
          importedCount++;
        }

        toastSuccess(`Berhasil mengimpor ${importedCount} data ke tab ${TAB_LABELS[activeTab]}.`);
        await loadData();
      } catch (err: any) {
        toastError(`Gagal membaca CSV: ${err?.message || 'format tidak valid'}`);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  // Unduh Contoh Format Excel
  const handleDownloadExcelTemplate = async () => {
    try {
      const XLSX = await loadXlsx();
      const wb = XLSX.utils.book_new();

      if (activeTab === 'PENYEDIA') {
        const sampleData = [
          {
            perusahaan: 'CV. Graha Mandiri Nusantara',
            nama: 'Budi Santoso',
            jabatan: 'Direktur',
            alamat_perusahaan: 'Jl. Raya Poncol No. 12, RT 02 / RW 01, Magetan',
            npwp: '01.234.567.8-511.000',
            siup: '503/012/SIUP-K/2024',
            no_telepon: '081234567890',
          },
          {
            perusahaan: 'UD. Berkah Bangunan Makmur',
            nama: 'Haji Ahmad Fauzi',
            jabatan: 'Pemilik Usaha',
            alamat_perusahaan: 'Pasar Poncol Blok A No. 04, Magetan',
            npwp: '02.345.678.9-511.000',
            siup: 'NIB 9120003456781',
            no_telepon: '085712345678',
          },
          {
            perusahaan: 'Toko Sumber Rejeki',
            nama: 'Siti Aminah',
            jabatan: 'Pimpinan Toko',
            alamat_perusahaan: 'Jl. Pemuda No. 45, Poncol, Magetan',
            npwp: '03.456.789.0-511.000',
            siup: 'NIB 9120007890123',
            no_telepon: '082198765432',
          },
        ];
        const ws = XLSX.utils.json_to_sheet(sampleData);
        XLSX.utils.book_append_sheet(wb, ws, 'PENYEDIA');
        XLSX.writeFile(wb, 'Format_Import_PENYEDIA.xlsx');
      } else if (activeTab === 'BIDANG') {
        const sampleData = [
          {
            kode: '01.01.01',
            bidang: 'Bidang Pemerintahan Desa',
            sub_bidang: 'Sub Bidang Penyelenggaraan Belanja Penghasilan Tetap, Tunjangan dan Operasional',
            kegiatan: 'Penyediaan Penghasilan Tetap dan Tunjangan Kepala Desa',
          },
          {
            kode: '01.01.02',
            bidang: 'Bidang Pemerintahan Desa',
            sub_bidang: 'Sub Bidang Penyelenggaraan Belanja Penghasilan Tetap, Tunjangan dan Operasional',
            kegiatan: 'Penyediaan Penghasilan Tetap dan Tunjangan Perangkat Desa',
          },
          {
            kode: '01.02.01',
            bidang: 'Bidang Pemerintahan Desa',
            sub_bidang: 'Sub Bidang Sarana dan Prasarana Pemerintahan Desa',
            kegiatan: 'Penyediaan Sarana (Aset Tetap) Perkantoran / Pemerintahan',
          },
        ];
        const ws = XLSX.utils.json_to_sheet(sampleData);
        XLSX.utils.book_append_sheet(wb, ws, 'BIDANG');
        XLSX.writeFile(wb, 'Format_Import_BIDANG.xlsx');
      } else if (activeTab === 'KODE_BELANJA') {
        const sampleData = [
          {
            kode: '5.2.1.01',
            jenis_belanja: 'Belanja Barang dan Jasa',
            uraian_belanja: 'Belanja ATK dan Bahan Kantor',
          },
          {
            kode: '5.2.1.05',
            jenis_belanja: 'Belanja Barang dan Jasa',
            uraian_belanja: 'Belanja Cetak dan Penggandaan',
          },
          {
            kode: '5.2.2.01',
            jenis_belanja: 'Belanja Modal',
            uraian_belanja: 'Belanja Modal Peralatan dan Mesin Komputer',
          },
        ];
        const ws = XLSX.utils.json_to_sheet(sampleData);
        XLSX.utils.book_append_sheet(wb, ws, 'KODE_BELANJA');
        XLSX.writeFile(wb, 'Format_Import_KODE_BELANJA.xlsx');
      } else if (activeTab === 'SATUAN') {
        const sampleData = [
          { nama: 'Zak', deskripsi: 'Satuan zak / sak untuk semen, mill, dan tepung' },
          { nama: 'M3', deskripsi: 'Meter kubik untuk pasir, batu belah, dan tanah urug' },
          { nama: 'Batang', deskripsi: 'Satuan batang untuk besi beton, bambu, dan kayu' },
          { nama: 'Lembar', deskripsi: 'Satuan lembar untuk triplek, seng, dan asbes' },
          { nama: 'Kg', deskripsi: 'Satuan kilogram untuk paku, kawat, dan cat' },
          { nama: 'HOK', deskripsi: 'Hari Orang Kerja untuk upah tukang dan pekerja' },
          { nama: 'Paket', deskripsi: 'Satu kesatuan paket pengadaan barang atau jasa' },
          { nama: 'Buah', deskripsi: 'Satuan buah / pcs peralatan kantor dan perkakas' },
        ];
        const ws = XLSX.utils.json_to_sheet(sampleData);
        XLSX.utils.book_append_sheet(wb, ws, 'SATUAN');
        XLSX.writeFile(wb, 'Format_Import_SATUAN.xlsx');
      } else if (activeTab === 'PKA') {
        const sampleData = [
          { nama: 'Suhardi, S.Sos', jabatan: 'Kasi Kesejahteraan (Pelaksana Kegiatan Anggaran)' },
          { nama: 'Wahyudi, S.E', jabatan: 'Kasi Pelayanan (Pelaksana Kegiatan Anggaran)' },
          { nama: 'Tri Handoko', jabatan: 'Kaur Keuangan' },
          { nama: 'Rudi Hartono', jabatan: 'Kaur Perencanaan' },
        ];
        const ws = XLSX.utils.json_to_sheet(sampleData);
        XLSX.utils.book_append_sheet(wb, ws, 'PKA');
        XLSX.writeFile(wb, 'Format_Import_PKA.xlsx');
      }
      toastSuccess(`Contoh format Excel untuk ${TAB_LABELS[activeTab]} berhasil diunduh.`);
    } catch (err: any) {
      toastError(`Gagal mengunduh format Excel: ${err?.message || 'kesalahan tidak diketahui'}`);
    }
  };

  // Baca & Parse file Excel (.xlsx / .xls) untuk semua master data
  const handleExcelFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (evt) => {
      try {
        const XLSX = await loadXlsx();
        const buffer = evt.target?.result;
        const workbook = XLSX.read(buffer, { type: 'array' });

        const targetSheetName =
          workbook.SheetNames.find((name) => name.toUpperCase() === activeTab.toUpperCase()) ||
          workbook.SheetNames[0];

        const worksheet = workbook.Sheets[targetSheetName];
        if (!worksheet) {
          toastError('Tidak ada lembar data di berkas Excel.');
          return;
        }

        const rawJson: any[] = XLSX.utils.sheet_to_json(worksheet, { defval: '', raw: false });
        if (!rawJson || rawJson.length === 0) {
          toastError('Berkas Excel kosong atau tidak memiliki baris data.');
          return;
        }

        const cleanKey = (k: string) =>
          String(k || '')
            .toLowerCase()
            .replace(/[^a-z0-9]/g, '');

        const getColValue = (rowObj: Record<string, any>, candidateAliases: string[]): string => {
          if (!rowObj || typeof rowObj !== 'object') return '';

          for (const alias of candidateAliases) {
            if (rowObj[alias] !== undefined && rowObj[alias] !== null && String(rowObj[alias]).trim() !== '') {
              return String(rowObj[alias]).trim();
            }
          }

          const normCandidates = candidateAliases.map(cleanKey);
          for (const [key, val] of Object.entries(rowObj)) {
            if (val === undefined || val === null || String(val).trim() === '') continue;
            const cleaned = cleanKey(key);
            if (normCandidates.includes(cleaned)) {
              return String(val).trim();
            }
          }

          for (const [key, val] of Object.entries(rowObj)) {
            if (val === undefined || val === null || String(val).trim() === '') continue;
            const cleaned = cleanKey(key);
            for (const norm of normCandidates) {
              if (norm.length >= 4 && (cleaned === norm || cleaned.startsWith(norm) || cleaned.endsWith(norm))) {
                return String(val).trim();
              }
            }
          }

          return '';
        };

        const parsedRows: any[] = [];
        if (activeTab === 'BIDANG') {
          for (let i = 0; i < rawJson.length; i++) {
            const row = rawJson[i];
            const kode = getColValue(row, [
              'kode', 'Kode', 'KODE', 'kode_bidang', 'Kode Bidang', 'kd_kegiatan', 'kd_bidang', 'no', 'No', 'nomor',
            ]);
            const bidang = getColValue(row, [
              'bidang', 'Bidang', 'BIDANG', 'nama_bidang', 'Nama Bidang', 'bidang_kegiatan',
            ]);
            const sub_bidang = getColValue(row, [
              'sub_bidang', 'Sub Bidang', 'SUB BIDANG', 'subbidang', 'Subbidang', 'SUBBIDANG', 'nama_sub_bidang', 'Nama Sub Bidang', 'sub_kegiatan',
            ]);
            const kegiatan = getColValue(row, [
              'kegiatan', 'Kegiatan', 'KEGIATAN', 'nama_kegiatan', 'Nama Kegiatan', 'uraian_kegiatan', 'uraian', 'Uraian', 'URAIAN',
            ]);

            if (kode || bidang || sub_bidang || kegiatan) {
              parsedRows.push({
                kode: kode || String(i + 1),
                bidang: bidang || 'Penyelenggaraan Pemerintahan Desa',
                sub_bidang: sub_bidang || '',
                kegiatan: kegiatan || '',
              });
            }
          }
        } else if (activeTab === 'KODE_BELANJA') {
          for (let i = 0; i < rawJson.length; i++) {
            const row = rawJson[i];
            const kode = getColValue(row, [
              'kode', 'Kode', 'KODE', 'kode_belanja', 'Kode Belanja', 'KODE BELANJA', 'kode_rekening', 'Kode Rekening', 'kd_rek', 'kdrek', 'rekening', 'no', 'No',
            ]);
            const jenis_belanja = getColValue(row, [
              'jenis_belanja', 'Jenis Belanja', 'JENIS BELANJA', 'JENIS_BELANJA', 'jenis', 'Jenis', 'kelompok', 'Kelompok', 'kelompok_belanja',
            ]);
            const uraian_belanja = getColValue(row, [
              'uraian_belanja', 'Uraian Belanja', 'URAIAN BELANJA', 'URAIAN_BELANJA', 'uraian', 'Uraian', 'URAIAN', 'nama_belanja', 'Nama Belanja', 'keterangan',
            ]);

            if (kode || jenis_belanja || uraian_belanja) {
              parsedRows.push({
                kode: kode || `5.2.1.${String(i + 1).padStart(2, '0')}`,
                jenis_belanja: jenis_belanja || 'Belanja Barang dan Jasa',
                uraian_belanja: uraian_belanja || '',
              });
            }
          }
        } else if (activeTab === 'PENYEDIA') {
          for (let i = 0; i < rawJson.length; i++) {
            const row = rawJson[i];
            const perusahaan = getColValue(row, [
              'perusahaan', 'nama_perusahaan', 'nama_toko', 'toko', 'nama_cv', 'cv', 'nama_pt', 'pt', 'nama_usaha', 'usaha', 'badan_usaha', 'nama_badan_usaha',
            ]);
            const nama = getColValue(row, [
              'nama', 'nama_pimpinan', 'pimpinan', 'nama_pemilik', 'pemilik', 'direktur', 'nama_direktur',
            ]);
            const jabatan = getColValue(row, ['jabatan', 'posisi', 'jabatan_pimpinan', 'peran']);
            const alamat_perusahaan = getColValue(row, [
              'alamat_perusahaan', 'alamat', 'alamat_toko', 'alamat_usaha', 'domisili', 'lokasi',
            ]);
            const npwp = getColValue(row, ['npwp', 'no_npwp', 'nomor_npwp', 'npwp_perusahaan']);
            const siup = getColValue(row, [
              'siup', 'nib', 'nomor_siup', 'no_siup', 'izin', 'izin_usaha', 'nomor_izin',
            ]);
            const no_telepon = getColValue(row, [
              'no_telepon', 'telepon', 'telp', 'no_telp', 'hp', 'no_hp', 'whatsapp', 'kontak', 'nomor_telepon',
            ]);
            const id =
              getColValue(row, ['id', 'ID', 'kode']) ||
              `PENYEDIA-${Date.now().toString().slice(-4)}-${i + 1}`;

            if (perusahaan || nama) {
              parsedRows.push({
                id,
                perusahaan: perusahaan || 'Penyedia Barang / Jasa',
                nama: nama || '',
                jabatan: jabatan || 'Pimpinan / Direktur',
                alamat_perusahaan: alamat_perusahaan || '',
                npwp: npwp || '',
                siup: siup || '',
                no_telepon: no_telepon || '',
              });
            }
          }
        } else if (activeTab === 'SATUAN') {
          for (let i = 0; i < rawJson.length; i++) {
            const row = rawJson[i];
            const nama = getColValue(row, ['nama', 'satuan', 'nama_satuan', 'satuan_barang', 'unit', 'satuan_item']);
            const deskripsi = getColValue(row, ['deskripsi', 'keterangan', 'uraian', 'penjelasan', 'deskripsi_satuan']);
            const id =
              getColValue(row, ['id', 'ID', 'kode']) ||
              `SAT-${Date.now().toString().slice(-4)}-${i + 1}`;

            if (nama) {
              parsedRows.push({ id, nama, deskripsi: deskripsi || '' });
            }
          }
        } else if (activeTab === 'PKA') {
          for (let i = 0; i < rawJson.length; i++) {
            const row = rawJson[i];
            const nama = getColValue(row, ['nama', 'nama_pka', 'nama_lengkap', 'pejabat', 'nama_pejabat', 'pka', 'nama_petugas']);
            const jabatan = getColValue(row, ['jabatan', 'posisi', 'peran', 'jabatan_kedinasan', 'tugas']);
            const id =
              getColValue(row, ['id', 'ID', 'kode']) ||
              `PKA-${Date.now().toString().slice(-4)}-${i + 1}`;

            if (nama) {
              parsedRows.push({
                id,
                nama,
                jabatan: jabatan || 'Pelaksana Kegiatan Anggaran (PKA)',
              });
            }
          }
        }

        if (parsedRows.length === 0) {
          toastError(
            `Tidak ditemukan baris yang cocok untuk tab ${TAB_LABELS[activeTab]}. Pastikan nama kolom sesuai format.`
          );
          return;
        }

        setExcelFile(file);
        setParsedExcelRows(parsedRows);
        setIsExcelModalOpen(true);
      } catch (err: any) {
        toastError(`Gagal membaca berkas Excel: ${err?.message || 'format tidak dikenali'}`);
      }
    };
    reader.readAsArrayBuffer(file);
    e.target.value = '';
  };

  // Eksekusi Simpan Data Excel ke Tab Google Spreadsheet
  const handleExecuteExcelImport = async () => {
    if (!parsedExcelRows || parsedExcelRows.length === 0) return;
    setIsImportingExcel(true);
    try {
      const res = await spreadsheetService.importExcelData(
        activeTab as TabName,
        parsedExcelRows,
        excelImportMode
      );
      if (res.success) {
        toastSuccess(`Berhasil mengimpor ${res.count} data ke tab ${TAB_LABELS[activeTab]}.`);
        setIsExcelModalOpen(false);
        setExcelFile(null);
        setParsedExcelRows([]);
        await loadData();
      } else {
        toastError(res.message || 'Gagal mengimpor data Excel.');
      }
    } catch (err: any) {
      toastError(err?.message || 'Gagal menyimpan impor Excel.');
    } finally {
      setIsImportingExcel(false);
    }
  };

  // Filtered & paginated rows
  const filteredData = useMemo(() => {
    const query = debouncedSearch.trim().toLowerCase();
    if (!query) return dataList;
    return dataList.filter((item) =>
      Object.values(item).some((val) => String(val).toLowerCase().includes(query))
    );
  }, [dataList, debouncedSearch]);

  const totalPages = Math.max(1, Math.ceil(filteredData.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedData = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredData.slice(start, start + PAGE_SIZE);
  }, [filteredData, safePage]);

  useEffect(() => {
    if (!isAdmin && activeTab === 'USERS') {
      setActiveTab('PENYEDIA');
    }
  }, [isAdmin, activeTab]);

  const tabs: { id: MasterTab; label: string; icon: any }[] = [
    { id: 'PENYEDIA', label: 'Penyedia Barang/Jasa', icon: Truck },
    { id: 'BIDANG', label: 'Bidang & Kegiatan', icon: Briefcase },
    { id: 'KODE_BELANJA', label: 'Kode Belanja', icon: Hash },
    { id: 'SATUAN', label: 'Satuan Barang', icon: Ruler },
    { id: 'PKA', label: 'PKA (Pelaksana Kegiatan)', icon: UserSquare2 },
    { id: 'PROFIL_DESA', label: 'Profil Desa', icon: Building },
    ...(isAdmin ? [{ id: 'USERS' as MasterTab, label: 'Pengguna Sistem', icon: Users }] : []),
  ];

  const renderNpwpCell = (npwpVal: unknown, rowKey: string) => {
    const raw = String(npwpVal ?? '').trim();
    if (!raw) return <span className="text-[#475569]">-</span>;
    const isRevealed = isAdmin && Boolean(revealedNpwpMap[rowKey]);
    return (
      <div className="inline-flex items-center gap-1.5 flex-wrap">
        <span className="num-tabular text-[#0F172A] font-medium">
          {isRevealed ? raw : maskNpwpDisplay(raw)}
        </span>
        {isAdmin && (
          <button
            type="button"
            onClick={() => toggleRevealNpwp(rowKey)}
            aria-label={isRevealed ? 'Sembunyikan nomor NPWP' : 'Tampilkan nomor NPWP'}
            className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-semibold text-[#1B4D3E] bg-[#E6F0EC] hover:bg-[#D5E6DF] rounded transition-colors cursor-pointer"
          >
            {isRevealed ? (
              <>
                <EyeOff className="w-3 h-3" aria-hidden="true" />
                <span>Sembunyikan</span>
              </>
            ) : (
              <>
                <Eye className="w-3 h-3" aria-hidden="true" />
                <span>Tampilkan</span>
              </>
            )}
          </button>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header & Sub-navigation */}
      <div className="pdw-card p-4 sm:p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#E2E8F0]">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-[#0F172A]">
              Kelola Master Data PBJ Desa
            </h2>
            <p className="text-sm text-[#475569] mt-0.5">
              Data master tersimpan di Basis Data Cloud dan digunakan berulang agar tidak perlu mengetik ulang.
            </p>
          </div>
          {!isAdmin && (
            <div className="px-3 py-2 bg-[#FFFBEB] border border-[#FDE68A] rounded-lg text-[#92400E] text-xs font-medium flex items-center gap-2 self-start">
              <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Mode Operator: Hanya Administrator yang dapat mengubah data master.</span>
            </div>
          )}
        </div>

        {/* Tab Buttons */}
        <div
          className="flex items-center gap-1.5 overflow-x-auto pt-3 pb-1"
          role="tablist"
          aria-label="Kategori master data"
        >
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 px-3.5 py-2.5 min-h-[42px] rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-[#1B4D3E] text-white shadow-xs'
                    : 'text-[#334155] hover:text-[#1B4D3E] hover:bg-[#F1F5F9]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* PROFIL_DESA View */}
      {activeTab === 'PROFIL_DESA' ? (
        <div className="pdw-card p-5 sm:p-6">
          <div className="border-b border-[#E2E8F0] pb-4 mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-[#0F172A]">
                Konfigurasi Profil Desa &amp; Kop Dokumen A4
              </h3>
              <p className="text-sm text-[#475569] mt-0.5">
                Data ini dicetak otomatis pada Kop Surat Permintaan Penawaran, Notulensi, dan Daftar Hadir.
              </p>
            </div>
            <button
              type="button"
              onClick={async () => {
                setIsSaving(true);
                try {
                  const syncRes = await spreadsheetService.syncFromRemote();
                  if (syncRes.success) {
                    await loadData();
                    if (onProfilUpdated) onProfilUpdated();
                    toastSuccess('Profil desa berhasil dimuat ulang dari Basis Data Cloud.');
                  } else {
                    toastError(syncRes.message || 'Gagal memuat ulang profil desa.');
                  }
                } catch (e: any) {
                  toastError(e?.message || 'Gagal menyinkronkan profil desa.');
                } finally {
                  setIsSaving(false);
                }
              }}
              disabled={isSaving || isInitialLoading}
              className="btn-secondary inline-flex items-center justify-center gap-2 px-3.5 py-2 min-h-[44px] text-sm font-semibold self-start sm:self-auto disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${isSaving ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>Muat Ulang dari Basis Data</span>
            </button>
          </div>

          {isInitialLoading ? (
            <TableSkeleton rows={4} cols={2} />
          ) : (
            <form onSubmit={handleFormSubmit} className="space-y-5 max-w-3xl">
              {/* Logo Desa Upload & Preview Section */}
              <div className="bg-[#F8FAFC] border border-[#E2E8F0] rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center gap-5">
                <div className="w-24 h-24 rounded-2xl border-2 border-dashed border-[#CBD5E1] bg-white flex items-center justify-center overflow-hidden shrink-0">
                  {formData.logo_url ? (
                    <img
                      src={formData.logo_url}
                      alt="Logo Desa"
                      width={96}
                      height={96}
                      className="w-full h-full object-contain p-1.5"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <div className="text-center p-2 text-[#64748B]">
                      <ImageIcon className="w-7 h-7 mx-auto mb-1 text-[#94A3B8]" />
                      <span className="text-[11px] block font-medium">Belum ada logo</span>
                    </div>
                  )}
                </div>

                <div className="flex-1 space-y-2.5 w-full">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h4 className="text-sm font-bold text-[#0F172A]">
                        Logo / Lambang Resmi Pemerintah Desa
                      </h4>
                      {formData.logo_url && (
                        <StatusBadge tone="success" label="Logo Terpasang" size="sm" />
                      )}
                    </div>
                    <p className="text-xs text-[#475569] mt-0.5">
                      Logo otomatis dicetak pada sisi kiri <strong>Kop Surat Penawaran, Notulensi, Daftar Hadir,</strong> dan tampil pada bilah atas aplikasi.
                    </p>
                  </div>

                  {isAdmin && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <label className="btn-primary inline-flex items-center gap-2 px-3.5 py-2 min-h-[42px] text-sm font-semibold cursor-pointer">
                        <Upload className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>Unggah Berkas Logo Desa</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleLogoFileUpload}
                          className="hidden"
                        />
                      </label>

                      {formData.logo_url && (
                        <button
                          type="button"
                          onClick={() => setFormData((prev) => ({ ...prev, logo_url: '' }))}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[42px] border border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C] hover:bg-[#FEE2E2] rounded-xl text-sm font-semibold transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                          <span>Hapus Logo</span>
                        </button>
                      )}
                    </div>
                  )}

                  <div className="pt-1">
                    <label htmlFor="profil-logo-url" className="sr-only">
                      Tautan gambar logo desa
                    </label>
                    <input
                      id="profil-logo-url"
                      type="text"
                      disabled={!isAdmin}
                      value={formData.logo_url || ''}
                      onChange={(e) => setFormData({ ...formData, logo_url: e.target.value })}
                      placeholder="Atau masukkan tautan gambar logo (https://...)"
                      className="w-full px-3 py-2 min-h-[42px] bg-white border border-[#CBD5E1] rounded-lg text-sm text-[#334155] placeholder:text-[#64748B] disabled:bg-[#F1F5F9]"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="profil-nama-desa" className="block text-sm font-semibold text-[#0F172A] mb-1.5">
                    Nama Desa <span className="text-[#B91C1C]">*</span>
                  </label>
                  <input
                    id="profil-nama-desa"
                    type="text"
                    required
                    disabled={!isAdmin}
                    value={formData.nama_desa || ''}
                    onChange={(e) => setFormData({ ...formData, nama_desa: e.target.value })}
                    placeholder="Contoh: Poncol"
                    className="w-full px-3 py-2.5 min-h-[44px] border border-[#CBD5E1] rounded-lg text-sm bg-white disabled:bg-[#F1F5F9]"
                  />
                </div>

                <div>
                  <label htmlFor="profil-kode-desa" className="block text-sm font-semibold text-[#0F172A] mb-1.5">
                    Kode Desa <span className="text-[#B91C1C]">*</span>
                  </label>
                  <input
                    id="profil-kode-desa"
                    type="text"
                    required
                    disabled={!isAdmin}
                    value={formData.kode_desa || ''}
                    onChange={(e) => setFormData({ ...formData, kode_desa: e.target.value })}
                    placeholder="Contoh: 35.20.01.2001"
                    className="w-full px-3 py-2.5 min-h-[44px] border border-[#CBD5E1] rounded-lg text-sm num-tabular bg-white disabled:bg-[#F1F5F9]"
                  />
                </div>

                <div>
                  <label htmlFor="profil-kecamatan" className="block text-sm font-semibold text-[#0F172A] mb-1.5">
                    Kecamatan <span className="text-[#B91C1C]">*</span>
                  </label>
                  <input
                    id="profil-kecamatan"
                    type="text"
                    required
                    disabled={!isAdmin}
                    value={formData.kecamatan || ''}
                    onChange={(e) => setFormData({ ...formData, kecamatan: e.target.value })}
                    placeholder="Contoh: Poncol"
                    className="w-full px-3 py-2.5 min-h-[44px] border border-[#CBD5E1] rounded-lg text-sm bg-white disabled:bg-[#F1F5F9]"
                  />
                </div>

                <div>
                  <label htmlFor="profil-kabupaten" className="block text-sm font-semibold text-[#0F172A] mb-1.5">
                    Kabupaten <span className="text-[#B91C1C]">*</span>
                  </label>
                  <input
                    id="profil-kabupaten"
                    type="text"
                    required
                    disabled={!isAdmin}
                    value={formData.kabupaten || ''}
                    onChange={(e) => setFormData({ ...formData, kabupaten: e.target.value })}
                    placeholder="Contoh: Magetan"
                    className="w-full px-3 py-2.5 min-h-[44px] border border-[#CBD5E1] rounded-lg text-sm bg-white disabled:bg-[#F1F5F9]"
                  />
                </div>

                <div>
                  <label htmlFor="profil-kades" className="block text-sm font-semibold text-[#0F172A] mb-1.5">
                    Kepala Desa <span className="text-[#B91C1C]">*</span>
                  </label>
                  <input
                    id="profil-kades"
                    type="text"
                    required
                    disabled={!isAdmin}
                    value={formData.kepala_desa || ''}
                    onChange={(e) => setFormData({ ...formData, kepala_desa: e.target.value })}
                    placeholder="Nama Lengkap & Gelar"
                    className="w-full px-3 py-2.5 min-h-[44px] border border-[#CBD5E1] rounded-lg text-sm bg-white disabled:bg-[#F1F5F9]"
                  />
                </div>

                <div>
                  <label htmlFor="profil-tahun" className="block text-sm font-semibold text-[#0F172A] mb-1.5">
                    Tahun Anggaran <span className="text-[#B91C1C]">*</span>
                  </label>
                  <input
                    id="profil-tahun"
                    type="text"
                    required
                    disabled={!isAdmin}
                    value={formData.tahun || ''}
                    onChange={(e) => setFormData({ ...formData, tahun: e.target.value })}
                    placeholder="Contoh: 2026"
                    className="w-full px-3 py-2.5 min-h-[44px] border border-[#CBD5E1] rounded-lg text-sm num-tabular bg-white disabled:bg-[#F1F5F9]"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="profil-alamat" className="block text-sm font-semibold text-[#0F172A] mb-1.5">
                  Alamat Kantor Desa <span className="text-[#B91C1C]">*</span>
                </label>
                <input
                  id="profil-alamat"
                  type="text"
                  required
                  disabled={!isAdmin}
                  value={formData.alamat || ''}
                  onChange={(e) => setFormData({ ...formData, alamat: e.target.value })}
                  placeholder="Jl. Raya Desa No. ..."
                  className="w-full px-3 py-2.5 min-h-[44px] border border-[#CBD5E1] rounded-lg text-sm bg-white disabled:bg-[#F1F5F9]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="profil-email" className="block text-sm font-semibold text-[#0F172A] mb-1.5">
                    Email Desa (huruf kecil)
                  </label>
                  <input
                    id="profil-email"
                    type="email"
                    disabled={!isAdmin}
                    value={formData.email || ''}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value.toLowerCase() })}
                    placeholder="desa@example.id"
                    className="w-full px-3 py-2.5 min-h-[44px] border border-[#CBD5E1] rounded-lg text-sm lowercase bg-white disabled:bg-[#F1F5F9]"
                  />
                </div>

                <div>
                  <label htmlFor="profil-website" className="block text-sm font-semibold text-[#0F172A] mb-1.5">
                    Situs Web Desa (huruf kecil)
                  </label>
                  <input
                    id="profil-website"
                    type="text"
                    disabled={!isAdmin}
                    value={formData.website || ''}
                    onChange={(e) => setFormData({ ...formData, website: e.target.value.toLowerCase() })}
                    placeholder="desa.id"
                    className="w-full px-3 py-2.5 min-h-[44px] border border-[#CBD5E1] rounded-lg text-sm lowercase bg-white disabled:bg-[#F1F5F9]"
                  />
                </div>
              </div>

              {/* Penandatangan Default Daftar Penerimaan (disimpan di tab PENGATURAN cloud) */}
              <div className="pt-4 border-t border-[#E2E8F0] space-y-3">
                <div>
                  <h4 className="text-sm font-bold text-[#0F172A]">
                    Penandatangan Default Daftar Penerimaan
                  </h4>
                  <p className="text-xs text-[#64748B] mt-0.5">
                    Otomatis mengisi kolom penandatangan di semua Daftar Penerimaan (Transport, Honorarium, Insentif, dan Barang) di seluruh perangkat. Nama Kepala Desa diambil dari kolom Kepala Desa di atas.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="profil-sekdes" className="block text-sm font-semibold text-[#0F172A] mb-1.5">
                      Sekretaris Desa (Koordinator PPKD)
                    </label>
                    <input
                      id="profil-sekdes"
                      type="text"
                      disabled={!isAdmin}
                      value={sekretarisDesaDefault}
                      onChange={(e) => setSekretarisDesaDefault(e.target.value)}
                      placeholder="Nama Lengkap Sekretaris Desa"
                      className="w-full px-3 py-2.5 min-h-[44px] border border-[#CBD5E1] rounded-lg text-sm bg-white disabled:bg-[#F1F5F9]"
                    />
                  </div>

                  <div>
                    <label htmlFor="profil-bendahara" className="block text-sm font-semibold text-[#0F172A] mb-1.5">
                      Bendahara Desa
                    </label>
                    <input
                      id="profil-bendahara"
                      type="text"
                      disabled={!isAdmin}
                      value={bendaharaDesaDefault}
                      onChange={(e) => setBendaharaDesaDefault(e.target.value)}
                      placeholder="Nama Lengkap Bendahara Desa"
                      className="w-full px-3 py-2.5 min-h-[44px] border border-[#CBD5E1] rounded-lg text-sm bg-white disabled:bg-[#F1F5F9]"
                    />
                  </div>
                </div>
              </div>

              {isAdmin && (
                <div className="pt-4 flex items-center justify-end">
                  <button
                    type="submit"
                    disabled={isSaving}
                    className="btn-primary px-5 py-2.5 min-h-[44px] text-sm font-semibold disabled:opacity-50 inline-flex items-center gap-2 w-full sm:w-auto justify-center"
                  >
                    {isSaving && <Loader2 className="w-4 h-4 animate-spin" />}
                    <span>{isSaving ? 'Menyimpan ke Basis Data...' : 'Simpan Profil Desa'}</span>
                  </button>
                </div>
              )}
            </form>
          )}
        </div>
      ) : (
        /* Standard Table View for other Master Tabs */
        <div className="pdw-card overflow-hidden">
          {/* Action & Filter Bar */}
          <div className="p-4 border-b border-[#E2E8F0] flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-[#F8FAFC]">
            <div className="relative flex-1 max-w-md">
              <label htmlFor="master-search" className="sr-only">
                Cari data di tab {TAB_LABELS[activeTab]}
              </label>
              <Search
                className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="master-search"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={`Cari di ${TAB_LABELS[activeTab]}...`}
                className="w-full pl-9 pr-9 py-2.5 min-h-[44px] bg-white border border-[#CBD5E1] rounded-xl text-sm text-[#0F172A] placeholder:text-[#64748B]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Hapus kata pencarian"
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-[#64748B] hover:text-[#0F172A]"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {['PENYEDIA', 'BIDANG', 'KODE_BELANJA', 'SATUAN', 'PKA'].includes(activeTab) ? (
                <>
                  <button
                    type="button"
                    onClick={handleDownloadExcelTemplate}
                    className="btn-secondary inline-flex items-center gap-1.5 px-3 py-2 min-h-[42px] text-xs sm:text-sm font-semibold"
                    title={`Unduh Contoh Format Excel untuk ${TAB_LABELS[activeTab]}`}
                  >
                    <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Format Excel</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleExportExcel}
                    className="btn-secondary inline-flex items-center gap-1.5 px-3 py-2 min-h-[42px] text-xs sm:text-sm font-semibold"
                    title={`Ekspor seluruh data ${TAB_LABELS[activeTab]} ke Excel (.xlsx)`}
                  >
                    <FileSpreadsheet className="w-4 h-4 text-[#1B4D3E] shrink-0" aria-hidden="true" />
                    <span>Ekspor Excel</span>
                  </button>

                  {isAdmin && (
                    <label className="btn-secondary inline-flex items-center gap-1.5 px-3 py-2 min-h-[42px] text-xs sm:text-sm font-semibold cursor-pointer">
                      <Upload className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>Impor Excel</span>
                      <input
                        type="file"
                        accept=".xlsx, .xls"
                        onChange={handleExcelFileChange}
                        className="hidden"
                      />
                    </label>
                  )}
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={handleExportCsv}
                    className="btn-secondary inline-flex items-center gap-1.5 px-3 py-2 min-h-[42px] text-xs sm:text-sm font-semibold"
                    title="Unduh data dalam format CSV"
                  >
                    <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Ekspor CSV</span>
                  </button>

                  {isAdmin && (
                    <label className="btn-secondary inline-flex items-center gap-1.5 px-3 py-2 min-h-[42px] text-xs sm:text-sm font-semibold cursor-pointer">
                      <Upload className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>Impor CSV</span>
                      <input
                        type="file"
                        accept=".csv"
                        onChange={handleImportCsv}
                        className="hidden"
                      />
                    </label>
                  )}
                </>
              )}

              {isAdmin && (
                <button
                  type="button"
                  onClick={handleOpenAdd}
                  className="btn-primary inline-flex items-center gap-1.5 px-4 py-2 min-h-[42px] text-xs sm:text-sm font-semibold"
                >
                  <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Tambah Data</span>
                </button>
              )}
            </div>
          </div>

          {isInitialLoading ? (
            <div className="p-4">
              <TableSkeleton rows={6} cols={4} />
            </div>
          ) : loadError && dataList.length === 0 ? (
            <div className="p-6">
              <ErrorState
                title={`Gagal Memuat ${TAB_LABELS[activeTab]}`}
                message={loadError}
                onRetry={loadData}
              />
            </div>
          ) : filteredData.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={<FileSpreadsheet className="w-6 h-6" aria-hidden="true" />}
                title={
                  searchQuery
                    ? 'Data tidak ditemukan'
                    : `Belum ada data pada ${TAB_LABELS[activeTab]}`
                }
                description={
                  searchQuery
                    ? `Tidak ada data yang cocok dengan kata kunci "${searchQuery}".`
                    : isAdmin
                    ? 'Klik "Tambah Data" atau "Impor Excel" untuk menambahkan data master.'
                    : 'Hubungi Administrator untuk menambahkan data master.'
                }
                action={
                  searchQuery ? (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="btn-secondary px-4 py-2 min-h-[44px] text-sm"
                    >
                      Tampilkan Semua Data
                    </button>
                  ) : isAdmin ? (
                    <button
                      type="button"
                      onClick={handleOpenAdd}
                      className="btn-primary inline-flex items-center gap-2 px-4 py-2 min-h-[44px] text-sm"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Tambah Data</span>
                    </button>
                  ) : undefined
                }
              />
            </div>
          ) : (
            <>
              {/* Desktop Sticky Table (compact columns, no horizontal scroll on laptops) */}
              <div className="hidden md:block max-h-[65vh] overflow-y-auto">
                <table className="w-full text-left text-sm border-collapse">
                  <thead className="bg-[#F8FAFC] text-[#334155] border-b border-[#E2E8F0] font-bold uppercase tracking-wide text-xs sticky top-0 z-10">
                    <tr>
                      <th className="px-4 py-3 w-12 text-center">No</th>
                      {activeTab === 'PENYEDIA' && (
                        <>
                          <th className="px-4 py-3 w-[25%]">Perusahaan &amp; Alamat</th>
                          <th className="px-4 py-3 w-[20%]">Pimpinan &amp; Jabatan</th>
                          <th className="px-4 py-3 w-[28%]">NPWP &amp; SIUP</th>
                          <th className="px-4 py-3 w-[15%]">No. Telepon</th>
                        </>
                      )}
                      {activeTab === 'BIDANG' && (
                        <>
                          <th className="px-4 py-3 w-[14%]">Kode</th>
                          <th className="px-4 py-3 w-[26%]">Bidang &amp; Sub Bidang</th>
                          <th className="px-4 py-3">Kegiatan</th>
                        </>
                      )}
                      {activeTab === 'KODE_BELANJA' && (
                        <>
                          <th className="px-4 py-3 w-[16%]">Kode Rekening</th>
                          <th className="px-4 py-3 w-[26%]">Jenis Belanja</th>
                          <th className="px-4 py-3">Uraian Belanja</th>
                        </>
                      )}
                      {activeTab === 'SATUAN' && (
                        <>
                          <th className="px-4 py-3 w-[25%]">Nama Satuan</th>
                          <th className="px-4 py-3">Deskripsi / Peruntukan</th>
                        </>
                      )}
                      {activeTab === 'PKA' && (
                        <>
                          <th className="px-4 py-3 w-[38%]">Nama Pejabat PKA</th>
                          <th className="px-4 py-3">Jabatan di Desa</th>
                        </>
                      )}
                      {activeTab === 'USERS' && (
                        <>
                          <th className="px-4 py-3 w-[36%]">Email Akun Google</th>
                          <th className="px-4 py-3">Nama Lengkap</th>
                          <th className="px-4 py-3 w-[18%]">Peran</th>
                        </>
                      )}
                      {isAdmin && <th className="px-4 py-3 text-center w-32">Aksi</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {paginatedData.map((item, idx) => {
                      const rowNum = (safePage - 1) * PAGE_SIZE + idx + 1;
                      const rowId = item.id || item.kode || item.email || '';
                      const rowKey = item.id
                        ? String(item.id)
                        : `${activeTab}-${item.kode || item.email || 'row'}-${rowNum}`;
                      const label = getItemDisplayLabel(item);

                      return (
                        <tr key={rowKey} className="hover:bg-[#F8FAFC] transition-colors align-top">
                          <td className="px-4 py-3.5 text-center text-[#475569] num-tabular">
                            {rowNum}
                          </td>

                          {activeTab === 'PENYEDIA' && (
                            <>
                              <td className="px-4 py-3.5">
                                <div className="font-semibold text-[#0F172A]">{item.perusahaan}</div>
                                {item.alamat_perusahaan && (
                                  <div className="text-xs text-[#475569] mt-0.5 line-clamp-2">
                                    {item.alamat_perusahaan}
                                  </div>
                                )}
                              </td>
                              <td className="px-4 py-3.5 text-[#334155]">
                                <div className="font-medium text-[#0F172A]">{item.nama || '-'}</div>
                                {item.jabatan && (
                                  <div className="text-xs text-[#475569] mt-0.5">{item.jabatan}</div>
                                )}
                              </td>
                              <td className="px-4 py-3.5 text-xs space-y-1">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="text-[#475569] font-medium">NPWP:</span>
                                  {renderNpwpCell(item.npwp, rowKey)}
                                </div>
                                <div className="text-[#475569] num-tabular">
                                  SIUP: <span className="text-[#334155]">{item.siup || '-'}</span>
                                </div>
                              </td>
                              <td className="px-4 py-3.5 text-[#0F172A] num-tabular whitespace-nowrap">
                                {formatTeleponDisplay(item.no_telepon)}
                              </td>
                            </>
                          )}

                          {activeTab === 'BIDANG' && (
                            <>
                              <td className="px-4 py-3.5 font-semibold text-[#0F172A] num-tabular">
                                {formatKodeIfDate(item.kode)}
                              </td>
                              <td className="px-4 py-3.5">
                                <div className="font-medium text-[#0F172A]">{item.bidang}</div>
                                {item.sub_bidang && (
                                  <div className="text-xs text-[#475569] mt-0.5">{item.sub_bidang}</div>
                                )}
                              </td>
                              <td className="px-4 py-3.5 font-medium text-[#0F172A]">{item.kegiatan}</td>
                            </>
                          )}

                          {activeTab === 'KODE_BELANJA' && (
                            <>
                              <td className="px-4 py-3.5 font-semibold text-[#0F172A] num-tabular">
                                {formatKodeIfDate(item.kode)}
                              </td>
                              <td className="px-4 py-3.5 text-[#334155]">{item.jenis_belanja}</td>
                              <td className="px-4 py-3.5 font-medium text-[#0F172A]">
                                {item.uraian_belanja}
                              </td>
                            </>
                          )}

                          {activeTab === 'SATUAN' && (
                            <>
                              <td className="px-4 py-3.5 font-semibold text-[#0F172A]">{item.nama}</td>
                              <td className="px-4 py-3.5 text-[#334155]">{item.deskripsi || '-'}</td>
                            </>
                          )}

                          {activeTab === 'PKA' && (
                            <>
                              <td className="px-4 py-3.5 font-semibold text-[#0F172A]">{item.nama}</td>
                              <td className="px-4 py-3.5 text-[#334155]">{item.jabatan}</td>
                            </>
                          )}

                          {activeTab === 'USERS' && (
                            <>
                              <td className="px-4 py-3.5 text-[#0F172A] break-all">{item.email}</td>
                              <td className="px-4 py-3.5 font-medium text-[#0F172A]">{item.nama}</td>
                              <td className="px-4 py-3.5">
                                <StatusBadge
                                  tone={item.peran === 'admin' ? 'info' : 'success'}
                                  label={item.peran === 'admin' ? 'Administrator' : 'Operator'}
                                  size="sm"
                                />
                              </td>
                            </>
                          )}

                          {isAdmin && (
                            <td className="px-4 py-3.5 text-center">
                              <div className="inline-flex items-center justify-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleOpenEdit(item)}
                                  aria-label={`Sunting ${label}`}
                                  title="Sunting data"
                                  className="btn-secondary inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold"
                                >
                                  <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>Sunting</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDeleteTarget({ id: rowId, label })}
                                  aria-label={`Hapus ${label}`}
                                  title="Hapus data"
                                  className="p-1.5 text-[#B91C1C] bg-[#FEF2F2] hover:bg-[#FEE2E2] border border-[#FECACA] rounded-lg transition-colors cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                </button>
                              </div>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile Stacked Cards */}
              <div className="md:hidden divide-y divide-[#E2E8F0]">
                {paginatedData.map((item, idx) => {
                  const rowNum = (safePage - 1) * PAGE_SIZE + idx + 1;
                  const rowId = item.id || item.kode || item.email || '';
                  const rowKey = item.id
                    ? String(item.id)
                    : `${activeTab}-${item.kode || item.email || 'row'}-${rowNum}`;
                  const label = getItemDisplayLabel(item);

                  return (
                    <div key={rowKey} className="p-4 space-y-2.5 bg-white">
                      {activeTab === 'PENYEDIA' && (
                        <>
                          <div>
                            <h4 className="text-sm font-bold text-[#0F172A]">{item.perusahaan}</h4>
                            <p className="text-xs text-[#475569] mt-0.5">
                              {item.nama || '-'} {item.jabatan ? `(${item.jabatan})` : ''}
                            </p>
                          </div>
                          <div className="text-xs text-[#334155] bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg p-3 space-y-1.5">
                            {item.alamat_perusahaan && <div>Alamat: {item.alamat_perusahaan}</div>}
                            <div className="num-tabular">
                              Telepon: <strong>{formatTeleponDisplay(item.no_telepon)}</strong>
                            </div>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span>NPWP:</span>
                              {renderNpwpCell(item.npwp, rowKey)}
                            </div>
                            {item.siup && <div className="num-tabular">SIUP/NIB: {item.siup}</div>}
                          </div>
                        </>
                      )}

                      {activeTab === 'BIDANG' && (
                        <>
                          <div className="text-xs font-bold text-[#1B4D3E] num-tabular">
                            {formatKodeIfDate(item.kode)}
                          </div>
                          <h4 className="text-sm font-bold text-[#0F172A]">{item.kegiatan}</h4>
                          <p className="text-xs text-[#475569]">
                            {item.bidang}
                            {item.sub_bidang ? ` · ${item.sub_bidang}` : ''}
                          </p>
                        </>
                      )}

                      {activeTab === 'KODE_BELANJA' && (
                        <>
                          <div className="text-xs font-bold text-[#1B4D3E] num-tabular">
                            {formatKodeIfDate(item.kode)} · {item.jenis_belanja}
                          </div>
                          <h4 className="text-sm font-bold text-[#0F172A]">{item.uraian_belanja}</h4>
                        </>
                      )}

                      {activeTab === 'SATUAN' && (
                        <>
                          <h4 className="text-sm font-bold text-[#0F172A]">{item.nama}</h4>
                          <p className="text-xs text-[#475569]">{item.deskripsi || '-'}</p>
                        </>
                      )}

                      {activeTab === 'PKA' && (
                        <>
                          <h4 className="text-sm font-bold text-[#0F172A]">{item.nama}</h4>
                          <p className="text-xs text-[#475569]">{item.jabatan}</p>
                        </>
                      )}

                      {activeTab === 'USERS' && (
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h4 className="text-sm font-bold text-[#0F172A]">{item.nama}</h4>
                            <p className="text-xs text-[#475569] break-all mt-0.5">{item.email}</p>
                          </div>
                          <StatusBadge
                            tone={item.peran === 'admin' ? 'info' : 'success'}
                            label={item.peran === 'admin' ? 'Administrator' : 'Operator'}
                            size="sm"
                          />
                        </div>
                      )}

                      {isAdmin && (
                        <div className="grid grid-cols-2 gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => handleOpenEdit(item)}
                            className="btn-secondary inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[44px] text-sm font-semibold"
                          >
                            <Pencil className="w-4 h-4" aria-hidden="true" />
                            <span>Sunting</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget({ id: rowId, label })}
                            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[44px] text-sm font-semibold text-[#B91C1C] bg-[#FEF2F2] hover:bg-[#FEE2E2] border border-[#FECACA] rounded-lg"
                          >
                            <Trash2 className="w-4 h-4" aria-hidden="true" />
                            <span>Hapus</span>
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <Pagination
                currentPage={safePage}
                totalItems={filteredData.length}
                pageSize={PAGE_SIZE}
                onPageChange={setCurrentPage}
                itemLabel="data"
              />
            </>
          )}
        </div>
      )}

      {/* Add / Edit Modal */}
      {isModalOpen && (
        <div
          className="fixed inset-0 bg-[#0F172A]/50 backdrop-blur-xs flex items-center justify-center z-50 p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="master-modal-title"
        >
          <div className="bg-white rounded-2xl shadow-xl border border-[#E2E8F0] max-w-lg w-full overflow-hidden my-4">
            <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between gap-2">
              <h3 id="master-modal-title" className="text-base font-bold text-[#0F172A]">
                {editingItem ? 'Sunting Data' : 'Tambah Data Baru'}: {TAB_LABELS[activeTab]}
              </h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                aria-label="Tutup formulir data master"
                className="p-2 min-h-[40px] min-w-[40px] inline-flex items-center justify-center text-[#475569] hover:text-[#0F172A] hover:bg-[#F1F5F9] rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleFormSubmit} className="p-5 space-y-4 text-sm">
              {activeTab === 'PENYEDIA' && (
                <>
                  <div>
                    <label htmlFor="m-peny-perusahaan" className="block font-semibold text-[#0F172A] mb-1.5">
                      Nama Perusahaan / Badan Usaha <span className="text-[#B91C1C]">*</span>
                    </label>
                    <input
                      id="m-peny-perusahaan"
                      type="text"
                      required
                      value={formData.perusahaan || ''}
                      onChange={(e) => setFormData({ ...formData, perusahaan: e.target.value })}
                      placeholder="Contoh: CV. Bintang Mandiri Jaya"
                      className="w-full px-3 py-2.5 min-h-[44px] border border-[#CBD5E1] rounded-lg text-sm"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="m-peny-nama" className="block font-semibold text-[#0F172A] mb-1.5">
                        Nama Pimpinan / Direktur <span className="text-[#B91C1C]">*</span>
                      </label>
                      <input
                        id="m-peny-nama"
                        type="text"
                        required
                        value={formData.nama || ''}
                        onChange={(e) => setFormData({ ...formData, nama: e.target.value })}
                        placeholder="Contoh: H. Sudrajat"
                        className="w-full px-3 py-2.5 min-h-[44px] border border-[#CBD5E1] rounded-lg text-sm"
                      />
                    </div>
                    <div>
                      <label htmlFor="m-peny-jabatan" className="block font-semibold text-[#0F172A] mb-1.5">
                        Jabatan
                      </label>
                      <input
                        id="m-peny-jabatan"
                        type="text"
                        value={formData.jabatan || ''}
                        onChange={(e) => setFormData({ ...formData, jabatan: e.target.value })}
                        placeholder="Contoh: Direktur Utama"
                        className="w-full px-3 py-2.5 min-h-[44px] border border-[#CBD5E1] rounded-lg text-sm"
                      />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="m-peny-alamat" className="block font-semibold text-[#0F172A] mb-1.5">
                      Alamat Perusahaan
                    </label>
                    <input
                      id="m-peny-alamat"
                      type="text"
                      value={formData.alamat_perusahaan || ''}
                      onChange={(e) => setFormData({ ...formData, alamat_perusahaan: e.target.value })}
                      placeholder="Alamat lengkap kota / kabupaten"
                      className="w-full px-3 py-2.5 min-h-[44px] border border-[#CBD5E1] rounded-lg text-sm"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="m-peny-npwp" className="block font-semibold text-[#0F172A] mb-1.5">
                        Nomor NPWP
                      </label>
                      <input
                        id="m-peny-npwp"
                        type="text"
                        value={formData.npwp || ''}
                        onChange={(e) => setFormData({ ...formData, npwp: e.target.value })}
                        placeholder="00.000.000.0-000.000"
                        className="w-full px-3 py-2.5 min-h-[44px] border border-[#CBD5E1] rounded-lg text-sm num-tabular"
                      />
                    </div>
                    <div>
                      <label htmlFor="m-peny-siup" className="block font-semibold text-[#0F172A] mb-1.5">
                        Nomor SIUP / NIB
                      </label>
                      <input
                        id="m-peny-siup"
                        type="text"
                        value={formData.siup || ''}
                        onChange={(e) => setFormData({ ...formData, siup: e.target.value })}
                        placeholder="Nomor izin legalitas usaha"
                        className="w-full px-3 py-2.5 min-h-[44px] border border-[#CBD5E1] rounded-lg text-sm num-tabular"
                      />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="m-peny-telp" className="block font-semibold text-[#0F172A] mb-1.5">
                      Nomor Telepon / WA
                    </label>
                    <input
                      id="m-peny-telp"
                      type="text"
                      value={formData.no_telepon || ''}
                      onChange={(e) => setFormData({ ...formData, no_telepon: e.target.value })}
                      placeholder="0812..."
                      className="w-full px-3 py-2.5 min-h-[44px] border border-[#CBD5E1] rounded-lg text-sm num-tabular"
                    />
                  </div>
                </>
              )}

              {activeTab === 'BIDANG' && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-1">
                      <label htmlFor="m-bid-kode" className="block font-semibold text-[#0F172A] mb-1.5">
                        Kode <span className="text-[#B91C1C]">*</span>
                      </label>
                      <input
                        id="m-bid-kode"
                        type="text"
                        required
                        value={formData.kode || ''}
                        onChange={(e) => setFormData({ ...formData, kode: e.target.value })}
                        placeholder="Contoh: 02.01"
                        className="w-full px-3 py-2.5 min-h-[44px] border border-[#CBD5E1] rounded-lg text-sm num-tabular"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label htmlFor="m-bid-nama" className="block font-semibold text-[#0F172A] mb-1.5">
                        Bidang APBDes <span className="text-[#B91C1C]">*</span>
                      </label>
                      <input
                        id="m-bid-nama"
                        type="text"
                        required
                        value={formData.bidang || ''}
                        onChange={(e) => setFormData({ ...formData, bidang: e.target.value })}
                        placeholder="Pelaksanaan Pembangunan Desa"
                        className="w-full px-3 py-2.5 min-h-[44px] border border-[#CBD5E1] rounded-lg text-sm"
                      />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="m-bid-sub" className="block font-semibold text-[#0F172A] mb-1.5">
                      Sub Bidang
                    </label>
                    <input
                      id="m-bid-sub"
                      type="text"
                      value={formData.sub_bidang || ''}
                      onChange={(e) => setFormData({ ...formData, sub_bidang: e.target.value })}
                      placeholder="Kawasan Permukiman dan Perumahan"
                      className="w-full px-3 py-2.5 min-h-[44px] border border-[#CBD5E1] rounded-lg text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="m-bid-keg" className="block font-semibold text-[#0F172A] mb-1.5">
                      Nama Kegiatan <span className="text-[#B91C1C]">*</span>
                    </label>
                    <input
                      id="m-bid-keg"
                      type="text"
                      required
                      value={formData.kegiatan || ''}
                      onChange={(e) => setFormData({ ...formData, kegiatan: e.target.value })}
                      placeholder="Pembangunan Jalan Pemukiman"
                      className="w-full px-3 py-2.5 min-h-[44px] border border-[#CBD5E1] rounded-lg text-sm"
                    />
                  </div>
                </>
              )}

              {activeTab === 'KODE_BELANJA' && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-1">
                      <label htmlFor="m-kb-kode" className="block font-semibold text-[#0F172A] mb-1.5">
                        Kode Rekening <span className="text-[#B91C1C]">*</span>
                      </label>
                      <input
                        id="m-kb-kode"
                        type="text"
                        required
                        value={formData.kode || ''}
                        onChange={(e) => setFormData({ ...formData, kode: e.target.value })}
                        placeholder="5.2.1.01"
                        className="w-full px-3 py-2.5 min-h-[44px] border border-[#CBD5E1] rounded-lg text-sm num-tabular"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label htmlFor="m-kb-jenis" className="block font-semibold text-[#0F172A] mb-1.5">
                        Jenis Belanja <span className="text-[#B91C1C]">*</span>
                      </label>
                      <input
                        id="m-kb-jenis"
                        type="text"
                        required
                        value={formData.jenis_belanja || ''}
                        onChange={(e) => setFormData({ ...formData, jenis_belanja: e.target.value })}
                        placeholder="Belanja Barang dan Jasa"
                        className="w-full px-3 py-2.5 min-h-[44px] border border-[#CBD5E1] rounded-lg text-sm"
                      />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="m-kb-uraian" className="block font-semibold text-[#0F172A] mb-1.5">
                      Uraian Rekening Belanja <span className="text-[#B91C1C]">*</span>
                    </label>
                    <input
                      id="m-kb-uraian"
                      type="text"
                      required
                      value={formData.uraian_belanja || ''}
                      onChange={(e) => setFormData({ ...formData, uraian_belanja: e.target.value })}
                      placeholder="Belanja Alat Tulis Kantor dan Benda Pos"
                      className="w-full px-3 py-2.5 min-h-[44px] border border-[#CBD5E1] rounded-lg text-sm"
                    />
                  </div>
                </>
              )}

              {activeTab === 'SATUAN' && (
                <>
                  <div>
                    <label htmlFor="m-sat-nama" className="block font-semibold text-[#0F172A] mb-1.5">
                      Nama Satuan <span className="text-[#B91C1C]">*</span>
                    </label>
                    <input
                      id="m-sat-nama"
                      type="text"
                      required
                      value={formData.nama || ''}
                      onChange={(e) => setFormData({ ...formData, nama: e.target.value })}
                      placeholder="Contoh: Rim / Zak / Unit / Paket / M3"
                      className="w-full px-3 py-2.5 min-h-[44px] border border-[#CBD5E1] rounded-lg text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="m-sat-desk" className="block font-semibold text-[#0F172A] mb-1.5">
                      Deskripsi
                    </label>
                    <input
                      id="m-sat-desk"
                      type="text"
                      value={formData.deskripsi || ''}
                      onChange={(e) => setFormData({ ...formData, deskripsi: e.target.value })}
                      placeholder="Keterangan peruntukan satuan"
                      className="w-full px-3 py-2.5 min-h-[44px] border border-[#CBD5E1] rounded-lg text-sm"
                    />
                  </div>
                </>
              )}

              {activeTab === 'PKA' && (
                <>
                  <div>
                    <label htmlFor="m-pka-nama" className="block font-semibold text-[#0F172A] mb-1.5">
                      Nama Pejabat PKA <span className="text-[#B91C1C]">*</span>
                    </label>
                    <input
                      id="m-pka-nama"
                      type="text"
                      required
                      value={formData.nama || ''}
                      onChange={(e) => setFormData({ ...formData, nama: e.target.value })}
                      placeholder="Nama Lengkap & Gelar Pejabat"
                      className="w-full px-3 py-2.5 min-h-[44px] border border-[#CBD5E1] rounded-lg text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="m-pka-jab" className="block font-semibold text-[#0F172A] mb-1.5">
                      Jabatan di Pemerintah Desa <span className="text-[#B91C1C]">*</span>
                    </label>
                    <input
                      id="m-pka-jab"
                      type="text"
                      required
                      value={formData.jabatan || ''}
                      onChange={(e) => setFormData({ ...formData, jabatan: e.target.value })}
                      placeholder="Contoh: Kasi Kesejahteraan (PKA)"
                      className="w-full px-3 py-2.5 min-h-[44px] border border-[#CBD5E1] rounded-lg text-sm"
                    />
                  </div>
                </>
              )}

              {activeTab === 'USERS' && (
                <>
                  <div>
                    <label htmlFor="m-usr-email" className="block font-semibold text-[#0F172A] mb-1.5">
                      Email Akun Google <span className="text-[#B91C1C]">*</span>
                    </label>
                    <input
                      id="m-usr-email"
                      type="email"
                      required
                      disabled={!!editingItem}
                      value={formData.email || ''}
                      onChange={(e) => setFormData({ ...formData, email: e.target.value.toLowerCase() })}
                      placeholder="operator@gmail.com"
                      className="w-full px-3 py-2.5 min-h-[44px] border border-[#CBD5E1] rounded-lg text-sm disabled:bg-[#F1F5F9]"
                    />
                  </div>
                  <div>
                    <label htmlFor="m-usr-nama" className="block font-semibold text-[#0F172A] mb-1.5">
                      Nama Lengkap <span className="text-[#B91C1C]">*</span>
                    </label>
                    <input
                      id="m-usr-nama"
                      type="text"
                      required
                      value={formData.nama || ''}
                      onChange={(e) => setFormData({ ...formData, nama: e.target.value })}
                      placeholder="Nama Pengguna"
                      className="w-full px-3 py-2.5 min-h-[44px] border border-[#CBD5E1] rounded-lg text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="m-usr-peran" className="block font-semibold text-[#0F172A] mb-1.5">
                      Peran Akses
                    </label>
                    <select
                      id="m-usr-peran"
                      value={formData.peran || 'operator'}
                      onChange={(e) => setFormData({ ...formData, peran: e.target.value })}
                      className="w-full px-3 py-2.5 min-h-[44px] border border-[#CBD5E1] rounded-lg text-sm bg-white"
                    >
                      <option value="operator">Operator (Input Transaksi &amp; Cetak Dokumen)</option>
                      <option value="admin">Administrator (Kelola Master Data &amp; Seluruh Akses)</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="m-usr-pass" className="block font-semibold text-[#0F172A] mb-1.5">
                      Kata Sandi Login Akun{' '}
                      <span className="text-xs font-normal text-[#475569]">
                        ({editingItem ? 'Kosongkan jika tidak diubah' : 'Opsional, min. 6 karakter'})
                      </span>
                    </label>
                    <input
                      id="m-usr-pass"
                      type="password"
                      minLength={6}
                      autoComplete="new-password"
                      value={accountPasswordInput}
                      onChange={(e) => setAccountPasswordInput(e.target.value)}
                      placeholder="Sandi khusus akun ini (disimpan terenkripsi di server)"
                      className="w-full px-3 py-2.5 min-h-[44px] border border-[#CBD5E1] rounded-lg text-sm bg-white"
                    />
                    <span className="text-xs text-[#475569] mt-1 block">
                      Jika dikosongkan, akun Operator tetap dapat masuk memakai Kata Sandi Akses Operator dari menu
                      Pengaturan.
                    </span>
                  </div>
                </>
              )}

              <div className="pt-4 border-t border-[#E2E8F0] flex flex-col-reverse sm:flex-row sm:items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="btn-secondary px-4 py-2.5 min-h-[44px] text-sm font-semibold w-full sm:w-auto"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="btn-primary px-5 py-2.5 min-h-[44px] text-sm font-semibold disabled:opacity-50 w-full sm:w-auto"
                >
                  {isSaving ? 'Menyimpan...' : 'Simpan ke Basis Data'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Dialog */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Hapus Data Master"
        description={`Data akan dihapus secara permanen dari tabel ${TAB_LABELS[activeTab]} di Basis Data Cloud.`}
        itemName={deleteTarget?.label}
        confirmLabel="Hapus Data"
        variant="danger"
        isLoading={isDeleting}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />

      {/* Excel Import Preview & Confirmation Modal */}
      {isExcelModalOpen && (
        <div
          className="fixed inset-0 bg-[#0F172A]/50 backdrop-blur-xs flex items-center justify-center z-50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="excel-modal-title"
        >
          <div className="bg-white rounded-2xl shadow-xl border border-[#E2E8F0] max-w-2xl w-full p-5 sm:p-6 text-sm max-h-[90vh] flex flex-col">
            <div className="flex items-start justify-between pb-3 border-b border-[#E2E8F0] gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#E6F0EC] text-[#1B4D3E] flex items-center justify-center shrink-0">
                  <FileSpreadsheet className="w-5 h-5" aria-hidden="true" />
                </div>
                <div>
                  <h4 id="excel-modal-title" className="text-base font-bold text-[#0F172A]">
                    Konfirmasi Impor Excel ke {TAB_LABELS[activeTab]}
                  </h4>
                  <p className="text-[#475569] text-xs mt-0.5 num-tabular">
                    Berkas: <strong className="text-[#0F172A]">{excelFile?.name}</strong> · Ditemukan{' '}
                    <strong className="text-[#1B4D3E]">{parsedExcelRows.length}</strong> baris data
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsExcelModalOpen(false);
                  setParsedExcelRows([]);
                  setExcelFile(null);
                }}
                aria-label="Tutup dialog impor Excel"
                className="p-2 min-h-[40px] min-w-[40px] inline-flex items-center justify-center text-[#475569] hover:text-[#0F172A] rounded-lg hover:bg-[#F1F5F9] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Mode Selection */}
            <div className="py-4">
              <span className="block font-semibold text-[#0F172A] mb-2">
                Pilihan Mode Penyimpanan ke Basis Data:
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label
                  className={`p-3 rounded-xl border cursor-pointer transition flex items-start gap-2.5 ${
                    excelImportMode === 'append'
                      ? 'border-[#1B4D3E] bg-[#E6F0EC]/50'
                      : 'border-[#CBD5E1] hover:bg-[#F8FAFC]'
                  }`}
                >
                  <input
                    type="radio"
                    name="excelMode"
                    value="append"
                    checked={excelImportMode === 'append'}
                    onChange={() => setExcelImportMode('append')}
                    className="mt-1"
                  />
                  <div>
                    <span className="font-bold text-[#0F172A] block text-sm">Tambahkan ke Data Lama</span>
                    <span className="text-xs text-[#475569] block mt-0.5">
                      Menambahkan baris baru ke bawah data yang sudah ada.
                    </span>
                  </div>
                </label>

                <label
                  className={`p-3 rounded-xl border cursor-pointer transition flex items-start gap-2.5 ${
                    excelImportMode === 'replace'
                      ? 'border-[#1B4D3E] bg-[#E6F0EC]/50'
                      : 'border-[#CBD5E1] hover:bg-[#F8FAFC]'
                  }`}
                >
                  <input
                    type="radio"
                    name="excelMode"
                    value="replace"
                    checked={excelImportMode === 'replace'}
                    onChange={() => setExcelImportMode('replace')}
                    className="mt-1"
                  />
                  <div>
                    <span className="font-bold text-[#0F172A] block text-sm">Ganti Seluruh Data</span>
                    <span className="text-xs text-[#475569] block mt-0.5">
                      Mengosongkan isi lama dan mengganti dengan data berkas Excel ini.
                    </span>
                  </div>
                </label>
              </div>
            </div>

            {/* Preview Table */}
            <div className="flex-1 overflow-auto border border-[#E2E8F0] rounded-xl my-1 bg-white">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F8FAFC] border-b border-[#E2E8F0] text-[#334155] font-bold sticky top-0">
                  <tr>
                    <th className="px-3 py-2 text-center w-10">No</th>
                    {activeTab === 'BIDANG' && (
                      <>
                        <th className="px-3 py-2 w-20">Kode</th>
                        <th className="px-3 py-2">Bidang</th>
                        <th className="px-3 py-2">Sub Bidang</th>
                        <th className="px-3 py-2">Kegiatan</th>
                      </>
                    )}
                    {activeTab === 'KODE_BELANJA' && (
                      <>
                        <th className="px-3 py-2 w-24">Kode</th>
                        <th className="px-3 py-2">Jenis Belanja</th>
                        <th className="px-3 py-2">Uraian Belanja</th>
                      </>
                    )}
                    {activeTab === 'PENYEDIA' && (
                      <>
                        <th className="px-3 py-2">Perusahaan / Toko</th>
                        <th className="px-3 py-2">Pimpinan</th>
                        <th className="px-3 py-2">Alamat</th>
                        <th className="px-3 py-2">No. Telepon</th>
                      </>
                    )}
                    {activeTab === 'SATUAN' && (
                      <>
                        <th className="px-3 py-2">Nama Satuan</th>
                        <th className="px-3 py-2">Deskripsi</th>
                      </>
                    )}
                    {activeTab === 'PKA' && (
                      <>
                        <th className="px-3 py-2">Nama Lengkap &amp; Gelar</th>
                        <th className="px-3 py-2">Jabatan Kedinasan</th>
                      </>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {parsedExcelRows.slice(0, 8).map((row, idx) => (
                    <tr key={idx} className="hover:bg-[#F8FAFC]">
                      <td className="px-3 py-2 text-center text-[#475569] num-tabular">{idx + 1}</td>
                      {activeTab === 'BIDANG' && (
                        <>
                          <td className="px-3 py-2 font-semibold text-[#0F172A] num-tabular">{row.kode}</td>
                          <td className="px-3 py-2 text-[#334155]">{row.bidang}</td>
                          <td className="px-3 py-2 text-[#475569]">{row.sub_bidang || '-'}</td>
                          <td className="px-3 py-2 text-[#0F172A] font-medium">{row.kegiatan}</td>
                        </>
                      )}
                      {activeTab === 'KODE_BELANJA' && (
                        <>
                          <td className="px-3 py-2 font-semibold text-[#0F172A] num-tabular">{row.kode}</td>
                          <td className="px-3 py-2 text-[#334155]">{row.jenis_belanja}</td>
                          <td className="px-3 py-2 text-[#0F172A] font-medium">{row.uraian_belanja}</td>
                        </>
                      )}
                      {activeTab === 'PENYEDIA' && (
                        <>
                          <td className="px-3 py-2 font-semibold text-[#0F172A]">{row.perusahaan}</td>
                          <td className="px-3 py-2 text-[#334155]">{row.nama || '-'}</td>
                          <td className="px-3 py-2 text-[#475569] truncate max-w-[160px]">{row.alamat_perusahaan || '-'}</td>
                          <td className="px-3 py-2 num-tabular text-[#334155]">{formatTeleponDisplay(row.no_telepon)}</td>
                        </>
                      )}
                      {activeTab === 'SATUAN' && (
                        <>
                          <td className="px-3 py-2 font-semibold text-[#0F172A]">{row.nama}</td>
                          <td className="px-3 py-2 text-[#475569]">{row.deskripsi || '-'}</td>
                        </>
                      )}
                      {activeTab === 'PKA' && (
                        <>
                          <td className="px-3 py-2 font-semibold text-[#0F172A]">{row.nama}</td>
                          <td className="px-3 py-2 text-[#334155]">{row.jabatan}</td>
                        </>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
              {parsedExcelRows.length > 8 && (
                <div className="p-2.5 text-center text-xs text-[#475569] bg-[#F8FAFC] border-t border-[#E2E8F0] font-medium num-tabular">
                  ... dan {parsedExcelRows.length - 8} baris lainnya akan ikut disimpan
                </div>
              )}
            </div>

            {/* Modal Actions */}
            <div className="pt-4 border-t border-[#E2E8F0] flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2 mt-2">
              <button
                type="button"
                disabled={isImportingExcel}
                onClick={() => {
                  setIsExcelModalOpen(false);
                  setParsedExcelRows([]);
                  setExcelFile(null);
                }}
                className="btn-secondary px-4 py-2.5 min-h-[44px] text-sm font-semibold disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={isImportingExcel}
                onClick={handleExecuteExcelImport}
                className="btn-primary px-5 py-2.5 min-h-[44px] text-sm font-semibold disabled:opacity-50 inline-flex items-center justify-center gap-2"
              >
                {isImportingExcel && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>
                  {isImportingExcel ? 'Menyimpan ke Basis Data...' : 'Simpan Data Excel'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

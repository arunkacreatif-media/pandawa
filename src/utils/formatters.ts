/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Format Rupiah (mis. 16.172.000 atau Rp 16.172.000)
export function formatRupiah(value: number | string | undefined | null, withPrefix = true): string {
  if (value === undefined || value === null || isNaN(Number(value))) {
    return withPrefix ? 'Rp 0' : '0';
  }
  const num = Math.round(Number(value));
  const formatted = num.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return withPrefix ? `Rp ${formatted}` : formatted;
}

// Format ribuan untuk input form saat mengetik (contoh: 75000 -> 75.000)
export function formatRibuan(value: number | string | undefined | null): string {
  if (value === undefined || value === null || value === '') return '';
  const num = typeof value === 'number' ? Math.round(value) : parseRupiah(String(value));
  if (isNaN(num)) return '';
  return num.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

// Parse string berformat titik/koma ke bilangan bulat murni
export function parseRupiah(str: string | number): number {
  if (typeof str === 'number') return Math.round(str) || 0;
  if (!str) return 0;
  const cleaned = str.toString().replace(/[^0-9-]/g, '');
  return parseInt(cleaned, 10) || 0;
}

export const NAMA_HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
export const NAMA_BULAN = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

// Helper parsing date string yang fleksibel (dd/mm/yyyy atau yyyy-mm-dd atau ISO)
export function parseDateFlexible(dateStr?: string | Date | null): Date {
  if (!dateStr) return new Date();
  if (dateStr instanceof Date) return dateStr;

  const s = String(dateStr).trim();
  if (s.includes('/')) {
    const parts = s.split('/');
    if (parts.length === 3) {
      const day = parseInt(parts[0], 10);
      const month = parseInt(parts[1], 10) - 1;
      const year = parseInt(parts[2], 10);
      return new Date(year, month, day);
    }
  } else if (s.includes('-')) {
    const parts = s.split('T')[0].split('-');
    if (parts.length === 3) {
      const year = parseInt(parts[0], 10);
      const month = parseInt(parts[1], 10) - 1;
      const day = parseInt(parts[2], 10);
      return new Date(year, month, day);
    }
  }

  const d = new Date(s);
  return isNaN(d.getTime()) ? new Date() : d;
}

// namaHari(date) -> Senin sampai Minggu
export function namaHari(dateInput?: string | Date | null): string {
  const d = parseDateFlexible(dateInput);
  return NAMA_HARI[d.getDay()] || 'Senin';
}

/**
 * tgl(dateInput, nonBreaking = false)
 * Format tanggal baku: "6 November 2026"
 * Tanpa nama hari. Tanpa angka nol di depan.
 * Jika nonBreaking = true, menggunakan &nbsp; di antara hari, bulan, dan tahun.
 */
export function tgl(dateInput?: string | Date | null, nonBreaking = false): string {
  if (!dateInput) return '-';
  const d = parseDateFlexible(dateInput);
  const day = d.getDate(); // 1..31 tanpa angka nol
  const bln = NAMA_BULAN[d.getMonth()] || '';
  const thn = d.getFullYear();
  const sep = nonBreaking ? '&nbsp;' : ' ';
  return `${day}${sep}${bln}${sep}${thn}`;
}

// tanggalPanjang(date) -> alias tgl()
export function tanggalPanjang(dateInput?: string | Date | null, nonBreaking = false): string {
  return tgl(dateInput, nonBreaking);
}

// Format Date object / string to dd/mm/yyyy
export function toDdMmYyyy(date: Date = new Date()): string {
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();
  return `${day}/${month}/${year}`;
}

// Convert dd/mm/yyyy to yyyy-mm-dd for HTML date input
export function ddMmYyyyToIso(dateStr?: string): string {
  if (!dateStr) return '';
  if (dateStr.includes('/')) {
    const parts = dateStr.split('/');
    if (parts.length === 3) {
      return `${parts[2]}-${parts[1].padStart(2, '0')}-${parts[0].padStart(2, '0')}`;
    }
  }
  return dateStr;
}

// Convert yyyy-mm-dd from HTML date input to dd/mm/yyyy
export function isoToDdMmYyyy(isoStr?: string): string {
  if (!isoStr) return '';
  const parts = isoStr.split('-');
  if (parts.length === 3) {
    return `${parts[2].padStart(2, '0')}/${parts[1].padStart(2, '0')}/${parts[0]}`;
  }
  return isoStr;
}

/**
 * formatJamWib("09:00") -> "09.00 WIB"
 */
export function formatJamWib(jam?: string | null): string {
  if (!jam) return '';
  const cleaned = String(jam).trim().replace(/\s*WIB$/i, '').trim();
  if (!cleaned) return '';
  const match = cleaned.match(/(\d{1,2})[:.](\d{2})/);
  if (!match) return cleaned.includes('WIB') ? cleaned : `${cleaned} WIB`;
  const hh = match[1].padStart(2, '0');
  const mm = match[2].padStart(2, '0');
  return `${hh}.${mm} WIB`;
}

/**
 * formatRentangWaktuSpj(mulai, selesai)
 * Jika selesai kosong -> "09.00 WIB sampai dengan selesai"
 * Jika selesai terisi -> "09.00 WIB sampai dengan 11.30 WIB"
 */
export function formatRentangWaktuSpj(mulai?: string | null, selesai?: string | null): string {
  const mulaiStr = formatJamWib(mulai) || '09.00 WIB';
  const selesaiStr = formatJamWib(selesai);
  if (!selesaiStr) {
    return `${mulaiStr} sampai dengan selesai`;
  }
  return `${mulaiStr} sampai dengan ${selesaiStr}`;
}

function toIsoDateKey(dateStr?: string | null): string {
  if (!dateStr) return '';
  const s = String(dateStr).trim().slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  if (s.includes('/')) return ddMmYyyyToIso(s);
  return '';
}

function findLiburMatch(isoDate: string, liburList: Array<{ tanggal: string; keterangan: string }> = []): string | null {
  if (!isoDate || !Array.isArray(liburList) || liburList.length === 0) return null;
  const found = liburList.find((l) => toIsoDateKey(l.tanggal) === isoDate);
  return found ? (found.keterangan || 'Hari Libur Nasional') : null;
}

export interface SpjDateValidationResult {
  valid: boolean;
  blockRequiresConfirm: boolean;
  errors: string[];
  warnings: string[];
  diffDays: number;
}

/**
 * Validasi penanggalan SPJ:
 * - Tanggal undangan >= tanggal rapat -> merah (errors + blockRequiresConfirm)
 * - Jatuh pada Sabtu/Minggu atau tab LIBUR -> kuning (warnings)
 * - Selisih > 14 hari -> kuning (warnings)
 */
export function validasiTanggalSpj(
  tglUndanganInput?: string | null,
  tglRapatInput?: string | null,
  liburList: Array<{ tanggal: string; keterangan: string }> = []
): SpjDateValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  const uIso = toIsoDateKey(tglUndanganInput);
  const rIso = toIsoDateKey(tglRapatInput);

  if (!uIso || !rIso) {
    return { valid: true, blockRequiresConfirm: false, errors, warnings, diffDays: 0 };
  }

  const dU = parseDateFlexible(uIso);
  const dR = parseDateFlexible(rIso);
  dU.setHours(0, 0, 0, 0);
  dR.setHours(0, 0, 0, 0);

  const diffDays = Math.round((dR.getTime() - dU.getTime()) / (1000 * 60 * 60 * 24));
  let blockRequiresConfirm = false;

  if (uIso >= rIso) {
    errors.push('Tanggal undangan harus lebih awal dari tanggal rapat.');
    blockRequiresConfirm = true;
  } else if (diffDays > 14) {
    warnings.push(`Selisih tanggal undangan dan tanggal rapat terlalu jauh (${diffDays} hari, di atas 14 hari).`);
  }

  const cekHariLibur = (iso: string, d: Date, label: string) => {
    const day = d.getDay();
    if (day === 0 || day === 6) {
      warnings.push(`${label} (${tgl(iso)}) jatuh pada akhir pekan (${NAMA_HARI[day]}).`);
    }
    const liburKet = findLiburMatch(iso, liburList);
    if (liburKet) {
      warnings.push(`${label} (${tgl(iso)}) jatuh pada hari libur (${liburKet}).`);
    }
  };

  cekHariLibur(uIso, dU, 'Tanggal undangan');
  cekHariLibur(rIso, dR, 'Tanggal pelaksanaan rapat');

  return {
    valid: errors.length === 0,
    blockRequiresConfirm,
    errors,
    warnings,
    diffDays,
  };
}

/**
 * Saran tanggal undangan H-3 hari kerja sebelum tanggal rapat (melewati akhir pekan & tab LIBUR).
 */
export function suggestTanggalUndanganHMinus3(
  tglRapatInput?: string | null,
  liburList: Array<{ tanggal: string; keterangan: string }> = []
): string {
  const rIso = toIsoDateKey(tglRapatInput);
  if (!rIso) return '';
  const d = parseDateFlexible(rIso);
  d.setHours(0, 0, 0, 0);

  let remaining = 3;
  let guard = 0;
  while (remaining > 0 && guard < 30) {
    d.setDate(d.getDate() - 1);
    guard++;
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const iso = `${yyyy}-${mm}-${dd}`;
    const isWknd = d.getDay() === 0 || d.getDay() === 6;
    const isLibur = !!findLiburMatch(iso, liburList);
    if (!isWknd && !isLibur) {
      remaining--;
    }
  }

  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

// Format sequential number with leading zero (width 3 -> 001)
export function padZero(num: number | string, width = 3): string {
  const s = String(num);
  return s.length >= width ? s : new Array(width - s.length + 1).join('0') + s;
}

// Fungsi angka ke kata-kata (tanpa akhiran rupiah)
function angkaKeKata(bilangan: number): string {
  const angka = Math.floor(Math.abs(bilangan));
  const dasar = ['', 'satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'delapan', 'sembilan', 'sepuluh', 'sebelas'];

  if (angka === 0) return 'nol';
  if (angka < 12) return dasar[angka];
  if (angka < 20) return `${angkaKeKata(angka - 10)} belas`;
  if (angka < 100) {
    const sisa = angka % 10;
    return `${dasar[Math.floor(angka / 10)]} puluh${sisa > 0 ? ' ' + dasar[sisa] : ''}`;
  }
  if (angka < 200) {
    const sisa = angka - 100;
    return `seratus${sisa > 0 ? ' ' + angkaKeKata(sisa) : ''}`;
  }
  if (angka < 1000) {
    const sisa = angka % 100;
    return `${dasar[Math.floor(angka / 100)]} ratus${sisa > 0 ? ' ' + angkaKeKata(sisa) : ''}`;
  }
  if (angka < 2000) {
    const sisa = angka - 1000;
    return `seribu${sisa > 0 ? ' ' + angkaKeKata(sisa) : ''}`;
  }
  if (angka < 1000000) {
    const sisa = angka % 1000;
    return `${angkaKeKata(Math.floor(angka / 1000))} ribu${sisa > 0 ? ' ' + angkaKeKata(sisa) : ''}`;
  }
  if (angka < 1000000000) {
    const sisa = angka % 1000000;
    return `${angkaKeKata(Math.floor(angka / 1000000))} juta${sisa > 0 ? ' ' + angkaKeKata(sisa) : ''}`;
  }
  if (angka < 1000000000000) {
    const sisa = angka % 1000000000;
    return `${angkaKeKata(Math.floor(angka / 1000000000))} miliar${sisa > 0 ? ' ' + angkaKeKata(sisa) : ''}`;
  }
  return String(angka);
}

// Fungsi angka ke kata-kata dengan Title Case (misal untuk tanggal: "Dua puluh dua")
export function angkaKeKataTitleCase(bilangan: number): string {
  const kata = angkaKeKata(bilangan);
  return kata
    .split(' ')
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

/**
 * terbilang(angka) -> huruf kapital di awal, TANPA akhiran "rupiah"
 * Contoh: 9610000 -> "Sembilan juta enam ratus sepuluh ribu"
 * Template bertanggung jawab menulis "({terbilang(n)} rupiah)"
 */
export function terbilang(bilangan: number): string {
  const n = Math.floor(Math.abs(bilangan));
  if (n === 0) return 'Nol';

  const kata = angkaKeKata(n).trim();
  return kata.charAt(0).toUpperCase() + kata.slice(1);
}

// terbilangRupiah alias for compatibility
export function terbilangRupiah(bilangan: number): string {
  return terbilang(bilangan);
}

/**
 * hariTanggalHuruf(iso)
 * Format resmi kalimat pembuka: "Jumat tanggal Enam bulan November tahun Dua ribu dua puluh enam"
 * Dipakai HANYA untuk kalimat "Pada hari ini ..."
 */
export function hariTanggalHuruf(dateInput?: string | Date | null): string {
  if (!dateInput) return '-';
  const d = parseDateFlexible(dateInput);
  const hari = namaHari(d);
  const rawTgl = angkaKeKata(d.getDate()).trim();
  const tglKata = rawTgl.charAt(0).toUpperCase() + rawTgl.slice(1);
  const bln = NAMA_BULAN[d.getMonth()];
  const rawThn = angkaKeKata(d.getFullYear()).trim();
  const thnKata = rawThn.charAt(0).toUpperCase() + rawThn.slice(1);
  return `${hari} tanggal ${tglKata} bulan ${bln} tahun ${thnKata}`;
}

export function tanggalHuruf(dateInput?: string | Date | null): string {
  return hariTanggalHuruf(dateInput);
}

/**
 * rp(n)
 * Format mata uang resmi: "Rp30.000.000,00"
 * Tanpa titik setelah Rp, tanpa spasi, dengan ",00"
 */
export function rp(value: number | string | undefined | null): string {
  if (value === undefined || value === null || value === '') return 'Rp0,00';
  const n = typeof value === 'number' ? Math.round(value) : parseRupiah(String(value));
  const formatted = Math.abs(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const prefix = n < 0 ? '-Rp' : 'Rp';
  return `${prefix}${formatted},00`;
}

/**
 * rujukAyat(ayat, huruf)
 * Contoh: rujukAyat(2, 'b') -> "ayat (2) huruf b"
 * Format "ayat 2)" dilarang.
 */
export function rujukAyat(ayat: number | string, huruf?: string): string {
  const ayatStr = String(ayat).replace(/[()]/g, '').trim();
  if (huruf) {
    const h = huruf.replace(/[.)]/g, '').trim();
    return `ayat (${ayatStr}) huruf ${h}`;
  }
  return `ayat (${ayatStr})`;
}

/**
 * bungkusKataPanjang(teks)
 * Menyisipkan U+200B (Zero-Width Space) setelah tanda / pada kata panjang
 * Menggunakan U+2011 (non-breaking hyphen) untuk kata majemuk agar tidak terpenggal di ujung baris
 */
export function bungkusKataPanjang(teks?: string | null): string {
  if (!teks) return '';
  let res = teks.replace(/\//g, '/\u200B');
  res = res.replace(/<wbr>/gi, '');
  res = res.replace(/\bhal-hal\b/gi, 'hal\u2011hal');
  res = res.replace(/\bkekurangan-kekurangan\b/gi, 'kekurangan\u2011kekurangan');
  return res;
}

/**
 * kalimatPembuka(teks)
 * Menghapus spasi sebelum titik dua atau titik koma di dalam kalimat,
 * serta memastikan titik dua melekat pada kata sebelumnya
 */
export function kalimatPembuka(teks?: string | null): string {
  if (!teks) return '';
  let res = teks.replace(/\s+([:;])/g, '$1');
  // Lindungi HTML entity (&amp;, &quot;, &#039;, dll.) agar tidak disisipi U+2060 sebelum ';'
  res = res.replace(/(&#?[a-zA-Z0-9]+;)|(\S)([:;])/g, (_m, entity, prev, punct) =>
    entity ? entity : `${prev}\u2060${punct}`
  );
  return res;
}

export type ButirItem =
  | string
  | {
      teks: string;
      sub?: ButirItem[];
      penghubung?: 'dan' | 'atau';
      mode?: 'butir' | 'paragraf';
    };

export interface RenderDaftarOpsi {
  tingkat?: number;
  mode?: 'butir' | 'paragraf';
  penghubung?: 'dan' | 'atau';
  skema?: 'surat' | 'perjanjian';
  asHtml?: boolean;
  parentSuffix?: string;
}

function getDaftarSymbol(index: number, tingkat: number, skema: 'surat' | 'perjanjian'): string {
  const letters = 'abcdefghijklmnopqrstuvwxyz';
  const num = index + 1;
  const letChar = letters[index % 26] || 'a';
  if (skema === 'perjanjian') {
    if (tingkat === 1) return `(${num})`;
    if (tingkat === 2) return `${letChar}.`;
    if (tingkat === 3) return `${num})`;
    return `${letChar})`;
  }
  if (tingkat === 1) return `${num}.`;
  if (tingkat === 2) return `${letChar}.`;
  if (tingkat === 3) return `${num})`;
  if (tingkat === 4) return `${letChar})`;
  return `(${num})`;
}

/**
 * renderDaftar(butir, opsi)
 * Menghasilkan penomoran bertingkat, tanda baca penutup otomatis, dan hanging indent (kolom tetap 8mm)
 */
export function renderDaftar(butir: ButirItem[], opsi?: RenderDaftarOpsi): string {
  if (!butir || butir.length === 0) return '';
  const tingkat = opsi?.tingkat || 1;
  const mode = opsi?.mode || 'butir';
  const penghubung = opsi?.penghubung || 'dan';
  const skema = opsi?.skema || 'surat';
  const asHtml = opsi?.asHtml !== false;
  const N = butir.length;

  const renderedLines: string[] = [];

  for (let i = 0; i < N; i++) {
    const raw = butir[i];
    const isObject = typeof raw === 'object' && raw !== null;
    let text = isObject ? raw.teks : String(raw);
    const hasSub = isObject && Array.isArray(raw.sub) && raw.sub.length > 0;
    const itemMode = (isObject && raw.mode) || mode;
    const itemPenghubung = (isObject && raw.penghubung) || penghubung;

    text = kalimatPembuka(text.trim());
    while (text.length > 0) {
      const last = text[text.length - 1];
      if (last === ' ' || last === '\t' || last === ':' || last === '.' || last === ',') {
        text = text.slice(0, -1);
      } else if (last === ';' && !/&#?[a-zA-Z0-9]+;$/.test(text)) {
        text = text.slice(0, -1);
      } else {
        break;
      }
    }

    let terminalSuffix = '';
    if (itemMode === 'butir') {
      if (N === 1) {
        terminalSuffix = tingkat > 1 ? '.' : (opsi?.parentSuffix || '.');
      } else if (i === N - 1) {
        terminalSuffix = tingkat > 1 ? '.' : (opsi?.parentSuffix || '.');
      } else if (i === N - 2) {
        terminalSuffix = `; ${itemPenghubung}`;
      } else {
        terminalSuffix = ';';
      }
    } else {
      terminalSuffix = '.';
    }

    let itemTextWithPunct = text;
    let passDownSuffix = '.';
    if (hasSub) {
      itemTextWithPunct = `${text}:`;
      passDownSuffix = '.';
    } else {
      itemTextWithPunct = `${text}${terminalSuffix}`;
    }

    const showNumber = !(N === 1 && tingkat === 1 && itemMode !== 'paragraf');
    const symbol = showNumber ? getDaftarSymbol(i, tingkat, skema) : '';

    if (asHtml) {
      const indentMm = (tingkat - 1) * 8;
      const mb = itemMode === 'paragraf' ? '6px' : '2px';
      renderedLines.push(
        `<table class="daftar-item${itemMode === 'paragraf' ? ' daftar-paragraf' : ''}" style="width: 100%; border-collapse: collapse; margin-bottom: ${mb}; margin-left: ${indentMm}mm;">` +
          `<tbody><tr>` +
          `<td style="width: 8mm; vertical-align: top; font-weight: normal; padding: 0; white-space: nowrap;">${symbol}</td>` +
          `<td style="vertical-align: top; text-align: justify; padding: 0;">${itemTextWithPunct}</td>` +
          `</tr></tbody></table>`
      );

      if (hasSub && raw.sub) {
        renderedLines.push(
          renderDaftar(raw.sub, {
            ...opsi,
            tingkat: tingkat + 1,
            mode: itemMode,
            penghubung: itemPenghubung,
            skema,
            asHtml: true,
            parentSuffix: passDownSuffix,
          })
        );
      }
    } else {
      const indentSpaces = '   '.repeat(tingkat - 1);
      const numPrefix = symbol ? `${symbol} ` : '';
      renderedLines.push(`${indentSpaces}${numPrefix}${itemTextWithPunct}`);
      if (hasSub && raw.sub) {
        renderedLines.push(
          renderDaftar(raw.sub, {
            ...opsi,
            tingkat: tingkat + 1,
            mode: itemMode,
            penghubung: itemPenghubung,
            skema,
            asHtml: false,
            parentSuffix: passDownSuffix,
          })
        );
      }
    }
  }

  return renderedLines.join('\n');
}

export interface AyatItemConfig {
  teks: string;
  huruf?: Array<string | { teks: string; penghubung?: 'dan' | 'atau' }>;
  sub?: Array<string | { teks: string; penghubung?: 'dan' | 'atau' }>;
  penghubung?: 'dan' | 'atau';
}

export type AyatEntry = string | AyatItemConfig;

export interface PasalConfig {
  nomor: number | string;
  judul: string;
  isi?: string | AyatEntry[];
  ayat?: string | AyatEntry[];
}

/**
 * renderAyat(pasal, asHtml)
 * Mesin ayat tunggal untuk seluruh pasal Surat Perjanjian:
 * - 1 paragraf: tanpa nomor ayat
 * - 2 ayat atau lebih: nomor (1), (2) kolom 10mm hanging indent, jarak 3 pt antar ayat
 * - Setiap ayat diakhiri titik (.), dilarang ";" atau "dan"
 */
export function renderAyat(pasal: PasalConfig, asHtml: boolean = true): string {
  const { nomor, judul } = pasal;
  const rawIsi = pasal.ayat !== undefined ? pasal.ayat : (pasal.isi || []);
  const rawItems = Array.isArray(rawIsi) ? rawIsi : [rawIsi];
  const items: AyatItemConfig[] = rawItems.map((it) => {
    if (typeof it === 'string') return { teks: it };
    return {
      teks: it.teks,
      huruf: it.huruf || it.sub,
      penghubung: it.penghubung,
    };
  });

  const singleParagraph = items.length === 1;

  if (asHtml) {
    let html = `<div class="pasal-blok" style="margin-bottom: 6px; break-inside: avoid; page-break-inside: avoid;">`;
    html += `<h4 class="font-bold text-center mb-1 text-[9pt]" style="text-align: center; font-weight: bold; margin-bottom: 3px;">Pasal ${nomor}<br />${judul}</h4>`;

    if (singleParagraph) {
      let t = kalimatPembuka(items[0].teks.trim());
      t = t.replace(/[\s:;.,]+$/, '') + '.';
      html += `<p style="text-align: justify; margin: 0; line-height: normal;">${t}</p>`;
    } else {
      items.forEach((ayat, idx) => {
        let ayatText = kalimatPembuka(ayat.teks.trim());
        const listHuruf = ayat.huruf || ayat.sub;
        const hasHuruf = Array.isArray(listHuruf) && listHuruf.length > 0;
        if (hasHuruf) {
          ayatText = ayatText.replace(/[\s:;.,]+$/, '') + ':';
        } else {
          ayatText = ayatText.replace(/[\s:;.,]+$/, '') + '.';
        }

        html += `<table class="daftar-ayat" style="width: 100%; border-collapse: collapse; margin-bottom: 4px;">`;
        html += `<tbody><tr>`;
        html += `<td style="width: 10mm; vertical-align: top; padding: 0; font-weight: normal; white-space: nowrap;">(${idx + 1})</td>`;
        html += `<td style="vertical-align: top; text-align: justify; padding: 0;">${ayatText}`;

        if (hasHuruf && listHuruf) {
          const hurufHtml = renderDaftar(listHuruf as ButirItem[], {
            tingkat: 2,
            mode: 'butir',
            penghubung: ayat.penghubung || 'dan',
            skema: 'surat',
            asHtml: true,
          });
          html += `<div style="margin-top: 2px;">${hurufHtml}</div>`;
        }

        html += `</td></tr></tbody></table>`;
      });
    }

    html += `</div>`;
    return html;
  } else {
    let txt = `Pasal ${nomor}\n${judul}\n`;
    if (singleParagraph) {
      let t = kalimatPembuka(items[0].teks.trim());
      t = t.replace(/[\s:;.,]+$/, '') + '.';
      txt += `${t}\n`;
    } else {
      items.forEach((ayat, idx) => {
        let ayatText = kalimatPembuka(ayat.teks.trim());
        const hasHuruf = Array.isArray(ayat.huruf) && ayat.huruf.length > 0;
        if (hasHuruf) {
          ayatText = ayatText.replace(/[\s:;.,]+$/, '') + ':';
        } else {
          ayatText = ayatText.replace(/[\s:;.,]+$/, '') + '.';
        }
        txt += `(${idx + 1}) ${ayatText}\n`;
        if (hasHuruf && ayat.huruf) {
          const hurufTxt = renderDaftar(ayat.huruf as ButirItem[], {
            tingkat: 2,
            mode: 'butir',
            penghubung: ayat.penghubung || 'dan',
            skema: 'surat',
            asHtml: false,
          });
          txt += `${hurufTxt}\n`;
        }
      });
    }
    return txt.trim();
  }
}

export interface LintFinding {
  aturan: string;
  pesan: string;
  cuplikan: string;
}

export interface LintSpjContext {
  isSpj?: boolean;
  isDraft?: boolean;
  tanggalUndangan?: string;
  tanggalRapat?: string;
  jumlahFoto?: number;
  hasPembahasan?: boolean;
  hasKeputusan?: boolean;
  waktuSelesai?: string;
  pimpinan?: string;
  notulis?: string;
}

/**
 * lintDokumen(html, spjContext?)
 * Pemeriksa tata naskah dan ejaan sebelum dokumen dicetak / diekspor ke PDF
 */
export function lintDokumen(
  html: string,
  spjContext?: LintSpjContext
): { valid: boolean; temuan: LintFinding[]; issues: string[] } {
  const temuan: LintFinding[] = [];
  if (!html) return { valid: true, temuan: [], issues: [] };

  // Strip HTML tags for plain-text pattern checks where tags could sit between labels and values
  const plainText = html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // 1. Literal <wbr>, &lt;, &amp;
  if (html.includes('<wbr>')) {
    temuan.push({
      aturan: 'Literal <wbr> tercetak',
      pesan: 'Ditemukan tag literal "<wbr>" di dalam teks.',
      cuplikan: '<wbr>',
    });
  }

  // 2. Nama hari berkoma sebelum tanggal
  const regexHariKoma = /(?:Senin|Selasa|Rabu|Kamis|Jumat|Sabtu|Minggu),\s*\d{1,2}\s+(?:Januari|Februari|Maret|April|Mei|Juni|Juli|Agustus|September|Oktober|November|Desember)/gi;
  let m: RegExpExecArray | null;
  while ((m = regexHariKoma.exec(html)) !== null) {
    temuan.push({
      aturan: 'Nama hari berkoma sebelum tanggal',
      pesan: `Dilarang mencantumkan nama hari diikuti koma sebelum tanggal: "${m[0]}"`,
      cuplikan: m[0],
    });
  }

  // 3. Angka nol di depan tanggal
  const regexNolDepan = /\b0\d\s+(?:Januari|Februari|Maret|April|Mei|Juni|Juli|Agustus|September|Oktober|November|Desember)\b/gi;
  while ((m = regexNolDepan.exec(html)) !== null) {
    temuan.push({
      aturan: 'Angka nol di depan tanggal',
      pesan: `Dilarang mencantumkan angka nol di depan tanggal: "${m[0]}"`,
      cuplikan: m[0],
    });
  }

  // 4. Spasi sebelum titik dua atau titik koma di dalam kalimat
  const regexSpasiTitikDua = /\b(?!Nomor|Hari|Tanggal|Pukul|Tempat|Lampiran|Perihal|Sifat|Waktu|Dasar|Acara|Kegiatan|Notulis|Pemimpin|Peserta|Pimpinan)\w+\s+[:;]/g;
  while ((m = regexSpasiTitikDua.exec(html)) !== null) {
    temuan.push({
      aturan: 'Spasi sebelum tanda baca',
      pesan: `Spasi dilarang sebelum tanda baca titik dua atau titik koma: "${m[0]}"`,
      cuplikan: m[0],
    });
  }

  // 5. Rujukan ayat salah ("ayat n)")
  const regexAyatSalah = /ayat\s+\d+\)/gi;
  while ((m = regexAyatSalah.exec(html)) !== null) {
    temuan.push({
      aturan: 'Format rujukan ayat salah',
      pesan: `Format rujukan ayat dilarang "ayat n)": "${m[0]}". Wajib gunakan "ayat (n)".`,
      cuplikan: m[0],
    });
  }

  // 6. Ayat yang berakhiran titik koma atau dan pada mode ayat
  const regexAyatTitikKoma = /\(\d+\)\s+[^<]+;\s*(?:<\/td>|<br|\n)/gi;
  while ((m = regexAyatTitikKoma.exec(html)) !== null) {
    temuan.push({
      aturan: 'Ayat berakhiran titik koma',
      pesan: `Ayat dilarang berakhiran titik koma ";": "${m[0].trim()}"`,
      cuplikan: m[0],
    });
  }

  // 7. Kata terlarang / tidak baku
  const kataTerlarang = [
    { pola: /\(dipilih\)/g, label: 'Teks placeholder "(dipilih)"' },
    { pola: /\[Tanda\s+Tangan[^\]]*\]/gi, label: 'Teks cadangan "[Tanda Tangan]"' },
    { pola: /\(16:9\)/g, label: 'Label rasio "(16:9)"' },
    { pola: /\bFOTO\s+\d+/g, label: 'Label "FOTO n" huruf kapital' },
    { pola: /s\/d\s+Selesai/gi, label: 'Singkatan "s/d Selesai" (gunakan "sampai dengan selesai")' },
    { pola: /\b\d{1,2}:\d{2}\s*WIB\b/gi, label: 'Format jam memakai titik dua ":" (gunakan titik, mis. 09.00 WIB)' },
    { pola: /\b(?:rapat\s*\/\s*musyawarah|musyawarah\s*\/\s*rapat|Balai\s*\/\s*Aula|Hari\s*\/\s*Tanggal|Waktu\s*\/\s*Tempat)\b/gi, label: 'Opsi garis miring template belum dipilih' },
    { pola: /\/Note\//gi, label: 'Kode nomor surat terlarang "/Note/"' },
    { pola: /\bNOTE-\d+\b/gi, label: 'ID internal "NOTE-..." tercetak di dokumen' },
    { pola: /\bundefined\b/g, label: 'Teks "undefined"' },
    { pola: /\bNaN\b/g, label: 'Teks "NaN"' },
    { pola: /Rp\./g, label: 'Format "Rp." (wajib "Rp" tanpa titik)' },
    { pola: /\bdibawah\b/gi, label: 'Kata tidak baku "dibawah" (wajib "di bawah")' },
    { pola: /\bdiatas\b/gi, label: 'Kata tidak baku "diatas" (wajib "di atas")' },
    { pola: /\bdikemudian\b/gi, label: 'Kata tidak baku "dikemudian" (wajib "di kemudian")' },
    { pola: /\bbesuk\b/gi, label: 'Kata tidak baku "besuk" (wajib "besok")' },
    { pola: /\bIjin\b/g, label: 'Kata tidak baku "Ijin" (wajib "Izin")' },
    { pola: /\bFoto\s+copy\b/gi, label: 'Kata tidak baku "Foto copy" (wajib "Fotokopi")' },
    { pola: /\brupiah\s+rupiah\b/gi, label: 'Pengulangan kata "rupiah rupiah"' },
    { pola: /JalanLingkungan/g, label: 'Teks tanpa spasi "JalanLingkungan"' },
    { pola: /Kasi\/Kaur/g, label: 'Jabatan generik "Kasi/Kaur"' },
    { pola: /\bdimana\b/gi, label: 'Kata tidak baku "dimana" (wajib "di mana" / "yang di dalamnya")' },
    { pola: /\bdidalamnya\b/gi, label: 'Kata tidak baku "didalamnya" (wajib "di dalamnya")' },
    { pola: /\s+Perihal\s+[A-Z]/g, label: 'Kata "Perihal" berhuruf kapital di tengah kalimat (wajib "perihal")' },
  ];

  for (const kt of kataTerlarang) {
    while ((m = kt.pola.exec(html)) !== null) {
      temuan.push({
        aturan: 'Teks terlarang / tidak baku',
        pesan: `${kt.label}: "${m[0]}"`,
        cuplikan: m[0],
      });
    }
  }

  // Cek "Acara : Undangan" pada plain text (bisa terpisah tag HTML <td>Acara</td><td>:</td><td>Undangan</td>)
  const acaraUndanganMatch = plainText.match(/\bAcara\s*:\s*Undangan\b(?!\s+(?:Rapat|Musyawarah))/i);
  if (acaraUndanganMatch) {
    temuan.push({
      aturan: 'Isi Acara Undangan tidak valid',
      pesan: 'Baris "Acara" pada undangan dilarang hanya bertuliskan "Undangan".',
      cuplikan: acaraUndanganMatch[0],
    });
  }

  // Cek nama jabatan dijadikan nama orang (khusus Notulensi / Penanda tangan)
  const jabatanGenerik = ['sekretaris desa', 'kepala desa', 'kasi/kaur', 'perangkat desa'];
  if (spjContext?.isSpj) {
    if (!spjContext.isDraft && (spjContext.jumlahFoto ?? 0) === 0) {
      temuan.push({
        aturan: 'Dokumentasi foto kosong',
        pesan: 'Unggah minimal 1 foto kegiatan sebelum mencetak dokumen final.',
        cuplikan: '0 foto',
      });
    }
    if (!spjContext.isDraft && spjContext.hasPembahasan === false) {
      temuan.push({
        aturan: 'Uraian pembahasan kosong',
        pesan: 'Uraian pembahasan notulensi wajib diisi operator.',
        cuplikan: 'Pembahasan kosong',
      });
    }
    if (!spjContext.isDraft && spjContext.hasKeputusan === false) {
      temuan.push({
        aturan: 'Keputusan rapat kosong',
        pesan: 'Minimal 1 keputusan dan tindak lanjut wajib diisi operator.',
        cuplikan: 'Keputusan kosong',
      });
    }
    if (!spjContext.isDraft && !String(spjContext.waktuSelesai || '').trim()) {
      temuan.push({
        aturan: 'Waktu selesai kosong',
        pesan: 'Waktu selesai rapat wajib diisi untuk cetak final Notulensi.',
        cuplikan: 'waktu_selesai kosong',
      });
    }
    if (spjContext.tanggalUndangan && spjContext.tanggalRapat) {
      const valTgl = validasiTanggalSpj(spjContext.tanggalUndangan, spjContext.tanggalRapat);
      if (valTgl.blockRequiresConfirm) {
        temuan.push({
          aturan: 'Urutan tanggal SPJ tidak valid',
          pesan: 'Tanggal undangan harus lebih awal dari tanggal rapat.',
          cuplikan: `${spjContext.tanggalUndangan} >= ${spjContext.tanggalRapat}`,
        });
      }
    }
    if (spjContext.notulis && jabatanGenerik.includes(spjContext.notulis.trim().toLowerCase())) {
      temuan.push({
        aturan: 'Nama Notulis menggunakan jabatan generik',
        pesan: `Notulis wajib berisi nama orang dari master Pejabat, bukan jabatan "${spjContext.notulis}".`,
        cuplikan: spjContext.notulis,
      });
    }
    if (spjContext.pimpinan && jabatanGenerik.includes(spjContext.pimpinan.trim().toLowerCase())) {
      temuan.push({
        aturan: 'Nama Pimpinan Rapat menggunakan jabatan generik',
        pesan: `Pimpinan rapat wajib berisi nama orang dari master Pejabat, bukan jabatan "${spjContext.pimpinan}".`,
        cuplikan: spjContext.pimpinan,
      });
    }
  }

  const issues = temuan.map((t) => `${t.aturan}: ${t.pesan}`);
  return {
    valid: temuan.length === 0,
    temuan,
    issues,
  };
}

export function jalankanTes(): {
  tgl1: string;
  tgl2: string;
  hariTanggalHuruf1: string;
  rp1: string;
  rujukAyat1: string;
  bungkusKataPanjang1: string;
  renderAyatPasal1: string;
  renderAyatPasal3: string;
  renderDaftar1: string;
  renderDaftarSub: string;
  spjTests: {
    waktuWib: boolean;
    tanggalSpjValidation: boolean;
    hMinus3Suggestion: boolean;
    lintSpjViolations: boolean;
    lintSpjClean: boolean;
    entitySafety: boolean;
  };
  lintTestViolations: string[];
  lintTestPassed: boolean;
  allPassed: boolean;
} {
  const tgl1 = tgl('2026-11-06');
  const tgl2 = tgl('2026-01-02');
  const hariTanggalHuruf1 = hariTanggalHuruf('2026-10-22');
  const rp1 = rp(30000000);
  const rujukAyat1 = rujukAyat(2, 'b');

  // Tes 1: bungkusKataPanjang menghasilkan U+200B dan tanpa <wbr>
  const bungkusKataPanjang1 = bungkusKataPanjang('A/B/C');
  const passBungkus = bungkusKataPanjang1 === 'A/\u200BB/\u200BC' && !bungkusKataPanjang1.includes('<wbr>');

  // Tes 2: renderAyat Pasal 1 (satu paragraf tanpa nomor ayat)
  const renderAyatPasal1 = renderAyat({
    nomor: 1,
    judul: 'RUANG LINGKUP PEKERJAAN',
    isi: 'Ruang lingkup pekerjaan dalam perjanjian ini adalah Belanja Barang.',
  }, false);
  const passPasal1 = !renderAyatPasal1.includes('(1)') && renderAyatPasal1.includes('Ruang lingkup pekerjaan');

  // Tes 3: renderAyat Pasal 3 (seluruh ayat 1 s.d. 4 berakhir '.')
  const renderAyatPasal3 = renderAyat({
    nomor: 3,
    judul: 'HAK DAN KEWAJIBAN',
    isi: [
      'PIHAK PERTAMA berhak menerima hasil pekerjaan tepat pada waktunya',
      'PIHAK PERTAMA berkewajiban membayar biaya penyelesaian pekerjaan sebagaimana dimaksud dalam Pasal 2',
      'PIHAK KEDUA berhak atas pembayaran untuk penyelesaian pekerjaan sebagaimana dimaksud dalam Pasal 2',
      'PIHAK KEDUA berkewajiban menyerahkan hasil pekerjaan tepat pada waktunya',
    ],
  }, false);
  const linesPasal3 = renderAyatPasal3.split('\n').filter((l) => /^\(\d+\)/.test(l));
  const passPasal3 =
    linesPasal3.length === 4 &&
    linesPasal3.every((l) => l.endsWith('.'));

  // Tes 4: renderDaftar butir 1 sampai 5 dengan sub-butir: butir terakhir berakhir ".", butir sebelumnya "; dan" atau ";"
  const rd1 = renderDaftar(['Butir satu', 'Butir dua', 'Butir tiga'], { asHtml: false });
  const rdSub = renderDaftar(
    [
      {
        teks: 'Ketentuan pokok',
        sub: [
          'syarat satu',
          {
            teks: 'Surat penawaran dilampiri',
            sub: ['daftar harga', 'waktu pelaksanaan', 'surat izin', 'NPWP'],
          },
        ],
      },
      'Ketentuan akhir',
    ],
    { asHtml: false }
  );
  const passRd1 = rd1.includes('1. Butir satu;') && rd1.includes('2. Butir dua; dan') && rd1.includes('3. Butir tiga.');
  const passRdSub = rdSub.includes('4) NPWP.') && rdSub.includes('b. Surat penawaran dilampiri:');

  // Tes 5: lintDokumen menandai <wbr>, hal-hal; pada ayat, didalamnya, dan spasi sebelum titik dua
  const lintViolationsSample =
    'Pekerjaan/<wbr>Proyek didalamnya terdapat kegiatan sebagai berikut : ayat (1) hal-hal; hal-hal yang menjadi perselisihan';
  const lintResViolations = lintDokumen(lintViolationsSample);

  const lintCleanSample =
    'Poncol, 11 November 2026 jatuh pada 6 November 2026 diatur pada ayat (2) huruf b sebagaimana tersebut di bawah ini.';
  const lintResClean = lintDokumen(lintCleanSample);

  // Tes 6 (Bagian 11): Pengujian khusus modul SPJ (Notulensi & Hadir)
  const passWaktuWib =
    formatJamWib('09:00') === '09.00 WIB' &&
    formatRentangWaktuSpj('09:00', '') === '09.00 WIB sampai dengan selesai' &&
    formatRentangWaktuSpj('09:00', '11:30') === '09.00 WIB sampai dengan 11.30 WIB';

  const valTglErr = validasiTanggalSpj('2026-11-13', '2026-11-13');
  const valTglWkndLibur = validasiTanggalSpj('2026-11-14', '2026-11-29', [
    { tanggal: '2026-11-14', keterangan: 'Libur Uji' },
  ]);
  const passTanggalSpj =
    valTglErr.blockRequiresConfirm === true &&
    valTglErr.errors.length > 0 &&
    valTglWkndLibur.warnings.length >= 3; // selisih > 14 hari + akhir pekan + libur

  // 2026-11-18 (Rabu) -> H-3 hari kerja = Jumat 2026-11-13 (melewati Sabtu 14 & Minggu 15)
  const hMinus3 = suggestTanggalUndanganHMinus3('2026-11-18');
  const passHMinus3 = hMinus3 === '2026-11-13';

  const spjBadHtml =
    '<div>001/Note/403.401.02/2026 NOTE-0667 Acara : Undangan 09:00 WIB s/d Selesai ' +
    'rapat/musyawarah Balai / Aula FOTO 1 (16:9) [Tanda Tangan & Stempel]</div>';
  const lintSpjBad = lintDokumen(spjBadHtml, {
    isSpj: true,
    isDraft: false,
    tanggalUndangan: '2026-11-13',
    tanggalRapat: '2026-11-13',
    jumlahFoto: 0,
    hasPembahasan: false,
    hasKeputusan: false,
    waktuSelesai: '',
    pimpinan: 'Kepala Desa',
    notulis: 'Sekretaris Desa',
  });
  const passLintSpjViolations = !lintSpjBad.valid && lintSpjBad.temuan.length >= 10;

  const spjGoodHtml =
    '<div>Nomor : 001/Udg/403.401.02/2026 Poncol, 13 November 2026 Acara : Pembahasan Pembangunan Jalan ' +
    'Waktu : 09.00 WIB sampai dengan 11.30 WIB Tempat : Balai Desa Poncol Foto 1</div>';
  const lintSpjGood = lintDokumen(spjGoodHtml, {
    isSpj: true,
    isDraft: false,
    tanggalUndangan: '2026-11-13',
    tanggalRapat: '2026-11-18',
    jumlahFoto: 2,
    hasPembahasan: true,
    hasKeputusan: true,
    waktuSelesai: '11:30',
    pimpinan: 'Samsuhari',
    notulis: 'Suhartono',
  });
  const passLintSpjClean = lintSpjGood.valid === true;

  // Tes keamanan HTML entity di renderDaftar / kalimatPembuka
  const rdEntity = renderDaftar(['Penetapan &quot;APBD Desa&quot;'], {
    mode: 'paragraf',
    asHtml: true,
  });
  const passEntitySafety = rdEntity.includes('&quot;APBD Desa&quot;.');

  const passTgl = tgl1 === '6 November 2026' && tgl2 === '2 Januari 2026';
  const passHth = hariTanggalHuruf1 === 'Kamis tanggal Dua puluh dua bulan Oktober tahun Dua ribu dua puluh enam';
  const passRp = rp1 === 'Rp30.000.000,00';
  const passAyat = rujukAyat1 === 'ayat (2) huruf b';
  const passLintViolations = lintResViolations.temuan.length >= 3;
  const passLintClean = lintResClean.valid === true;

  const allPassed =
    passTgl &&
    passHth &&
    passRp &&
    passAyat &&
    passBungkus &&
    passPasal1 &&
    passPasal3 &&
    passRd1 &&
    passRdSub &&
    passLintViolations &&
    passLintClean &&
    passWaktuWib &&
    passTanggalSpj &&
    passHMinus3 &&
    passLintSpjViolations &&
    passLintSpjClean &&
    passEntitySafety;

  return {
    tgl1,
    tgl2,
    hariTanggalHuruf1,
    rp1,
    rujukAyat1,
    bungkusKataPanjang1,
    renderAyatPasal1,
    renderAyatPasal3,
    renderDaftar1: rd1,
    renderDaftarSub: rdSub,
    spjTests: {
      waktuWib: passWaktuWib,
      tanggalSpjValidation: passTanggalSpj,
      hMinus3Suggestion: passHMinus3,
      lintSpjViolations: passLintSpjViolations,
      lintSpjClean: passLintSpjClean,
      entitySafety: passEntitySafety,
    },
    lintTestViolations: lintResViolations.temuan.map((t) => `${t.aturan}: ${t.pesan}`),
    lintTestPassed: passLintViolations && passLintClean && passLintSpjViolations && passLintSpjClean,
    allPassed,
  };
}

/**
 * Format nomor dokumen dari template
 * Placeholder: {urut}, {MM}, {YYYY}, {klasifikasi}
 * Mendukung pemanggilan formatNomor(template, { urut, tanggal, klasifikasi })
 * maupun formatNomor(template, urut, klasifikasi, month, year)
 */
export function formatNomor(
  template: string,
  paramsOrUrut:
    | {
        urut: number | string;
        tanggal?: string | Date | null;
        klasifikasi?: string;
      }
    | number
    | string,
  posKlasifikasi?: string,
  posMonth?: number,
  posYear?: number
): string {
  if (!template) return '';

  let urutStr = '';
  let mmStr = '';
  let yyyyStr = '';
  let klasifikasiStr = '';

  if (typeof paramsOrUrut === 'object' && paramsOrUrut !== null) {
    const d = parseDateFlexible(paramsOrUrut.tanggal);
    urutStr = padZero(paramsOrUrut.urut, 3);
    mmStr = String(d.getMonth() + 1).padStart(2, '0');
    yyyyStr = String(d.getFullYear());
    klasifikasiStr = paramsOrUrut.klasifikasi || '403.401.02';
  } else {
    urutStr = padZero(paramsOrUrut, 3);
    klasifikasiStr = posKlasifikasi || '403.401.02';
    mmStr = posMonth ? String(posMonth).padStart(2, '0') : String(new Date().getMonth() + 1).padStart(2, '0');
    yyyyStr = posYear ? String(posYear) : String(new Date().getFullYear());
  }

  return template
    .replace(/\{urut\}/g, urutStr)
    .replace(/\{MM\}/g, mmStr)
    .replace(/\{YYYY\}/g, yyyyStr)
    .replace(/\{klasifikasi\}/g, klasifikasiStr);
}

/**
 * isTanggalLebihLampau(tgl1, tgl2)
 * Memeriksa apakah tgl1 (dd/mm/yyyy) lebih lampau/kecil dari tgl2 (dd/mm/yyyy)
 */
export function isTanggalLebihLampau(
  dateStr1?: string | null,
  dateStr2?: string | null
): boolean {
  if (!dateStr1 || !dateStr2) return false;
  try {
    const d1 = parseDateFlexible(dateStr1);
    const d2 = parseDateFlexible(dateStr2);
    // Bandingkan tanggal murni tanpa jam
    d1.setHours(0, 0, 0, 0);
    d2.setHours(0, 0, 0, 0);
    return d1.getTime() < d2.getTime();
  } catch {
    return false;
  }
}

/**
 * hitungDenda(totalNegosiasi, persen = 1)
 * Menghitung nominal denda 1/1000 atau 1% per hari beserta terbilang
 */
export function hitungDenda(totalNegosiasi: number, persen = 1): {
  persen: number;
  nominal: number;
  terbilang: string;
} {
  const nominal = Math.round((Number(totalNegosiasi) || 0) * (persen / 100));
  return {
    persen,
    nominal,
    terbilang: terbilang(nominal),
  };
}

/**
 * tambahHari(dateInput, n)
 * Menambah n hari pada tanggal dalam zona waktu Indonesia (WIB)
 * Mengembalikan string dd/mm/yyyy
 */
export function tambahHari(dateInput: string | Date | null, n: number): string {
  const d = parseDateFlexible(dateInput);
  const res = new Date(d.getTime());
  res.setDate(res.getDate() + Number(n));
  return toDdMmYyyy(res);
}

// formatTanggalIndonesia (backward compatibility)
export function formatTanggalIndonesia(dateStr?: string, includeHari = true): string {
  if (!dateStr) return '-';
  const d = parseDateFlexible(dateStr);
  const hari = NAMA_HARI[d.getDay()];
  const tgl = String(d.getDate()).padStart(2, '0');
  const bln = NAMA_BULAN[d.getMonth()];
  const thn = d.getFullYear();

  if (includeHari) {
    return `${hari}, ${tgl} ${bln} ${thn}`;
  }
  return `${tgl} ${bln} ${thn}`;
}

/**
 * Memeriksa apakah tanggal jatuh pada hari Sabtu (6) atau Minggu (0)
 */
export function isWeekend(dateInput?: string | Date | null): boolean {
  if (!dateInput) return false;
  const d = parseDateFlexible(dateInput);
  const day = d.getDay();
  return day === 0 || day === 6;
}

/**
 * Menambahkan n hari kerja (melewati Sabtu dan Minggu)
 * Jika n negatif, mengurangi hari kerja
 */
export function tambahHariKerja(dateInput: string | Date | null, n: number): string {
  let d = parseDateFlexible(dateInput);
  if (isNaN(d.getTime())) d = new Date();

  // Jika titik awal jatuh di akhir pekan dan n > 0, sesuaikan terlebih dahulu ke hari Senin berikutnya
  if (isWeekend(d) && n > 0) {
    while (isWeekend(d)) {
      d.setDate(d.getDate() + 1);
    }
  }

  const step = n >= 0 ? 1 : -1;
  const target = Math.abs(n);
  let count = 0;

  while (count < target) {
    d.setDate(d.getDate() + step);
    if (!isWeekend(d)) {
      count++;
    }
  }

  return toDdMmYyyy(d);
}

export interface JadwalTahapDokumen {
  urutan: number;
  jenis: string;
  nama: string;
  tanggal: string;
  namaHari: string;
  selisihLabel: string;
  dasar: string;
  isWeekend: boolean;
}

/**
 * Menghitung otomatis seluruh penanggalan 8 dokumen pengadaan metode Permintaan Penawaran
 * Berdasarkan Titik Awal (Surat Permintaan) dan Jangka Waktu Kontrak (Hari Kalender)
 */
export function hitungJadwalDokumenPp(
  tanggalMulaiStr: string,
  jangkaWaktuHari = 30
): {
  tahapan: Record<string, JadwalTahapDokumen>;
  tahapanList: JadwalTahapDokumen[];
  batasAkhirKontrak: { tanggal: string; namaHari: string; label: string };
} {
  // 1. Titik Awal: Surat Permintaan Penawaran
  let dStart = parseDateFlexible(tanggalMulaiStr);
  if (isWeekend(dStart)) {
    // Geser ke hari kerja terdekat jika tanggal pengadaan diinput hari libur
    dStart.setDate(dStart.getDate() + (dStart.getDay() === 6 ? 2 : 1));
  }
  const t1 = toDdMmYyyy(dStart);

  // 2. Surat Penawaran Penyedia: +2 hari kerja
  const t2 = tambahHariKerja(t1, 2);

  // 3. Undangan Negosiasi Harga: +1 hari kerja setelah penawaran
  const t3 = tambahHariKerja(t2, 1);

  // 4. BA Negosiasi Harga: +1 hari kerja (sesuai kata "besuk" pada undangan)
  const t4 = tambahHariKerja(t3, 1);

  // 5. Surat Perjanjian: Hari yang sama dengan BA Negosiasi
  const t5 = t4;

  // Batas Akhir Kontrak: Tanggal Surat Perjanjian + Jangka Waktu Hari Kalender (Pasal 4)
  const safeJangkaWaktu = Math.max(1, Number(jangkaWaktuHari) || 30);
  const tBatas = tambahHari(t5, safeJangkaWaktu);

  // 6. BA Pemeriksaan Hasil Pekerjaan (PHP): H-2 hari kerja sebelum batas kontrak
  const t6 = tambahHariKerja(tBatas, -2);

  // 7. BAST Hasil Pekerjaan: +1 hari kerja setelah pemeriksaan (tepat sebelum batas kontrak, bebas denda)
  const t7 = tambahHariKerja(t6, 1);

  // 8. BA Pembayaran ke Penyedia: +2 hari kerja setelah BAST (waktu pengajuan SPP ke Bendahara)
  const t8 = tambahHariKerja(t7, 2);

  const list: JadwalTahapDokumen[] = [
    {
      urutan: 1,
      jenis: 'SURAT_PERMINTAAN_PENAWARAN',
      nama: 'Surat Permintaan Penawaran',
      tanggal: t1,
      namaHari: namaHari(t1),
      selisihLabel: 'Titik Awal',
      dasar: 'Titik awal proses pengadaan oleh PKA',
      isWeekend: isWeekend(t1),
    },
    {
      urutan: 2,
      jenis: 'SURAT_PENAWARAN_PENYEDIA',
      nama: 'Surat Penawaran (+ Pernyataan Kebenaran Usaha)',
      tanggal: t2,
      namaHari: namaHari(t2),
      selisihLabel: '+2 hari kerja',
      dasar: 'Waktu bagi penyedia untuk menyusun penawaran harga & spesifikasi',
      isWeekend: isWeekend(t2),
    },
    {
      urutan: 3,
      jenis: 'UNDANGAN_NEGOSIASI',
      nama: 'Undangan Negosiasi Harga',
      tanggal: t3,
      namaHari: namaHari(t3),
      selisihLabel: '+1 hari kerja',
      dasar: 'TPK menelaah dokumen penawaran harga dari penyedia',
      isWeekend: isWeekend(t3),
    },
    {
      urutan: 4,
      jenis: 'BA_NEGOSIASI_PP',
      nama: 'Berita Acara Negosiasi Harga',
      tanggal: t4,
      namaHari: namaHari(t4),
      selisihLabel: '+1 hari kerja',
      dasar: 'Rapat negosiasi harga (sesuai redaksi undangan "besuk")',
      isWeekend: isWeekend(t4),
    },
    {
      urutan: 5,
      jenis: 'SURAT_PERJANJIAN',
      nama: 'Surat Perjanjian (Kontrak 11 Pasal)',
      tanggal: t5,
      namaHari: namaHari(t5),
      selisihLabel: 'Hari yang sama',
      dasar: 'Kesepakatan harga langsung dituangkan ke naskah kontrak kerja',
      isWeekend: isWeekend(t5),
    },
    {
      urutan: 6,
      jenis: 'BA_PEMERIKSAAN_PHP',
      nama: 'BA Pemeriksaan Hasil Pekerjaan (BA-PHP)',
      tanggal: t6,
      namaHari: namaHari(t6),
      selisihLabel: 'H-2 hari kerja',
      dasar: 'Pengujian fisik hasil pengiriman barang/pekerjaan oleh TPK',
      isWeekend: isWeekend(t6),
    },
    {
      urutan: 7,
      jenis: 'BAST_HP',
      nama: 'BA Serah Terima Hasil Pekerjaan (BAST-HP)',
      tanggal: t7,
      namaHari: namaHari(t7),
      selisihLabel: '+1 hari kerja',
      dasar: 'Penyerahan resmi sebelum batas akhir kontrak (bebas denda)',
      isWeekend: isWeekend(t7),
    },
    {
      urutan: 8,
      jenis: 'BA_PEMBAYARAN_PKP',
      nama: 'BA Pembayaran ke Penyedia (BA-PKP)',
      tanggal: t8,
      namaHari: namaHari(t8),
      selisihLabel: '+2 hari kerja',
      dasar: 'Memberi waktu penerbitan SPP dari PKA ke Bendahara Desa',
      isWeekend: isWeekend(t8),
    },
  ];

  const map: Record<string, JadwalTahapDokumen> = {};
  list.forEach((item) => {
    map[item.jenis] = item;
  });

  return {
    tahapan: map,
    tahapanList: list,
    batasAkhirKontrak: {
      tanggal: tBatas,
      namaHari: namaHari(tBatas),
      label: `Jangka waktu ${safeJangkaWaktu} hari kalender (Pasal 4 Kontrak)`,
    },
  };
}

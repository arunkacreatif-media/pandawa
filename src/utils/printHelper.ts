/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

// Pustaka berat html2canvas-pro dan jsPDF dimuat malas (lazy) hanya saat pengguna mencetak/unduh PDF

export interface PrintAndSaveOptions {
  elementId?: string;
  documentTitle?: string;
  orientation?: 'portrait' | 'landscape';
  onStart?: () => void;
  onComplete?: () => void;
  onError?: (err: any) => void;
}

/**
 * Fungsi tunggal terpadu untuk mencetak dan menyimpan dokumen PBJ Desa sebagai PDF A4 resmi.
 * - Menggunakan html2canvas-pro yang mendukung format warna modern CSS (oklch, oklab, lab, lch) dari Tailwind CSS v4.
 * - Mengonversi setiap lembar dokumen (.printable-page) menjadi halaman PDF A4 portrait/landscape.
 * - Menangani dokumen panjang secara otomatis bila isi melebihi 1 halaman A4.
 */
export const printOrSavePdf = async (options: PrintAndSaveOptions = {}): Promise<boolean> => {
  const {
    elementId = 'printable-area',
    documentTitle = 'Dokumen_PBJ_Desa',
    orientation = 'portrait',
    onStart,
    onComplete,
    onError,
  } = options;

  if (onStart) onStart();

  const rootElement =
    document.getElementById(elementId) ||
    document.getElementById('printable-document') ||
    document.getElementById('printable-area');

  if (!rootElement) {
    const notFoundErr = new Error(`Elemen dokumen "${elementId}" tidak ditemukan.`);
    console.error(notFoundErr);
    if (onError) onError(notFoundErr);
    if (onComplete) onComplete();
    return false;
  }

  // 1. Coba buka dialog cetak peramban asli (jika diizinkan oleh browser)
  try {
    window.focus();
    window.print();
  } catch (printErr) {
    console.warn('Panggilan window.print() dilewati karena pembatasan lingkungan browser:', printErr);
  }

  // 2. Muat malas pustaka PDF & render dokumen ke PDF A4 menggunakan html2canvas-pro & jsPDF
  try {
    const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
      import('html2canvas-pro'),
      import('jspdf'),
    ]);

    const cleanFilename = `${documentTitle.replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`;
    const isLandscape = orientation === 'landscape';
    const pdf = new jsPDF({
      orientation,
      unit: 'mm',
      format: 'a4',
      compress: true,
    });

    const pdfWidth = isLandscape ? 297 : 210;
    const pdfHeight = isLandscape ? 210 : 297;
    const jsPdfOrient = isLandscape ? 'l' : 'p';

    // Cari seluruh halaman dokumen (.printable-page)
    const pageNodes = rootElement.querySelectorAll<HTMLElement>('.printable-page');
    const targetPages: HTMLElement[] =
      pageNodes.length > 0 ? Array.from(pageNodes) : [rootElement as HTMLElement];

    let isFirstPdfPage = true;

    for (let i = 0; i < targetPages.length; i++) {
      const pageEl = targetPages[i];

      // Lewati halaman jika tersembunyi (display none)
      if (pageEl.offsetParent === null && pageEl.offsetWidth === 0 && pageEl.offsetHeight === 0) {
        continue;
      }

      // Render halaman ke canvas menggunakan html2canvas-pro (mendukung oklch)
      const canvas = await html2canvas(pageEl, {
        scale: 2,
        useCORS: true,
        logging: false,
        backgroundColor: '#ffffff',
        windowWidth: isLandscape ? 1280 : 1024,
      });

      // Hitung titik potong yang aman agar tidak membelah <tr> atau .tanpa-pecah
      const pageRect = pageEl.getBoundingClientRect();
      const domScale = pageRect.height > 0 ? canvas.height / pageRect.height : 1;
      const protectedNodes = Array.from(
        pageEl.querySelectorAll<HTMLElement>('tr, .tanpa-pecah, .signature-block, .page-break-inside-avoid')
      );
      const protectedRanges = protectedNodes
        .map((el) => {
          const r = el.getBoundingClientRect();
          const top = Math.max(0, Math.floor((r.top - pageRect.top) * domScale));
          const bottom = Math.min(canvas.height, Math.ceil((r.bottom - pageRect.top) * domScale));
          const isSignature =
            el.classList.contains('tanpa-pecah') || el.classList.contains('signature-block');
          return { top, bottom, isSignature };
        })
        .filter((rng) => rng.bottom > rng.top && rng.bottom - rng.top < canvas.height * 0.85);

      const imgHeightMm = (canvas.height * pdfWidth) / canvas.width;

      // Jika halaman pas dalam 1 lembar A4 (dengan toleransi 3mm)
      if (imgHeightMm <= pdfHeight + 3) {
        if (!isFirstPdfPage) {
          pdf.addPage('a4', jsPdfOrient);
        }
        isFirstPdfPage = false;

        const imgData = canvas.toDataURL('image/jpeg', 0.98);
        pdf.addImage(imgData, 'JPEG', 0, 0, pdfWidth, Math.min(imgHeightMm, pdfHeight));
      } else {
        // Jika dokumen panjang (misal tabel banyak baris), potong di batas aman tr / .tanpa-pecah
        const pageCanvasHeight = Math.floor((canvas.width * pdfHeight) / pdfWidth);
        const breakpoints: number[] = [0];
        let cursor = 0;

        while (cursor < canvas.height) {
          const rawNext = cursor + pageCanvasHeight;
          if (rawNext >= canvas.height) {
            breakpoints.push(canvas.height);
            break;
          }

          // Cari elemen terproteksi yang terpotong oleh rawNext
          let safeCut = rawNext;
          for (const rng of protectedRanges) {
            if (rng.top < rawNext && rng.bottom > rawNext && rng.top > cursor + 40) {
              safeCut = Math.min(safeCut, rng.top);
            }
          }

          // Cek apakah sisa halaman terakhir hanya berisi blok tanda tangan (.tanpa-pecah) saja:
          // Jika jarak safeCut ke canvas.height <= tinggi blok tanda tangan terakhir + sedikit ruang,
          // mundurkan safeCut sedikit ke atas agar blok tanda tangan ikut ditemani konten sebelumnya.
          const lastSig = [...protectedRanges].reverse().find((r) => r.isSignature);
          if (
            lastSig &&
            safeCut >= lastSig.top - 40 &&
            canvas.height - safeCut <= lastSig.bottom - lastSig.top + 80
          ) {
            const prevProtected = [...protectedRanges]
              .reverse()
              .find((r) => r.top < lastSig.top - 20 && r.top > cursor + 80);
            if (prevProtected) {
              safeCut = prevProtected.top;
            }
          }

          if (safeCut <= cursor + 20) {
            safeCut = rawNext;
          }
          breakpoints.push(safeCut);
          cursor = safeCut;
        }

        for (let b = 0; b < breakpoints.length - 1; b++) {
          const yStart = breakpoints[b];
          const yEnd = breakpoints[b + 1];
          const currentSliceHeight = yEnd - yStart;
          if (currentSliceHeight <= 0) continue;

          if (!isFirstPdfPage) {
            pdf.addPage('a4', jsPdfOrient);
          }
          isFirstPdfPage = false;

          const sliceCanvas = document.createElement('canvas');
          sliceCanvas.width = canvas.width;
          sliceCanvas.height = currentSliceHeight;
          const ctx = sliceCanvas.getContext('2d');

          if (ctx) {
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, sliceCanvas.width, sliceCanvas.height);
            ctx.drawImage(
              canvas,
              0,
              yStart,
              canvas.width,
              currentSliceHeight,
              0,
              0,
              sliceCanvas.width,
              currentSliceHeight
            );
            const sliceImgData = sliceCanvas.toDataURL('image/jpeg', 0.98);
            const sliceHeightMm = (currentSliceHeight * pdfWidth) / canvas.width;
            pdf.addImage(sliceImgData, 'JPEG', 0, 0, pdfWidth, sliceHeightMm);
          }
        }
      }
    }

    // Unduh berkas PDF resmi
    pdf.save(cleanFilename);

    if (onComplete) onComplete();
    return true;
  } catch (pdfErr: any) {
    console.error('Gagal membuat berkas PDF:', pdfErr);
    if (onError) onError(pdfErr);
    if (onComplete) onComplete();
    return false;
  }
};

/**
 * Backward compatibility helpers
 */
export const printDocument = (options: { elementId?: string; documentTitle?: string; onError?: () => void }) => {
  return printOrSavePdf({
    elementId: options.elementId,
    documentTitle: options.documentTitle,
    onError: options.onError,
  });
};

export const downloadPrintableHtml = (elementId: string, filename: string) => {
  return printOrSavePdf({
    elementId,
    documentTitle: filename,
  });
};

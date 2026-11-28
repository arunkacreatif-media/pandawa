/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export const APPS_SCRIPT_CODE = `/**
 * =========================================================================
 * GOOGLE APPS SCRIPT - SISTEM ADMINISTRASI PBJ DESA
 * =========================================================================
 * Petunjuk Pemasangan:
 * 1. Buka Google Spreadsheet baru / yang sudah ada di browser.
 * 2. Klik menu "Ekstensi" > "Apps Script".
 * 3. Hapus semua kode yang ada di editor, lalu salin dan tempel SELURUH kode ini.
 * 4. Klik "Simpan" (ikon disket).
 * 5. Klik tombol biru "Terapkan" (Deploy) di kanan atas > "Deployment baru".
 * 6. Pilih jenis: "Aplikasi Web" (Web app).
 * 7. Isi Deskripsi: "API PBJ Desa v2".
 * 8. Jalankan sebagai: "Saya" (Me / email Anda).
 * 9. Siapa yang memiliki akses: "Siapa saja" (Anyone).
 * 10. Klik "Terapkan", berikan izin akses ke Spreadsheet.
 * 11. Salin "URL Aplikasi Web" ke menu Pengaturan aplikasi PBJ Desa.
 * =========================================================================
 */

// Struktur kolom untuk semua tab (Fase 1 + backward compatibility)
var TAB_SCHEMAS = {
  // Tab Spesifikasi Baru
  'DESA': ['id', 'nama', 'kecamatan', 'kabupaten', 'alamat_kop', 'alamat_lengkap', 'kode_pos', 'email', 'website', 'logo_url', 'kode_klasifikasi'],
  'PEJABAT': ['id', 'nama', 'jabatan', 'peran', 'aktif'],
  'PENYEDIA': ['id', 'nama_usaha', 'nama_pimpinan', 'jabatan_pimpinan', 'alamat', 'npwp', 'telepon', 'no_izin_usaha'],
  'KEGIATAN_APBDES': ['id', 'tahun', 'kode', 'nama', 'pagu'],
  'REKENING_BELANJA': ['id', 'kegiatan_id', 'kode', 'nama'],
  'PENGATURAN': ['kunci', 'nilai'],
  'COUNTER_NOMOR': ['tahun', 'nilai_terakhir', 'jenis'],
  'LIBUR': ['id', 'tanggal', 'keterangan'],
  'TRANSAKSI': ['id', 'nomor_urut', 'tahun', 'metode', 'status', 'tanggal_pengadaan', 'kegiatan_id', 'rekening_id', 'penyedia_id', 'nama_pekerjaan', 'uraian_jenis_belanja', 'pka_id', 'kepala_desa_id', 'jangka_waktu_hari', 'denda_persen', 'nomor_sk_tpk', 'tanggal_sk_tpk', 'dibuat_oleh', 'dibuat_pada', 'jenis_belanja', 'uraian_belanja', 'batas_putus_hari', 'denda_mode', 'denda_nilai'],
  'PENGADAAN_ITEM': ['id', 'transaksi_id', 'urutan', 'uraian', 'volume', 'satuan', 'spesifikasi', 'harga_satuan', 'harga_negosiasi', 'minggu_kirim'],
  'TRANSAKSI_TPK': ['transaksi_id', 'pejabat_id', 'peran_tpk'],
  'TRANSAKSI_DOKUMEN': ['id', 'transaksi_id', 'jenis', 'nomor', 'tanggal', 'data_tambahan', 'pelanggaran_urutan'],

  // Tab Warisan & SPJ Umum Desa
  'PROFIL_DESA': ['nama_desa', 'kecamatan', 'kabupaten', 'kepala_desa', 'alamat', 'email', 'website', 'tahun', 'logo_url', 'kode_desa'],
  'BIDANG': ['kode', 'bidang', 'sub_bidang', 'kegiatan'],
  'KODE_BELANJA': ['kode', 'jenis_belanja', 'uraian_belanja'],
  'SATUAN': ['id', 'nama', 'deskripsi'],
  'PKA': ['id', 'nama', 'jabatan'],
  'KEGIATAN': ['id', 'kode_kegiatan', 'nama_kegiatan', 'pagu', 'pka', 'ketua_tpk', 'anggota_tpk_1', 'anggota_tpk_2', 'dibuat_oleh', 'dibuat_pada'],
  'KEGIATAN_BELANJA': ['id', 'kegiatan_id', 'kode_belanja', 'jenis_belanja', 'uraian_belanja', 'nilai'],
  'PENGADAAN': ['id', 'kegiatan_id', 'tanggal', 'penyedia_id', 'kode_belanja', 'jenis', 'nomor_surat', 'nomor_perbandingan', 'total'],
  'NOTULEN': ['id', 'nomor', 'kegiatan', 'tgl_undangan', 'tgl_kegiatan', 'tempat', 'catatan', 'waktu', 'pimpinan', 'notulis', 'jumlah_peserta', 'ringkasan_1', 'ringkasan_2', 'ringkasan_3', 'jenis_kegiatan', 'nomor_undangan', 'nomor_urut_surat_keluar', 'perihal_undangan', 'tujuan_undangan', 'penerima_undangan', 'acara', 'waktu_mulai', 'waktu_selesai', 'pimpinan_id', 'pimpinan_jabatan', 'notulis_id', 'notulis_jabatan', 'jumlah_hadir', 'susunan_acara', 'susunan_acara_items', 'pembahasan', 'uraian_pembahasan_items', 'keputusan_items', 'jumlah_baris_hadir', 'tampilkan_lp', 'foto_jumlah_slot', 'fotos', 'alasan_override_tanggal'],
  'DAFTAR_HADIR': ['id', 'kegiatan', 'tanggal', 'nama', 'unsur', 'alamat'],
  'PENERIMAAN': ['id', 'kegiatan', 'jenis', 'tanggal', 'tarif_pph21', 'kategori', 'sub_judul', 'tahun', 'tanggal_bayar', 'kepala_desa', 'sekretaris_desa', 'bendahara_desa'],
  'PENERIMAAN_PESERTA': ['id', 'penerimaan_id', 'nama', 'kedudukan', 'nominal', 'urutan'],
  'USERS': ['email', 'nama', 'peran']
};

var DEFAULT_TEMPLATES = {
  'template_permintaan_penawaran': '{urut}/PP-PK/{klasifikasi}/{YYYY}',
  'template_undangan_negosiasi': '{urut}/Udg-PK/{klasifikasi}/{YYYY}',
  'template_ba_negosiasi_pp': '{urut}/BA-NH/PKA/{YYYY}',
  'template_surat_perjanjian': '{urut}/SP-PKA/{klasifikasi}/{YYYY}',
  'template_ba_pemeriksaan': '{urut}/BA-PHP/{klasifikasi}/{YYYY}',
  'template_ba_pembayaran': '{urut}/BA-PKP/{klasifikasi}/{YYYY}',
  'template_bast': '{urut}/BAST-HP/{klasifikasi}/{YYYY}',
  'template_surat_pembelian_langsung': '900/PL-PKA/ID-{urut}/{MM}/{YYYY}',
  'template_ba_negosiasi_pl': '{urut}/BA-NH/PKA/{MM}/{YYYY}',
  'template_surat_keluar': '{urut}/Udg/{klasifikasi}/{YYYY}',
  'denda_persen_default': '0.1'
};

function doGet(e) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var params = e ? e.parameter : {};
  var action = params.action || 'read';
  var tabName = params.tab;

  try {
    if (action === 'ping') {
      return jsonResponse({ ok: true, status: 'success', message: 'Koneksi ke Google Sheets berhasil!', spreadsheetTitle: ss.getName() });
    }

    if (action === 'setupSheets') {
      var res = setupSheets();
      return jsonResponse({ ok: true, data: res });
    }

    if (action === 'getCounterPreview') {
      var tahun = parseInt(params.tahun || new Date().getFullYear(), 10);
      var preview = getCounterPreview(tahun);
      return jsonResponse({ ok: true, data: preview });
    }

    if (action === 'readAll') {
      var allData = {};
      for (var tab in TAB_SCHEMAS) {
        var sheet = ss.getSheetByName(tab);
        allData[tab] = sheet ? readSheetRows(sheet) : [];
      }
      return jsonResponse({ ok: true, status: 'success', data: allData });
    }

    if (!tabName) {
      return jsonResponse({ ok: false, error: 'Parameter tab wajib diisi' }, 400);
    }

    var targetSheet = ss.getSheetByName(tabName);
    if (!targetSheet) {
      return jsonResponse({ ok: false, error: 'Tab ' + tabName + ' belum ada di Spreadsheet.' }, 404);
    }

    var rows = readSheetRows(targetSheet);
    return jsonResponse({ ok: true, status: 'success', data: rows });
  } catch (err) {
    return jsonResponse({ ok: false, error: err.toString() }, 500);
  }
}

function doPost(e) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  try {
    var body = {};
    if (e && e.postData && e.postData.contents) {
      body = JSON.parse(e.postData.contents);
    }
    var action = body.action || '';

    if (action === 'setupSheets' || action === 'initSchema') {
      var res = setupSheets();
      return jsonResponse({ ok: true, data: res });
    }

    if (action === 'getCounterPreview') {
      var tahun = parseInt(body.tahun || new Date().getFullYear(), 10);
      var jenisCounter = body.jenis || 'PBJ';
      var preview = getCounterPreview(tahun, jenisCounter);
      return jsonResponse({ ok: true, data: preview });
    }

    if (action === 'nextCounterAtomic') {
      var tahunReq = parseInt(body.tahun || new Date().getFullYear(), 10);
      var jenisReq = body.jenis || 'SURAT_KELUAR';
      var counterRes = nextCounterAtomic(tahunReq, jenisReq);
      return jsonResponse({ ok: true, status: 'success', data: counterRes });
    }

    if (action === 'saveTransaksi') {
      var saveRes = saveTransaksiAtomic(body.payload || body);
      return jsonResponse({ ok: true, data: saveRes });
    }

    if (action === 'batalkanTransaksi') {
      var voidRes = batalkanTransaksi(body.transaksi_id || body.id);
      return jsonResponse({ ok: true, data: voidRes });
    }

    // Generic tab actions
    var tabName = body.tab;
    if (!tabName || !TAB_SCHEMAS[tabName]) {
      return jsonResponse({ ok: false, error: 'Tab tidak valid: ' + tabName }, 400);
    }

    var sheet = getOrCreateSheet(ss, tabName);
    ensureTabSchemaColumns(sheet, tabName);
    var headers = getSheetHeaders(sheet);

    if (action === 'append') {
      var rowData = body.data;
      var newRow = headers.map(function(col) {
        var val = rowData[col];
        return val !== undefined && val !== null ? val : '';
      });
      var nextRow = sheet.getLastRow() + 1;
      var range = sheet.getRange(nextRow, 1, 1, newRow.length);
      range.setNumberFormat('@');
      range.setValues([newRow]);
      return jsonResponse({ ok: true, status: 'success', message: 'Data berhasil ditambahkan', row: rowData });
    }

    if (action === 'importData' || action === 'replaceTab') {
      var rowsData = body.rows || [];
      var mode = body.mode || 'append';
      if (mode === 'replace') {
        var curLastRow = sheet.getLastRow();
        if (curLastRow > 1) {
          sheet.deleteRows(2, curLastRow - 1);
        }
      }
      if (rowsData.length > 0) {
        var rowsToAdd = rowsData.map(function(item) {
          return headers.map(function(col) {
            var val = item[col];
            return val !== undefined && val !== null ? val : '';
          });
        });
        var startRow = sheet.getLastRow() + 1;
        var r = sheet.getRange(startRow, 1, rowsToAdd.length, headers.length);
        r.setNumberFormat('@');
        r.setValues(rowsToAdd);
      }
      return jsonResponse({ ok: true, status: 'success', message: rowsData.length + ' baris data berhasil disimpan di tab ' + tabName });
    }

    if (action === 'update') {
      var updateData = body.data || {};
      var keyColName = tabName === 'PENGATURAN' ? 'kunci' : (tabName === 'USERS' ? 'email' : (tabName === 'COUNTER_NOMOR' ? 'tahun' : 'id'));
      var keyValue = updateData[keyColName];
      if (keyValue === undefined || keyValue === null || keyValue === '') {
        return jsonResponse({ ok: false, error: 'Kunci identifikasi (' + keyColName + ') wajib diisi' }, 400);
      }

      var lastRow = sheet.getLastRow();
      if (lastRow <= 1) {
        return jsonResponse({ ok: false, error: 'Tab kosong' }, 404);
      }

      var keyIndex = headers.indexOf(keyColName);
      if (keyIndex === -1) keyIndex = 0;
      var jenisIndex = headers.indexOf('jenis');
      var targetJenis = updateData.jenis ? String(updateData.jenis).trim() : 'PBJ';
      var allValues = sheet.getRange(2, 1, lastRow - 1, headers.length).getValues();
      var foundRowIndex = -1;

      for (var i = 0; i < allValues.length; i++) {
        if (String(allValues[i][keyIndex]) === String(keyValue)) {
          if (tabName === 'COUNTER_NOMOR' && jenisIndex >= 0) {
            var rowJenis = String(allValues[i][jenisIndex] || 'PBJ').trim() || 'PBJ';
            if (rowJenis !== targetJenis) continue;
          }
          foundRowIndex = i + 2;
          break;
        }
      }

      if (foundRowIndex === -1) {
        return jsonResponse({ ok: false, error: 'Baris dengan ' + keyColName + ' ' + keyValue + ' tidak ditemukan' }, 404);
      }

      var updatedRowValues = headers.map(function(col) {
        var newVal = updateData[col];
        return newVal !== undefined && newVal !== null ? newVal : '';
      });

      sheet.getRange(foundRowIndex, 1, 1, updatedRowValues.length).setValues([updatedRowValues]);
      return jsonResponse({ ok: true, status: 'success', message: 'Data berhasil diubah' });
    }

    if (action === 'delete') {
      var keyColName = tabName === 'PENGATURAN' ? 'kunci' : (tabName === 'USERS' ? 'email' : 'id');
      var idToDelete = body.id || (body.data ? body.data[keyColName] : '');
      var lastRow = sheet.getLastRow();
      if (lastRow <= 1) return jsonResponse({ ok: false, error: 'Tab kosong' }, 404);

      var keyIndex = headers.indexOf(keyColName);
      if (keyIndex === -1) keyIndex = 0;
      var allValues = sheet.getRange(2, 1, lastRow - 1, headers.length).getValues();
      var foundRowIndex = -1;

      for (var i = 0; i < allValues.length; i++) {
        if (String(allValues[i][keyIndex]) === String(idToDelete)) {
          foundRowIndex = i + 2;
          break;
        }
      }

      if (foundRowIndex === -1) {
        return jsonResponse({ ok: false, error: 'Data tidak ditemukan' }, 404);
      }

      sheet.deleteRow(foundRowIndex);
      return jsonResponse({ ok: true, status: 'success', message: 'Data berhasil dihapus' });
    }

    return jsonResponse({ ok: false, error: 'Action tidak dikenal: ' + action }, 400);
  } catch (err) {
    return jsonResponse({ ok: false, error: err.toString() }, 500);
  }
}

/**
 * Membuat tab dan kolom header bila belum ada.
 * Jika tab lama sudah ada, pertahankan namanya dan tambahkan kolom baru di sebelah kanan tanpa merusak data lama.
 */
function setupSheets() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var createdTabs = [];
  var updatedTabs = [];

  for (var tab in TAB_SCHEMAS) {
    var expectedCols = TAB_SCHEMAS[tab];
    var sheet = ss.getSheetByName(tab);
    if (!sheet) {
      sheet = ss.insertSheet(tab);
      sheet.appendRow(expectedCols);
      sheet.getRange(1, 1, 1, expectedCols.length).setFontWeight('bold').setBackground('#1B4D3E').setFontColor('#FFFFFF');
      sheet.setFrozenRows(1);
      createdTabs.push(tab);
    } else {
      // Periksa kolom header yang ada
      var lastCol = sheet.getLastColumn();
      var existingCols = [];
      if (lastCol > 0) {
        existingCols = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function(c) { return String(c).trim(); });
      }
      var missingCols = [];
      for (var j = 0; j < expectedCols.length; j++) {
        if (existingCols.indexOf(expectedCols[j]) === -1) {
          missingCols.push(expectedCols[j]);
        }
      }
      if (missingCols.length > 0) {
        var startCol = lastCol + 1;
        var addRange = sheet.getRange(1, startCol, 1, missingCols.length);
        addRange.setValues([missingCols]);
        addRange.setFontWeight('bold').setBackground('#1B4D3E').setFontColor('#FFFFFF');
        updatedTabs.push({ tab: tab, added: missingCols });
      }
    }
  }

  // Seed default template di PENGATURAN jika belum ada
  var settingSheet = ss.getSheetByName('PENGATURAN');
  if (settingSheet) {
    var existingSettings = {};
    var lastRow = settingSheet.getLastRow();
    if (lastRow > 1) {
      var sRows = settingSheet.getRange(2, 1, lastRow - 1, 2).getValues();
      for (var k = 0; k < sRows.length; k++) {
        existingSettings[String(sRows[k][0]).trim()] = String(sRows[k][1]);
      }
    }
    var toAppend = [];
    for (var key in DEFAULT_TEMPLATES) {
      if (existingSettings[key] === undefined) {
        toAppend.push([key, DEFAULT_TEMPLATES[key]]);
      }
    }
    if (toAppend.length > 0) {
      var curRow = settingSheet.getLastRow() + 1;
      settingSheet.getRange(curRow, 1, toAppend.length, 2).setValues(toAppend);
    }
  }

  return {
    createdTabs: createdTabs,
    updatedTabs: updatedTabs,
    message: 'Struktur tab dan header berhasil diverifikasi / diperbarui.'
  };
}

/**
 * Pratinjau nomor urut berikutnya tanpa mengunci counter.
 * Mendukung jenis = 'PBJ' (default, termasuk baris lama tanpa kolom jenis) atau 'SURAT_KELUAR'.
 */
function getCounterPreview(tahun, jenis) {
  var targetJenis = jenis || 'PBJ';
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = getOrCreateSheet(ss, 'COUNTER_NOMOR');
  var lastRow = sheet.getLastRow();
  var lastCol = Math.max(2, sheet.getLastColumn());
  var nilaiTerakhir = 0;

  if (lastRow > 1) {
    var headers = getSheetHeaders(sheet);
    var jenisIdx = headers.indexOf('jenis');
    var values = sheet.getRange(2, 1, lastRow - 1, lastCol).getValues();
    for (var i = 0; i < values.length; i++) {
      var rowTahun = parseInt(values[i][0], 10);
      var rowJenis = jenisIdx >= 0 ? String(values[i][jenisIdx] || 'PBJ').trim() : 'PBJ';
      if (!rowJenis) rowJenis = 'PBJ';
      if (rowTahun === tahun && rowJenis === targetJenis) {
        nilaiTerakhir = parseInt(values[i][1], 10) || 0;
        break;
      }
    }
  }

  return {
    tahun: tahun,
    jenis: targetJenis,
    nilai_terakhir: nilaiTerakhir,
    nomor_berikutnya: nilaiTerakhir + 1
  };
}

/**
 * Mengambil dan mengunci counter berikutnya secara atomik menggunakan LockService (terpisah untuk PBJ & SURAT_KELUAR).
 */
function nextCounterAtomic(tahun, jenis) {
  var targetJenis = jenis || 'SURAT_KELUAR';
  var lock = LockService.getScriptLock();
  var hasLock = lock.tryLock(30000);
  if (!hasLock) {
    throw new Error('Server sibuk: gagal memperoleh kunci penomoran.');
  }
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  try {
    var sheet = getOrCreateSheet(ss, 'COUNTER_NOMOR');
    var headers = getSheetHeaders(sheet);
    var jenisIdx = headers.indexOf('jenis');
    if (jenisIdx === -1) {
      sheet.getRange(1, headers.length + 1).setValue('jenis');
      headers = getSheetHeaders(sheet);
      jenisIdx = headers.indexOf('jenis');
    }
    var lastRow = sheet.getLastRow();
    var foundIndex = -1;
    var currentNumber = 0;
    if (lastRow > 1) {
      var cRows = sheet.getRange(2, 1, lastRow - 1, headers.length).getValues();
      for (var i = 0; i < cRows.length; i++) {
        var rTahun = parseInt(cRows[i][0], 10);
        var rJenis = String(cRows[i][jenisIdx] || 'PBJ').trim() || 'PBJ';
        if (rTahun === tahun && rJenis === targetJenis) {
          foundIndex = i + 2;
          currentNumber = parseInt(cRows[i][1], 10) || 0;
          break;
        }
      }
    }
    var nextNum = currentNumber + 1;
    if (foundIndex > 0) {
      sheet.getRange(foundIndex, 2).setValue(nextNum);
      sheet.getRange(foundIndex, jenisIdx + 1).setValue(targetJenis);
    } else {
      var rowArr = headers.map(function(col) {
        if (col === 'tahun') return tahun;
        if (col === 'nilai_terakhir') return nextNum;
        if (col === 'jenis') return targetJenis;
        return '';
      });
      sheet.appendRow(rowArr);
    }
    return { tahun: tahun, jenis: targetJenis, nilai_terakhir: nextNum };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Menyimpan transaksi secara atomik dengan LockService.
 * Mengambil nomor_urut berikutnya, mengunci counter, menulis ke TRANSAKSI, PENGADAAN_ITEM, TRANSAKSI_TPK, TRANSAKSI_DOKUMEN.
 */
function saveTransaksiAtomic(payload) {
  var lock = LockService.getScriptLock();
  var hasLock = lock.tryLock(30000);
  if (!hasLock) {
    throw new Error('Server sibuk: gagal memperoleh kunci transaksi. Silakan coba kembali dalam beberapa detik.');
  }

  var ss = SpreadsheetApp.getActiveSpreadsheet();
  try {
    var tahun = parseInt(payload.tahun || new Date().getFullYear(), 10);
    var counterSheet = getOrCreateSheet(ss, 'COUNTER_NOMOR');
    var cHeaders = getSheetHeaders(counterSheet);
    var cJenisIdx = cHeaders.indexOf('jenis');
    var lastRow = counterSheet.getLastRow();
    var foundIndex = -1;
    var currentNumber = 0;

    if (lastRow > 1) {
      var cRows = counterSheet.getRange(2, 1, lastRow - 1, Math.max(2, cHeaders.length)).getValues();
      for (var i = 0; i < cRows.length; i++) {
        var cJenis = cJenisIdx >= 0 ? (String(cRows[i][cJenisIdx] || 'PBJ').trim() || 'PBJ') : 'PBJ';
        if (parseInt(cRows[i][0], 10) === tahun && cJenis === 'PBJ') {
          foundIndex = i + 2;
          currentNumber = parseInt(cRows[i][1], 10) || 0;
          break;
        }
      }
    }

    var nextNomorUrut = currentNumber + 1;

    // Update COUNTER_NOMOR secara langsung di baris yang sesuai (jenis = PBJ)
    if (foundIndex > 0) {
      counterSheet.getRange(foundIndex, 2).setValue(nextNomorUrut);
      if (cJenisIdx >= 0) counterSheet.getRange(foundIndex, cJenisIdx + 1).setValue('PBJ');
    } else {
      if (cJenisIdx >= 0) {
        var newCounterRow = cHeaders.map(function(col) {
          if (col === 'tahun') return tahun;
          if (col === 'nilai_terakhir') return nextNomorUrut;
          if (col === 'jenis') return 'PBJ';
          return '';
        });
        counterSheet.appendRow(newCounterRow);
      } else {
        counterSheet.appendRow([tahun, nextNomorUrut]);
      }
    }

    // Generate Transaction ID
    var transaksiId = payload.id || ('TRX-' + tahun + '-' + pad3(nextNomorUrut));

    // Siapkan baris TRANSAKSI
    var txSheet = getOrCreateSheet(ss, 'TRANSAKSI');
    var txHeaders = getSheetHeaders(txSheet);
    var txRecord = {
      id: transaksiId,
      nomor_urut: nextNomorUrut,
      tahun: tahun,
      metode: payload.metode || 'PERMINTAAN_PENAWARAN',
      status: 'AKTIF',
      tanggal_pengadaan: payload.tanggal_pengadaan || '',
      kegiatan_id: payload.kegiatan_id || '',
      rekening_id: payload.rekening_id || '',
      penyedia_id: payload.penyedia_id || '',
      nama_pekerjaan: payload.nama_pekerjaan || '',
      uraian_jenis_belanja: payload.uraian_jenis_belanja || '',
      pka_id: payload.pka_id || '',
      kepala_desa_id: payload.kepala_desa_id || '',
      jangka_waktu_hari: parseInt(payload.jangka_waktu_hari || 0, 10),
      denda_persen: parseFloat(payload.denda_persen || 0.1),
      nomor_sk_tpk: payload.nomor_sk_tpk || '',
      tanggal_sk_tpk: payload.tanggal_sk_tpk || '',
      dibuat_oleh: payload.dibuat_oleh || 'Operator',
      dibuat_pada: Utilities.formatDate(new Date(), 'GMT+7', "yyyy-MM-dd'T'HH:mm:ss'Z'"),
      jenis_belanja: payload.jenis_belanja || 'Belanja Modal',
      uraian_belanja: payload.uraian_belanja || payload.uraian_jenis_belanja || 'Belanja Modal Bahan Baku',
      batas_putus_hari: parseInt(payload.batas_putus_hari || 15, 10),
      denda_mode: payload.denda_mode || 'PERMIL',
      denda_nilai: parseFloat(payload.denda_nilai || 1)
    };

    var txRow = txHeaders.map(function(col) {
      var v = txRecord[col];
      return v !== undefined && v !== null ? v : '';
    });
    txSheet.appendRow(txRow);

    // Siapkan baris PENGADAAN_ITEM (PENTING: Jangan simpan jumlah_harga atau total!)
    var items = payload.items || [];
    if (items.length > 0) {
      var itemSheet = getOrCreateSheet(ss, 'PENGADAAN_ITEM');
      var itemHeaders = getSheetHeaders(itemSheet);
      var itemRows = [];

      for (var j = 0; j < items.length; j++) {
        var it = items[j];
        var itemRecord = {
          id: it.id || (transaksiId + '-ITM-' + (j + 1)),
          transaksi_id: transaksiId,
          urutan: j + 1,
          uraian: it.uraian || it.uraian_barang || '',
          volume: parseFloat(it.volume) || 0,
          satuan: it.satuan || '',
          spesifikasi: it.spesifikasi || '',
          harga_satuan: parseFloat(it.harga_satuan !== undefined ? it.harga_satuan : it.harga) || 0,
          harga_negosiasi: parseFloat(it.harga_negosiasi) || 0,
          minggu_kirim: it.minggu_kirim || ''
        };
        var rowArr = itemHeaders.map(function(col) {
          var v = itemRecord[col];
          return v !== undefined && v !== null ? v : '';
        });
        itemRows.push(rowArr);
      }

      var startRow = itemSheet.getLastRow() + 1;
      var ir = itemSheet.getRange(startRow, 1, itemRows.length, itemHeaders.length);
      ir.setNumberFormat('@');
      ir.setValues(itemRows);
    }

    // Siapkan baris TRANSAKSI_TPK
    var tpkList = payload.tpk || [];
    if (tpkList.length > 0) {
      var tpkSheet = getOrCreateSheet(ss, 'TRANSAKSI_TPK');
      var tpkHeaders = getSheetHeaders(tpkSheet);
      var tpkRows = [];

      for (var k = 0; k < tpkList.length; k++) {
        var member = tpkList[k];
        var tpkRecord = {
          transaksi_id: transaksiId,
          pejabat_id: member.pejabat_id || '',
          peran_tpk: member.peran_tpk || 'ANGGOTA'
        };
        var tRow = tpkHeaders.map(function(col) {
          var v = tpkRecord[col];
          return v !== undefined && v !== null ? v : '';
        });
        tpkRows.push(tRow);
      }

      var tStart = tpkSheet.getLastRow() + 1;
      var tr = tpkSheet.getRange(tStart, 1, tpkRows.length, tpkHeaders.length);
      tr.setNumberFormat('@');
      tr.setValues(tpkRows);
    }

    // Inisialisasi baris TRANSAKSI_DOKUMEN untuk transaksi ini
    var docList = payload.dokumen || [];
    if (docList.length > 0) {
      var docSheet = getOrCreateSheet(ss, 'TRANSAKSI_DOKUMEN');
      var docHeaders = getSheetHeaders(docSheet);
      var docRows = [];

      for (var d = 0; d < docList.length; d++) {
        var doc = docList[d];
        var docRecord = {
          id: doc.id || (transaksiId + '-DOC-' + (d + 1)),
          transaksi_id: transaksiId,
          jenis: doc.jenis || '',
          nomor: doc.nomor || '',
          tanggal: doc.tanggal || '',
          data_tambahan: doc.data_tambahan || '{}',
          pelanggaran_urutan: doc.pelanggaran_urutan ? 'TRUE' : 'FALSE'
        };
        var dRow = docHeaders.map(function(col) {
          var v = docRecord[col];
          return v !== undefined && v !== null ? v : '';
        });
        docRows.push(dRow);
      }

      var dStart = docSheet.getLastRow() + 1;
      var dr = docSheet.getRange(dStart, 1, docRows.length, docHeaders.length);
      dr.setNumberFormat('@');
      dr.setValues(docRows);
    }

    return {
      transaksi_id: transaksiId,
      nomor_urut: nextNomorUrut,
      tahun: tahun,
      metode: txRecord.metode,
      message: 'Transaksi berhasil disimpan secara atomik dengan Nomor Urut ' + pad3(nextNomorUrut)
    };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Membatalkan transaksi (soft delete status BATAL, nomor tidak digunakan ulang).
 */
function batalkanTransaksi(transaksiId) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName('TRANSAKSI');
  if (!sheet) throw new Error('Tab TRANSAKSI tidak ditemukan');

  var lastRow = sheet.getLastRow();
  if (lastRow <= 1) throw new Error('Tab TRANSAKSI kosong');

  var headers = getSheetHeaders(sheet);
  var idIndex = headers.indexOf('id');
  var statusIndex = headers.indexOf('status');
  if (idIndex === -1 || statusIndex === -1) throw new Error('Kolom id atau status tidak ditemukan di TRANSAKSI');

  var values = sheet.getRange(2, 1, lastRow - 1, headers.length).getValues();
  for (var i = 0; i < values.length; i++) {
    if (String(values[i][idIndex]) === String(transaksiId)) {
      sheet.getRange(i + 2, statusIndex + 1).setValue('BATAL');
      return { success: true, transaksi_id: transaksiId, status: 'BATAL', message: 'Transaksi ' + transaksiId + ' berhasil dibatalkan (void).' };
    }
  }

  throw new Error('Transaksi dengan ID ' + transaksiId + ' tidak ditemukan');
}

function getOrCreateSheet(ss, tabName) {
  var sheet = ss.getSheetByName(tabName);
  if (!sheet) {
    sheet = ss.insertSheet(tabName);
    var cols = TAB_SCHEMAS[tabName] || ['id'];
    sheet.appendRow(cols);
    sheet.getRange(1, 1, 1, cols.length).setFontWeight('bold').setBackground('#1B4D3E').setFontColor('#FFFFFF');
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function ensureTabSchemaColumns(sheet, tabName) {
  var expectedCols = TAB_SCHEMAS[tabName];
  if (!expectedCols || !expectedCols.length) return;
  var existingCols = getSheetHeaders(sheet);
  var missingCols = [];
  for (var i = 0; i < expectedCols.length; i++) {
    if (existingCols.indexOf(expectedCols[i]) === -1) {
      missingCols.push(expectedCols[i]);
    }
  }
  if (missingCols.length > 0) {
    var startCol = existingCols.length + 1;
    var addRange = sheet.getRange(1, startCol, 1, missingCols.length);
    addRange.setValues([missingCols]);
    addRange.setFontWeight('bold').setBackground('#1B4D3E').setFontColor('#FFFFFF');
  }
}

function getSheetHeaders(sheet) {
  var lastCol = sheet.getLastColumn();
  if (lastCol === 0) return [];
  return sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function(c) { return String(c).trim(); });
}

function readSheetRows(sheet) {
  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  if (lastRow <= 1 || lastCol === 0) return [];

  var headers = sheet.getRange(1, 1, 1, lastCol).getDisplayValues()[0];
  var values = sheet.getRange(2, 1, lastRow - 1, lastCol).getDisplayValues();

  var rows = [];
  for (var i = 0; i < values.length; i++) {
    var rowObj = {};
    for (var j = 0; j < headers.length; j++) {
      var key = String(headers[j]).trim();
      if (key) {
        rowObj[key] = values[i][j];
      }
    }
    rows.push(rowObj);
  }
  return rows;
}

function pad3(num) {
  var s = String(num);
  while (s.length < 3) s = '0' + s;
  return s;
}

function jsonResponse(data, code) {
  var output = ContentService.createTextOutput(JSON.stringify(data));
  output.setMimeType(ContentService.MimeType.JSON);
  return output;
}
`;


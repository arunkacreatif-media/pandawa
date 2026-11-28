/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Template Google Apps Script khusus untuk BASIS DATA INDUK SUPER ADMIN (Tabel: DIREKTORI_DESA).
 * Terpisah sepenuhnya dari skrip Basis Data Desa (15 Tabel).
 */
export const SUPER_ADMIN_REGISTRY_SCRIPT = `/**
 * PANDAWA — Skrip Basis Data Induk Super Admin (Direktori Multi-Desa & License Key)
 * ----------------------------------------------------------------------------------
 * Cara Pemasangan:
 * 1. Buat 1 file Basis Data Cloud khusus Super Admin (terpisah dari data desa).
 * 2. Buka menu Extensions > Apps Script, tempel seluruh skrip ini, lalu Simpan.
 * 3. (Opsional, disarankan) Di Project Settings > Script Properties, tambahkan properti:
 *    SUPER_ADMIN_REGISTRY_KEY = <kunci rahasia yang sama dengan Settings -> Secrets di PANDAWA>
 * 4. Klik Deploy > New deployment > Web App:
 *    - Execute as: Me
 *    - Who has access: Anyone
 * 5. Salin URL Web App (https://script.google.com/macros/s/.../exec), lalu simpan di
 *    Settings -> Secrets PANDAWA dengan nama: SUPER_ADMIN_WEBHOOK_URL
 */

var SHEET_NAME = 'DIREKTORI_DESA';
var HEADERS = [
  'id',
  'kode_desa',
  'nama_desa',
  'kecamatan',
  'kabupaten',
  'spreadsheet_id',
  'webhook_url',
  'logo_url',
  'admin_email',
  'admin_passcode_hash',
  'operator_passcode_hash',
  'license_key',
  'license_salt',
  'license_expires_at',
  'aktif',
  'is_default',
  'created_at',
  'updated_at'
];

function jsonOutput(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function verifyRegistryKey(providedKey) {
  var expected = PropertiesService.getScriptProperties().getProperty('SUPER_ADMIN_REGISTRY_KEY');
  if (!expected || String(expected).trim() === '') {
    return true;
  }
  return String(providedKey || '').trim() === String(expected).trim();
}

function getOrCreateSheet() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME);
  }
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(HEADERS);
    sheet.getRange(1, 1, 1, HEADERS.length)
      .setFontWeight('bold')
      .setBackground('#1B4D3E')
      .setFontColor('#FFFFFF');
    sheet.setFrozenRows(1);
  } else {
    var existingHeaders = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
    var changed = false;
    for (var i = 0; i < HEADERS.length; i++) {
      if (existingHeaders.indexOf(HEADERS[i]) === -1) {
        sheet.getRange(1, existingHeaders.length + 1).setValue(HEADERS[i]);
        existingHeaders.push(HEADERS[i]);
        changed = true;
      }
    }
    if (changed) {
      sheet.getRange(1, 1, 1, existingHeaders.length)
        .setFontWeight('bold')
        .setBackground('#1B4D3E')
        .setFontColor('#FFFFFF');
    }
  }
  return sheet;
}

function readAllTenants() {
  var sheet = getOrCreateSheet();
  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  if (lastRow < 2 || lastCol < 1) return [];

  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  var values = sheet.getRange(2, 1, lastRow - 1, lastCol).getValues();
  var list = [];

  for (var r = 0; r < values.length; r++) {
    var rowObj = {};
    for (var c = 0; c < headers.length; c++) {
      var key = String(headers[c] || '').trim();
      if (!key) continue;
      rowObj[key] = values[r][c];
    }
    if (rowObj.id && String(rowObj.id).trim() !== '') {
      list.push(rowObj);
    }
  }
  return list;
}

function toRowValues(headers, item) {
  var row = [];
  for (var c = 0; c < headers.length; c++) {
    var key = String(headers[c] || '').trim();
    var val = item[key];
    if (val === undefined || val === null) {
      row.push('');
    } else if (typeof val === 'boolean') {
      row.push(val ? 'TRUE' : 'FALSE');
    } else {
      row.push(String(val));
    }
  }
  return row;
}

function upsertTenantRow(item) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var sheet = getOrCreateSheet();
    var lastCol = sheet.getLastColumn();
    var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
    var idColIdx = headers.indexOf('id');
    if (idColIdx === -1) throw new Error('Kolom id tidak ditemukan.');

    var targetId = String(item.id || '').trim().toLowerCase();
    var rowValues = toRowValues(headers, item);
    var lastRow = sheet.getLastRow();

    if (lastRow >= 2) {
      var ids = sheet.getRange(2, idColIdx + 1, lastRow - 1, 1).getValues();
      for (var i = 0; i < ids.length; i++) {
        if (String(ids[i][0] || '').trim().toLowerCase() === targetId) {
          sheet.getRange(i + 2, 1, 1, headers.length).setValues([rowValues]);
          return { action: 'updated', id: targetId };
        }
      }
    }

    sheet.appendRow(rowValues);
    return { action: 'inserted', id: targetId };
  } finally {
    lock.releaseLock();
  }
}

function deleteTenantRow(targetId) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var sheet = getOrCreateSheet();
    var lastRow = sheet.getLastRow();
    var lastCol = sheet.getLastColumn();
    if (lastRow < 2) return false;

    var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
    var idColIdx = headers.indexOf('id');
    if (idColIdx === -1) return false;

    var normalized = String(targetId || '').trim().toLowerCase();
    var ids = sheet.getRange(2, idColIdx + 1, lastRow - 1, 1).getValues();
    for (var i = ids.length - 1; i >= 0; i--) {
      if (String(ids[i][0] || '').trim().toLowerCase() === normalized) {
        sheet.deleteRow(i + 2);
        return true;
      }
    }
    return false;
  } finally {
    lock.releaseLock();
  }
}

function doGet(e) {
  try {
    var params = (e && e.parameter) ? e.parameter : {};
    if (!verifyRegistryKey(params.registryKey)) {
      return jsonOutput({ ok: false, status: 'error', message: 'Kunci akses Direktori Super Admin tidak valid.' });
    }

    var action = String(params.action || 'listTenants');
    var ss = SpreadsheetApp.getActiveSpreadsheet();

    if (action === 'ping') {
      return jsonOutput({
        ok: true,
        status: 'success',
        message: 'Basis Data Induk Super Admin PANDAWA terhubung.',
        spreadsheetTitle: ss.getName()
      });
    }

    if (action === 'listTenants') {
      return jsonOutput({
        ok: true,
        status: 'success',
        spreadsheetTitle: ss.getName(),
        data: readAllTenants()
      });
    }

    return jsonOutput({ ok: false, status: 'error', message: 'Action GET tidak dikenali: ' + action });
  } catch (err) {
    return jsonOutput({ ok: false, status: 'error', message: String(err && err.message ? err.message : err) });
  }
}

function doPost(e) {
  try {
    var rawBody = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    var payload = JSON.parse(rawBody);
    if (!verifyRegistryKey(payload.registryKey)) {
      return jsonOutput({ ok: false, status: 'error', message: 'Kunci akses Direktori Super Admin tidak valid.' });
    }

    var action = String(payload.action || '');
    var ss = SpreadsheetApp.getActiveSpreadsheet();

    if (action === 'initRegistry') {
      getOrCreateSheet();
      var seedItems = Array.isArray(payload.seedTenants) ? payload.seedTenants : [];
      var existing = readAllTenants();
      if (existing.length === 0 && seedItems.length > 0) {
        for (var i = 0; i < seedItems.length; i++) {
          upsertTenantRow(seedItems[i]);
        }
      }
      return jsonOutput({
        ok: true,
        status: 'success',
        message: 'Tabel DIREKTORI_DESA siap digunakan.',
        spreadsheetTitle: ss.getName(),
        data: readAllTenants()
      });
    }

    if (action === 'upsertTenant' && payload.tenant) {
      var res = upsertTenantRow(payload.tenant);
      return jsonOutput({
        ok: true,
        status: 'success',
        message: 'Data desa tersimpan di Basis Data Induk.',
        result: res
      });
    }

    if (action === 'deleteTenant' && payload.id) {
      var deleted = deleteTenantRow(payload.id);
      return jsonOutput({
        ok: true,
        status: 'success',
        deleted: deleted,
        message: deleted ? 'Data desa dihapus dari Basis Data Induk.' : 'ID desa tidak ditemukan.'
      });
    }

    if (action === 'syncAllTenants' && Array.isArray(payload.tenants)) {
      for (var j = 0; j < payload.tenants.length; j++) {
        upsertTenantRow(payload.tenants[j]);
      }
      return jsonOutput({
        ok: true,
        status: 'success',
        message: 'Seluruh direktori desa berhasil disinkronkan.',
        data: readAllTenants()
      });
    }

    return jsonOutput({ ok: false, status: 'error', message: 'Action POST tidak dikenali: ' + action });
  } catch (err) {
    return jsonOutput({ ok: false, status: 'error', message: String(err && err.message ? err.message : err) });
  }
}
`;

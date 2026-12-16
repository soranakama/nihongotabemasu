/**
 * ============================================================================
 * NIHONGO TABEMASU (日本語食べます) — material.gs (v2.2)
 * Manajemen Bank Materi (Khusus Admin):
 * - Search, Filter (Level, Day, Sesi) & Pagination Backend (Kotoba, Bunpou, QuizHarian)
 * - CRUD Satuan & Bulk Import CSV/Teks dengan ID Sekuensial (MAX+1 + LockService)
 * - Ekstrak Otomatis PDF / Foto Buku via Gemini API (API Key aman di ScriptProperties)
 * ============================================================================
 */

function normalizeLevel_(lvl) {
  var upper = String(lvl || '').toUpperCase().trim();
  return VALID_LEVELS.indexOf(upper) !== -1 ? upper : '';
}

function normalizeDayNumber_(val) {
  var n = parseInt(val, 10);
  return (!isNaN(n) && n >= 1 && n <= 365) ? n : 1;
}

function normalizeQuizSesi_(val) {
  var u = String(val || '').toUpperCase().trim();
  return VALID_QUIZ_SESI.indexOf(u) !== -1 ? u : '';
}

function normalizeQuizTipe_(val) {
  var u = String(val || '').toUpperCase().trim();
  return VALID_QUIZ_TIPE.indexOf(u) !== -1 ? u : '';
}

function normalizeAnswerLetter_(val) {
  var u = String(val || '').toUpperCase().trim();
  return (u === 'A' || u === 'B' || u === 'C' || u === 'D') ? u : '';
}

/**
 * API: Daftar materi Kotoba / Bunpou / QuizHarian (Search, Filter & Pagination Backend)
 */
function apiListMaterials(clientToken, params) {
  try {
    requireAdmin_(clientToken);
    var p = params || {};
    var type = (p.type === 'Bunpou' || p.type === 'QuizHarian') ? p.type : 'Kotoba';
    var search = String(p.search || '').toLowerCase().trim();
    var level = String(p.level || 'ALL').toUpperCase().trim();
    var dayFilter = p.dayNumber ? parseInt(p.dayNumber, 10) : 0;
    var sesiFilter = String(p.sesi || 'ALL').toUpperCase().trim();
    var page = Math.max(1, parseInt(p.page, 10) || 1);
    var limit = Math.min(50, Math.max(5, parseInt(p.limit, 10) || 10));

    var kotobaRows = getSheetRowsDisplay_(SHEET_NAMES.KOTOBA);
    var bunpouRows = getSheetRowsDisplay_(SHEET_NAMES.BUNPOU);
    var quizRows = getSheetRowsDisplay_(SHEET_NAMES.QUIZHARIAN);
    var sourceRows = (type === 'Kotoba') ? kotobaRows : ((type === 'Bunpou') ? bunpouRows : quizRows);

    var filtered = [];
    for (var i = 0; i < sourceRows.length; i++) {
      var r = sourceRows[i];
      if (type === 'Kotoba') {
        var kLvl = String(r[COL_KOTOBA.LEVEL] || '').toUpperCase();
        var kDay = parseDayNum_(r[COL_KOTOBA.DAY_NUM]);
        if (level !== 'ALL' && kLvl !== level) continue;
        if (dayFilter > 0 && kDay !== dayFilter) continue;

        var kHay = (String(r[COL_KOTOBA.ID] || '') + ' ' + String(r[COL_KOTOBA.KANJI] || '') + ' ' +
          String(r[COL_KOTOBA.HIRAGANA] || '') + ' ' + String(r[COL_KOTOBA.ARTI] || '') + ' ' +
          String(r[COL_KOTOBA.CONTOH] || '') + ' day ' + kDay).toLowerCase();
        if (search && kHay.indexOf(search) === -1) continue;

        filtered.push({
          id: r[COL_KOTOBA.ID],
          kanji: r[COL_KOTOBA.KANJI],
          hiragana: r[COL_KOTOBA.HIRAGANA],
          arti: r[COL_KOTOBA.ARTI],
          contoh: r[COL_KOTOBA.CONTOH],
          level: kLvl,
          dayNumber: kDay,
          createdAt: r[COL_KOTOBA.CREATED_AT]
        });
      } else if (type === 'Bunpou') {
        var bLvl = String(r[COL_BUNPOU.LEVEL] || '').toUpperCase();
        var bDay = parseDayNum_(r[COL_BUNPOU.DAY_NUM]);
        if (level !== 'ALL' && bLvl !== level) continue;
        if (dayFilter > 0 && bDay !== dayFilter) continue;

        var bHay = (String(r[COL_BUNPOU.ID] || '') + ' ' + String(r[COL_BUNPOU.POLA] || '') + ' ' +
          String(r[COL_BUNPOU.PENJELASAN] || '') + ' ' + String(r[COL_BUNPOU.CONTOH1] || '') + ' ' +
          String(r[COL_BUNPOU.CONTOH2] || '') + ' day ' + bDay).toLowerCase();
        if (search && bHay.indexOf(search) === -1) continue;

        filtered.push({
          id: r[COL_BUNPOU.ID],
          pola: r[COL_BUNPOU.POLA],
          penjelasan: r[COL_BUNPOU.PENJELASAN],
          contoh1: r[COL_BUNPOU.CONTOH1],
          contoh2: r[COL_BUNPOU.CONTOH2],
          level: bLvl,
          dayNumber: bDay,
          createdAt: r[COL_BUNPOU.CREATED_AT]
        });
      } else {
        var qLvl = String(r[COL_QUIZ.LEVEL] || 'N5').toUpperCase();
        var qDay = parseDayNum_(r[COL_QUIZ.DAY_NUM]);
        var qSesi = String(r[COL_QUIZ.SESI] || 'SIANG').toUpperCase();
        if (level !== 'ALL' && qLvl !== level) continue;
        if (dayFilter > 0 && qDay !== dayFilter) continue;
        if (sesiFilter !== 'ALL' && qSesi !== sesiFilter) continue;

        var qHay = (String(r[COL_QUIZ.ID] || '') + ' ' + qSesi + ' ' + String(r[COL_QUIZ.TIPE] || '') + ' ' +
          String(r[COL_QUIZ.PERTANYAAN] || '') + ' ' + String(r[COL_QUIZ.PEMBAHASAN] || '') + ' day ' + qDay).toLowerCase();
        if (search && qHay.indexOf(search) === -1) continue;

        filtered.push({
          id: r[COL_QUIZ.ID],
          dayNumber: qDay,
          sesi: qSesi,
          tipe: String(r[COL_QUIZ.TIPE] || 'PARTIKEL').toUpperCase(),
          pertanyaan: r[COL_QUIZ.PERTANYAAN],
          opsiA: r[COL_QUIZ.OPSI_A],
          opsiB: r[COL_QUIZ.OPSI_B],
          opsiC: r[COL_QUIZ.OPSI_C],
          opsiD: r[COL_QUIZ.OPSI_D],
          jawaban: String(r[COL_QUIZ.JAWABAN] || 'A').toUpperCase(),
          pembahasan: r[COL_QUIZ.PEMBAHASAN],
          level: qLvl,
          createdAt: r[COL_QUIZ.CREATED_AT]
        });
      }
    }

    filtered.reverse();

    var total = filtered.length;
    var totalPages = Math.max(1, Math.ceil(total / limit));
    if (page > totalPages) page = totalPages;
    var offset = (page - 1) * limit;
    var pageItems = filtered.slice(offset, offset + limit);

    return {
      ok: true,
      type: type,
      items: pageItems,
      total: total,
      page: page,
      limit: limit,
      totalPages: totalPages,
      counts: {
        kotoba: kotobaRows.length,
        bunpou: bunpouRows.length,
        quiz: quizRows.length
      }
    };
  } catch (err) {
    return { ok: false, error: err.message || 'Gagal memuat daftar materi.' };
  }
}

function apiGetNextMaterialId(clientToken, type) {
  try {
    requireAdmin_(clientToken);
    var sheetName = (type === 'Bunpou') ? SHEET_NAMES.BUNPOU : ((type === 'QuizHarian') ? SHEET_NAMES.QUIZHARIAN : SHEET_NAMES.KOTOBA);
    var prefix = (type === 'Bunpou') ? 'BNP' : ((type === 'QuizHarian') ? 'QZH' : 'KTB');
    var sheet = ensureSheetReady_(sheetName);
    var nextId = generateNextId_(sheet, 0, prefix, getYearMonthJST_());
    return { ok: true, nextId: nextId };
  } catch (err) {
    return { ok: false, error: err.message || 'Gagal menghasilkan rekomendasi ID.' };
  }
}

/**
 * API: Simpan (Tambah atau Ubah) 1 item Kotoba, Bunpou, atau QuizHarian
 */
function apiSaveMaterial(clientToken, payload) {
  try {
    requireAdmin_(clientToken);
    if (!payload || (payload.type !== 'Kotoba' && payload.type !== 'Bunpou' && payload.type !== 'QuizHarian')) {
      return { ok: false, error: 'Tipe materi tidak valid.' };
    }

    var isEdit = Boolean(payload.isEdit && payload.id);
    var lvl = normalizeLevel_(payload.level);
    var dayNumber = normalizeDayNumber_(payload.dayNumber);
    if (!lvl) return { ok: false, error: 'Level JLPT wajib dipilih antara N5 hingga N1.' };

    var rowToWrite;
    var sheetName;
    var prefix;
    var colCount;

    if (payload.type === 'Kotoba') {
      var kanji = String(payload.kanji || '').trim();
      var hiragana = String(payload.hiragana || '').trim();
      var arti = String(payload.arti || '').trim();
      var contoh = String(payload.contoh || '').trim();
      if (!kanji || !hiragana || !arti) return { ok: false, error: 'Kanji, Hiragana, dan Arti wajib diisi.' };
      sheetName = SHEET_NAMES.KOTOBA;
      prefix = 'KTB';
      colCount = 10;
      rowToWrite = function (id, ts) { return [id, kanji, hiragana, arti, contoh, lvl, 0, 'New', ts, dayNumber]; };
    } else if (payload.type === 'Bunpou') {
      var pola = String(payload.pola || '').trim();
      var penjelasan = String(payload.penjelasan || '').trim();
      var contoh1 = String(payload.contoh1 || '').trim();
      var contoh2 = String(payload.contoh2 || '').trim();
      if (!pola || !penjelasan || !contoh1) return { ok: false, error: 'Pola Kalimat, Penjelasan, dan Contoh 1 wajib diisi.' };
      sheetName = SHEET_NAMES.BUNPOU;
      prefix = 'BNP';
      colCount = 10;
      rowToWrite = function (id, ts) { return [id, pola, penjelasan, contoh1, contoh2, lvl, 0, 'New', ts, dayNumber]; };
    } else {
      var sesi = normalizeQuizSesi_(payload.sesi);
      var tipe = normalizeQuizTipe_(payload.tipe);
      var pertanyaan = String(payload.pertanyaan || '').trim();
      var opsiA = String(payload.opsiA || '').trim();
      var opsiB = String(payload.opsiB || '').trim();
      var opsiC = String(payload.opsiC || '').trim();
      var opsiD = String(payload.opsiD || '').trim();
      var jawaban = normalizeAnswerLetter_(payload.jawaban);
      var pembahasan = String(payload.pembahasan || '').trim();
      if (!sesi || !tipe || !pertanyaan || !opsiA || !opsiB || !opsiC || !opsiD || !jawaban || !pembahasan) {
        return { ok: false, error: 'Seluruh kolom Quiz Harian (Sesi, Tipe, Pertanyaan, Opsi A–D, Jawaban, Pembahasan) wajib diisi.' };
      }
      sheetName = SHEET_NAMES.QUIZHARIAN;
      prefix = 'QZH';
      colCount = 13;
      rowToWrite = function (id, ts) { return [id, dayNumber, sesi, tipe, pertanyaan, opsiA, opsiB, opsiC, opsiD, jawaban, pembahasan, lvl, ts]; };
    }

    var lock = LockService.getScriptLock();
    lock.waitLock(15000);
    var finalId;
    try {
      var sheet = ensureSheetReady_(sheetName);
      var now = getNowJST_();

      if (isEdit) {
        finalId = String(payload.id).trim();
        var lastRow = sheet.getLastRow();
        var rows = lastRow > 1 ? sheet.getRange(2, 1, lastRow - 1, colCount).getDisplayValues() : [];
        var foundIdx = -1;
        var createdCol = (payload.type === 'QuizHarian') ? COL_QUIZ.CREATED_AT : 8;
        var existingCreatedAt = now;
        for (var i = 0; i < rows.length; i++) {
          if (String(rows[i][0]).trim() === finalId) {
            foundIdx = i + 2;
            existingCreatedAt = rows[i][createdCol] || now;
            break;
          }
        }
        if (foundIdx === -1) return { ok: false, error: 'Kartu ' + finalId + ' tidak ditemukan.' };
        sheet.getRange(foundIdx, 1, 1, colCount).setValues([rowToWrite(finalId, existingCreatedAt)]);
      } else {
        finalId = generateNextId_(sheet, 0, prefix, getYearMonthJST_());
        sheet.appendRow(rowToWrite(finalId, now));
      }

      SpreadsheetApp.flush();
      invalidateMaterialCache_();
    } finally {
      lock.releaseLock();
    }

    return {
      ok: true,
      id: finalId,
      message: isEdit ? 'Data berhasil diperbarui.' : 'Data baru berhasil disimpan (' + finalId + ' • Day ' + dayNumber + ').'
    };
  } catch (err) {
    return { ok: false, error: err.message || 'Gagal menyimpan materi.' };
  }
}

function apiDeleteMaterial(clientToken, type, id) {
  try {
    requireAdmin_(clientToken);
    if (type !== 'Kotoba' && type !== 'Bunpou' && type !== 'QuizHarian') {
      return { ok: false, error: 'Tipe materi tidak valid.' };
    }
    var targetId = String(id || '').trim();
    if (!targetId) return { ok: false, error: 'ID materi tidak valid.' };

    var sheetName = (type === 'Bunpou') ? SHEET_NAMES.BUNPOU : ((type === 'QuizHarian') ? SHEET_NAMES.QUIZHARIAN : SHEET_NAMES.KOTOBA);
    var lock = LockService.getScriptLock();
    lock.waitLock(15000);
    try {
      var sheet = ensureSheetReady_(sheetName);
      var lastRow = sheet.getLastRow();
      if (lastRow <= 1) return { ok: false, error: 'Data tidak ditemukan.' };
      var ids = sheet.getRange(2, 1, lastRow - 1, 1).getDisplayValues();
      var foundRow = -1;
      for (var i = 0; i < ids.length; i++) {
        if (String(ids[i][0]).trim() === targetId) { foundRow = i + 2; break; }
      }
      if (foundRow === -1) return { ok: false, error: 'Data ' + targetId + ' tidak ditemukan.' };
      sheet.deleteRow(foundRow);
      SpreadsheetApp.flush();
      invalidateMaterialCache_();
    } finally {
      lock.releaseLock();
    }

    return { ok: true, message: 'Data ' + targetId + ' berhasil dihapus.' };
  } catch (err) {
    return { ok: false, error: err.message || 'Gagal menghapus materi.' };
  }
}

/**
 * API: Bulk Import CSV/Teks untuk Kotoba, Bunpou, dan QuizHarian
 */
function apiBulkImportMaterials(clientToken, type, rowsInput, skipDuplicates) {
  try {
    requireAdmin_(clientToken);
    if (type !== 'Kotoba' && type !== 'Bunpou' && type !== 'QuizHarian') {
      return { ok: false, error: 'Tipe target import tidak valid.' };
    }
    if (!Array.isArray(rowsInput) || rowsInput.length === 0) {
      return { ok: false, error: 'Tidak ada baris data yang dikirim.' };
    }
    if (rowsInput.length > 500) {
      return { ok: false, error: 'Maksimal 500 baris per sekali import.' };
    }

    var sheetName = (type === 'Bunpou') ? SHEET_NAMES.BUNPOU : ((type === 'QuizHarian') ? SHEET_NAMES.QUIZHARIAN : SHEET_NAMES.KOTOBA);
    var prefixCode = (type === 'Bunpou') ? 'BNP' : ((type === 'QuizHarian') ? 'QZH' : 'KTB');
    var colCount = (type === 'QuizHarian') ? 13 : 10;
    var dedupColIdx = (type === 'QuizHarian') ? COL_QUIZ.PERTANYAAN : 1;

    var lock = LockService.getScriptLock();
    lock.waitLock(20000);
    var summary = { imported: 0, skipped: 0, errors: [] };
    try {
      var sheet = ensureSheetReady_(sheetName);
      var lastRow = sheet.getLastRow();
      var existingRows = lastRow > 1 ? sheet.getRange(2, 1, lastRow - 1, colCount).getDisplayValues() : [];

      var existingKeys = {};
      var ym = getYearMonthJST_();
      var prefix = prefixCode + '-' + ym + '-';
      var maxSeq = 0;

      for (var i = 0; i < existingRows.length; i++) {
        var rId = String(existingRows[i][0] || '').trim();
        var keyText = String(existingRows[i][dedupColIdx] || '').trim().toLowerCase();
        if (keyText) existingKeys[keyText] = true;
        if (rId.indexOf(prefix) === 0) {
          var seq = parseInt(rId.substring(prefix.length), 10);
          if (!isNaN(seq) && seq > maxSeq) maxSeq = seq;
        }
      }

      var now = getNowJST_();
      var toInsert = [];

      for (var idx = 0; idx < rowsInput.length; idx++) {
        var item = rowsInput[idx];
        var lineNo = idx + 1;
        var lvl = normalizeLevel_(item.level);
        var dayNum = normalizeDayNumber_(item.dayNumber);
        if (!lvl) { summary.errors.push('Baris ' + lineNo + ': Level harus N5–N1.'); continue; }

        if (type === 'Kotoba') {
          var kanji = String(item.kanji || '').trim();
          var hiragana = String(item.hiragana || '').trim();
          var arti = String(item.arti || '').trim();
          var contoh = String(item.contoh || '').trim();
          if (!kanji || !hiragana || !arti) { summary.errors.push('Baris ' + lineNo + ': Kanji, Hiragana, Arti wajib diisi.'); continue; }
          var kKey = kanji.toLowerCase();
          if (skipDuplicates && existingKeys[kKey]) { summary.skipped++; continue; }
          maxSeq++;
          existingKeys[kKey] = true;
          toInsert.push([formatSequentialId_(prefix, maxSeq), kanji, hiragana, arti, contoh, lvl, 0, 'New', now, dayNum]);
        } else if (type === 'Bunpou') {
          var pola = String(item.pola || '').trim();
          var penjelasan = String(item.penjelasan || '').trim();
          var contoh1 = String(item.contoh1 || '').trim();
          var contoh2 = String(item.contoh2 || '').trim();
          if (!pola || !penjelasan || !contoh1) { summary.errors.push('Baris ' + lineNo + ': Pola, Penjelasan, Contoh1 wajib diisi.'); continue; }
          var bKey = pola.toLowerCase();
          if (skipDuplicates && existingKeys[bKey]) { summary.skipped++; continue; }
          maxSeq++;
          existingKeys[bKey] = true;
          toInsert.push([formatSequentialId_(prefix, maxSeq), pola, penjelasan, contoh1, contoh2, lvl, 0, 'New', now, dayNum]);
        } else {
          var sesi = normalizeQuizSesi_(item.sesi);
          var tipe = normalizeQuizTipe_(item.tipe);
          var pert = String(item.pertanyaan || '').trim();
          var oA = String(item.opsiA || '').trim();
          var oB = String(item.opsiB || '').trim();
          var oC = String(item.opsiC || '').trim();
          var oD = String(item.opsiD || '').trim();
          var jaw = normalizeAnswerLetter_(item.jawaban);
          var pemb = String(item.pembahasan || '').trim();
          if (!sesi || !tipe || !pert || !oA || !oB || !oC || !oD || !jaw || !pemb) {
            summary.errors.push('Baris ' + lineNo + ': Format kolom Quiz Harian belum lengkap.');
            continue;
          }
          var qKey = pert.toLowerCase();
          if (skipDuplicates && existingKeys[qKey]) { summary.skipped++; continue; }
          maxSeq++;
          existingKeys[qKey] = true;
          toInsert.push([formatSequentialId_(prefix, maxSeq), dayNum, sesi, tipe, pert, oA, oB, oC, oD, jaw, pemb, lvl, now]);
        }
      }

      if (toInsert.length > 0) {
        sheet.getRange(sheet.getLastRow() + 1, 1, toInsert.length, colCount).setValues(toInsert);
        SpreadsheetApp.flush();
        invalidateMaterialCache_();
        summary.imported = toInsert.length;
      }
    } finally {
      lock.releaseLock();
    }

    return {
      ok: true,
      imported: summary.imported,
      skipped: summary.skipped,
      errors: summary.errors,
      message: 'Berhasil mengimpor ' + summary.imported + ' baris baru' +
        (summary.skipped > 0 ? ' (' + summary.skipped + ' duplikat dilewati)' : '') + '.'
    };
  } catch (err) {
    return { ok: false, error: err.message || 'Gagal melakukan bulk import.' };
  }
}

/**
 * ============================================================================
 * CARA B: EKSTRAK OTOMATIS PDF / FOTO BUKU VIA GEMINI API
 * API Key disimpan HANYA di ScriptProperties ('GEMINI_API_KEY'), tidak pernah di kode!
 * ============================================================================
 */
function apiGetGeminiKeyStatus(clientToken) {
  try {
    requireAdmin_(clientToken);
    var key = PropertiesService.getScriptProperties().getProperty('GEMINI_API_KEY');
    return { ok: true, configured: Boolean(key && String(key).trim().length > 10) };
  } catch (err) {
    return { ok: false, error: err.message || 'Gagal memeriksa status Gemini API Key.' };
  }
}

function apiSaveGeminiApiKey(clientToken, apiKey) {
  try {
    requireAdmin_(clientToken);
    var cleanKey = String(apiKey || '').trim();
    var props = PropertiesService.getScriptProperties();
    if (!cleanKey) {
      props.deleteProperty('GEMINI_API_KEY');
      return { ok: true, configured: false, message: 'Gemini API Key dihapus dari Script Properties.' };
    }
    if (cleanKey.length < 15) {
      return { ok: false, error: 'Format API Key terlalu pendek.' };
    }
    props.setProperty('GEMINI_API_KEY', cleanKey);
    return { ok: true, configured: true, message: 'Gemini API Key tersimpan aman di Script Properties!' };
  } catch (err) {
    return { ok: false, error: err.message || 'Gagal menyimpan Gemini API Key.' };
  }
}

function apiExtractMaterialFromFile(clientToken, payload) {
  try {
    requireAdmin_(clientToken);
    var apiKey = PropertiesService.getScriptProperties().getProperty('GEMINI_API_KEY');
    if (!apiKey) {
      return { ok: false, error: 'Gemini API Key belum diatur. Klik "Atur Gemini API Key" terlebih dahulu (atau gunakan tombol Salin Prompt gratis).' };
    }
    if (!payload || !payload.base64Data || !payload.mimeType) {
      return { ok: false, error: 'File PDF atau gambar tidak valid.' };
    }

    var allowedMime = ['application/pdf', 'image/png', 'image/jpeg', 'image/webp'];
    if (allowedMime.indexOf(payload.mimeType) === -1) {
      return { ok: false, error: 'Format file harus PDF, PNG, JPG, atau WEBP.' };
    }
    if (String(payload.base64Data).length > 6000000) {
      return { ok: false, error: 'Ukuran file terlalu besar (maksimal ~4 MB / 1–5 halaman per unggah agar aman di Google Apps Script).' };
    }

    var targetType = (payload.targetType === 'Bunpou' || payload.targetType === 'QuizHarian') ? payload.targetType : 'Kotoba';
    var dayNum = normalizeDayNumber_(payload.dayNumber);
    var lvl = normalizeLevel_(payload.level) || 'N5';
    var quizSesi = normalizeQuizSesi_(payload.quizSesi) || 'SIANG';

    var prompt = '';
    if (targetType === 'Kotoba') {
      prompt = 'Ekstrak seluruh kosakata bahasa Jepang dari dokumen/gambar ini (maksimal 35 kata). ' +
        'Keluarkan HANYA baris teks dipisahkan tanda pipa | tanpa header, tanpa penomoran, dan tanpa blok kode markdown. ' +
        'Format wajib per baris: Kanji | Hiragana | Arti (Bahasa Indonesia) | Contoh Kalimat Jepang + (Arti Indonesia) | ' + lvl + ' | ' + dayNum + '. ' +
        'PENTING: Kolom Kanji harus Kanji murni TANPA furigana dalam kurung. Jika kata asli hanya Hiragana/Katakana, tulis sama di kolom pertama dan kedua.';
    } else if (targetType === 'Bunpou') {
      prompt = 'Ekstrak pola tata bahasa (Bunpou) dari dokumen/gambar ini. ' +
        'Keluarkan HANYA baris teks dipisahkan tanda pipa | tanpa header, tanpa penomoran, dan tanpa blok kode markdown. ' +
        'Format wajib per baris: PolaKalimat | Penjelasan singkat Bahasa Indonesia | Contoh1 Jepang (Arti) | Contoh2 Jepang (Arti) | ' + lvl + ' | ' + dayNum + '.';
    } else {
      var tipeRule = (quizSesi === 'SIANG')
        ? 'Buat 10-12 soal pilihan ganda tata bahasa untuk sesi SIANG menggunakan campuran tipe: PARTIKEL (partikel rumpang), UBAH_BENTUK (tanya/negatif/izin/larangan), dan BINTANG_JLPT (susun kalimat dengan ★).'
        : 'Buat 8-10 soal pilihan ganda kontekstual untuk sesi MALAM menggunakan campuran tipe: KONTEKS (lengkapi kalimat rumpang kosakata) dan BACA_KANJI (kalimat berkanji dengan kanji target diapit 【 】 tanpa furigana).';
      prompt = 'Berdasarkan materi bahasa Jepang pada dokumen/gambar ini, ' + tipeRule + ' ' +
        'Keluarkan HANYA baris teks dipisahkan tanda pipa | tanpa header, tanpa penomoran, dan tanpa blok kode markdown. ' +
        'Format wajib 11 kolom per baris: ' + dayNum + ' | ' + quizSesi + ' | TipeSoal | Pertanyaan | OpsiA | OpsiB | OpsiC | OpsiD | JawabanBenar(A/B/C/D) | Pembahasan Singkat Bahasa Indonesia | ' + lvl + '.';
    }

    var endpoint = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=' + encodeURIComponent(apiKey);
    var reqBody = {
      contents: [{
        parts: [
          { text: prompt },
          { inline_data: { mime_type: payload.mimeType, data: String(payload.base64Data) } }
        ]
      }],
      generationConfig: { temperature: 0.2 }
    };

    var resp = UrlFetchApp.fetch(endpoint, {
      method: 'post',
      contentType: 'application/json',
      payload: JSON.stringify(reqBody),
      muteHttpExceptions: true
    });

    var code = resp.getResponseCode();
    var bodyText = resp.getContentText();
    if (code < 200 || code >= 300) {
      return { ok: false, error: 'Gemini API mengembalikan kode ' + code + '. Periksa kembali API Key atau kuota Anda.' };
    }

    var parsed = JSON.parse(bodyText);
    var text = '';
    if (parsed && parsed.candidates && parsed.candidates[0] && parsed.candidates[0].content && parsed.candidates[0].content.parts) {
      var parts = parsed.candidates[0].content.parts;
      for (var i = 0; i < parts.length; i++) {
        if (parts[i].text) text += parts[i].text + '\n';
      }
    }

    // Bersihkan jika ada markdown code fence yang tidak sengaja muncul
    text = text.replace(/```[a-zA-Z]*\n?/g, '').replace(/```/g, '').trim();
    if (!text) {
      return { ok: false, error: 'AI tidak menemukan teks materi pada file tersebut.' };
    }

    return {
      ok: true,
      extractedText: text,
      message: 'Ekstraksi selesai! Periksa tabel Pratinjau lalu klik Import.'
    };
  } catch (err) {
    return { ok: false, error: err.message || 'Gagal mengekstrak file via Gemini API.' };
  }
}

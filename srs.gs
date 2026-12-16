/**
 * ============================================================================
 * NIHONGO TABEMASU (日本語食べます) — srs.gs (v2.0)
 * Kurikulum Berurutan Anti-Lompat Hari (Day 1..N), Makan Pagi Asagohan 2-Fase
 * (Bisa Dicicil + 3 Arah Wajib + 2 Arah Omori), Hirugohan Kotoba, Bangohan
 * Bunpou, Penilaian Otomatis (Again/Hard/Good/Easy), Cap 19 Hari, &
 * Interleaved Review 25% Lintas-Level (N5/N4 -> N3+)
 * ============================================================================
 */

var MAX_KOTOBA_PER_DAY = 100; // Mendukung 1 Bab utuh (Minna no Nihongo 35-60+ kata/bab tanpa terpotong)
var MAX_INTERVAL_DAYS = 19; // Batas maksimal program 3 bulan (90 hari)
var BANGOHAN_MIN_SCORE = 80;

var MEAL_OPEN_HOURS = {
  ASAGOHAN: 5,   // 05:00 JST
  HIRUGOHAN: 12, // 12:00 JST
  BANGOHAN: 18   // 18:00 JST
};

function getJstClockInfo_() {
  var now = new Date();
  var hhmm = Utilities.formatDate(now, APP_TIMEZONE, 'HH:mm');
  var h = parseInt(Utilities.formatDate(now, APP_TIMEZONE, 'H'), 10);
  var m = parseInt(Utilities.formatDate(now, APP_TIMEZONE, 'm'), 10);
  var s = parseInt(Utilities.formatDate(now, APP_TIMEZONE, 's'), 10);
  if (isNaN(h)) h = 0;
  if (isNaN(m)) m = 0;
  if (isNaN(s)) s = 0;
  // Hari belajar dimulai 05:00 JST; pukul 00:00-04:59 JST adalah lanjutan sesi malam (jam efektif 24..28)
  var effectiveHour = (h < STUDY_DAY_RESET_HOUR_JST) ? (h + 24) : h;
  var elapsedSec = h * 3600 + m * 60 + s;
  var effectiveElapsedSec = effectiveHour * 3600 + m * 60 + s;
  return {
    hhmm: hhmm,
    hour: h,
    effectiveHour: effectiveHour,
    elapsedSec: elapsedSec,
    effectiveElapsedSec: effectiveElapsedSec
  };
}

function getSecondsUntilHourJST_(targetHour, clockInfo) {
  var c = clockInfo || getJstClockInfo_();
  var targetSec = targetHour * 3600;
  return Math.max(0, targetSec - c.effectiveElapsedSec);
}

var XP_REWARDS = {
  ASAGOHAN: 80,   // Gabungan 5 Arah Terpadu (sebelumnya 50 Normal + 30 Omori)
  OMORI_BONUS: 0,
  HIRUGOHAN: 75,
  BANGOHAN: 120
};

var LEVEL_FOUNDATIONS = {
  'N5': ['N5'],
  'N4': ['N5', 'N4'],
  'N3': ['N5', 'N4', 'N3'],
  'N2': ['N5', 'N4', 'N3', 'N2'],
  'N1': ['N5', 'N4', 'N3', 'N2', 'N1'],
  'ALL': ['N5', 'N4', 'N3', 'N2', 'N1']
};

function parseBoolStr_(val) {
  return String(val || '').toUpperCase().trim() === 'TRUE';
}

function parseDayNum_(val) {
  var n = parseInt(val, 10);
  return (!isNaN(n) && n >= 1) ? n : 1;
}

function safeJsonParseArray_(str) {
  if (!str) return [];
  try {
    var parsed = JSON.parse(str);
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    return [];
  }
}

function getSheetRowsDisplay_(sheetName, skipMemo) {
  if (!skipMemo && __DISPLAY_ROWS_MEMO__[sheetName]) {
    return __DISPLAY_ROWS_MEMO__[sheetName];
  }
  var sheet = ensureSheetReady_(sheetName);
  var colCount = SHEET_COL_COUNTS[sheetName] || 9;
  var lastRow = sheet.getLastRow();
  if (lastRow <= 1) {
    __DISPLAY_ROWS_MEMO__[sheetName] = [];
    return [];
  }
  var vals = sheet.getRange(2, 1, lastRow - 1, colCount).getDisplayValues();
  __DISPLAY_ROWS_MEMO__[sheetName] = vals;
  return vals;
}

function getSheetRowsFastValues_(sheetName) {
  var sheet = ensureSheetReady_(sheetName);
  var colCount = SHEET_COL_COUNTS[sheetName] || 9;
  var lastRow = sheet.getLastRow();
  if (lastRow <= 1) return [];
  return sheet.getRange(2, 1, lastRow - 1, colCount).getValues();
}

function shuffleArray_(arr) {
  var copy = arr.slice();
  for (var i = copy.length - 1; i > 0; i--) {
    var j = Math.floor(Math.random() * (i + 1));
    var tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

/**
 * Cek apakah ada dua soal berurutan dengan itemId (Kotoba_ID) yang sama
 */
function hasConsecutiveSameItem_(arr) {
  for (var i = 1; i < arr.length; i++) {
    if (arr[i] && arr[i - 1] && arr[i].itemId && arr[i].itemId === arr[i - 1].itemId) {
      return true;
    }
  }
  return false;
}

/**
 * Acak menyeluruh (Fisher-Yates Shuffle) + Validasi Anti-Berurutan berdasarkan itemId.
 * Menjamin kotoba yang sama tidak pernah muncul dua kali berturut-turut walau beda arah soal
 * (selama tersedia minimal 2 kotoba unik dengan distribusi yang memungkinkan).
 */
function shuffleAntiConsecutive_(questions) {
  if (!Array.isArray(questions) || questions.length <= 1) {
    return Array.isArray(questions) ? questions.slice() : [];
  }

  // Cek jumlah itemId unik; jika hanya 1 kotoba, cukup Fisher-Yates biasa
  var uniqueMap = {};
  var uniqueCount = 0;
  for (var u = 0; u < questions.length; u++) {
    var uid = String((questions[u] && questions[u].itemId) || '');
    if (uid && !uniqueMap[uid]) {
      uniqueMap[uid] = true;
      uniqueCount++;
    }
  }
  if (uniqueCount <= 1) {
    return shuffleArray_(questions);
  }

  // Tahap 1: Fisher-Yates + Repair Pass (maksimal 10 percobaan acak)
  var bestArr = null;
  for (var attempt = 0; attempt < 10; attempt++) {
    var arr = shuffleArray_(questions);
    for (var i = 1; i < arr.length; i++) {
      if (!arr[i].itemId || arr[i].itemId !== arr[i - 1].itemId) continue;

      var repaired = false;
      var curId = arr[i].itemId;
      var prevId = arr[i - 1].itemId;
      var nextId = (i + 1 < arr.length) ? arr[i + 1].itemId : '';

      // Cari elemen lain yang aman untuk ditukar posisi tanpa menciptakan bentrok baru
      for (var j = 0; j < arr.length; j++) {
        if (j === i || j === i - 1) continue;
        var candId = arr[j].itemId;
        if (candId === prevId || candId === nextId) continue;
        var jPrev = (j - 1 >= 0) ? arr[j - 1].itemId : '';
        var jNext = (j + 1 < arr.length) ? arr[j + 1].itemId : '';
        if (j - 1 === i) jPrev = candId;
        if (j + 1 === i) jNext = candId;
        if (curId === jPrev || curId === jNext) continue;

        var tmp = arr[i];
        arr[i] = arr[j];
        arr[j] = tmp;
        repaired = true;
        break;
      }

      // Jika tukar gagal, coba pindahkan arr[i] ke slot sisip yang aman
      if (!repaired) {
        var moved = arr.splice(i, 1)[0];
        var placed = false;
        for (var k = 0; k <= arr.length; k++) {
          var leftId = (k > 0) ? arr[k - 1].itemId : '';
          var rightId = (k < arr.length) ? arr[k].itemId : '';
          if (leftId !== moved.itemId && rightId !== moved.itemId) {
            arr.splice(k, 0, moved);
            placed = true;
            break;
          }
        }
        if (!placed) {
          arr.splice(i, 0, moved);
        }
      }
    }

    if (!hasConsecutiveSameItem_(arr)) {
      return arr;
    }
    bestArr = arr;
  }

  // Tahap 2: Fallback Greedy berbasis frekuensi acak (terbukti optimal untuk 2+ kotoba)
  var buckets = {};
  var randomized = shuffleArray_(questions);
  for (var b = 0; b < randomized.length; b++) {
    var bid = String(randomized[b].itemId || ('_' + b));
    if (!buckets[bid]) buckets[bid] = [];
    buckets[bid].push(randomized[b]);
  }

  var result = [];
  var lastId = '';
  while (result.length < randomized.length) {
    var keys = Object.keys(buckets);
    var bestKeys = [];
    var maxLen = 0;
    for (var m = 0; m < keys.length; m++) {
      var key = keys[m];
      var len = buckets[key].length;
      if (len === 0 || key === lastId) continue;
      if (len > maxLen) {
        maxLen = len;
        bestKeys = [key];
      } else if (len === maxLen) {
        bestKeys.push(key);
      }
    }

    if (bestKeys.length === 0) {
      // Tidak ada pilihan lain selain itemId sama (hanya terjadi jika distribusi tidak mungkin dipisah)
      for (var f = 0; f < keys.length; f++) {
        if (buckets[keys[f]].length > 0) {
          bestKeys.push(keys[f]);
          break;
        }
      }
    }

    var chosenKey = bestKeys[Math.floor(Math.random() * bestKeys.length)];
    var picked = buckets[chosenKey].pop();
    result.push(picked);
    lastId = chosenKey;
  }

  return !hasConsecutiveSameItem_(result) ? result : (bestArr || result);
}

/**
 * Mengambil peta progres pengguna (v2.0 termasuk IntervalDays, FailCount, LastRating, WeaknessScore)
 */
function buildUserProgressMap_(email) {
  var rows = getSheetRowsDisplay_(SHEET_NAMES.PROGRESS);
  var map = {};
  var cleanEmail = String(email).toLowerCase().trim();

  for (var i = 0; i < rows.length; i++) {
    var r = rows[i];
    if (String(r[COL_PROGRESS.EMAIL] || '').toLowerCase().trim() === cleanEmail) {
      var key = r[COL_PROGRESS.ITEM_TYPE] + ':' + r[COL_PROGRESS.ITEM_ID];
      var stage = parseInt(r[COL_PROGRESS.SRS_STAGE], 10) || 0;
      var intervalDays = parseInt(r[COL_PROGRESS.INTERVAL_DAYS], 10) || 0;
      var failCount = parseInt(r[COL_PROGRESS.FAIL_COUNT], 10) || 0;
      var lastRating = String(r[COL_PROGRESS.LAST_RATING] || '').trim();
      var weakness = parseInt(r[COL_PROGRESS.WEAKNESS_SCORE], 10);
      if (isNaN(weakness)) {
        weakness = computeWeaknessScore_(failCount, lastRating, stage);
      }
      var avgMs = parseInt(r[COL_PROGRESS.AVG_RESPONSE_MS], 10) || 0;
      var attemptCnt = parseInt(r[COL_PROGRESS.ATTEMPT_COUNT], 10) || 0;
      var isHardMarked = parseBoolStr_(r[COL_PROGRESS.IS_HARD_MARK]);

      map[key] = {
        rowIndex: i + 2,
        progressId: r[COL_PROGRESS.PROGRESS_ID],
        itemType: r[COL_PROGRESS.ITEM_TYPE],
        itemId: r[COL_PROGRESS.ITEM_ID],
        srsStage: stage,
        nextReview: String(r[COL_PROGRESS.NEXT_REVIEW] || '').trim(),
        status: String(r[COL_PROGRESS.STATUS] || 'New').trim(),
        lastStudied: String(r[COL_PROGRESS.LAST_STUDIED] || '').trim(),
        intervalDays: intervalDays,
        failCount: failCount,
        lastRating: lastRating,
        weaknessScore: weakness,
        avgResponseMs: avgMs,
        attemptCount: attemptCnt,
        isHardMarked: isHardMarked
      };
    }
  }
  return map;
}

function computeWeaknessScore_(failCount, lastRating, srsStage) {
  var ratingPenalty = (lastRating === 'Again') ? 4 : ((lastRating === 'Hard') ? 2 : 0);
  return (failCount * 3) + ratingPenalty + Math.max(0, 5 - srsStage);
}

/**
 * ALGORITMA PENILAIAN OTOMATIS SRS (Again / Hard / Good / Easy)
 * Batas Maksimal Interval Mutlak: 19 Hari (Program 3 Bulan)
 */
function computeAutoSrs_(itemType, currentProg, isCorrect, responseTimeMs, wasRetried, todayJST) {
  var prevStage = currentProg ? (currentProg.srsStage || 0) : 0;
  var prevInterval = currentProg ? (currentProg.intervalDays || 0) : 0;
  var prevFail = currentProg ? (currentProg.failCount || 0) : 0;
  var prevAvgMs = currentProg ? (currentProg.avgResponseMs || 0) : 0;
  var prevAttempts = currentProg ? (currentProg.attemptCount || 0) : 0;
  var elapsed = Math.max(200, Math.min(60000, parseInt(responseTimeMs, 10) || 5000));
  var newAttempts = prevAttempts + 1;
  var newAvgMs = Math.round(((prevAvgMs * prevAttempts) + elapsed) / newAttempts);

  var easyMs = (itemType === 'Bunpou') ? 4000 : 3000;
  var hardMs = (itemType === 'Bunpou') ? 12000 : 8000;

  var rating;
  var newStage;
  var newInterval;
  var newFail;
  var nextReview;
  var status;

  if (!isCorrect) {
    rating = 'Again';
    newStage = 1;
    newInterval = 0;
    newFail = prevFail + 1;
    nextReview = todayJST;
    status = 'Learning';
  } else {
    newFail = prevFail;
    if (wasRetried || elapsed > hardMs || (prevFail >= 3 && prevInterval < 5)) {
      rating = 'Hard';
      newStage = Math.max(1, prevStage);
      newInterval = (prevInterval === 0) ? 1 : Math.min(MAX_INTERVAL_DAYS, Math.max(1, Math.round(prevInterval * 1.2)));
    } else if (elapsed <= easyMs && prevFail <= 1) {
      rating = 'Easy';
      newStage = Math.min(5, prevStage + 2);
      newInterval = (prevInterval === 0) ? 3 : Math.min(MAX_INTERVAL_DAYS, Math.round(Math.max(2, prevInterval) * 2.3));
    } else {
      rating = 'Good';
      newStage = Math.min(5, prevStage + 1);
      if (prevInterval === 0) {
        newInterval = 1;
      } else if (prevInterval === 1) {
        newInterval = 3;
      } else {
        newInterval = Math.min(MAX_INTERVAL_DAYS, Math.round(prevInterval * 1.8));
      }
    }
    nextReview = addDaysJST_(todayJST, newInterval);
    status = (newStage >= 5 && newInterval >= 14) ? 'Mastered' : 'Learning';
  }

  var weaknessScore = computeWeaknessScore_(newFail, rating, newStage);
  return {
    rating: rating,
    srsStage: newStage,
    intervalDays: newInterval,
    failCount: newFail,
    nextReview: nextReview,
    status: status,
    weaknessScore: weaknessScore,
    avgResponseMs: newAvgMs,
    attemptCount: newAttempts
  };
}

/**
 * Mengambil status DailyLog hari ini, kemarin (untuk Streak), dan total XP kumulatif.
 */
function getUserDailySummary_(email, lastCompletedDayDate) {
  var rows = getSheetRowsDisplay_(SHEET_NAMES.DAILYLOG);
  var cleanEmail = String(email).toLowerCase().trim();
  var todayJST = getStudyDateJST_();
  var yesterdayJST = addDaysJST_(todayJST, -1);
  var lastDoneDayDate = String(lastCompletedDayDate || '').trim();

  var todayLog = null;
  var yesterdayStreak = 0;
  var totalLifetimeXP = 0;
  var activeDayAsaDone = false;
  var activeDayHiruDone = false;

  for (var i = 0; i < rows.length; i++) {
    var r = rows[i];
    if (String(r[COL_DAILYLOG.EMAIL] || '').toLowerCase().trim() !== cleanEmail) continue;

    var tgl = String(r[COL_DAILYLOG.TANGGAL] || '').trim();
    var xp = parseInt(r[COL_DAILYLOG.TOTAL_XP], 10) || 0;
    var rowAsa = parseBoolStr_(r[COL_DAILYLOG.ASAGOHAN]);
    var rowHiru = parseBoolStr_(r[COL_DAILYLOG.HIRUGOHAN]);
    var rowBan = parseBoolStr_(r[COL_DAILYLOG.BANGOHAN]);
    totalLifetimeXP += xp;

    // Pertahankan porsi yang sudah tuntas pada CurrentDay yang belum lulus Bangohan
    if ((!lastDoneDayDate || tgl > lastDoneDayDate) && !rowBan) {
      if (rowAsa) activeDayAsaDone = true;
      if (rowHiru) activeDayHiruDone = true;
    }

    if (tgl === todayJST) {
      todayLog = {
        rowIndex: i + 2,
        logId: r[COL_DAILYLOG.LOG_ID],
        tanggal: tgl,
        asagohanDone: rowAsa,
        hirugohanDone: rowHiru,
        bangohanDone: rowBan,
        todayXP: xp,
        streak: parseInt(r[COL_DAILYLOG.STREAK], 10) || 0,
        hirugohanScore: parseInt(r[COL_DAILYLOG.HIRUGOHAN_SCORE], 10) || 0,
        bangohanScore: parseInt(r[COL_DAILYLOG.BANGOHAN_SCORE], 10) || 0,
        studyMinutes: parseInt(r[COL_DAILYLOG.STUDY_MINUTES], 10) || 0
      };
    } else if (tgl === yesterdayJST) {
      if (rowBan) {
        yesterdayStreak = parseInt(r[COL_DAILYLOG.STREAK], 10) || 0;
      }
    }
  }

  var activeStreak = (todayLog && todayLog.bangohanDone) ? todayLog.streak : yesterdayStreak;
  var safeToday = todayLog || {
    rowIndex: -1,
    logId: '',
    tanggal: todayJST,
    asagohanDone: false,
    hirugohanDone: false,
    bangohanDone: false,
    todayXP: 0,
    streak: activeStreak,
    hirugohanScore: 0,
    bangohanScore: 0,
    studyMinutes: 0
  };
  return {
    todayJST: todayJST,
    yesterdayJST: yesterdayJST,
    todayLog: safeToday,
    activeDayAsaDone: safeToday.asagohanDone || activeDayAsaDone,
    activeDayHiruDone: safeToday.hirugohanDone || activeDayHiruDone,
    yesterdayStreak: yesterdayStreak,
    activeStreak: activeStreak,
    totalLifetimeXP: totalLifetimeXP
  };
}

/**
 * Membaca SessionState cicilan Asagohan (Makan Pagi) milik pengguna untuk DayNumber tertentu.
 * Memprioritaskan tanggal hari belajar aktif, lalu fallback ke cicilan terakhir pada Day yang sama
 * agar progres yang sedang dikerjakan tidak hilang saat berganti tanggal.
 */
function getSessionStateForUser_(email, todayJST, dayNum) {
  var rows = getSheetRowsDisplay_(SHEET_NAMES.SESSIONSTATE);
  var cleanEmail = String(email).toLowerCase().trim();
  var fallbackMatch = null;
  for (var i = 0; i < rows.length; i++) {
    var r = rows[i];
    if (
      String(r[COL_SESSION.EMAIL] || '').toLowerCase().trim() === cleanEmail &&
      parseDayNum_(r[COL_SESSION.DAY_NUM]) === dayNum
    ) {
      var parsedState = {
        rowIndex: i + 2,
        stateId: r[COL_SESSION.STATE_ID],
        phase: String(r[COL_SESSION.PHASE] || 'flashcard').trim(),
        flashDoneIds: safeJsonParseArray_(r[COL_SESSION.FLASH_DONE]),
        mcqDoneKeys: safeJsonParseArray_(r[COL_SESSION.MCQ_DONE]),
        omoriEnabled: parseBoolStr_(r[COL_SESSION.OMORI_ENABLED]),
        omoriDoneKeys: safeJsonParseArray_(r[COL_SESSION.OMORI_DONE])
      };
      if (String(r[COL_SESSION.TANGGAL] || '').trim() === todayJST) {
        return parsedState;
      }
      fallbackMatch = parsedState;
    }
  }
  if (fallbackMatch) return fallbackMatch;
  return {
    rowIndex: -1,
    stateId: '',
    phase: 'flashcard',
    flashDoneIds: [],
    mcqDoneKeys: [],
    omoriEnabled: false,
    omoriDoneKeys: []
  };
}

/**
 * Parsing bank Kotoba, Bunpou, & QuizHarian dengan Chunked RAM CacheService (30 menit) + getValues() cepat
 */
function loadAllKotoba_() {
  if (__MATERIAL_MEMO__.kotoba) return __MATERIAL_MEMO__.kotoba;
  var cached = cacheGetChunked_('NT_MAT_KOTOBA');
  if (Array.isArray(cached) && cached.length > 0) {
    __MATERIAL_MEMO__.kotoba = cached;
    return cached;
  }
  var rows = getSheetRowsFastValues_(SHEET_NAMES.KOTOBA);
  var list = [];
  for (var i = 0; i < rows.length; i++) {
    var r = rows[i];
    var id = String(r[COL_KOTOBA.ID] || '').trim();
    if (!id) continue;
    list.push({
      itemType: 'Kotoba',
      itemId: id,
      kanji: String(r[COL_KOTOBA.KANJI] || ''),
      hiragana: String(r[COL_KOTOBA.HIRAGANA] || ''),
      arti: String(r[COL_KOTOBA.ARTI] || ''),
      contoh: String(r[COL_KOTOBA.CONTOH] || ''),
      level: String(r[COL_KOTOBA.LEVEL] || 'N5').toUpperCase().trim(),
      dayNumber: parseDayNum_(r[COL_KOTOBA.DAY_NUM])
    });
  }
  __MATERIAL_MEMO__.kotoba = list;
  if (list.length > 0) cachePutChunked_('NT_MAT_KOTOBA', list, MATERIAL_CACHE_TTL_SEC);
  return list;
}

function loadAllBunpou_() {
  if (__MATERIAL_MEMO__.bunpou) return __MATERIAL_MEMO__.bunpou;
  var cached = cacheGetChunked_('NT_MAT_BUNPOU');
  if (Array.isArray(cached) && cached.length > 0) {
    __MATERIAL_MEMO__.bunpou = cached;
    return cached;
  }
  var rows = getSheetRowsFastValues_(SHEET_NAMES.BUNPOU);
  var list = [];
  for (var i = 0; i < rows.length; i++) {
    var r = rows[i];
    var id = String(r[COL_BUNPOU.ID] || '').trim();
    if (!id) continue;
    list.push({
      itemType: 'Bunpou',
      itemId: id,
      pola: String(r[COL_BUNPOU.POLA] || ''),
      penjelasan: String(r[COL_BUNPOU.PENJELASAN] || ''),
      contoh1: String(r[COL_BUNPOU.CONTOH1] || ''),
      contoh2: String(r[COL_BUNPOU.CONTOH2] || ''),
      level: String(r[COL_BUNPOU.LEVEL] || 'N5').toUpperCase().trim(),
      dayNumber: parseDayNum_(r[COL_BUNPOU.DAY_NUM])
    });
  }
  __MATERIAL_MEMO__.bunpou = list;
  if (list.length > 0) cachePutChunked_('NT_MAT_BUNPOU', list, MATERIAL_CACHE_TTL_SEC);
  return list;
}

/**
 * Membaca seluruh soal dari tab QuizHarian (SIANG & MALAM) dengan Chunked RAM CacheService
 */
function loadAllQuizHarian_() {
  if (__MATERIAL_MEMO__.quiz) return __MATERIAL_MEMO__.quiz;
  var cached = cacheGetChunked_('NT_MAT_QUIZ');
  if (Array.isArray(cached) && cached.length > 0) {
    __MATERIAL_MEMO__.quiz = cached;
    return cached;
  }
  var rows = getSheetRowsFastValues_(SHEET_NAMES.QUIZHARIAN);
  var list = [];
  var letterMap = { 'A': 0, 'B': 1, 'C': 2, 'D': 3 };
  for (var i = 0; i < rows.length; i++) {
    var r = rows[i];
    var id = String(r[COL_QUIZ.ID] || '').trim();
    if (!id) continue;
    var opts = [
      String(r[COL_QUIZ.OPSI_A] || '').trim(),
      String(r[COL_QUIZ.OPSI_B] || '').trim(),
      String(r[COL_QUIZ.OPSI_C] || '').trim(),
      String(r[COL_QUIZ.OPSI_D] || '').trim()
    ];
    var ansLetter = String(r[COL_QUIZ.JAWABAN] || 'A').toUpperCase().trim();
    var ansIdx = letterMap.hasOwnProperty(ansLetter) ? letterMap[ansLetter] : 0;
    list.push({
      id: id,
      dayNumber: parseDayNum_(r[COL_QUIZ.DAY_NUM]),
      sesi: String(r[COL_QUIZ.SESI] || 'SIANG').toUpperCase().trim(),
      tipe: String(r[COL_QUIZ.TIPE] || 'PARTIKEL').toUpperCase().trim(),
      pertanyaan: String(r[COL_QUIZ.PERTANYAAN] || '').trim(),
      options: opts,
      jawabanLetter: ansLetter,
      answerText: opts[ansIdx] || opts[0],
      pembahasan: String(r[COL_QUIZ.PEMBAHASAN] || '').trim(),
      level: String(r[COL_QUIZ.LEVEL] || 'N5').toUpperCase().trim()
    });
  }
  __MATERIAL_MEMO__.quiz = list;
  if (list.length > 0) cachePutChunked_('NT_MAT_QUIZ', list, MATERIAL_CACHE_TTL_SEC);
  return list;
}

function getDayQuizList_(allQuiz, dayNum, sesi, targetLevel) {
  var matched = [];
  for (var i = 0; i < allQuiz.length; i++) {
    var q = allQuiz[i];
    if (q.dayNumber === dayNum && q.sesi === sesi) {
      if (targetLevel === 'ALL' || q.level === targetLevel) {
        matched.push(q);
      }
    }
  }
  return matched;
}

/**
 * MENU ULANG / LEFTOVERS (Otomatis dari Kesalahan / Respon > 3 dtk di Makan Pagi)
 * Mengambil 5-10 kosakata dari UserProgress (FailCount > 0 atau AvgResponseMs > 3000)
 */
function buildLeftoversQuestions_(todayJST, allKotoba, progressMap, targetLevel) {
  var kotobaById = {};
  for (var i = 0; i < allKotoba.length; i++) {
    kotobaById[allKotoba[i].itemId] = allKotoba[i];
  }

  var todayCandidates = [];
  var olderCandidates = [];
  var keys = Object.keys(progressMap);
  for (var k = 0; k < keys.length; k++) {
    var prog = progressMap[keys[k]];
    if (prog.itemType !== 'Kotoba') continue;
    var card = kotobaById[prog.itemId];
    if (!card) continue;
    if (targetLevel && targetLevel !== 'ALL' && card.level !== targetLevel) continue;

    var isWeak = (prog.failCount > 0) || (prog.avgResponseMs > 3000);
    if (!isWeak) continue;

    var entry = { card: card, prog: prog };
    if (prog.lastStudied === todayJST) todayCandidates.push(entry);
    else olderCandidates.push(entry);
  }

  var sortWeak = function (a, b) {
    if (b.prog.failCount !== a.prog.failCount) return b.prog.failCount - a.prog.failCount;
    return b.prog.avgResponseMs - a.prog.avgResponseMs;
  };
  todayCandidates.sort(sortWeak);
  olderCandidates.sort(sortWeak);

  var combined = todayCandidates.concat(olderCandidates).slice(0, 10);
  var leftovers = [];
  for (var idx = 0; idx < combined.length; idx++) {
    var item = combined[idx].card;
    var pr = combined[idx].prog;
    var dir = (idx % 2 === 0) ? 'kanji_arti' : 'kanji_hira';
    var baseQ = buildKotobaMcqQuestion_(item, dir, allKotoba, false);
    var reasonParts = [];
    if (pr.failCount > 0) reasonParts.push('pernah salah ' + pr.failCount + 'x');
    if (pr.avgResponseMs > 3000) reasonParts.push('rata-rata respon ' + (pr.avgResponseMs / 1000).toFixed(1) + ' dtk');

    leftovers.push({
      qKey: 'LO:' + item.itemId + ':' + dir,
      id: item.itemId,
      itemType: 'Kotoba',
      itemId: item.itemId,
      isLeftover: true,
      tipe: 'LEFTOVERS',
      tipeLabel: 'Menu Ulang (Leftovers)',
      pertanyaan: (dir === 'kanji_arti')
        ? ('Menu Ulang Pagi — Pilih arti yang tepat untuk Kanji:\n' + item.kanji)
        : ('Menu Ulang Pagi — Pilih bacaan Hiragana untuk Kanji:\n' + item.kanji),
      options: baseQ.options,
      answerText: baseQ.answerText,
      pembahasan: item.kanji + '（' + item.hiragana + '）= ' + item.arti +
        (item.contoh ? ' • Contoh: ' + item.contoh : '') +
        (reasonParts.length > 0 ? ' [Dipilih otomatis: ' + reasonParts.join(', ') + ']' : ''),
      level: item.level,
      audioText: item.kanji
    });
  }
  return leftovers;
}

/**
 * Mengambil Kotoba untuk Day tertentu (target 30-35/hari, adaptif jika bank hari itu lebih sedikit)
 */
function getDayKotobaList_(allKotoba, dayNum, targetLevel) {
  var byDayAndLvl = [];
  for (var i = 0; i < allKotoba.length; i++) {
    var k = allKotoba[i];
    if (k.dayNumber === dayNum && (targetLevel === 'ALL' || k.level === targetLevel)) {
      byDayAndLvl.push(k);
    }
  }
  return byDayAndLvl.slice(0, MAX_KOTOBA_PER_DAY);
}

function getDayBunpouList_(allBunpou, dayNum, targetLevel) {
  var byDayAndLvl = [];
  for (var i = 0; i < allBunpou.length; i++) {
    var b = allBunpou[i];
    if (b.dayNumber === dayNum && (targetLevel === 'ALL' || b.level === targetLevel)) {
      byDayAndLvl.push(b);
    }
  }
  return byDayAndLvl;
}

/**
 * Menyusun opsi pilihan ganda (4 opsi: 1 benar + 3 pengecoh realistis)
 */
function buildDistractorOptions_(correctValue, allItems, itemId, itemLevel, fieldKey) {
  var sameLvl = [];
  var otherLvl = [];
  for (var i = 0; i < allItems.length; i++) {
    var cand = allItems[i];
    var val = String(cand[fieldKey] || '').trim();
    if (!val || cand.itemId === itemId || val === correctValue) continue;
    if (cand.level === itemLevel) sameLvl.push(val);
    else otherLvl.push(val);
  }

  var pool = shuffleArray_(sameLvl).concat(shuffleArray_(otherLvl));
  var distractors = [];
  for (var j = 0; j < pool.length && distractors.length < 3; j++) {
    if (distractors.indexOf(pool[j]) === -1) {
      distractors.push(pool[j]);
    }
  }
  return shuffleArray_([correctValue].concat(distractors));
}

/**
 * Membuat 1 objek soal Pilihan Ganda Kotoba sesuai arah:
 * - kanji_hira: Kanji -> Hiragana (Cara baca)
 * - kanji_arti: Kanji -> Arti (Bahasa Indonesia)
 * - hira_arti: Hiragana -> Arti (Choukai / Pendengaran)
 * - arti_kanji: Arti -> Kanji (Omori Kaiwa/Output)
 * - arti_hira: Arti -> Hiragana (Omori Kaiwa/Output)
 */
function buildKotobaMcqQuestion_(card, direction, allKotoba, isInterleaved) {
  var promptLabel = '';
  var promptMain = '';
  var answerText = '';
  var fieldKey = 'arti';
  var allowPreAudio = false;

  if (direction === 'kanji_hira') {
    promptLabel = 'Kanji → Hiragana (Cara Baca)';
    promptMain = card.kanji;
    answerText = card.hiragana;
    fieldKey = 'hiragana';
  } else if (direction === 'kanji_arti') {
    promptLabel = 'Kanji → Arti';
    promptMain = card.kanji;
    answerText = card.arti;
    fieldKey = 'arti';
  } else if (direction === 'hira_arti') {
    promptLabel = 'Hiragana → Arti (Choukai)';
    promptMain = card.hiragana;
    answerText = card.arti;
    fieldKey = 'arti';
    allowPreAudio = true; // Mendukung Choukai / pendengaran
  } else if (direction === 'arti_kanji') {
    promptLabel = 'Arti → Kanji (Output)';
    promptMain = card.arti;
    answerText = card.kanji;
    fieldKey = 'kanji';
  } else {
    promptLabel = 'Arti → Hiragana (Output)';
    promptMain = card.arti;
    answerText = card.hiragana;
    fieldKey = 'hiragana';
  }

  return {
    qKey: card.itemId + ':' + direction,
    itemType: 'Kotoba',
    itemId: card.itemId,
    direction: direction,
    promptLabel: promptLabel,
    promptMain: promptMain,
    answerText: answerText,
    options: buildDistractorOptions_(answerText, allKotoba, card.itemId, card.level, fieldKey),
    kanji: card.kanji,
    hiragana: card.hiragana,
    arti: card.arti,
    contoh: card.contoh,
    level: card.level,
    dayNumber: card.dayNumber,
    allowPreAudio: allowPreAudio,
    isInterleaved: Boolean(isInterleaved)
  };
}

/**
 * Membuat 1 objek soal Pilihan Ganda Bunpou (Pola -> Penjelasan)
 */
function buildBunpouMcqQuestion_(card, allBunpou, isInterleaved) {
  return {
    qKey: card.itemId + ':pola_penjelasan',
    itemType: 'Bunpou',
    itemId: card.itemId,
    direction: 'pola_penjelasan',
    promptLabel: 'Pola Tata Bahasa → Fungsi & Arti',
    promptMain: card.pola,
    answerText: card.penjelasan,
    options: buildDistractorOptions_(card.penjelasan, allBunpou, card.itemId, card.level, 'penjelasan'),
    pola: card.pola,
    penjelasan: card.penjelasan,
    contoh1: card.contoh1,
    contoh2: card.contoh2,
    level: card.level,
    dayNumber: card.dayNumber,
    allowPreAudio: false,
    isInterleaved: Boolean(isInterleaved)
  };
}

/**
 * INTERLEAVED REVIEW 25% (1 dari 4 Soal) LINTAS-LEVEL
 * Menyisipkan secara diam-diam materi kelemahan hari-hari sebelumnya (termasuk N5/N4 ke N3+)
 */
function selectWeakInterleavedItems_(primaryItems, allBankItems, progressMap, userLevel, todayJST, activeDay) {
  var primaryIds = {};
  for (var i = 0; i < primaryItems.length; i++) {
    primaryIds[primaryItems[i].itemId] = true;
  }

  var allowedLevels = LEVEL_FOUNDATIONS[userLevel] || LEVEL_FOUNDATIONS['ALL'];
  var candidates = [];

  for (var j = 0; j < allBankItems.length; j++) {
    var item = allBankItems[j];
    if (primaryIds[item.itemId]) continue;
    if (allowedLevels.indexOf(item.level) === -1) continue;

    var prog = progressMap[item.itemType + ':' + item.itemId];
    var isEarlierDay = item.dayNumber < activeDay;
    var wasStudiedBefore = Boolean(prog && prog.lastStudied && prog.lastStudied < todayJST);

    // Ambil materi dari hari-hari sebelumnya atau yang pernah dipelajari sebelumnya
    if (isEarlierDay || wasStudiedBefore || (prog && prog.failCount > 0)) {
      var weakness = prog ? prog.weaknessScore : 3;
      var failCnt = prog ? prog.failCount : 0;
      var stage = prog ? prog.srsStage : 0;
      candidates.push({
        item: item,
        weakness: weakness,
        failCount: failCnt,
        stage: stage
      });
    }
  }

  candidates.sort(function (a, b) {
    if (b.weakness !== a.weakness) return b.weakness - a.weakness;
    if (b.failCount !== a.failCount) return b.failCount - a.failCount;
    return a.stage - b.stage;
  });

  // Target ~25% dari total akhir (1 dari 4 soal => 1 interleaved per 3 primary)
  var targetCount = (primaryItems.length >= 3 && candidates.length > 0)
    ? Math.max(1, Math.round(primaryItems.length / 3))
    : Math.min(1, candidates.length);

  var picked = [];
  for (var k = 0; k < candidates.length && picked.length < targetCount; k++) {
    picked.push(candidates[k].item);
  }
  return picked;
}

/**
 * Menggabungkan soal utama dan soal Interleaved Review pada setiap posisi ke-4 (indeks 3, 7, 11, ...)
 */
function interleaveEveryFourth_(primaryQuestions, interleavedQuestions) {
  var out = [];
  var pIdx = 0;
  var iIdx = 0;
  var sinceInterleave = 0;

  while (pIdx < primaryQuestions.length) {
    out.push(primaryQuestions[pIdx++]);
    sinceInterleave++;
    if (sinceInterleave === 3 && iIdx < interleavedQuestions.length) {
      out.push(interleavedQuestions[iIdx++]);
      sinceInterleave = 0;
    }
  }
  while (iIdx < interleavedQuestions.length) {
    out.push(interleavedQuestions[iIdx++]);
  }
  return out;
}

/**
 * Menyusun data lengkap Dashboard "Meja Makan" v2.0 (termasuk Peta Hari Day 1..N & Status Cicilan Makan Pagi)
 */
function buildDashboardPayload_(user, requestedViewDay) {
  var todayJST = getStudyDateJST_();
  var isAdmin = (user && user.role === 'Admin');
  var targetLevel = user.targetLevel || 'ALL';
  var currentDay = user.currentDay || 1;
  var progressMap = buildUserProgressMap_(user.email);
  var daily = getUserDailySummary_(user.email, user.lastCompletedDayDate);
  var allKotoba = loadAllKotoba_();
  var allBunpou = loadAllBunpou_();

  // Hitung jumlah hari tersedia di kurikulum & status setiap hari (Anti-Lompat Hari + Strict Level Lock)
  var maxDay = currentDay;
  var dayCounts = {};
  var levelKotobaTotal = 0;
  var levelBunpouTotal = 0;
  for (var i = 0; i < allKotoba.length; i++) {
    if (targetLevel !== 'ALL' && allKotoba[i].level !== targetLevel) continue;
    levelKotobaTotal++;
    var dK = allKotoba[i].dayNumber;
    if (dK > maxDay) maxDay = dK;
    dayCounts[dK] = dayCounts[dK] || { kotoba: 0, bunpou: 0 };
    dayCounts[dK].kotoba++;
  }
  for (var j = 0; j < allBunpou.length; j++) {
    if (targetLevel !== 'ALL' && allBunpou[j].level !== targetLevel) continue;
    levelBunpouTotal++;
    var dB = allBunpou[j].dayNumber;
    if (dB > maxDay) maxDay = dB;
    dayCounts[dB] = dayCounts[dB] || { kotoba: 0, bunpou: 0 };
    dayCounts[dB].bunpou++;
  }

  var selectedDay = currentDay;
  if (requestedViewDay !== undefined && requestedViewDay !== null && requestedViewDay !== '') {
    var parsedView = parseDayNum_(requestedViewDay);
    var maxSelectable = isAdmin ? maxDay : currentDay;
    if (parsedView >= 1 && parsedView <= maxSelectable) {
      selectedDay = parsedView;
    }
  }
  var isReviewDay = (selectedDay < currentDay) || (isAdmin && selectedDay !== currentDay);

  var curriculumDays = [];
  for (var d = 1; d <= maxDay; d++) {
    var dc = dayCounts[d] || { kotoba: 0, bunpou: 0 };
    var dStatus = (d < currentDay)
      ? 'completed'
      : ((d === currentDay) ? 'active' : (isAdmin ? 'admin_open' : 'locked'));
    curriculumDays.push({
      dayNumber: d,
      status: dStatus,
      kotobaCount: dc.kotoba,
      bunpouCount: dc.bunpou
    });
  }

  // Hitung statistik Mastered & Learning
  var masteredTotal = 0;
  var learningTotal = 0;
  var pKeys = Object.keys(progressMap);
  for (var p = 0; p < pKeys.length; p++) {
    var st = progressMap[pKeys[p]].status;
    if (st === 'Mastered') masteredTotal++;
    else if (st === 'Learning') learningTotal++;
  }

  var activeDayKotoba = getDayKotobaList_(allKotoba, selectedDay, targetLevel);
  var activeDayBunpou = getDayBunpouList_(allBunpou, selectedDay, targetLevel);
  var allQuiz = loadAllQuizHarian_();
  var siangQuizList = getDayQuizList_(allQuiz, selectedDay, 'SIANG', targetLevel);
  var malamQuizList = getDayQuizList_(allQuiz, selectedDay, 'MALAM', targetLevel);
  var leftoversPreview = buildLeftoversQuestions_(todayJST, allKotoba, progressMap, targetLevel);
  var sess = getSessionStateForUser_(user.email, todayJST, selectedDay);

  var asaDone = isReviewDay ? true : daily.activeDayAsaDone;
  var hiruDone = isReviewDay ? true : daily.activeDayHiruDone;
  var banDone = isReviewDay ? true : daily.todayLog.bangohanDone;
  var jstClock = getJstClockInfo_();

  // Hitung jumlah Kotoba/Bunpou repetisi (Deck Ngemil) & kartu susah (Deck Pedas) patuh Strict Level Lock
  var flashDoneSet = {};
  for (var lf = 0; lf < sess.flashDoneIds.length; lf++) {
    flashDoneSet[sess.flashDoneIds[lf]] = true;
  }
  var ngemilKotobaCount = 0;
  var ngemilDueKotobaCount = 0;
  var ngemilBunpouCount = 0;
  var hardDeckCount = 0;
  for (var nk = 0; nk < allKotoba.length; nk++) {
    var kIt = allKotoba[nk];
    if (targetLevel !== 'ALL' && kIt.level !== targetLevel) continue;
    var kPr = progressMap['Kotoba:' + kIt.itemId];
    if (kPr && kPr.isHardMarked) hardDeckCount++;
    var kLearned = Boolean(kPr || flashDoneSet[kIt.itemId] || kIt.dayNumber < currentDay);
    if (kLearned) {
      ngemilKotobaCount++;
      var isDueOrWeak = !kPr || (kPr.status !== 'Mastered' && (!kPr.nextReview || kPr.nextReview <= todayJST || kPr.failCount > 0 || kPr.srsStage <= 2));
      if (isDueOrWeak) ngemilDueKotobaCount++;
    }
  }
  for (var nb = 0; nb < allBunpou.length; nb++) {
    var bIt = allBunpou[nb];
    if (targetLevel !== 'ALL' && bIt.level !== targetLevel) continue;
    var bPr = progressMap['Bunpou:' + bIt.itemId];
    if (bPr && bPr.isHardMarked) hardDeckCount++;
    var bLearned = Boolean(bPr || bIt.dayNumber < currentDay);
    if (bLearned) ngemilBunpouCount++;
  }
  var ngemilCount = ngemilKotobaCount + ngemilBunpouCount;

  var bunpouUnlockedCount = 0;
  for (var bu = 0; bu < allBunpou.length; bu++) {
    var bItem = allBunpou[bu];
    if ((isAdmin || bItem.dayNumber <= currentDay) && (targetLevel === 'ALL' || bItem.level === targetLevel)) {
      bunpouUnlockedCount++;
    }
  }

  // Hitung status Gating Waktu + Urutan (Hari belajar mulai 05:00 JST; 00:00-04:59 JST = sesi malam efektif 24..28)
  // Khusus Admin: semua porsi selalu terbuka bebas untuk inspeksi & uji materi.
  var asaStatus = 'locked';
  var asaLockReason = '';
  if (isAdmin) {
    asaStatus = (!isReviewDay && asaDone) ? 'done' : 'available';
  } else if (asaDone) {
    asaStatus = 'done';
  } else if (jstClock.effectiveHour >= MEAL_OPEN_HOURS.ASAGOHAN) {
    asaStatus = 'available';
  } else {
    asaLockReason = 'need_time';
  }

  var hiruStatus = 'locked';
  var hiruLockReason = '';
  if (isAdmin) {
    hiruStatus = (!isReviewDay && hiruDone) ? 'done' : 'available';
  } else if (hiruDone) {
    hiruStatus = 'done';
  } else if (!asaDone) {
    hiruLockReason = 'need_meal';
  } else if (jstClock.effectiveHour < MEAL_OPEN_HOURS.HIRUGOHAN) {
    hiruLockReason = 'need_time';
  } else {
    hiruStatus = 'available';
  }

  var banStatus = 'locked';
  var banLockReason = '';
  if (isAdmin) {
    banStatus = (!isReviewDay && banDone) ? 'done' : 'available';
  } else if (banDone) {
    banStatus = 'done';
  } else if (!hiruDone) {
    banLockReason = 'need_meal';
  } else if (jstClock.effectiveHour < MEAL_OPEN_HOURS.BANGOHAN) {
    banLockReason = 'need_time';
  } else {
    banStatus = 'available';
  }

  // Hitung persentase cicilan Makan Pagi (5 Arah Terpadu)
  var totalAsaSteps = activeDayKotoba.length * 5;
  var doneAsaSteps = sess.mcqDoneKeys.length;
  var asaProgressPct = isReviewDay
    ? (totalAsaSteps > 0 ? Math.min(100, Math.round((doneAsaSteps / totalAsaSteps) * 100)) : 100)
    : (asaDone ? 100 : (totalAsaSteps > 0 ? Math.min(99, Math.round((doneAsaSteps / totalAsaSteps) * 100)) : 0));

  var todayParts = String(todayJST).split('-');
  var calYear = parseInt(todayParts[0], 10) || 2026;
  var calMonth = parseInt(todayParts[1], 10) || 1;
  var calendarData = buildCalendarPayload_(user, calYear, calMonth, daily);

  return {
    todayJST: todayJST,
    jstTimeStr: jstClock.hhmm,
    currentHourJST: jstClock.hour,
    secondsUntilReset: getSecondsUntilStudyResetJST_(),
    targetLevel: targetLevel,
    currentDay: currentDay,
    selectedDay: selectedDay,
    isReviewDay: isReviewDay,
    isAdminFreeAccess: isAdmin,
    maxIntervalDays: MAX_INTERVAL_DAYS,
    curriculumDays: curriculumDays,
    streak: daily.activeStreak,
    totalXP: daily.totalLifetimeXP,
    todayXP: daily.todayLog.todayXP,
    todayStudyMinutes: daily.todayLog.studyMinutes || 0,
    masteredTotal: masteredTotal,
    materialsTotal: levelKotobaTotal + levelBunpouTotal,
    learningTotal: learningTotal,
    ngemilCount: ngemilCount,
    ngemilKotobaCount: ngemilKotobaCount,
    ngemilDueKotobaCount: ngemilDueKotobaCount,
    ngemilBunpouCount: ngemilBunpouCount,
    hardDeckCount: hardDeckCount,
    bunpouUnlockedCount: bunpouUnlockedCount,
    calendar: calendarData,
    meals: {
      asagohan: {
        status: asaStatus,
        lockReason: asaLockReason,
        openHour: MEAL_OPEN_HOURS.ASAGOHAN,
        unlockInSeconds: getSecondsUntilHourJST_(MEAL_OPEN_HOURS.ASAGOHAN, jstClock),
        kotobaCount: activeDayKotoba.length,
        totalMcq: activeDayKotoba.length * 5,
        phase: sess.phase,
        flashDoneCount: sess.flashDoneIds.length,
        mcqDoneCount: sess.mcqDoneKeys.length,
        progressPct: asaProgressPct,
        xpReward: XP_REWARDS.ASAGOHAN
      },
      hirugohan: {
        status: hiruStatus,
        lockReason: hiruLockReason,
        openHour: MEAL_OPEN_HOURS.HIRUGOHAN,
        unlockInSeconds: getSecondsUntilHourJST_(MEAL_OPEN_HOURS.HIRUGOHAN, jstClock),
        bunpouCount: activeDayBunpou.length,
        quizCount: Math.min(15, siangQuizList.length),
        minScore: BANGOHAN_MIN_SCORE,
        lastScore: daily.todayLog.hirugohanScore || 0,
        xpReward: XP_REWARDS.HIRUGOHAN
      },
      bangohan: {
        status: banStatus,
        lockReason: banLockReason,
        openHour: MEAL_OPEN_HOURS.BANGOHAN,
        unlockInSeconds: getSecondsUntilHourJST_(MEAL_OPEN_HOURS.BANGOHAN, jstClock),
        quizCount: malamQuizList.length,
        leftoversCount: leftoversPreview.length,
        bunpouCount: activeDayBunpou.length,
        minScore: BANGOHAN_MIN_SCORE,
        lastScore: daily.todayLog.bangohanScore || 0,
        xpReward: XP_REWARDS.BANGOHAN
      }
    }
  };
}

/**
 * Validasi Anti-Lompat Hari di Backend
 */
function resolveAllowedDay_(user, requestedDay) {
  var currentDay = user.currentDay || 1;
  var dayNum = requestedDay ? parseDayNum_(requestedDay) : currentDay;
  if (user && user.role === 'Admin') {
    return dayNum;
  }
  if (dayNum > currentDay) {
    throw new Error('Akses ditolak! Day ' + dayNum + ' masih terkunci. Selesaikan evaluasi Day ' + currentDay + ' terlebih dahulu.');
  }
  return dayNum;
}

/**
 * API: Memulai / Melanjutkan Tahap 1 — Asagohan ("Makan Pagi": 2 Fase + Bisa Dicicil)
 */
function apiStartAsagohan(clientToken, requestedDay) {
  try {
    var session = requireAuth_(clientToken);
    var isAdmin = (session.user.role === 'Admin');
    var dayNum = resolveAllowedDay_(session.user, requestedDay);
    var isReviewDay = (dayNum < (session.user.currentDay || 1)) || (isAdmin && dayNum !== (session.user.currentDay || 1));
    var jstClock = getJstClockInfo_();
    if (!isAdmin && !isReviewDay && jstClock.effectiveHour < MEAL_OPEN_HOURS.ASAGOHAN) {
      return { ok: false, error: 'Asagohan (Makan Pagi) dibuka mulai pukul 05:00 JST. Sekarang pukul ' + jstClock.hhmm + ' JST.' };
    }
    var todayJST = getStudyDateJST_();
    recordUserPresence_(session.user, 'Belajar Asagohan (Day ' + dayNum + ')');
    var allKotoba = loadAllKotoba_();
    var dayKotoba = getDayKotobaList_(allKotoba, dayNum, session.user.targetLevel || 'ALL');
    var progressMap = buildUserProgressMap_(session.user.email);
    var savedState = getSessionStateForUser_(session.user.email, todayJST, dayNum);

    var flashcards = [];
    var allQuestions = [];
    var fiveDirs = ['kanji_hira', 'kanji_arti', 'hira_arti', 'arti_kanji', 'arti_hira'];

    for (var i = 0; i < dayKotoba.length; i++) {
      var card = dayKotoba[i];
      var prog = progressMap['Kotoba:' + card.itemId];
      flashcards.push({
        itemType: 'Kotoba',
        itemId: card.itemId,
        kanji: card.kanji,
        hiragana: card.hiragana,
        arti: card.arti,
        contoh: card.contoh,
        level: card.level,
        dayNumber: card.dayNumber,
        srsStage: prog ? prog.srsStage : 0,
        intervalDays: prog ? prog.intervalDays : 0,
        failCount: prog ? prog.failCount : 0,
        status: prog ? prog.status : 'New',
        isHardMarked: Boolean(prog && prog.isHardMarked)
      });

      // 5 Arah Terpadu (Porsi Normal + Omori digabung sekaligus)
      for (var d = 0; d < fiveDirs.length; d++) {
        allQuestions.push(buildKotobaMcqQuestion_(card, fiveDirs[d], allKotoba, false));
      }
    }

    // Acak menyeluruh (Fisher-Yates) + validasi anti-berurutan berdasarkan itemId
    allQuestions = shuffleAntiConsecutive_(allQuestions);

    return {
      ok: true,
      stage: 'Asagohan',
      dayNumber: dayNum,
      isReviewDay: isReviewDay,
      sessionDate: todayJST,
      flashcards: flashcards,
      allQuestions: allQuestions,
      savedState: savedState,
      zeroDue: flashcards.length === 0
    };
  } catch (err) {
    return { ok: false, error: err.message || 'Gagal membuka Asagohan (Makan Pagi).' };
  }
}

/**
 * Helper Internal: Upsert UserProgress (16 kolom v2.3, mempertahankan IsHardMark) dalam LockService
 */
function upsertProgressV2Locked_(sheet, rows, email, itemType, itemId, autoRes, todayJST, nowJST) {
  var cleanEmail = String(email).toLowerCase().trim();
  var foundIdx = -1;
  var existingId = '';
  var existingHardMark = 'FALSE';

  for (var i = 0; i < rows.length; i++) {
    var r = rows[i];
    if (
      String(r[COL_PROGRESS.EMAIL] || '').toLowerCase().trim() === cleanEmail &&
      r[COL_PROGRESS.ITEM_TYPE] === itemType &&
      r[COL_PROGRESS.ITEM_ID] === itemId
    ) {
      foundIdx = i + 2;
      existingId = r[COL_PROGRESS.PROGRESS_ID];
      existingHardMark = parseBoolStr_(r[COL_PROGRESS.IS_HARD_MARK]) ? 'TRUE' : 'FALSE';
      break;
    }
  }

  var rowValues = [
    existingId || generateNextId_(sheet, COL_PROGRESS.PROGRESS_ID, 'PRG', getYearMonthJST_()),
    cleanEmail,
    itemType,
    itemId,
    autoRes.srsStage,
    autoRes.nextReview,
    autoRes.status,
    todayJST,
    nowJST,
    autoRes.intervalDays,
    autoRes.failCount,
    autoRes.rating,
    autoRes.weaknessScore,
    autoRes.avgResponseMs,
    autoRes.attemptCount,
    existingHardMark
  ];

  if (foundIdx !== -1) {
    sheet.getRange(foundIdx, 1, 1, 16).setValues([rowValues]);
    rows[foundIdx - 2] = rowValues.map(String);
  } else {
    sheet.appendRow(rowValues);
    rows.push(rowValues.map(String));
  }
}

/**
 * Helper Internal: Menerapkan batch review otomatis ke UserProgress (16 kolom) dalam LockService
 */
function applyAutoReviewBatchLocked_(email, batchReviews, todayJST, nowJST) {
  if (!Array.isArray(batchReviews) || batchReviews.length === 0) return [];

  var progSheet = ensureSheetReady_(SHEET_NAMES.PROGRESS);
  var lastRow = progSheet.getLastRow();
  var rows = lastRow > 1 ? progSheet.getRange(2, 1, lastRow - 1, 16).getDisplayValues() : [];
  var cleanEmail = String(email).toLowerCase().trim();
  var results = [];

  for (var i = 0; i < batchReviews.length; i++) {
    var rev = batchReviews[i];
    if (!rev || (rev.itemType !== 'Kotoba' && rev.itemType !== 'Bunpou') || !rev.itemId) continue;

    var currentProg = null;
    for (var j = 0; j < rows.length; j++) {
      if (
        String(rows[j][COL_PROGRESS.EMAIL] || '').toLowerCase().trim() === cleanEmail &&
        rows[j][COL_PROGRESS.ITEM_TYPE] === rev.itemType &&
        rows[j][COL_PROGRESS.ITEM_ID] === rev.itemId
      ) {
        currentProg = {
          srsStage: parseInt(rows[j][COL_PROGRESS.SRS_STAGE], 10) || 0,
          intervalDays: parseInt(rows[j][COL_PROGRESS.INTERVAL_DAYS], 10) || 0,
          failCount: parseInt(rows[j][COL_PROGRESS.FAIL_COUNT], 10) || 0,
          avgResponseMs: parseInt(rows[j][COL_PROGRESS.AVG_RESPONSE_MS], 10) || 0,
          attemptCount: parseInt(rows[j][COL_PROGRESS.ATTEMPT_COUNT], 10) || 0
        };
        break;
      }
    }

    var autoRes = computeAutoSrs_(
      rev.itemType,
      currentProg,
      Boolean(rev.isCorrect),
      rev.responseTimeMs,
      Boolean(rev.wasRetried),
      todayJST
    );
    upsertProgressV2Locked_(progSheet, rows, cleanEmail, rev.itemType, String(rev.itemId), autoRes, todayJST, nowJST);
    results.push({ itemId: rev.itemId, rating: autoRes.rating, intervalDays: autoRes.intervalDays });
  }
  return results;
}

/**
 * API: Simpan Checkpoint Cicilan Asagohan (Makan Pagi) + Batch Review Otomatis
 * Jika payload.markAsagohanDone === true: menuntaskan Makan Pagi & membuka Hirugohan/Modul Baru!
 */
function apiSaveAsagohanCheckpoint(clientToken, payload) {
  try {
    var session = requireAuth_(clientToken);
    var isAdmin = (session.user.role === 'Admin');
    var todayJST = getStudyDateJST_();
    if (!payload || payload.sessionDate !== todayJST) {
      return { ok: false, dateRolledOver: true, error: 'Hari belajar sudah berganti (05:00 JST). Silakan segarkan Meja Makan.' };
    }

    var dayNum = resolveAllowedDay_(session.user, payload.dayNumber);
    var lock = LockService.getScriptLock();
    lock.waitLock(15000);
    var xpAwarded = 0;

    try {
      var now = getNowJST_();

      // 1. Proses batch jawaban SRS otomatis (jika ada)
      if (Array.isArray(payload.batchReviews) && payload.batchReviews.length > 0) {
        applyAutoReviewBatchLocked_(session.user.email, payload.batchReviews, todayJST, now);
      }

      // 2. Simpan checkpoint ke tab SessionState agar bisa dicicil kapan saja
      var sessSheet = ensureSheetReady_(SHEET_NAMES.SESSIONSTATE);
      var existing = getSessionStateForUser_(session.user.email, todayJST, dayNum);
      var stateValues = [
        existing.stateId || generateNextId_(sessSheet, COL_SESSION.STATE_ID, 'SES', getYearMonthDayJST_()),
        session.user.email,
        todayJST,
        dayNum,
        String(payload.phase || 'flashcard'),
        JSON.stringify(Array.isArray(payload.flashDoneIds) ? payload.flashDoneIds : []),
        JSON.stringify(Array.isArray(payload.mcqDoneKeys) ? payload.mcqDoneKeys : []),
        payload.omoriEnabled ? 'TRUE' : 'FALSE',
        JSON.stringify(Array.isArray(payload.omoriDoneKeys) ? payload.omoriDoneKeys : []),
        now
      ];

      if (existing.rowIndex !== -1) {
        sessSheet.getRange(existing.rowIndex, 1, 1, 10).setValues([stateValues]);
      } else {
        sessSheet.appendRow(stateValues);
      }

      // 3. Jika Makan Pagi tuntas (khusus Day aktif) atau ada akumulasi durasi belajar, catat di DailyLog (12 kolom)
      var isReviewDay = (dayNum < (session.user.currentDay || 1)) || (isAdmin && dayNum !== (session.user.currentDay || 1));
      var shouldMarkDone = Boolean(payload.markAsagohanDone) && !isReviewDay;
      var elapsedMins = Math.max(0, Math.min(180, parseInt(payload.elapsedMinutes, 10) || 0));
      if (shouldMarkDone || elapsedMins > 0) {
        var daily = getUserDailySummary_(session.user.email, session.user.lastCompletedDayDate);
        var logSheet = ensureSheetReady_(SHEET_NAMES.DAILYLOG);
        var asaDone = daily.todayLog.asagohanDone;
        var hiruDone = daily.todayLog.hirugohanDone;
        var banDone = daily.todayLog.bangohanDone;
        var todayXP = daily.todayLog.todayXP;
        var streak = daily.activeStreak;
        var totalMins = (daily.todayLog.studyMinutes || 0) + elapsedMins;

        if (shouldMarkDone && !asaDone) {
          asaDone = true;
          xpAwarded += XP_REWARDS.ASAGOHAN;
          todayXP += XP_REWARDS.ASAGOHAN;
        }

        if (daily.todayLog.rowIndex !== -1) {
          logSheet.getRange(daily.todayLog.rowIndex, 1, 1, 12).setValues([[
            daily.todayLog.logId, todayJST, session.user.email,
            asaDone ? 'TRUE' : 'FALSE',
            hiruDone ? 'TRUE' : 'FALSE',
            banDone ? 'TRUE' : 'FALSE',
            todayXP, streak, now,
            daily.todayLog.hirugohanScore || 0,
            daily.todayLog.bangohanScore || 0,
            totalMins
          ]]);
        } else {
          var newLogId = generateNextId_(logSheet, COL_DAILYLOG.LOG_ID, 'LOG', getYearMonthDayJST_());
          logSheet.appendRow([
            newLogId, todayJST, session.user.email,
            asaDone ? 'TRUE' : 'FALSE',
            hiruDone ? 'TRUE' : 'FALSE',
            banDone ? 'TRUE' : 'FALSE',
            todayXP, streak, now, 0, 0, totalMins
          ]);
        }
      }

      SpreadsheetApp.flush();
      clearExecutionMemo_();
    } finally {
      lock.releaseLock();
    }

    return {
      ok: true,
      xpAwarded: xpAwarded,
      dashboard: payload.includeDashboard ? buildDashboardPayload_(session.user, dayNum) : null
    };
  } catch (err) {
    return { ok: false, error: err.message || 'Gagal menyimpan progres cicilan Asagohan.' };
  }
}

/**
 * API: Memulai Tahap 2 — Hirugohan (Latihan Soal Siang Sesi = "SIANG" dari QuizHarian)
 * 10-15 soal (PARTIKEL, UBAH_BENTUK, BINTANG_JLPT ★), syarat lulus >= 80%.
 */
function apiStartHirugohan(clientToken, requestedDay) {
  try {
    var session = requireAuth_(clientToken);
    var isAdmin = (session.user.role === 'Admin');
    var dayNum = resolveAllowedDay_(session.user, requestedDay);
    var isReviewDay = (dayNum < (session.user.currentDay || 1)) || (isAdmin && dayNum !== (session.user.currentDay || 1));
    var daily = getUserDailySummary_(session.user.email, session.user.lastCompletedDayDate);
    if (!isAdmin && !isReviewDay && !daily.activeDayAsaDone) {
      return { ok: false, error: 'Modul pelajaran baru terkunci! Tuntaskan Makan Pagi (Asagohan) terlebih dahulu.' };
    }
    var jstClock = getJstClockInfo_();
    if (!isAdmin && !isReviewDay && !daily.activeDayHiruDone && jstClock.effectiveHour < MEAL_OPEN_HOURS.HIRUGOHAN) {
      return { ok: false, error: 'Hirugohan dibuka mulai pukul 12:00 JST. Sekarang pukul ' + jstClock.hhmm + ' JST — sambil menunggu, Anda bisa buka Deck Ngemil!' };
    }

    var targetLevel = session.user.targetLevel || 'ALL';
    recordUserPresence_(session.user, 'Latihan Hirugohan (Day ' + dayNum + ')');
    var progressMap = buildUserProgressMap_(session.user.email);
    var allBunpou = loadAllBunpou_();
    var dayBunpouRaw = getDayBunpouList_(allBunpou, dayNum, targetLevel);
    var bunpouList = [];
    for (var b = 0; b < dayBunpouRaw.length; b++) {
      var bn = dayBunpouRaw[b];
      var bProg = progressMap['Bunpou:' + bn.itemId];
      bunpouList.push({
        itemType: 'Bunpou',
        itemId: bn.itemId,
        pola: bn.pola,
        penjelasan: bn.penjelasan,
        contoh1: bn.contoh1,
        contoh2: bn.contoh2,
        level: bn.level,
        dayNumber: bn.dayNumber,
        isHardMarked: Boolean(bProg && bProg.isHardMarked)
      });
    }

    var allQuiz = loadAllQuizHarian_();
    var daySiang = getDayQuizList_(allQuiz, dayNum, 'SIANG', targetLevel);
    var selected = shuffleArray_(daySiang).slice(0, 15);
    var tipeLabels = {
      'PARTIKEL': 'Partikel Rumpang',
      'UBAH_BENTUK': 'Ubah Bentuk Kalimat',
      'BINTANG_JLPT': 'Susun Kalimat JLPT ★'
    };

    var questions = [];
    for (var i = 0; i < selected.length; i++) {
      var q = selected[i];
      questions.push({
        qKey: q.id,
        id: q.id,
        tipe: q.tipe,
        tipeLabel: tipeLabels[q.tipe] || q.tipe,
        pertanyaan: q.pertanyaan,
        options: q.options,
        answerText: q.answerText,
        pembahasan: q.pembahasan,
        level: q.level
      });
    }

    return {
      ok: true,
      stage: 'Hirugohan',
      dayNumber: dayNum,
      isReviewDay: isReviewDay,
      sessionDate: daily.todayJST,
      minScore: BANGOHAN_MIN_SCORE,
      bunpouList: bunpouList,
      questions: questions
    };
  } catch (err) {
    return { ok: false, error: err.message || 'Gagal membuka Latihan Soal Siang (Hirugohan).' };
  }
}

/**
 * API: Submit Hasil Latihan Soal Siang (Hirugohan)
 * Syarat Lulus: scorePercent >= 80%. Jika lulus -> HirugohanDone = TRUE & buka kunci Bangohan (18:00 JST).
 */
function apiSubmitHirugohan(clientToken, payload) {
  try {
    var session = requireAuth_(clientToken);
    var isAdmin = (session.user.role === 'Admin');
    var todayJST = getStudyDateJST_();
    if (!payload || payload.sessionDate !== todayJST) {
      return { ok: false, dateRolledOver: true, error: 'Hari belajar sudah berganti (05:00 JST). Silakan segarkan Meja Makan.' };
    }

    var dayNum = resolveAllowedDay_(session.user, payload.dayNumber);
    var isReviewDay = (dayNum < (session.user.currentDay || 1)) || (isAdmin && dayNum !== (session.user.currentDay || 1));
    var scorePercent = Math.max(0, Math.min(100, parseInt(payload.scorePercent, 10) || 0));
    var passed = scorePercent >= BANGOHAN_MIN_SCORE;

    var lock = LockService.getScriptLock();
    lock.waitLock(15000);
    var xpAwarded = 0;
    try {
      var daily = getUserDailySummary_(session.user.email, session.user.lastCompletedDayDate);
      if (!isAdmin && !isReviewDay && !daily.activeDayAsaDone) {
        return { ok: false, error: 'Makan Pagi (Asagohan) belum tuntas.' };
      }
      if (!isAdmin && !isReviewDay && !daily.activeDayHiruDone && getJstClockInfo_().effectiveHour < MEAL_OPEN_HOURS.HIRUGOHAN) {
        return { ok: false, error: 'Hirugohan baru dibuka pukul 12:00 JST.' };
      }
      var now = getNowJST_();
      var logSheet = ensureSheetReady_(SHEET_NAMES.DAILYLOG);
      var elapsedMins = Math.max(0, Math.min(180, parseInt(payload.elapsedMinutes, 10) || 0));
      var totalMins = (daily.todayLog.studyMinutes || 0) + elapsedMins;

      if (isReviewDay) {
        // Mode Review Day Lalu: catat durasi belajar saja tanpa mengubah gating/XP Day aktif
        if (elapsedMins > 0) {
          if (daily.todayLog.rowIndex !== -1) {
            logSheet.getRange(daily.todayLog.rowIndex, COL_DAILYLOG.STUDY_MINUTES + 1).setValue(totalMins);
            logSheet.getRange(daily.todayLog.rowIndex, COL_DAILYLOG.UPDATED_AT + 1).setValue(now);
          } else {
            var revLogId = generateNextId_(logSheet, COL_DAILYLOG.LOG_ID, 'LOG', getYearMonthDayJST_());
            logSheet.appendRow([revLogId, todayJST, session.user.email, 'FALSE', 'FALSE', 'FALSE', 0, daily.activeStreak, now, 0, 0, totalMins]);
          }
        }
      } else {
        var hiruDone = daily.todayLog.hirugohanDone;
        var todayXP = daily.todayLog.todayXP;
        var bestScore = Math.max(daily.todayLog.hirugohanScore || 0, scorePercent);

        if (passed && !hiruDone) {
          hiruDone = true;
          xpAwarded = XP_REWARDS.HIRUGOHAN;
          todayXP += xpAwarded;
        }

        if (daily.todayLog.rowIndex !== -1) {
          logSheet.getRange(daily.todayLog.rowIndex, 1, 1, 12).setValues([[
            daily.todayLog.logId, todayJST, session.user.email,
            'TRUE',
            hiruDone ? 'TRUE' : 'FALSE',
            daily.todayLog.bangohanDone ? 'TRUE' : 'FALSE',
            todayXP, daily.activeStreak, now,
            bestScore,
            daily.todayLog.bangohanScore || 0,
            totalMins
          ]]);
        } else {
          var newLogId = generateNextId_(logSheet, COL_DAILYLOG.LOG_ID, 'LOG', getYearMonthDayJST_());
          logSheet.appendRow([
            newLogId, todayJST, session.user.email,
            'TRUE', hiruDone ? 'TRUE' : 'FALSE', 'FALSE',
            todayXP, daily.activeStreak, now, bestScore, 0, totalMins
          ]);
        }
      }

      SpreadsheetApp.flush();
      clearExecutionMemo_();
    } finally {
      lock.releaseLock();
    }

    return {
      ok: true,
      isReviewDay: isReviewDay,
      passed: passed,
      scorePercent: scorePercent,
      xpAwarded: xpAwarded,
      dashboard: buildDashboardPayload_(session.user, dayNum)
    };
  } catch (err) {
    return { ok: false, error: err.message || 'Gagal menyimpan hasil Hirugohan.' };
  }
}

/**
 * API: Memulai Tahap 3 — Bangohan (Evaluasi Kontekstual Sesi="MALAM" + Menu Ulang / Leftovers)
 * Wajib tervalidasi HirugohanDone == TRUE DAN pukul >= 18:00 JST!
 */
function apiStartBangohan(clientToken, requestedDay) {
  try {
    var session = requireAuth_(clientToken);
    var isAdmin = (session.user.role === 'Admin');
    var dayNum = resolveAllowedDay_(session.user, requestedDay);
    var isReviewDay = (dayNum < (session.user.currentDay || 1)) || (isAdmin && dayNum !== (session.user.currentDay || 1));
    var daily = getUserDailySummary_(session.user.email, session.user.lastCompletedDayDate);
    if (!isAdmin && !isReviewDay && !daily.activeDayHiruDone) {
      return { ok: false, error: 'Bangohan masih terkunci! Lulus Hirugohan (>= 80%) terlebih dahulu.' };
    }
    var jstClock = getJstClockInfo_();
    if (!isAdmin && !isReviewDay && jstClock.effectiveHour < MEAL_OPEN_HOURS.BANGOHAN) {
      return { ok: false, error: 'Bangohan dibuka mulai pukul 18:00 JST. Sekarang pukul ' + jstClock.hhmm + ' JST — sambil menunggu, Anda bisa buka Deck Ngemil!' };
    }

    var todayJST = daily.todayJST;
    recordUserPresence_(session.user, 'Evaluasi Bangohan (Day ' + dayNum + ')');
    var targetLevel = session.user.targetLevel || 'ALL';
    var progressMap = buildUserProgressMap_(session.user.email);
    var allKotoba = loadAllKotoba_();
    var allQuiz = loadAllQuizHarian_();
    var dayMalam = getDayQuizList_(allQuiz, dayNum, 'MALAM', targetLevel);

    var tipeLabels = {
      'KONTEKS': 'Konteks Kosakata',
      'BACA_KANJI': 'Baca Kanji Dalam Kalimat'
    };

    var malamQuestions = [];
    var shuffledMalam = shuffleArray_(dayMalam);
    for (var i = 0; i < shuffledMalam.length; i++) {
      var q = shuffledMalam[i];
      malamQuestions.push({
        qKey: q.id,
        id: q.id,
        isLeftover: false,
        tipe: q.tipe,
        tipeLabel: tipeLabels[q.tipe] || q.tipe,
        pertanyaan: q.pertanyaan,
        options: q.options,
        answerText: q.answerText,
        pembahasan: q.pembahasan,
        level: q.level
      });
    }

    // Integrasi Menu Ulang / Leftovers (5-10 kosakata FailCount > 0 atau AvgResponseMs > 3000 ms, patuh level)
    var leftoversQuestions = buildLeftoversQuestions_(todayJST, allKotoba, progressMap, targetLevel);
    var allQuestions = malamQuestions.concat(leftoversQuestions);

    return {
      ok: true,
      stage: 'Bangohan',
      dayNumber: dayNum,
      isReviewDay: isReviewDay,
      sessionDate: todayJST,
      minScore: BANGOHAN_MIN_SCORE,
      hirugohanScore: daily.todayLog.hirugohanScore || 0,
      quizCount: malamQuestions.length,
      leftoversCount: leftoversQuestions.length,
      questions: allQuestions
    };
  } catch (err) {
    return { ok: false, error: err.message || 'Gagal menyiapkan Evaluasi Bangohan.' };
  }
}

/**
 * API: Check-out Harian Bangohan
 * Jika nilai akhir >= 80%:
 * - Naikkan CurrentDay (+1) & tambah Streak (+1) di tab Users & DailyLog
 * - Simpan BangohanScore & kembalikan ringkasan Skor Siang & Malam untuk layar "KENYANG!"
 */
function apiSubmitBangohan(clientToken, payload) {
  try {
    var session = requireAuth_(clientToken);
    var isAdmin = (session.user.role === 'Admin');
    var todayJST = getStudyDateJST_();
    if (!payload || payload.sessionDate !== todayJST) {
      return { ok: false, dateRolledOver: true, error: 'Hari belajar sudah berganti (05:00 JST). Silakan kembali ke Meja Makan.' };
    }

    var dayNum = resolveAllowedDay_(session.user, payload.dayNumber);
    var isReviewDay = (dayNum < (session.user.currentDay || 1)) || (isAdmin && dayNum !== (session.user.currentDay || 1));
    var scorePercent = Math.max(0, Math.min(100, parseInt(payload.scorePercent, 10) || 0));
    var passed = scorePercent >= BANGOHAN_MIN_SCORE;

    var lock = LockService.getScriptLock();
    lock.waitLock(15000);
    var xpAwarded = 0;
    var finalStreak = 0;
    var unlockedNextDay = false;
    var newCurrentDay = session.user.currentDay || 1;
    var siangScore = 0;

    try {
      var daily = getUserDailySummary_(session.user.email, session.user.lastCompletedDayDate);
      if (!isAdmin && !isReviewDay && !daily.activeDayHiruDone) {
        return { ok: false, error: 'Bangohan belum terbuka. Lulus Hirugohan dulu.' };
      }
      if (!isAdmin && !isReviewDay && getJstClockInfo_().effectiveHour < MEAL_OPEN_HOURS.BANGOHAN) {
        return { ok: false, error: 'Bangohan baru dibuka pukul 18:00 JST.' };
      }

      siangScore = daily.todayLog.hirugohanScore || 0;
      finalStreak = daily.activeStreak || 0;
      var now = getNowJST_();

      // Update UserProgress untuk soal Menu Ulang / Leftovers
      if (Array.isArray(payload.batchReviews) && payload.batchReviews.length > 0) {
        applyAutoReviewBatchLocked_(session.user.email, payload.batchReviews, todayJST, now);
      }

      var logSheet = ensureSheetReady_(SHEET_NAMES.DAILYLOG);
      var elapsedMins = Math.max(0, Math.min(180, parseInt(payload.elapsedMinutes, 10) || 0));
      var totalMins = (daily.todayLog.studyMinutes || 0) + elapsedMins;

      if (isReviewDay) {
        // Mode Review Day Lalu: simpan durasi belajar saja tanpa mengubah CurrentDay/Streak/XP hari aktif
        if (elapsedMins > 0) {
          if (daily.todayLog.rowIndex !== -1) {
            logSheet.getRange(daily.todayLog.rowIndex, COL_DAILYLOG.STUDY_MINUTES + 1).setValue(totalMins);
            logSheet.getRange(daily.todayLog.rowIndex, COL_DAILYLOG.UPDATED_AT + 1).setValue(now);
          } else {
            var revBanLogId = generateNextId_(logSheet, COL_DAILYLOG.LOG_ID, 'LOG', getYearMonthDayJST_());
            logSheet.appendRow([revBanLogId, todayJST, session.user.email, 'FALSE', 'FALSE', 'FALSE', 0, daily.activeStreak, now, 0, 0, totalMins]);
          }
        }
      } else {
        var alreadyDone = daily.todayLog.bangohanDone;
        var todayXP = daily.todayLog.todayXP;
        var bestBanScore = Math.max(daily.todayLog.bangohanScore || 0, scorePercent);

        if (passed) {
          if (!alreadyDone) {
            xpAwarded = XP_REWARDS.BANGOHAN;
            todayXP += xpAwarded;
            finalStreak = daily.yesterdayStreak + 1;
          } else {
            finalStreak = daily.todayLog.streak || (daily.yesterdayStreak + 1);
          }

          if (daily.todayLog.rowIndex !== -1) {
            logSheet.getRange(daily.todayLog.rowIndex, 1, 1, 12).setValues([[
              daily.todayLog.logId, todayJST, session.user.email,
              'TRUE', 'TRUE', 'TRUE',
              todayXP, finalStreak, now,
              siangScore, bestBanScore, totalMins
            ]]);
          } else {
            var newLogId = generateNextId_(logSheet, COL_DAILYLOG.LOG_ID, 'LOG', getYearMonthDayJST_());
            logSheet.appendRow([newLogId, todayJST, session.user.email, 'TRUE', 'TRUE', 'TRUE', todayXP, finalStreak, now, siangScore, bestBanScore, totalMins]);
          }

          // Update CurrentDay (+1) & Streak di tab Users
          var userRecord = findUserByEmail_(session.user.email);
          if (userRecord) {
            var userSheet = ensureSheetReady_(SHEET_NAMES.USERS);
            userSheet.getRange(userRecord.rowIndex, COL_USERS.STREAK + 1).setValue(finalStreak);
            if (dayNum === userRecord.currentDay) {
              newCurrentDay = userRecord.currentDay + 1;
              userSheet.getRange(userRecord.rowIndex, COL_USERS.CURRENT_DAY + 1).setValue(newCurrentDay);
              userSheet.getRange(userRecord.rowIndex, COL_USERS.LAST_DAY_DATE + 1).setValue(todayJST);
              unlockedNextDay = true;
            }
          }
        } else {
          // Belum lulus (< 80%): simpan skor terakhir & menit belajar tanpa menaikkan CurrentDay/Streak
          if (daily.todayLog.rowIndex !== -1) {
            logSheet.getRange(daily.todayLog.rowIndex, COL_DAILYLOG.BANGOHAN_SCORE + 1).setValue(bestBanScore);
            logSheet.getRange(daily.todayLog.rowIndex, COL_DAILYLOG.STUDY_MINUTES + 1).setValue(totalMins);
          }
        }
      }

      SpreadsheetApp.flush();
      clearExecutionMemo_();
    } finally {
      lock.releaseLock();
    }

    session.user.currentDay = newCurrentDay;
    if (passed && !isReviewDay) session.user.streak = finalStreak;
    return {
      ok: true,
      isReviewDay: isReviewDay,
      passed: passed,
      scorePercent: scorePercent,
      hirugohanScore: siangScore,
      bangohanScore: scorePercent,
      xpAwarded: xpAwarded,
      newStreak: finalStreak,
      unlockedNextDay: unlockedNextDay,
      newCurrentDay: newCurrentDay,
      user: session.user,
      dashboard: buildDashboardPayload_(session.user, isReviewDay ? dayNum : newCurrentDay)
    };
  } catch (err) {
    return { ok: false, error: err.message || 'Gagal menyimpan Check-out Bangohan.' };
  }
}

/**
 * ============================================================================
 * API: LEADERBOARD XP (Papan Peringkat Pengguna — Privasi Aman Tanpa Email)
 * scope: 'all' (Total XP Kumulatif) | 'today' (XP Hari Ini JST)
 * ============================================================================
 */
function apiGetLeaderboard(clientToken, scope) {
  try {
    var session = requireAuth_(clientToken);
    var mode = (scope === 'today') ? 'today' : 'all';
    var todayJST = getStudyDateJST_();
    var yesterdayJST = getYesterdayStudyDateJST_();

    var userRows = getSheetRowsDisplay_(SHEET_NAMES.USERS);
    var logRows = getSheetRowsDisplay_(SHEET_NAMES.DAILYLOG);
    var progRows = getSheetRowsDisplay_(SHEET_NAMES.PROGRESS);

    // Agregasi XP & Streak per email
    var xpAllMap = {};
    var xpTodayMap = {};
    var todayStreakMap = {};
    var yestStreakMap = {};

    for (var i = 0; i < logRows.length; i++) {
      var lr = logRows[i];
      var em = String(lr[COL_DAILYLOG.EMAIL] || '').toLowerCase().trim();
      if (!em) continue;
      var tgl = String(lr[COL_DAILYLOG.TANGGAL] || '').trim();
      var xp = parseInt(lr[COL_DAILYLOG.TOTAL_XP], 10) || 0;
      xpAllMap[em] = (xpAllMap[em] || 0) + xp;

      if (tgl === todayJST) {
        xpTodayMap[em] = (xpTodayMap[em] || 0) + xp;
        if (parseBoolStr_(lr[COL_DAILYLOG.BANGOHAN])) {
          todayStreakMap[em] = parseInt(lr[COL_DAILYLOG.STREAK], 10) || 0;
        }
      } else if (tgl === yesterdayJST && parseBoolStr_(lr[COL_DAILYLOG.BANGOHAN])) {
        yestStreakMap[em] = parseInt(lr[COL_DAILYLOG.STREAK], 10) || 0;
      }
    }

    // Agregasi jumlah Mastered per email
    var masteredMap = {};
    for (var p = 0; p < progRows.length; p++) {
      var pr = progRows[p];
      if (String(pr[COL_PROGRESS.STATUS] || '').trim() === 'Mastered') {
        var pem = String(pr[COL_PROGRESS.EMAIL] || '').toLowerCase().trim();
        masteredMap[pem] = (masteredMap[pem] || 0) + 1;
      }
    }

    var myEmail = session.user.email;
    var entries = [];
    for (var u = 0; u < userRows.length; u++) {
      var ur = userRows[u];
      var uEmail = String(ur[COL_USERS.EMAIL] || '').toLowerCase().trim();
      if (!uEmail) continue;
      var uRole = String(ur[COL_USERS.ROLE] || 'Learner').trim();
      var uStatus = String(ur[COL_USERS.ACCOUNT_STATUS] || 'Active').trim();
      // Sembunyikan akun Admin dan akun yang diblokir dari Papan Peringkat siswa
      if (uRole === 'Admin' || uStatus === 'Blocked') continue;

      var streak = todayStreakMap.hasOwnProperty(uEmail) ? todayStreakMap[uEmail] : (yestStreakMap[uEmail] || 0);
      var xpVal = (mode === 'today') ? (xpTodayMap[uEmail] || 0) : (xpAllMap[uEmail] || 0);

      entries.push({
        displayName: ur[COL_USERS.NAME] || 'Pembelajar',
        currentDay: parseDayNum_(ur[COL_USERS.CURRENT_DAY]),
        streak: streak,
        mastered: masteredMap[uEmail] || 0,
        xp: xpVal,
        totalXP: xpAllMap[uEmail] || 0,
        todayXP: xpTodayMap[uEmail] || 0,
        isCurrentUser: (uEmail === myEmail)
      });
    }

    entries.sort(function (a, b) {
      if (b.xp !== a.xp) return b.xp - a.xp;
      if (b.streak !== a.streak) return b.streak - a.streak;
      if (b.mastered !== a.mastered) return b.mastered - a.mastered;
      return b.currentDay - a.currentDay;
    });

    var myRank = 0;
    for (var r = 0; r < entries.length; r++) {
      entries[r].rank = r + 1;
      if (entries[r].isCurrentUser) myRank = r + 1;
    }

    return {
      ok: true,
      scope: mode,
      todayJST: todayJST,
      totalUsers: entries.length,
      myRank: myRank,
      entries: entries
    };
  } catch (err) {
    return { ok: false, error: err.message || 'Gagal memuat papan peringkat.' };
  }
}

/**
 * ============================================================================
 * API: DECK NGEMIL (おやつ) & DECK PEDAS (激辛) — PILIHAN GANDA 5 ARAH (v2.3)
 * - onlyHard = false -> Deck Ngemil (semua materi yang sudah dipelajari)
 * - onlyHard = true  -> Deck Pedas (khusus materi yang ditandai susah / IsHardMark)
 * Terbuka 24 jam, tidak menggeser jadwal SRS resmi (cap 19 hari).
 * ============================================================================
 */
function apiStartNgemil(clientToken, filterType, sortMode, onlyHard) {
  try {
    var session = requireAuth_(clientToken);
    var isHardOnly = Boolean(onlyHard);
    var typeFilter = (filterType === 'Kotoba' || filterType === 'Bunpou') ? filterType : 'ALL';
    var sort = (sortMode === 'random') ? 'random' : 'weakest';

    var todayJST = getStudyDateJST_();
    recordUserPresence_(session.user, isHardOnly ? 'Latihan Deck Pedas' : 'Latihan Deck Ngemil');
    var currentDay = session.user.currentDay || 1;
    var targetLevel = session.user.targetLevel || 'ALL';
    var progressMap = buildUserProgressMap_(session.user.email);
    var todaySess = getSessionStateForUser_(session.user.email, todayJST, currentDay);
    var flashDoneSet = {};
    for (var f = 0; f < todaySess.flashDoneIds.length; f++) {
      flashDoneSet[todaySess.flashDoneIds[f]] = true;
    }

    var fiveDirs = ['kanji_hira', 'kanji_arti', 'hira_arti', 'arti_kanji', 'arti_hira'];
    var cards = [];
    var kotobaCount = 0;
    var dueKotobaCount = 0;
    var bunpouCount = 0;

    if (typeFilter === 'ALL' || typeFilter === 'Kotoba') {
      var allKotoba = loadAllKotoba_();
      for (var i = 0; i < allKotoba.length; i++) {
        var k = allKotoba[i];
        if (targetLevel !== 'ALL' && k.level !== targetLevel) continue;
        var kProg = progressMap['Kotoba:' + k.itemId];
        var kMarked = Boolean(kProg && kProg.isHardMarked);
        var kLearned = Boolean(kProg || flashDoneSet[k.itemId] || k.dayNumber < currentDay);
        if (isHardOnly ? !kMarked : !kLearned) continue;

        kotobaCount++;
        var isDue = !kProg || (kProg.status !== 'Mastered' && (!kProg.nextReview || kProg.nextReview <= todayJST || kProg.failCount > 0 || kProg.srsStage <= 2));
        if (isDue) dueKotobaCount++;

        var kQuestions = [];
        for (var d = 0; d < fiveDirs.length; d++) {
          var mq = buildKotobaMcqQuestion_(k, fiveDirs[d], allKotoba, false);
          mq.srsStage = kProg ? kProg.srsStage : 0;
          mq.status = kProg ? kProg.status : 'Latihan';
          mq.isHardMarked = kMarked;
          kQuestions.push(mq);
        }

        cards.push({
          itemType: 'Kotoba',
          itemId: k.itemId,
          level: k.level,
          dayNumber: k.dayNumber,
          kanji: k.kanji,
          hiragana: k.hiragana,
          arti: k.arti,
          contoh: k.contoh,
          audioText: k.kanji,
          srsStage: kProg ? kProg.srsStage : 0,
          status: kProg ? kProg.status : 'Latihan',
          lastRating: kProg ? (kProg.lastRating || '') : '',
          weaknessScore: kProg ? kProg.weaknessScore : 2,
          isDue: isDue,
          isHardMarked: kMarked,
          questions: kQuestions
        });
      }
    }

    if (typeFilter === 'ALL' || typeFilter === 'Bunpou') {
      var allBunpou = loadAllBunpou_();
      for (var j = 0; j < allBunpou.length; j++) {
        var b = allBunpou[j];
        if (targetLevel !== 'ALL' && b.level !== targetLevel) continue;
        var bProg = progressMap['Bunpou:' + b.itemId];
        var bMarked = Boolean(bProg && bProg.isHardMarked);
        var bLearned = Boolean(bProg || b.dayNumber < currentDay);
        if (isHardOnly ? !bMarked : !bLearned) continue;

        bunpouCount++;
        var bq = buildBunpouMcqQuestion_(b, allBunpou, false);
        bq.srsStage = bProg ? bProg.srsStage : 0;
        bq.status = bProg ? bProg.status : 'Dipahami';
        bq.isHardMarked = bMarked;

        cards.push({
          itemType: 'Bunpou',
          itemId: b.itemId,
          level: b.level,
          dayNumber: b.dayNumber,
          pola: b.pola,
          penjelasan: b.penjelasan,
          contoh1: b.contoh1,
          contoh2: b.contoh2,
          audioText: b.contoh1,
          srsStage: bProg ? bProg.srsStage : 0,
          status: bProg ? bProg.status : 'Dipahami',
          lastRating: bProg ? (bProg.lastRating || '') : '',
          weaknessScore: bProg ? bProg.weaknessScore : 2,
          isHardMarked: bMarked,
          questions: [bq]
        });
      }
    }

    if (sort === 'random') {
      cards = shuffleArray_(cards);
    } else {
      cards.sort(function (a, b) {
        if (b.weaknessScore !== a.weaknessScore) return b.weaknessScore - a.weaknessScore;
        return a.srsStage - b.srsStage;
      });
    }

    return {
      ok: true,
      onlyHard: isHardOnly,
      filterType: typeFilter,
      sortMode: sort,
      kotobaCount: kotobaCount,
      dueKotobaCount: dueKotobaCount,
      bunpouCount: bunpouCount,
      totalCards: cards.length,
      cards: cards
    };
  } catch (err) {
    return { ok: false, error: err.message || 'Gagal membuka Deck latihan.' };
  }
}

/**
 * ============================================================================
 * API: TOGGLE TANDA KOTOBA SUSAH -> DECK PEDAS (激辛)
 * Menyimpan/melepas IsHardMark di UserProgress (Kolom P) tanpa mengubah SRS.
 * ============================================================================
 */
function apiToggleHardMark(clientToken, itemType, itemId, isHard) {
  try {
    var session = requireAuth_(clientToken);
    var cleanType = (itemType === 'Bunpou') ? 'Bunpou' : 'Kotoba';
    var cleanId = String(itemId || '').trim();
    if (!cleanId) return { ok: false, error: 'ItemID tidak valid.' };

    var markVal = Boolean(isHard) ? 'TRUE' : 'FALSE';
    var cleanEmail = session.user.email;
    var todayJST = getStudyDateJST_();
    recordUserPresence_(session.user, isHardOnly ? 'Latihan Deck Pedas' : 'Latihan Deck Ngemil');
    var nowJST = getNowJST_();

    var lock = LockService.getScriptLock();
    lock.waitLock(15000);
    try {
      var sheet = ensureSheetReady_(SHEET_NAMES.PROGRESS);
      var lastRow = sheet.getLastRow();
      var rows = lastRow > 1 ? sheet.getRange(2, 1, lastRow - 1, 16).getDisplayValues() : [];
      var foundRowIdx = -1;

      for (var i = 0; i < rows.length; i++) {
        if (
          String(rows[i][COL_PROGRESS.EMAIL] || '').toLowerCase().trim() === cleanEmail &&
          rows[i][COL_PROGRESS.ITEM_TYPE] === cleanType &&
          rows[i][COL_PROGRESS.ITEM_ID] === cleanId
        ) {
          foundRowIdx = i + 2;
          break;
        }
      }

      if (foundRowIdx !== -1) {
        sheet.getRange(foundRowIdx, COL_PROGRESS.IS_HARD_MARK + 1).setValue(markVal);
      } else {
        var newId = generateNextId_(sheet, COL_PROGRESS.PROGRESS_ID, 'PRG', getYearMonthJST_());
        sheet.appendRow([
          newId, cleanEmail, cleanType, cleanId,
          0, todayJST, 'New', '', nowJST,
          0, 0, '', 5, 0, 0, markVal
        ]);
      }
      SpreadsheetApp.flush();
      clearExecutionMemo_();
    } finally {
      lock.releaseLock();
    }

    return {
      ok: true,
      itemType: cleanType,
      itemId: cleanId,
      isHardMarked: Boolean(isHard)
    };
  } catch (err) {
    return { ok: false, error: err.message || 'Gagal menyimpan tanda Deck Pedas.' };
  }
}

/**
 * ============================================================================
 * API: CATAT DURASI BELAJAR (Menit) UNTUK DECK NGEMIL / DECK PEDAS
 * ============================================================================
 */
function apiLogStudyMinutes(clientToken, minutesDelta) {
  try {
    var session = requireAuth_(clientToken);
    var addMins = Math.max(1, Math.min(180, parseInt(minutesDelta, 10) || 1));
    var todayJST = getStudyDateJST_();
    recordUserPresence_(session.user, isHardOnly ? 'Latihan Deck Pedas' : 'Latihan Deck Ngemil');
    var now = getNowJST_();

    var lock = LockService.getScriptLock();
    lock.waitLock(15000);
    var updatedMins = addMins;
    try {
      var daily = getUserDailySummary_(session.user.email);
      var logSheet = ensureSheetReady_(SHEET_NAMES.DAILYLOG);
      updatedMins = (daily.todayLog.studyMinutes || 0) + addMins;

      if (daily.todayLog.rowIndex !== -1) {
        logSheet.getRange(daily.todayLog.rowIndex, COL_DAILYLOG.STUDY_MINUTES + 1).setValue(updatedMins);
        logSheet.getRange(daily.todayLog.rowIndex, COL_DAILYLOG.UPDATED_AT + 1).setValue(now);
      } else {
        var newLogId = generateNextId_(logSheet, COL_DAILYLOG.LOG_ID, 'LOG', getYearMonthDayJST_());
        logSheet.appendRow([
          newLogId, todayJST, session.user.email,
          'FALSE', 'FALSE', 'FALSE',
          0, daily.activeStreak, now, 0, 0, updatedMins
        ]);
      }
      SpreadsheetApp.flush();
      clearExecutionMemo_();
    } finally {
      lock.releaseLock();
    }

    return { ok: true, todayStudyMinutes: updatedMins };
  } catch (err) {
    return { ok: false, error: err.message || 'Gagal mencatat durasi belajar.' };
  }
}

/**
 * ============================================================================
 * HELPER & API: KALENDER KONSISTENSI & HEATMAP PRODUKTIVITAS JLPT (v2.3)
 * ============================================================================
 */
function buildCalendarPayload_(user, targetYear, targetMonth, preloadedDaily) {
  var todayJST = getTodayJST_();
  var tParts = String(todayJST).split('-');
  var year = parseInt(targetYear, 10) || parseInt(tParts[0], 10) || 2026;
  var month = parseInt(targetMonth, 10) || parseInt(tParts[1], 10) || 1;
  if (month < 1) { month = 12; year--; }
  if (month > 12) { month = 1; year++; }

  var monthPrefix = year + '-' + ('0' + month).slice(-2) + '-';
  var daysInMonth = new Date(Date.UTC(year, month, 0, 12, 0, 0)).getUTCDate();
  var firstDow = new Date(Date.UTC(year, month - 1, 1, 12, 0, 0)).getUTCDay(); // 0 = Min .. 6 = Sab

  var daily = preloadedDaily || getUserDailySummary_(user.email);
  var rows = getSheetRowsDisplay_(SHEET_NAMES.DAILYLOG);
  var cleanEmail = String(user.email).toLowerCase().trim();

  var daysMap = {};
  var activeDaysInMonth = 0;
  var totalMinutesInMonth = 0;
  var bestDayMinutes = 0;
  var mealsDoneInMonth = 0;
  var perfectDaysInMonth = 0;

  for (var i = 0; i < rows.length; i++) {
    var r = rows[i];
    if (String(r[COL_DAILYLOG.EMAIL] || '').toLowerCase().trim() !== cleanEmail) continue;
    var tgl = String(r[COL_DAILYLOG.TANGGAL] || '').trim();
    if (tgl.indexOf(monthPrefix) !== 0) continue;

    var asa = parseBoolStr_(r[COL_DAILYLOG.ASAGOHAN]);
    var hiru = parseBoolStr_(r[COL_DAILYLOG.HIRUGOHAN]);
    var ban = parseBoolStr_(r[COL_DAILYLOG.BANGOHAN]);
    var xp = parseInt(r[COL_DAILYLOG.TOTAL_XP], 10) || 0;
    var hScore = parseInt(r[COL_DAILYLOG.HIRUGOHAN_SCORE], 10) || 0;
    var bScore = parseInt(r[COL_DAILYLOG.BANGOHAN_SCORE], 10) || 0;
    var mins = parseInt(r[COL_DAILYLOG.STUDY_MINUTES], 10) || 0;

    var mealsCnt = (asa ? 1 : 0) + (hiru ? 1 : 0) + (ban ? 1 : 0);
    // Estimasi aman menit historis jika log lama v2.2 belum punya StudyMinutes
    if (mins === 0 && (mealsCnt > 0 || xp > 0)) {
      mins = (asa ? 15 : 0) + (hiru ? 12 : 0) + (ban ? 15 : 0);
    }

    var isActive = (mins > 0 || mealsCnt > 0 || xp > 0);
    var intensity = 0;
    if (isActive) {
      if (mins >= 80 || mealsCnt === 3) intensity = 4;
      else if (mins >= 40 || mealsCnt === 2) intensity = 3;
      else if (mins >= 15 || mealsCnt === 1) intensity = 2;
      else intensity = 1;
    }

    daysMap[tgl] = {
      tanggal: tgl,
      asagohanDone: asa,
      hirugohanDone: hiru,
      bangohanDone: ban,
      mealsCount: mealsCnt,
      totalXP: xp,
      hirugohanScore: hScore,
      bangohanScore: bScore,
      studyMinutes: mins,
      intensity: intensity
    };

    if (isActive) {
      activeDaysInMonth++;
      totalMinutesInMonth += mins;
      mealsDoneInMonth += mealsCnt;
      if (mins > bestDayMinutes) bestDayMinutes = mins;
      if (mealsCnt === 3) perfectDaysInMonth++;
    }
  }

  var jlptTargetDate = (user && user.jlptTargetDate) ? String(user.jlptTargetDate).trim() : getDefaultNextJlptDate_(todayJST);
  var daysUntilJlpt = diffDaysDateStr_(todayJST, jlptTargetDate);

  return {
    year: year,
    month: month,
    todayJST: todayJST,
    daysInMonth: daysInMonth,
    firstDow: firstDow,
    streak: daily.activeStreak || 0,
    activeDaysInMonth: activeDaysInMonth,
    totalMinutesInMonth: totalMinutesInMonth,
    avgMinutesPerActiveDay: activeDaysInMonth > 0 ? Math.round(totalMinutesInMonth / activeDaysInMonth) : 0,
    bestDayMinutes: bestDayMinutes,
    mealsDoneInMonth: mealsDoneInMonth,
    perfectDaysInMonth: perfectDaysInMonth,
    jlptTargetDate: jlptTargetDate,
    daysUntilJlpt: daysUntilJlpt,
    days: daysMap
  };
}

function apiGetCalendarStats(clientToken, year, month) {
  try {
    var session = requireAuth_(clientToken);
    return {
      ok: true,
      calendar: buildCalendarPayload_(session.user, year, month)
    };
  } catch (err) {
    return { ok: false, error: err.message || 'Gagal memuat kalender konsistensi.' };
  }
}

function apiUpdateJlptDate(clientToken, dateStr) {
  try {
    var session = requireAuth_(clientToken);
    var cleanDate = String(dateStr || '').trim();
    if (cleanDate && !/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
      return { ok: false, error: 'Format tanggal JLPT harus YYYY-MM-DD.' };
    }

    var lock = LockService.getScriptLock();
    lock.waitLock(15000);
    try {
      var found = findUserByEmail_(session.user.email);
      if (!found) return { ok: false, error: 'Pengguna tidak ditemukan.' };
      var sheet = ensureSheetReady_(SHEET_NAMES.USERS);
      sheet.getRange(found.rowIndex, COL_USERS.JLPT_TARGET_DATE + 1).setValue(cleanDate);
      SpreadsheetApp.flush();
      clearExecutionMemo_();
    } finally {
      lock.releaseLock();
    }

    session.user.jlptTargetDate = cleanDate;
    var todayParts = getTodayJST_().split('-');
    return {
      ok: true,
      jlptTargetDate: cleanDate || getDefaultNextJlptDate_(getTodayJST_()),
      calendar: buildCalendarPayload_(session.user, parseInt(todayParts[0], 10), parseInt(todayParts[1], 10))
    };
  } catch (err) {
    return { ok: false, error: err.message || 'Gagal memperbarui tanggal target JLPT.' };
  }
}

/**
 * API: Catatan Bunpou (文法) 24 Jam — Bebas Baca Seluruh Day yang Sudah Terbuka (1..CurrentDay)
 * Tetap mematuhi aturan Anti-Lompat Hari (Day > CurrentDay ditolak).
 */
function apiGetBunpouNotes(clientToken, requestedDay) {
  try {
    var session = requireAuth_(clientToken);
    var isAdmin = (session.user.role === 'Admin');
    var currentDay = session.user.currentDay || 1;
    var targetLevel = session.user.targetLevel || 'ALL';
    var filterDay = 0; // 0 = Semua Day Terbuka

    recordUserPresence_(session.user, 'Membaca Catatan Bunpou');
    var allBunpou = loadAllBunpou_();
    var maxAllowedDay = currentDay;
    if (isAdmin) {
      for (var md = 0; md < allBunpou.length; md++) {
        if (targetLevel !== 'ALL' && allBunpou[md].level !== targetLevel) continue;
        if (allBunpou[md].dayNumber > maxAllowedDay) maxAllowedDay = allBunpou[md].dayNumber;
      }
    }

    if (requestedDay !== undefined && requestedDay !== null && String(requestedDay).toUpperCase() !== 'ALL' && requestedDay !== 0 && requestedDay !== '0') {
      var parsed = parseDayNum_(requestedDay);
      if (!isAdmin && parsed > currentDay) {
        return { ok: false, error: 'Catatan Bunpou Day ' + parsed + ' masih terkunci! Lulus evaluasi Day ' + currentDay + ' terlebih dahulu.' };
      }
      filterDay = parsed;
    }

    var progressMap = buildUserProgressMap_(session.user.email);

    var unlockedAll = [];
    for (var i = 0; i < allBunpou.length; i++) {
      var b = allBunpou[i];
      if (!isAdmin && b.dayNumber > currentDay) continue;
      if (targetLevel !== 'ALL' && b.level !== targetLevel) continue;
      unlockedAll.push(b);
    }

    var dayCountMap = {};
    var items = [];
    for (var j = 0; j < unlockedAll.length; j++) {
      var bn = unlockedAll[j];
      dayCountMap[bn.dayNumber] = (dayCountMap[bn.dayNumber] || 0) + 1;
      if (filterDay > 0 && bn.dayNumber !== filterDay) continue;
      var prog = progressMap['Bunpou:' + bn.itemId];
      items.push({
        itemType: 'Bunpou',
        itemId: bn.itemId,
        pola: bn.pola,
        penjelasan: bn.penjelasan,
        contoh1: bn.contoh1,
        contoh2: bn.contoh2,
        level: bn.level,
        dayNumber: bn.dayNumber,
        srsStage: prog ? prog.srsStage : 0,
        status: prog ? prog.status : 'Baru',
        isHardMarked: Boolean(prog && prog.isHardMarked)
      });
    }

    items.sort(function (a, b) {
      return a.dayNumber - b.dayNumber;
    });

    var availableDays = [];
    for (var d = 1; d <= maxAllowedDay; d++) {
      availableDays.push({
        dayNumber: d,
        count: dayCountMap[d] || 0
      });
    }

    return {
      ok: true,
      currentDay: currentDay,
      isAdminFreeAccess: isAdmin,
      filterDay: filterDay,
      totalUnlocked: unlockedAll.length,
      availableDays: availableDays,
      items: items
    };
  } catch (err) {
    return { ok: false, error: err.message || 'Gagal memuat Catatan Bunpou.' };
  }
}

/**
 * ============================================================================
 * API: KAMUS / CARI MATERI KOTOBA & BUNPOU (BACKEND SEARCH & PAGINATION v2.5)
 * - Pencarian, filter tipe/level, dan paginasi 100% di backend.
 * - Mematuhi Kunci Level JLPT Ketat: Siswa (Learner) hanya melihat level akunnya.
 * ============================================================================
 */
function apiSearchStudyMaterials(clientToken, params) {
  try {
    var session = requireAuth_(clientToken);
    var p = params || {};
    recordUserPresence_(session.user, 'Mencari Materi (Kamus)');
    var query = String(p.query || '').toLowerCase().trim();
    var type = (p.type === 'Kotoba' || p.type === 'Bunpou') ? p.type : 'ALL';
    var page = Math.max(1, parseInt(p.page, 10) || 1);
    var limit = Math.max(5, Math.min(30, parseInt(p.limit, 10) || 15));

    var isAdmin = (session.user.role === 'Admin');
    var userLvl = String(session.user.targetLevel || 'ALL').toUpperCase().trim();
    var lockedLevel = (!isAdmin && userLvl !== 'ALL') ? userLvl : '';
    var effectiveLevel = lockedLevel || String(p.level || 'ALL').toUpperCase().trim();
    if (['ALL', 'N5', 'N4', 'N3', 'N2', 'N1'].indexOf(effectiveLevel) === -1) {
      effectiveLevel = 'ALL';
    }

    var progressMap = buildUserProgressMap_(session.user.email);
    var results = [];
    var kotobaTotal = 0;
    var bunpouTotal = 0;

    if (type === 'ALL' || type === 'Kotoba') {
      var allK = loadAllKotoba_();
      for (var i = 0; i < allK.length; i++) {
        var k = allK[i];
        if (effectiveLevel !== 'ALL' && k.level !== effectiveLevel) continue;
        if (query) {
          var hayK = (k.kanji + ' ' + k.hiragana + ' ' + k.arti + ' ' + k.contoh + ' day ' + k.dayNumber).toLowerCase();
          if (hayK.indexOf(query) === -1) continue;
        }
        kotobaTotal++;
        var kPr = progressMap['Kotoba:' + k.itemId];
        results.push({
          itemType: 'Kotoba',
          itemId: k.itemId,
          kanji: k.kanji,
          hiragana: k.hiragana,
          arti: k.arti,
          contoh: k.contoh,
          level: k.level,
          dayNumber: k.dayNumber,
          srsStage: kPr ? kPr.srsStage : 0,
          status: kPr ? kPr.status : 'New',
          lastRating: kPr ? (kPr.lastRating || '') : '',
          isHardMarked: Boolean(kPr && kPr.isHardMarked)
        });
      }
    }

    if (type === 'ALL' || type === 'Bunpou') {
      var allB = loadAllBunpou_();
      for (var j = 0; j < allB.length; j++) {
        var b = allB[j];
        if (effectiveLevel !== 'ALL' && b.level !== effectiveLevel) continue;
        if (query) {
          var hayB = (b.pola + ' ' + b.penjelasan + ' ' + b.contoh1 + ' ' + b.contoh2 + ' day ' + b.dayNumber).toLowerCase();
          if (hayB.indexOf(query) === -1) continue;
        }
        bunpouTotal++;
        var bPr = progressMap['Bunpou:' + b.itemId];
        results.push({
          itemType: 'Bunpou',
          itemId: b.itemId,
          pola: b.pola,
          penjelasan: b.penjelasan,
          contoh1: b.contoh1,
          contoh2: b.contoh2,
          level: b.level,
          dayNumber: b.dayNumber,
          srsStage: bPr ? bPr.srsStage : 0,
          status: bPr ? bPr.status : 'New',
          lastRating: bPr ? (bPr.lastRating || '') : '',
          isHardMarked: Boolean(bPr && bPr.isHardMarked)
        });
      }
    }

    results.sort(function (a, b) {
      if (a.dayNumber !== b.dayNumber) return a.dayNumber - b.dayNumber;
      return a.itemType === b.itemType ? 0 : (a.itemType === 'Kotoba' ? -1 : 1);
    });

    var total = results.length;
    var totalPages = Math.max(1, Math.ceil(total / limit));
    if (page > totalPages) page = totalPages;
    var offset = (page - 1) * limit;
    var paged = results.slice(offset, offset + limit);

    return {
      ok: true,
      query: p.query || '',
      type: type,
      effectiveLevel: effectiveLevel,
      lockedLevel: lockedLevel,
      page: page,
      limit: limit,
      total: total,
      totalPages: totalPages,
      kotobaTotal: kotobaTotal,
      bunpouTotal: bunpouTotal,
      items: paged
    };
  } catch (err) {
    return { ok: false, error: err.message || 'Gagal mencari materi belajar.' };
  }
}

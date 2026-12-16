/**
 * ============================================================================
 * NIHONGO TABEMASU (日本語食べます) — setup.gs (v2.2)
 * Konstanta Database (Index-Based Mapping), Utilitas JST, & Safe Migration
 * ============================================================================
 */

var APP_TIMEZONE = 'Asia/Tokyo';

var SHEET_NAMES = {
  USERS: 'Users',
  KOTOBA: 'Kotoba',
  BUNPOU: 'Bunpou',
  PROGRESS: 'UserProgress',
  DAILYLOG: 'DailyLog',
  SESSIONSTATE: 'SessionState',
  QUIZHARIAN: 'QuizHarian',
  INVITECODES: 'InviteCodes'
};

/**
 * Pemetaan Indeks Kolom (0-based) — Anti-Bug Perubahan Teks Header
 * Kolom baru selalu ditambahkan di paling kanan (Safe Migration Non-Destruktif)
 */
var COL_USERS = {
  USER_ID: 0,           // A: UserID
  EMAIL: 1,             // B: UserEmail
  NAME: 2,              // C: DisplayName
  PIN_HASH: 3,          // D: PinHash
  ROLE: 4,              // E: Role (Admin / Learner)
  TARGET_LVL: 5,        // F: TargetLevel (ALL / N5..N1)
  CREATED_AT: 6,        // G: CreatedAt (JST)
  CURRENT_DAY: 7,       // H: CurrentDay (1..N)
  LAST_DAY_DATE: 8,     // I: LastCompletedDayDate (yyyy-MM-dd JST)
  STREAK: 9,            // J: Streak (sinkron saat Check-out Harian)
  JLPT_TARGET_DATE: 10, // K: JlptTargetDate (yyyy-MM-dd opsional target ujian JLPT)
  ACCOUNT_STATUS: 11    // L: AccountStatus (Active / Blocked)
};

var COL_KOTOBA = {
  ID: 0,                // A: ID (KTB-YYYYMM-XXX)
  KANJI: 1,             // B: Kanji
  HIRAGANA: 2,          // C: Hiragana
  ARTI: 3,              // D: Arti
  CONTOH: 4,            // E: ContohKalimat
  LEVEL: 5,             // F: Level (N5..N1)
  DEF_STAGE: 6,         // G: DefaultStage (0)
  DEF_STATUS: 7,        // H: DefaultStatus (New)
  CREATED_AT: 8,        // I: CreatedAt (JST)
  DAY_NUM: 9            // J: DayNumber (1..N)
};

var COL_BUNPOU = {
  ID: 0,                // A: ID (BNP-YYYYMM-XXX)
  POLA: 1,              // B: PolaKalimat
  PENJELASAN: 2,        // C: Penjelasan
  CONTOH1: 3,           // D: Contoh1
  CONTOH2: 4,           // E: Contoh2
  LEVEL: 5,             // F: Level (N5..N1)
  DEF_STAGE: 6,         // G: DefaultStage (0)
  DEF_STATUS: 7,        // H: DefaultStatus (New)
  CREATED_AT: 8,        // I: CreatedAt (JST)
  DAY_NUM: 9            // J: DayNumber (1..N)
};

var COL_PROGRESS = {
  PROGRESS_ID: 0,       // A: ProgressID (PRG-YYYYMM-XXX)
  EMAIL: 1,             // B: UserEmail
  ITEM_TYPE: 2,         // C: ItemType (Kotoba / Bunpou)
  ITEM_ID: 3,           // D: ItemID
  SRS_STAGE: 4,         // E: SRSStage (0..5)
  NEXT_REVIEW: 5,       // F: NextReview (yyyy-MM-dd JST)
  STATUS: 6,            // G: Status (New / Learning / Mastered)
  LAST_STUDIED: 7,      // H: LastStudied (yyyy-MM-dd JST)
  UPDATED_AT: 8,        // I: UpdatedAt (JST)
  INTERVAL_DAYS: 9,     // J: IntervalDays (0..19)
  FAIL_COUNT: 10,       // K: FailCount (Salah_Count)
  LAST_RATING: 11,      // L: LastRating (Again / Hard / Good / Easy)
  WEAKNESS_SCORE: 12,   // M: WeaknessScore
  AVG_RESPONSE_MS: 13,  // N: AvgResponseMs (untuk Leftovers > 3000 ms)
  ATTEMPT_COUNT: 14,    // O: AttemptCount (jumlah percobaan untuk rata-rata)
  IS_HARD_MARK: 15      // P: IsHardMark (TRUE / FALSE untuk Deck Pedas / 激辛)
};

var COL_DAILYLOG = {
  LOG_ID: 0,            // A: LogID (LOG-YYYYMMDD-XXX)
  TANGGAL: 1,           // B: Tanggal (yyyy-MM-dd JST)
  EMAIL: 2,             // C: UserEmail
  ASAGOHAN: 3,          // D: AsagohanDone (TRUE / FALSE)
  HIRUGOHAN: 4,         // E: HirugohanDone (TRUE / FALSE)
  BANGOHAN: 5,          // F: BangohanDone (TRUE / FALSE)
  TOTAL_XP: 6,          // G: TotalXP
  STREAK: 7,            // H: Streak
  UPDATED_AT: 8,        // I: UpdatedAt (JST)
  HIRUGOHAN_SCORE: 9,   // J: HirugohanScore (0..100)
  BANGOHAN_SCORE: 10,   // K: BangohanScore (0..100)
  STUDY_MINUTES: 11     // L: StudyMinutes (Akumulasi menit belajar harian)
};

var COL_SESSION = {
  STATE_ID: 0,          // A: StateID (SES-YYYYMMDD-XXX)
  EMAIL: 1,             // B: UserEmail
  TANGGAL: 2,           // C: TanggalJST (yyyy-MM-dd)
  DAY_NUM: 3,           // D: DayNumber
  PHASE: 4,             // E: Phase (flashcard / mcq / omori / done)
  FLASH_DONE: 5,        // F: FlashDoneJSON
  MCQ_DONE: 6,          // G: McqDoneJSON
  OMORI_ENABLED: 7,     // H: OmoriEnabled (TRUE / FALSE)
  OMORI_DONE: 8,        // I: OmoriDoneJSON
  UPDATED_AT: 9         // J: UpdatedAt (JST)
};

var COL_QUIZ = {
  ID: 0,                // A: ID (QZH-YYYYMM-XXX)
  DAY_NUM: 1,           // B: DayNumber
  SESI: 2,              // C: Sesi (SIANG / MALAM)
  TIPE: 3,              // D: TipeSoal (PARTIKEL / UBAH_BENTUK / BINTANG_JLPT / KONTEKS / BACA_KANJI)
  PERTANYAAN: 4,        // E: Pertanyaan
  OPSI_A: 5,            // F: OpsiA
  OPSI_B: 6,            // G: OpsiB
  OPSI_C: 7,            // H: OpsiC
  OPSI_D: 8,            // I: OpsiD
  JAWABAN: 9,           // J: JawabanBenar (A / B / C / D)
  PEMBAHASAN: 10,       // K: Pembahasan
  LEVEL: 11,            // L: Level (N5..N1)
  CREATED_AT: 12        // M: CreatedAt (JST)
};

var COL_INVITE = {
  CODE_ID: 0,           // A: CodeID (INV-YYYYMM-XXX)
  CODE: 1,              // B: Code (misal NT-N4-8K3P)
  TARGET_LVL: 2,        // C: TargetLevel (N5..N1 / ALL)
  STATUS: 3,            // D: Status (Active / Used / Revoked)
  USED_BY: 4,           // E: UsedByEmail
  NOTE: 5,              // F: Note (catatan nama/grup opsional)
  CREATED_AT: 6         // G: CreatedAt (JST)
};

var VALID_LEVELS = ['N5', 'N4', 'N3', 'N2', 'N1'];
var VALID_QUIZ_SESI = ['SIANG', 'MALAM'];
var VALID_QUIZ_TIPE = ['PARTIKEL', 'UBAH_BENTUK', 'BINTANG_JLPT', 'KONTEKS', 'BACA_KANJI'];

var SHEET_COL_COUNTS = {};
SHEET_COL_COUNTS[SHEET_NAMES.USERS] = 12;
SHEET_COL_COUNTS[SHEET_NAMES.KOTOBA] = 10;
SHEET_COL_COUNTS[SHEET_NAMES.BUNPOU] = 10;
SHEET_COL_COUNTS[SHEET_NAMES.PROGRESS] = 16;
SHEET_COL_COUNTS[SHEET_NAMES.DAILYLOG] = 12;
SHEET_COL_COUNTS[SHEET_NAMES.SESSIONSTATE] = 10;
SHEET_COL_COUNTS[SHEET_NAMES.QUIZHARIAN] = 13;
SHEET_COL_COUNTS[SHEET_NAMES.INVITECODES] = 7;

var __SS_MEMO__ = null;
var __VERIFIED_SHEETS__ = {};
var __DISPLAY_ROWS_MEMO__ = {};
var __MATERIAL_MEMO__ = {};

function getAppSpreadsheet_() {
  if (__SS_MEMO__) return __SS_MEMO__;
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (ss) {
    __SS_MEMO__ = ss;
    return ss;
  }
  var props = PropertiesService.getScriptProperties();
  var ssId = props.getProperty('SPREADSHEET_ID');
  if (ssId) {
    __SS_MEMO__ = SpreadsheetApp.openById(ssId);
    return __SS_MEMO__;
  }
  throw new Error('Spreadsheet tidak ditemukan. Pasang script di dalam Google Sheets (Bound Script) atau atur Script Property SPREADSHEET_ID.');
}

function clearExecutionMemo_(sheetName) {
  if (sheetName) {
    delete __DISPLAY_ROWS_MEMO__[sheetName];
    delete __MATERIAL_MEMO__[sheetName];
  } else {
    __DISPLAY_ROWS_MEMO__ = {};
    __MATERIAL_MEMO__ = {};
  }
}

/**
 * Chunked RAM CacheService (memecah payload > 85 KB agar aman di batas 100 KB/key GAS)
 */
var MATERIAL_CACHE_TTL_SEC = 1800; // 30 menit
var CACHE_CHUNK_SIZE = 85000;
var PRESENCE_CACHE_KEY = 'NT_ONLINE_PRESENCE_V1';
var PRESENCE_TTL_SEC = 900;        // 15 menit (recent)
var PRESENCE_ONLINE_MS = 180000;   // <= 3 menit = Online aktif

function cachePutChunked_(prefix, dataObj, ttlSec) {
  try {
    var cache = CacheService.getScriptCache();
    var json = JSON.stringify(dataObj);
    var chunks = [];
    for (var pos = 0; pos < json.length; pos += CACHE_CHUNK_SIZE) {
      chunks.push(json.substring(pos, pos + CACHE_CHUNK_SIZE));
    }
    if (chunks.length > 25) return false; // guard ekstrim
    var payload = {};
    payload[prefix + '_META'] = JSON.stringify({ n: chunks.length, ts: Date.now() });
    for (var i = 0; i < chunks.length; i++) {
      payload[prefix + '_' + i] = chunks[i];
    }
    var ttl = ttlSec || MATERIAL_CACHE_TTL_SEC;
    if (typeof cache.putAll === 'function') {
      cache.putAll(payload, ttl);
    } else {
      var ks = Object.keys(payload);
      for (var k = 0; k < ks.length; k++) cache.put(ks[k], payload[ks[k]], ttl);
    }
    return true;
  } catch (e) {
    return false;
  }
}

function cacheGetChunked_(prefix) {
  try {
    var cache = CacheService.getScriptCache();
    var metaRaw = cache.get(prefix + '_META');
    if (!metaRaw) return null;
    var meta = JSON.parse(metaRaw);
    if (!meta || !meta.n || meta.n <= 0) return null;
    var keys = [];
    for (var i = 0; i < meta.n; i++) keys.push(prefix + '_' + i);
    var map = null;
    if (typeof cache.getAll === 'function') {
      map = cache.getAll(keys);
    } else {
      map = {};
      for (var k = 0; k < keys.length; k++) {
        var v = cache.get(keys[k]);
        if (v !== null && v !== undefined) map[keys[k]] = v;
      }
    }
    var joined = '';
    for (var j = 0; j < keys.length; j++) {
      if (!map || !map[keys[j]]) return null;
      joined += map[keys[j]];
    }
    return JSON.parse(joined);
  } catch (e) {
    return null;
  }
}

function invalidateMaterialCache_() {
  clearExecutionMemo_();
  try {
    var cache = CacheService.getScriptCache();
    var prefixes = ['NT_MAT_KOTOBA', 'NT_MAT_BUNPOU', 'NT_MAT_QUIZ'];
    var keysToDrop = [];
    for (var p = 0; p < prefixes.length; p++) {
      var metaRaw = cache.get(prefixes[p] + '_META');
      var cnt = 6;
      if (metaRaw) {
        try {
          var m = JSON.parse(metaRaw);
          if (m && m.n) cnt = Math.max(cnt, m.n);
        } catch (e) {}
      }
      keysToDrop.push(prefixes[p] + '_META');
      for (var i = 0; i < cnt; i++) keysToDrop.push(prefixes[p] + '_' + i);
    }
    if (typeof cache.removeAll === 'function') {
      cache.removeAll(keysToDrop);
    } else {
      for (var k = 0; k < keysToDrop.length; k++) cache.remove(keysToDrop[k]);
    }
  } catch (e) {}
}

/**
 * Live Presence Registry berbasis RAM CacheService (0 penulisan ke Google Sheets!)
 */
function recordUserPresence_(user, activityLabel) {
  try {
    if (!user || !user.email) return;
    var cache = CacheService.getScriptCache();
    var raw = cache.get(PRESENCE_CACHE_KEY);
    var map = {};
    if (raw) {
      try { map = JSON.parse(raw) || {}; } catch (e) { map = {}; }
    }
    var nowMs = Date.now();
    var cutoff = nowMs - (PRESENCE_TTL_SEC * 1000);
    var keys = Object.keys(map);
    for (var i = 0; i < keys.length; i++) {
      if (!map[keys[i]] || (map[keys[i]].lastSeenMs || 0) < cutoff) {
        delete map[keys[i]];
      }
    }
    var em = String(user.email).toLowerCase().trim();
    map[em] = {
      email: em,
      name: String(user.displayName || 'Pengguna').slice(0, 40),
      role: String(user.role || 'Learner'),
      targetLevel: String(user.targetLevel || 'ALL'),
      currentDay: parseInt(user.currentDay, 10) || 1,
      activity: String(activityLabel || 'Membuka Meja Makan').slice(0, 60),
      lastSeenMs: nowMs,
      lastSeenJST: getNowJST_()
    };
    cache.put(PRESENCE_CACHE_KEY, JSON.stringify(map), PRESENCE_TTL_SEC);
  } catch (e) {}
}

function getOnlinePresenceSnapshot_() {
  var nowMs = Date.now();
  var map = {};
  try {
    var raw = CacheService.getScriptCache().get(PRESENCE_CACHE_KEY);
    if (raw) map = JSON.parse(raw) || {};
  } catch (e) { map = {}; }

  var cutoff = nowMs - (PRESENCE_TTL_SEC * 1000);
  var byEmail = {};
  var activeList = [];
  var onlineCount = 0;
  var recentCount = 0;

  var keys = Object.keys(map);
  for (var i = 0; i < keys.length; i++) {
    var rec = map[keys[i]];
    if (!rec || !rec.lastSeenMs || rec.lastSeenMs < cutoff) continue;
    var agoMs = Math.max(0, nowMs - rec.lastSeenMs);
    var agoSec = Math.floor(agoMs / 1000);
    var status = (agoMs <= PRESENCE_ONLINE_MS) ? 'online' : 'recent';
    var enriched = {
      email: rec.email,
      name: rec.name || 'Pengguna',
      role: rec.role || 'Learner',
      targetLevel: rec.targetLevel || 'ALL',
      currentDay: rec.currentDay || 1,
      activity: rec.activity || 'Membuka aplikasi',
      status: status,
      agoSec: agoSec,
      lastSeenJST: rec.lastSeenJST || ''
    };
    byEmail[rec.email] = enriched;
    if (status === 'online') onlineCount++;
    else recentCount++;
    activeList.push(enriched);
  }

  activeList.sort(function (a, b) {
    if (a.status !== b.status) return a.status === 'online' ? -1 : 1;
    return a.agoSec - b.agoSec;
  });

  return {
    nowMs: nowMs,
    onlineCount: onlineCount,
    recentCount: recentCount,
    activeList: activeList,
    byEmail: byEmail
  };
}

function getTodayJST_() {
  return Utilities.formatDate(new Date(), APP_TIMEZONE, 'yyyy-MM-dd');
}

function getNowJST_() {
  return Utilities.formatDate(new Date(), APP_TIMEZONE, 'yyyy-MM-dd HH:mm:ss');
}

function getYearMonthJST_() {
  return Utilities.formatDate(new Date(), APP_TIMEZONE, 'yyyyMM');
}

function getYearMonthDayJST_() {
  return Utilities.formatDate(new Date(), APP_TIMEZONE, 'yyyyMMdd');
}

function addDaysJST_(dateStr, days) {
  var parts = String(dateStr).split('-');
  var y = parseInt(parts[0], 10);
  var m = parseInt(parts[1], 10) - 1;
  var d = parseInt(parts[2], 10);
  var dt = new Date(Date.UTC(y, m, d + days, 12, 0, 0));
  var yy = dt.getUTCFullYear();
  var mm = ('0' + (dt.getUTCMonth() + 1)).slice(-2);
  var dd = ('0' + dt.getUTCDate()).slice(-2);
  return yy + '-' + mm + '-' + dd;
}

function getYesterdayJST_() {
  return addDaysJST_(getTodayJST_(), -1);
}

/**
 * Menghitung tanggal ujian JLPT resmi terdekat (Minggu pertama Juli atau Minggu pertama Desember)
 */
function getFirstSundayDateStr_(year, monthOneBased) {
  var first = new Date(Date.UTC(year, monthOneBased - 1, 1, 12, 0, 0));
  var dow = first.getUTCDay(); // 0 = Minggu
  var day = (dow === 0) ? 1 : (8 - dow);
  var mm = ('0' + monthOneBased).slice(-2);
  var dd = ('0' + day).slice(-2);
  return year + '-' + mm + '-' + dd;
}

function getDefaultNextJlptDate_(todayStr) {
  var t = String(todayStr || getTodayJST_());
  var year = parseInt(t.substring(0, 4), 10) || 2026;
  var jul = getFirstSundayDateStr_(year, 7);
  if (jul >= t) return jul;
  var dec = getFirstSundayDateStr_(year, 12);
  if (dec >= t) return dec;
  return getFirstSundayDateStr_(year + 1, 7);
}

function diffDaysDateStr_(fromStr, toStr) {
  var a = String(fromStr).split('-');
  var b = String(toStr).split('-');
  if (a.length !== 3 || b.length !== 3) return 0;
  var d1 = Date.UTC(parseInt(a[0], 10), parseInt(a[1], 10) - 1, parseInt(a[2], 10));
  var d2 = Date.UTC(parseInt(b[0], 10), parseInt(b[1], 10) - 1, parseInt(b[2], 10));
  return Math.round((d2 - d1) / 86400000);
}

var STUDY_DAY_RESET_HOUR_JST = 5; // Hari belajar berganti pukul 05:00 JST (00:00-04:59 JST tetap sesi malam hari itu)

function getStudyDateJST_() {
  var now = new Date();
  var h = parseInt(Utilities.formatDate(now, APP_TIMEZONE, 'H'), 10);
  var base = Utilities.formatDate(now, APP_TIMEZONE, 'yyyy-MM-dd');
  if (!isNaN(h) && h < STUDY_DAY_RESET_HOUR_JST) {
    return addDaysJST_(base, -1);
  }
  return base;
}

function getYesterdayStudyDateJST_() {
  return addDaysJST_(getStudyDateJST_(), -1);
}

function getSecondsUntilStudyResetJST_() {
  var nowStr = Utilities.formatDate(new Date(), APP_TIMEZONE, 'HH:mm:ss');
  var parts = nowStr.split(':');
  var h = parseInt(parts[0], 10) || 0;
  var m = parseInt(parts[1], 10) || 0;
  var s = parseInt(parts[2], 10) || 0;
  var elapsed = h * 3600 + m * 60 + s;
  var resetSec = STUDY_DAY_RESET_HOUR_JST * 3600;
  if (elapsed < resetSec) {
    return Math.max(0, resetSec - elapsed);
  }
  return Math.max(0, (86400 - elapsed) + resetSec);
}

function getSecondsUntilMidnightJST_() {
  return getSecondsUntilStudyResetJST_();
}

function generateNextId_(sheet, idColIndex, prefix, periodStr) {
  var fullPrefix = prefix + '-' + periodStr + '-';
  var lastRow = sheet.getLastRow();
  var maxSeq = 0;

  if (lastRow > 1) {
    var values = sheet.getRange(2, idColIndex + 1, lastRow - 1, 1).getDisplayValues();
    for (var i = 0; i < values.length; i++) {
      var val = String(values[i][0] || '').trim();
      if (val.indexOf(fullPrefix) === 0) {
        var numPart = parseInt(val.substring(fullPrefix.length), 10);
        if (!isNaN(numPart) && numPart > maxSeq) maxSeq = numPart;
      }
    }
  }
  return formatSequentialId_(fullPrefix, maxSeq + 1);
}

function formatSequentialId_(fullPrefix, seqNum) {
  var padded = String(seqNum);
  while (padded.length < 3) padded = '0' + padded;
  return fullPrefix + padded;
}

/**
 * ============================================================================
 * SAFE MIGRATION — setupDatabase() (v2.2)
 * Idempoten & Non-Destruktif:
 * - Tidak menghapus/membersihkan sheet yang sudah ada.
 * - Menambah kolom baru di paling kanan tanpa menggeser data lama.
 * - Mengisi data awal HANYA jika sheet benar-benar kosong.
 * ============================================================================
 */
function setupDatabase() {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var ss = getAppSpreadsheet_();
    var schemas = [
      {
        name: SHEET_NAMES.USERS,
        headers: ['UserID', 'UserEmail', 'DisplayName', 'PinHash', 'Role', 'TargetLevel', 'CreatedAt', 'CurrentDay', 'LastCompletedDayDate', 'Streak', 'JlptTargetDate', 'AccountStatus'],
        widths: [150, 220, 160, 200, 95, 100, 165, 105, 155, 85, 130, 115]
      },
      {
        name: SHEET_NAMES.KOTOBA,
        headers: ['ID', 'Kanji', 'Hiragana', 'Arti', 'ContohKalimat', 'Level', 'DefaultStage', 'DefaultStatus', 'CreatedAt', 'DayNumber'],
        widths: [150, 140, 140, 180, 320, 75, 100, 110, 165, 95]
      },
      {
        name: SHEET_NAMES.BUNPOU,
        headers: ['ID', 'PolaKalimat', 'Penjelasan', 'Contoh1', 'Contoh2', 'Level', 'DefaultStage', 'DefaultStatus', 'CreatedAt', 'DayNumber'],
        widths: [150, 180, 280, 280, 280, 75, 100, 110, 165, 95]
      },
      {
        name: SHEET_NAMES.PROGRESS,
        headers: ['ProgressID', 'UserEmail', 'ItemType', 'ItemID', 'SRSStage', 'NextReview', 'Status', 'LastStudied', 'UpdatedAt', 'IntervalDays', 'FailCount', 'LastRating', 'WeaknessScore', 'AvgResponseMs', 'AttemptCount', 'IsHardMark'],
        widths: [150, 210, 95, 150, 85, 115, 100, 115, 165, 100, 85, 100, 115, 120, 105, 105]
      },
      {
        name: SHEET_NAMES.DAILYLOG,
        headers: ['LogID', 'Tanggal', 'UserEmail', 'AsagohanDone', 'HirugohanDone', 'BangohanDone', 'TotalXP', 'Streak', 'UpdatedAt', 'HirugohanScore', 'BangohanScore', 'StudyMinutes'],
        widths: [165, 115, 210, 115, 120, 120, 95, 80, 165, 120, 120, 115]
      },
      {
        name: SHEET_NAMES.SESSIONSTATE,
        headers: ['StateID', 'UserEmail', 'TanggalJST', 'DayNumber', 'Phase', 'FlashDoneJSON', 'McqDoneJSON', 'OmoriEnabled', 'OmoriDoneJSON', 'UpdatedAt'],
        widths: [165, 210, 115, 95, 105, 220, 240, 110, 220, 165]
      },
      {
        name: SHEET_NAMES.QUIZHARIAN,
        headers: ['ID', 'DayNumber', 'Sesi', 'TipeSoal', 'Pertanyaan', 'OpsiA', 'OpsiB', 'OpsiC', 'OpsiD', 'JawabanBenar', 'Pembahasan', 'Level', 'CreatedAt'],
        widths: [150, 95, 85, 130, 320, 150, 150, 150, 150, 105, 320, 75, 165]
      },
      {
        name: SHEET_NAMES.INVITECODES,
        headers: ['CodeID', 'Code', 'TargetLevel', 'Status', 'UsedByEmail', 'Note', 'CreatedAt'],
        widths: [150, 150, 105, 95, 210, 200, 165]
      }
    ];

    var createdTabs = [];
    for (var i = 0; i < schemas.length; i++) {
      var schema = schemas[i];
      var sheet = ss.getSheetByName(schema.name);
      var isNew = false;

      if (!sheet) {
        sheet = ss.insertSheet(schema.name);
        isNew = true;
        createdTabs.push(schema.name);
      }

      syncSheetHeadersSafe_(sheet, schema.headers, schema.widths);

      if (isNew || sheet.getLastRow() <= 1) {
        seedInitialDataIfEmpty_(sheet, schema.name);
      }
    }

    ensureAuthSecret_();
    SpreadsheetApp.flush();
    return {
      ok: true,
      message: 'Safe Migration v2.2 selesai. Tab siap: ' + schemas.length + ', Tab baru dibuat: ' + createdTabs.length
    };
  } finally {
    lock.releaseLock();
  }
}

function syncSheetHeadersSafe_(sheet, expectedHeaders, colWidths) {
  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();

  if (lastRow === 0 || lastCol === 0) {
    sheet.getRange(1, 1, 1, expectedHeaders.length).setValues([expectedHeaders]);
    styleHeaderRow_(sheet, expectedHeaders.length, colWidths);
    return;
  }

  if (lastCol < expectedHeaders.length) {
    var missingHeaders = expectedHeaders.slice(lastCol);
    sheet.getRange(1, lastCol + 1, 1, missingHeaders.length).setValues([missingHeaders]);
    styleHeaderRow_(sheet, expectedHeaders.length, colWidths);
  }
}

function styleHeaderRow_(sheet, colCount, colWidths) {
  var headerRange = sheet.getRange(1, 1, 1, colCount);
  headerRange
    .setBackground('#2D3436')
    .setFontColor('#FAF8F5')
    .setFontWeight('bold')
    .setHorizontalAlignment('left');
  sheet.setFrozenRows(1);
  if (colWidths && colWidths.length) {
    for (var i = 0; i < colWidths.length && i < colCount; i++) {
      sheet.setColumnWidth(i + 1, colWidths[i]);
    }
  }
}

function seedInitialDataIfEmpty_(sheet, sheetName) {
  if (sheet.getLastRow() > 1) return;
  var now = getNowJST_();
  var ym = getYearMonthJST_();

  if (sheetName === SHEET_NAMES.KOTOBA) {
    var kotobaSeed = [
      ['食べる', 'たべる', 'Makan', '毎朝パンを食べます。(Setiap pagi makan roti.)', 'N5', 1],
      ['飲む', 'のむ', 'Minum', '温かいお茶を飲みます。(Minum teh hangat.)', 'N5', 1],
      ['行く', 'いく', 'Pergi', '明日東京へ行きます。(Besok pergi ke Tokyo.)', 'N5', 1],
      ['見る', 'みる', 'Melihat / Menonton', '週末に映画を見ます。(Menonton film di akhir pekan.)', 'N5', 1],
      ['読む', 'よむ', 'Membaca', '毎日新聞を読みます。(Membaca koran setiap hari.)', 'N5', 1],
      ['書く', 'かく', 'Menulis', 'ノートに漢字を書きます。(Menulis kanji di buku catatan.)', 'N5', 1],
      ['聞く', 'きく', 'Mendengar / Bertanya', '音楽を聞きながら勉強します。(Belajar sambil mendengarkan musik.)', 'N5', 1],
      ['話す', 'はなす', 'Berbicara', '友達と日本語で話します。(Berbicara bahasa Jepang dengan teman.)', 'N5', 1],
      ['図書館', 'としょかん', 'Perpustakaan', '図書館で静かに本を読みます。(Membaca buku dengan tenang di perpustakaan.)', 'N5', 1],
      ['朝ご飯', 'あさごはん', 'Sarapan', '七時に朝ご飯を食べました。(Sudah makan sarapan jam tujuh.)', 'N5', 1],
      ['天気', 'てんき', 'Cuaca', '今日はいい天気ですね。(Hari ini cuacanya bagus ya.)', 'N5', 2],
      ['時間', 'じかん', 'Waktu', '時間がありません。(Tidak ada waktu.)', 'N5', 2],
      ['準備', 'じゅんび', 'Persiapan', '旅行の準備をしています。(Sedang mempersiapkan perjalanan.)', 'N4', 2],
      ['約束', 'やくそく', 'Janji', '友達との約束を守ります。(Menepati janji dengan teman.)', 'N4', 2],
      ['習慣', 'しゅうかん', 'Kebiasaan', '毎日勉強する習慣をつけたい。(Ingin membangun kebiasaan belajar setiap hari.)', 'N4', 2],
      ['経験', 'けいけん', 'Pengalaman', '日本での生活はいい経験になった。(Hidup di Jepang menjadi pengalaman yang baik.)', 'N3', 2],
      ['努力', 'どりょく', 'Usaha keras', '毎日の努力が結果につながる。(Usaha keras setiap hari membawa hasil.)', 'N3', 2],
      ['確認', 'かくにん', 'Konfirmasi / Memastikan', '出発前に持ち物を確認します。(Memastikan barang bawaan sebelum berangkat.)', 'N3', 2]
    ];
    var kRows = [];
    for (var i = 0; i < kotobaSeed.length; i++) {
      var k = kotobaSeed[i];
      kRows.push([formatSequentialId_('KTB-' + ym + '-', i + 1), k[0], k[1], k[2], k[3], k[4], 0, 'New', now, k[5]]);
    }
    sheet.getRange(2, 1, kRows.length, 10).setValues(kRows);
  } else if (sheetName === SHEET_NAMES.BUNPOU) {
    var bunpouSeed = [
      ['〜てもいいです', 'Menyatakan izin ("Boleh melakukan..."). Kata kerja bentuk-Te + もいいです.', 'ここで写真を撮ってもいいですか。(Bolehkah mengambil foto di sini?)', '辞書を使ってもいいです。(Boleh menggunakan kamus.)', 'N5', 1],
      ['〜てはいけません', 'Menyatakan larangan ("Tidak boleh melakukan..."). Kata kerja bentuk-Te + はいけません.', '図書館で食べてはいけません。(Tidak boleh makan di perpustakaan.)', 'ここに車を止めてはいけません。(Tidak boleh memarkir mobil di sini.)', 'N5', 1],
      ['〜ています', 'Menyatakan aktivitas sedang berlangsung atau kondisi berlanjut. Bentuk-Te + います.', '今、日本語を勉強しています。(Sekarang sedang belajar bahasa Jepang.)', '東京に住んでいます。(Tinggal di Tokyo.)', 'N5', 1],
      ['〜たいです', 'Menyatakan keinginan pembicara ("Ingin melakukan..."). Akar Masu + たいです.', '日本へ行きたいです。(Ingin pergi ke Jepang.)', '美味しいラーメンを食べたいです。(Ingin makan ramen yang enak.)', 'N5', 1],
      ['〜から', 'Menyatakan alasan atau sebab ("Karena..."). Kalimat alasan + から + hasil.', '時間がないから、急ぎます。(Karena tidak ada waktu, saya bergegas.)', '雨が降っているから、傘を持ちます。(Karena sedang hujan, membawa payung.)', 'N5', 2],
      ['〜たことがあります', 'Menyatakan pengalaman pernah melakukan sesuatu. Bentuk-Ta + ことがあります.', '富士山に登ったことがあります。(Pernah mendaki Gunung Fuji.)', '納豆を食べたことがありますか。(Apakah pernah makan natto?)', 'N4', 2],
      ['〜なければなりません', 'Menyatakan kewajiban ("Harus melakukan..."). Bentuk-Nai (hapus い) + ければなりません.', '毎日単語を覚えなければなりません。(Setiap hari harus menghafal kosakata.)', '明日までにレポートを出さなければなりません。(Harus mengumpulkan laporan besok.)', 'N4', 2],
      ['〜ようにしています', 'Menyatakan usaha membiasakan diri melakukan sesuatu secara rutin. Bentuk Kamus/Nai + ようにしています.', '毎朝六時に起きるようにしています。(Berusaha membiasakan bangun jam enam setiap pagi.)', '甘い物を食べすぎないようにしています。(Berusaha tidak makan manis berlebihan.)', 'N3', 2]
    ];
    var bRows = [];
    for (var j = 0; j < bunpouSeed.length; j++) {
      var b = bunpouSeed[j];
      bRows.push([formatSequentialId_('BNP-' + ym + '-', j + 1), b[0], b[1], b[2], b[3], b[4], 0, 'New', now, b[5]]);
    }
    sheet.getRange(2, 1, bRows.length, 10).setValues(bRows);
  } else if (sheetName === SHEET_NAMES.QUIZHARIAN) {
    // [DayNumber, Sesi, TipeSoal, Pertanyaan, OpsiA, OpsiB, OpsiC, OpsiD, JawabanBenar, Pembahasan, Level]
    var quizSeed = [
      // === DAY 1: SIANG (10 Soal: PARTIKEL, UBAH_BENTUK, BINTANG_JLPT) ===
      [1, 'SIANG', 'PARTIKEL', '毎朝、パン（　）食べます。', 'を', 'に', 'で', 'へ', 'A', 'Partikel を menandai objek langsung dari kata kerja transitif 食べます (makan).', 'N5'],
      [1, 'SIANG', 'PARTIKEL', '図書館（　）静かに本を読みます。', 'に', 'へ', 'で', 'を', 'C', 'Partikel で dipakai untuk menunjukkan tempat berlangsungnya suatu aktivitas (membaca di perpustakaan).', 'N5'],
      [1, 'SIANG', 'PARTIKEL', '明日、東京（　）行きます。', 'を', 'へ', 'で', 'が', 'B', 'Partikel へ (atau に) menunjukkan arah tujuan kata kerja perpindahan 行きます (pergi).', 'N5'],
      [1, 'SIANG', 'PARTIKEL', '友達（　）日本語で話します。', 'を', 'が', 'に', 'と', 'D', 'Partikel と berarti "bersama dengan" (berbicara bersama teman).', 'N5'],
      [1, 'SIANG', 'UBAH_BENTUK', 'Ubah「食べます」menjadi bentuk NEGATIF SOPAN (tidak makan):', '食べません', '食べました', '食べないです', '食べていません', 'A', 'Bentuk negatif sopan (Masu-kei) mengubah akhiran 〜ます menjadi 〜ません (食べます → 食べません).', 'N5'],
      [1, 'SIANG', 'UBAH_BENTUK', 'Ubah「図書館へ行きます」menjadi kalimat TANYA SOPAN:', '図書館へ行きますね', '図書館へ行きますよ', '図書館へ行きますか', '図書館へ行きました', 'C', 'Menambahkan partikel か di akhir kalimat sopan mengubah pernyataan menjadi kalimat tanya.', 'N5'],
      [1, 'SIANG', 'UBAH_BENTUK', 'Ubah「ここで写真を撮ります」menjadi kalimat IZIN ("Bolehkah memotret di sini?"):', 'ここで写真を撮ってはいけません', 'ここで写真を撮ってもいいですか', 'ここで写真を撮りたいです', 'ここで写真を撮っています', 'B', 'Pola 〜てもいいですか dipakai untuk meminta izin secara sopan ("Bolehkah...?").', 'N5'],
      [1, 'SIANG', 'UBAH_BENTUK', 'Ubah「図書館で食べます」menjadi kalimat LARANGAN ("Tidak boleh makan di perpustakaan"):', '図書館で食べてもいいです', '図書館で食べています', '図書館で食べてはいけません', '図書館で食べたいです', 'C', 'Pola 〜てはいけません digunakan untuk menyatakan larangan tegas ("Tidak boleh...").', 'N5'],
      [1, 'SIANG', 'BINTANG_JLPT', 'Susun kalimat berikut dan pilih kata di posisi ★:\nわたしは ___ ___ ★ ___ 。', '日本語を', '今', '勉強', 'しています', 'C', 'Urutan benar: わたしは 今(B) 日本語を(A) 勉強(C:★) しています(D) — "Saya sekarang sedang belajar bahasa Jepang."', 'N5'],
      [1, 'SIANG', 'BINTANG_JLPT', 'Susun kalimat berikut dan pilih kata di posisi ★:\n七時に ___ ___ ★ ___ 。', 'パン', '朝ご飯の', 'を', '食べました', 'C', 'Urutan benar: 七時に 朝ご飯の(B) パン(A) を(C:★) 食べました(D) — "Pukul 7 sudah makan roti sarapan."', 'N5'],

      // === DAY 1: MALAM (6 Soal: KONTEKS & BACA_KANJI) ===
      [1, 'MALAM', 'KONTEKS', '喉が渇きました。冷たい水を（　）たいです。', '飲み', '読み', '書き', '聞き', 'A', '喉が渇きました (haus) cocok dengan kata kerja 飲む (minum) → 飲みたいです (ingin minum).', 'N5'],
      [1, 'MALAM', 'KONTEKS', '静かな場所で勉強したいので、（　）へ行きます。', '朝ご飯', '図書館', '天気', '時間', 'B', '図書館 (perpustakaan) adalah tempat yang tenang (静かな場所) untuk belajar.', 'N5'],
      [1, 'MALAM', 'KONTEKS', '毎朝七時に起きて、（　）を食べます。', '図書館', '新聞', '朝ご飯', '映画', 'C', '朝ご飯 (あさごはん) berarti sarapan, cocok dengan konteks bangun jam 7 pagi lalu makan.', 'N5'],
      [1, 'MALAM', 'BACA_KANJI', 'Pilih bacaan hiragana yang tepat untuk kanji bertanda【 】:\n毎日【新聞】を読みます。', 'しんぶん', 'しんぷん', 'じんぶん', 'あさばん', 'A', '新聞 dibaca しんぶん (koran). 新 (しん) + 聞 (ぶん).', 'N5'],
      [1, 'MALAM', 'BACA_KANJI', 'Pilih bacaan hiragana yang tepat untuk kanji bertanda【 】:\n【図書館】で本を借りました。', 'としょがん', 'としょうかん', 'としょかん', 'ずしょかん', 'C', '図書館 dibaca としょかん (perpustakaan) tanpa vokal panjang pada しょ.', 'N5'],
      [1, 'MALAM', 'BACA_KANJI', 'Pilih bacaan hiragana yang tepat untuk kanji bertanda【 】:\nノートに漢字を【書きます】。', 'ききます', 'かきます', 'よみます', 'みます', 'B', '書きます dibaca かきます (menulis). Jangan tertukar dengan 聞きます (ききます = mendengar).', 'N5'],

      // === DAY 2: SIANG & MALAM ===
      [2, 'SIANG', 'PARTIKEL', '時間がない（　）、タクシーで行きます。', 'から', 'まで', 'より', 'しか', 'A', 'Partikel penghubung から menyatakan sebab/alasan ("Karena tidak ada waktu...").', 'N5'],
      [2, 'SIANG', 'UBAH_BENTUK', 'Ubah kalimat pengalaman: "Saya pernah mendaki Gunung Fuji":', '富士山に登りたいです', '富士山に登っています', '富士山に登ったことがあります', '富士山に登ってはいけません', 'C', 'Pola Bentuk-Ta + ことがあります menyatakan pengalaman pernah melakukan sesuatu.', 'N4'],
      [2, 'SIANG', 'BINTANG_JLPT', 'Susun kalimat berikut dan pilih kata di posisi ★:\n毎日 ___ ___ ★ ___ しています。', '六時に', 'ように', '起きる', '朝', 'C', 'Urutan benar: 毎日 朝(D) 六時に(A) 起きる(C:★) ように(B) しています — "Setiap hari berusaha bangun jam 6 pagi."', 'N3'],
      [2, 'MALAM', 'KONTEKS', '旅行の前に、パスポートを（　）しておきます。', '確認', '天気', '約束', '習慣', 'A', '確認 (かくにん = memastikan/konfirmasi) paling tepat sebelum keberangkatan perjalanan.', 'N3'],
      [2, 'MALAM', 'BACA_KANJI', 'Pilih bacaan hiragana yang tepat untuk kanji bertanda【 】:\n友達との【約束】を守ります。', 'やくぞく', 'やくそく', 'やすそく', 'じゅんび', 'B', '約束 dibaca やくそく (janji). 約 (やく) + 束 (そく).', 'N4']
    ];
    var qRows = [];
    for (var q = 0; q < quizSeed.length; q++) {
      var item = quizSeed[q];
      qRows.push([
        formatSequentialId_('QZH-' + ym + '-', q + 1),
        item[0], item[1], item[2], item[3], item[4], item[5], item[6], item[7], item[8], item[9], item[10], now
      ]);
    }
    sheet.getRange(2, 1, qRows.length, 13).setValues(qRows);
  }
}

function ensureSheetReady_(sheetName) {
  if (__VERIFIED_SHEETS__[sheetName]) {
    return __VERIFIED_SHEETS__[sheetName];
  }
  var ss = getAppSpreadsheet_();
  var sheet = ss.getSheetByName(sheetName);
  var expectedCols = SHEET_COL_COUNTS[sheetName] || 9;
  if (!sheet || sheet.getLastColumn() < expectedCols) {
    setupDatabase();
    sheet = ss.getSheetByName(sheetName);
  }
  if (sheet) __VERIFIED_SHEETS__[sheetName] = sheet;
  return sheet;
}

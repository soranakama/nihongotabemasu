/**
 * ============================================================================
 * NIHONGO TABEMASU (日本語食べます) — auth.gs (v2.0)
 * Autentikasi Multi-User: Auto-Deteksi Google Workspace + Fallback Email & PIN
 * Mendukung pelacakan CurrentDay (Kurikulum Berurutan Anti-Lompat Hari)
 * ============================================================================
 */

var SESSION_TTL_MS = 24 * 60 * 60 * 1000; // 24 jam

function ensureAuthSecret_() {
  var props = PropertiesService.getScriptProperties();
  var secret = props.getProperty('AUTH_SECRET');
  if (!secret) {
    secret = Utilities.getUuid() + '-' + Utilities.getUuid();
    props.setProperty('AUTH_SECRET', secret);
  }
  return secret;
}

function sha256Hex_(inputStr) {
  var bytes = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    String(inputStr),
    Utilities.Charset.UTF_8
  );
  var out = [];
  for (var i = 0; i < bytes.length; i++) {
    var b = bytes[i];
    if (b < 0) b += 256;
    var hex = b.toString(16);
    if (hex.length === 1) hex = '0' + hex;
    out.push(hex);
  }
  return out.join('');
}

function hashPin_(email, pin) {
  var secret = ensureAuthSecret_();
  return sha256Hex_(secret + '|PIN|' + String(email).toLowerCase().trim() + '|' + String(pin).trim());
}

function signSessionToken_(email, role) {
  var secret = ensureAuthSecret_();
  var exp = new Date().getTime() + SESSION_TTL_MS;
  var payload = String(email).toLowerCase().trim() + '|' + String(role) + '|' + String(exp);
  var sig = sha256Hex_(secret + '|TOKEN|' + payload);
  return Utilities.base64EncodeWebSafe(payload + '|' + sig);
}

function parseAndVerifyToken_(token) {
  if (!token || typeof token !== 'string') return null;
  try {
    var decodedBytes = Utilities.base64DecodeWebSafe(token);
    var decoded = Utilities.newBlob(decodedBytes).getDataAsString('UTF-8');
    var parts = decoded.split('|');
    if (parts.length !== 4) return null;

    var email = parts[0];
    var role = parts[1];
    var exp = parseInt(parts[2], 10);
    var sig = parts[3];

    if (isNaN(exp) || new Date().getTime() > exp) return null;
    var secret = ensureAuthSecret_();
    var expectedSig = sha256Hex_(secret + '|TOKEN|' + email + '|' + role + '|' + String(exp));
    if (sig !== expectedSig) return null;

    return { email: email, role: role };
  } catch (e) {
    return null;
  }
}

function findUserByEmail_(email) {
  var normalized = String(email || '').toLowerCase().trim();
  if (!normalized) return null;
  var sheet = ensureSheetReady_(SHEET_NAMES.USERS);
  var lastRow = sheet.getLastRow();
  if (lastRow <= 1) return null;
  var rows = sheet.getRange(2, 1, lastRow - 1, 11).getDisplayValues();
  for (var i = 0; i < rows.length; i++) {
    var rowEmail = String(rows[i][COL_USERS.EMAIL] || '').toLowerCase().trim();
    if (rowEmail === normalized) {
      var curDay = parseInt(rows[i][COL_USERS.CURRENT_DAY], 10);
      var usrStreak = parseInt(rows[i][COL_USERS.STREAK], 10);
      return {
        rowIndex: i + 2,
        userId: rows[i][COL_USERS.USER_ID],
        email: rowEmail,
        displayName: rows[i][COL_USERS.NAME],
        pinHash: rows[i][COL_USERS.PIN_HASH],
        role: rows[i][COL_USERS.ROLE] || 'Learner',
        targetLevel: rows[i][COL_USERS.TARGET_LVL] || 'ALL',
        createdAt: rows[i][COL_USERS.CREATED_AT],
        currentDay: (!isNaN(curDay) && curDay >= 1) ? curDay : 1,
        lastCompletedDayDate: String(rows[i][COL_USERS.LAST_DAY_DATE] || '').trim(),
        streak: (!isNaN(usrStreak) && usrStreak >= 0) ? usrStreak : 0,
        jlptTargetDate: String(rows[i][COL_USERS.JLPT_TARGET_DATE] || '').trim()
      };
    }
  }
  return null;
}

function sanitizeUserPublic_(userObj) {
  return {
    userId: userObj.userId,
    email: userObj.email,
    displayName: userObj.displayName,
    role: userObj.role,
    targetLevel: userObj.targetLevel || 'ALL',
    createdAt: userObj.createdAt,
    currentDay: userObj.currentDay || 1,
    lastCompletedDayDate: userObj.lastCompletedDayDate || '',
    streak: userObj.streak || 0,
    jlptTargetDate: userObj.jlptTargetDate || ''
  };
}

function getSpreadsheetOwnerEmail_() {
  try {
    var ss = getAppSpreadsheet_();
    var owner = ss.getOwner();
    return owner ? String(owner.getEmail() || '').toLowerCase().trim() : '';
  } catch (e) {
    return '';
  }
}

function detectGoogleWorkspaceEmail_() {
  try {
    var email = Session.getActiveUser().getEmail();
    if (email && email.indexOf('@') > 0) {
      return String(email).toLowerCase().trim();
    }
  } catch (e) {
    // Diblokir privasi untuk akun Gmail pribadi — lanjut ke fallback Email & PIN
  }
  return '';
}

function ensureWorkspaceUser_(email) {
  var existing = findUserByEmail_(email);
  if (existing) return existing;

  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var recheck = findUserByEmail_(email);
    if (recheck) return recheck;

    var sheet = ensureSheetReady_(SHEET_NAMES.USERS);
    var isFirstOrOwner = (sheet.getLastRow() <= 1) || (email === getSpreadsheetOwnerEmail_());
    var role = isFirstOrOwner ? 'Admin' : 'Learner';
    var displayName = email.split('@')[0];
    var userId = generateNextId_(sheet, COL_USERS.USER_ID, 'USR', getYearMonthJST_());
    var now = getNowJST_();

    sheet.appendRow([userId, email, displayName, '', role, 'ALL', now, 1, '', 0, '']);
    SpreadsheetApp.flush();

    return {
      rowIndex: sheet.getLastRow(),
      userId: userId,
      email: email,
      displayName: displayName,
      pinHash: '',
      role: role,
      targetLevel: 'ALL',
      createdAt: now,
      currentDay: 1,
      lastCompletedDayDate: '',
      streak: 0,
      jlptTargetDate: ''
    };
  } finally {
    lock.releaseLock();
  }
}

function resolveActiveSession_(clientToken) {
  if (clientToken) {
    var parsed = parseAndVerifyToken_(clientToken);
    if (parsed) {
      var tokenUser = findUserByEmail_(parsed.email);
      if (tokenUser) {
        return {
          authenticated: true,
          authMode: 'pin',
          token: clientToken,
          user: sanitizeUserPublic_(tokenUser)
        };
      }
    }
  }

  var googleEmail = detectGoogleWorkspaceEmail_();
  if (googleEmail) {
    var wsUser = ensureWorkspaceUser_(googleEmail);
    var wsToken = signSessionToken_(wsUser.email, wsUser.role);
    return {
      authenticated: true,
      authMode: 'google',
      token: wsToken,
      user: sanitizeUserPublic_(wsUser)
    };
  }

  return { authenticated: false };
}

function requireAuth_(clientToken) {
  var session = resolveActiveSession_(clientToken);
  if (!session.authenticated) {
    throw new Error('Sesi berakhir atau Anda belum masuk. Silakan login kembali.');
  }
  return session;
}

function requireAdmin_(clientToken) {
  var session = requireAuth_(clientToken);
  if (session.user.role !== 'Admin') {
    throw new Error('Akses ditolak. Fitur Dapur Materi hanya tersedia untuk Admin.');
  }
  return session;
}

function isValidEmail_(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim());
}

function apiRegister(displayName, email, pin) {
  try {
    var cleanName = String(displayName || '').trim();
    var cleanEmail = String(email || '').toLowerCase().trim();
    var cleanPin = String(pin || '').trim();

    if (cleanName.length < 2 || cleanName.length > 50) {
      return { ok: false, error: 'Nama tampilan minimal 2 huruf dan maksimal 50 huruf.' };
    }
    if (!isValidEmail_(cleanEmail)) {
      return { ok: false, error: 'Format alamat email tidak valid.' };
    }
    if (!/^\d{6}$/.test(cleanPin)) {
      return { ok: false, error: 'PIN wajib berupa 6 digit angka.' };
    }

    var lock = LockService.getScriptLock();
    lock.waitLock(15000);
    var newUser;
    try {
      ensureSheetReady_(SHEET_NAMES.USERS);
      if (findUserByEmail_(cleanEmail)) {
        return { ok: false, error: 'Email tersebut sudah terdaftar. Silakan pindah ke tab Masuk.' };
      }

      var sheet = ensureSheetReady_(SHEET_NAMES.USERS);
      var isFirstOrOwner = (sheet.getLastRow() <= 1) || (cleanEmail === getSpreadsheetOwnerEmail_());
      var role = isFirstOrOwner ? 'Admin' : 'Learner';
      var userId = generateNextId_(sheet, COL_USERS.USER_ID, 'USR', getYearMonthJST_());
      var pinHash = hashPin_(cleanEmail, cleanPin);
      var now = getNowJST_();

      sheet.appendRow([userId, cleanEmail, cleanName, pinHash, role, 'ALL', now, 1, '', 0, '']);
      SpreadsheetApp.flush();

      newUser = {
        userId: userId,
        email: cleanEmail,
        displayName: cleanName,
        role: role,
        targetLevel: 'ALL',
        createdAt: now,
        currentDay: 1,
        lastCompletedDayDate: '',
        streak: 0,
        jlptTargetDate: ''
      };
    } finally {
      lock.releaseLock();
    }

    var token = signSessionToken_(newUser.email, newUser.role);
    var dashboard = buildDashboardPayload_(newUser);
    return {
      ok: true,
      token: token,
      user: newUser,
      dashboard: dashboard,
      message: newUser.role === 'Admin'
        ? 'Akun pertama berhasil dibuat sebagai Admin!'
        : 'Pendaftaran berhasil! Selamat datang di Day 1.'
    };
  } catch (err) {
    return { ok: false, error: err.message || 'Gagal mendaftarkan akun.' };
  }
}

function apiLogin(email, pin) {
  try {
    var cleanEmail = String(email || '').toLowerCase().trim();
    var cleanPin = String(pin || '').trim();

    if (!isValidEmail_(cleanEmail)) {
      return { ok: false, error: 'Masukkan alamat email yang valid.' };
    }
    if (!/^\d{6}$/.test(cleanPin)) {
      return { ok: false, error: 'PIN harus terdiri dari 6 digit angka.' };
    }

    ensureSheetReady_(SHEET_NAMES.USERS);
    var existing = findUserByEmail_(cleanEmail);
    if (!existing) {
      return { ok: false, error: 'Akun tidak ditemukan. Silakan daftar terlebih dahulu.' };
    }
    if (!existing.pinHash) {
      return { ok: false, error: 'Akun ini terdaftar lewat Google Workspace tanpa PIN.' };
    }

    if (hashPin_(cleanEmail, cleanPin) !== existing.pinHash) {
      return { ok: false, error: 'Email atau PIN salah. Silakan coba lagi.' };
    }

    var pubUser = sanitizeUserPublic_(existing);
    var token = signSessionToken_(pubUser.email, pubUser.role);
    var dashboard = buildDashboardPayload_(pubUser);
    return {
      ok: true,
      token: token,
      user: pubUser,
      dashboard: dashboard
    };
  } catch (err) {
    return { ok: false, error: err.message || 'Gagal masuk ke sistem.' };
  }
}

function apiUpdateTargetLevel(clientToken, targetLevel) {
  try {
    var session = requireAuth_(clientToken);
    var lvl = String(targetLevel || 'ALL').toUpperCase().trim();
    var allowed = ['ALL', 'N5', 'N4', 'N3', 'N2', 'N1'];
    if (allowed.indexOf(lvl) === -1) {
      return { ok: false, error: 'Level JLPT tidak valid.' };
    }

    var lock = LockService.getScriptLock();
    lock.waitLock(15000);
    try {
      var found = findUserByEmail_(session.user.email);
      if (!found) return { ok: false, error: 'Data pengguna tidak ditemukan.' };
      var sheet = ensureSheetReady_(SHEET_NAMES.USERS);
      sheet.getRange(found.rowIndex, COL_USERS.TARGET_LVL + 1).setValue(lvl);
      SpreadsheetApp.flush();
    } finally {
      lock.releaseLock();
    }

    session.user.targetLevel = lvl;
    var dashboard = buildDashboardPayload_(session.user);
    return {
      ok: true,
      user: session.user,
      dashboard: dashboard
    };
  } catch (err) {
    return { ok: false, error: err.message || 'Gagal memperbarui filter level.' };
  }
}

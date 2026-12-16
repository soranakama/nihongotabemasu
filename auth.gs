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
  var rows = sheet.getRange(2, 1, lastRow - 1, 12).getDisplayValues();
  for (var i = 0; i < rows.length; i++) {
    var rowEmail = String(rows[i][COL_USERS.EMAIL] || '').toLowerCase().trim();
    if (rowEmail === normalized) {
      var curDay = parseInt(rows[i][COL_USERS.CURRENT_DAY], 10);
      var usrStreak = parseInt(rows[i][COL_USERS.STREAK], 10);
      var accStatus = String(rows[i][COL_USERS.ACCOUNT_STATUS] || '').trim() || 'Active';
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
        jlptTargetDate: String(rows[i][COL_USERS.JLPT_TARGET_DATE] || '').trim(),
        accountStatus: accStatus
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
    jlptTargetDate: userObj.jlptTargetDate || '',
    accountStatus: userObj.accountStatus || 'Active'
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

    sheet.appendRow([userId, email, displayName, '', role, 'ALL', now, 1, '', 0, '', 'Active']);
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
      jlptTargetDate: '',
      accountStatus: 'Active'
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
        if (tokenUser.accountStatus === 'Blocked') {
          return { authenticated: false, blocked: true };
        }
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
    if (wsUser.accountStatus === 'Blocked') {
      return { authenticated: false, blocked: true };
    }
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
  if (session.blocked) {
    throw new Error('Akun Anda sedang dinonaktifkan oleh Admin. Hubungi Pengajar untuk informasi lebih lanjut.');
  }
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

function apiRegister(displayName, email, pin, inviteCode) {
  try {
    var cleanName = String(displayName || '').trim();
    var cleanEmail = String(email || '').toLowerCase().trim();
    var cleanPin = String(pin || '').trim();
    var cleanCode = String(inviteCode || '').toUpperCase().trim();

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
      var assignedLevel = isFirstOrOwner ? 'ALL' : 'N4';
      var inviteRowIndex = -1;
      var inviteSheet = null;

      // Wajib Kode Undangan Sekali Pakai untuk semua pendaftar siswa (Opsi A)
      if (!isFirstOrOwner) {
        if (!cleanCode) {
          return { ok: false, error: 'Pendaftaran memerlukan Kode Undangan sekali pakai dari Pengajar/Admin.' };
        }
        inviteSheet = ensureSheetReady_(SHEET_NAMES.INVITECODES);
        var invLastRow = inviteSheet.getLastRow();
        if (invLastRow <= 1) {
          return { ok: false, error: 'Kode undangan tidak valid atau belum diterbitkan oleh Admin.' };
        }
        var invRows = inviteSheet.getRange(2, 1, invLastRow - 1, 7).getDisplayValues();
        var matchedLevel = '';
        for (var idx = 0; idx < invRows.length; idx++) {
          var codeVal = String(invRows[idx][COL_INVITE.CODE] || '').toUpperCase().trim();
          if (codeVal === cleanCode) {
            var codeStatus = String(invRows[idx][COL_INVITE.STATUS] || '').trim();
            if (codeStatus !== 'Active') {
              return { ok: false, error: 'Kode undangan "' + cleanCode + '" sudah terpakai atau dicabut! Minta kode baru ke Pengajar.' };
            }
            inviteRowIndex = idx + 2;
            matchedLevel = String(invRows[idx][COL_INVITE.TARGET_LVL] || 'N4').toUpperCase().trim();
            break;
          }
        }
        if (inviteRowIndex === -1) {
          return { ok: false, error: 'Kode undangan "' + cleanCode + '" tidak ditemukan. Periksa kembali penulisan kode.' };
        }
        assignedLevel = (['ALL', 'N5', 'N4', 'N3', 'N2', 'N1'].indexOf(matchedLevel) !== -1) ? matchedLevel : 'N4';
      }

      var userId = generateNextId_(sheet, COL_USERS.USER_ID, 'USR', getYearMonthJST_());
      var pinHash = hashPin_(cleanEmail, cleanPin);
      var now = getNowJST_();

      sheet.appendRow([userId, cleanEmail, cleanName, pinHash, role, assignedLevel, now, 1, '', 0, '', 'Active']);

      // Hanguskan kode undangan secara atomik di dalam LockService yang sama
      if (inviteSheet && inviteRowIndex !== -1) {
        inviteSheet.getRange(inviteRowIndex, COL_INVITE.STATUS + 1, 1, 2).setValues([['Used', cleanEmail]]);
      }

      SpreadsheetApp.flush();
      clearExecutionMemo_();

      newUser = {
        userId: userId,
        email: cleanEmail,
        displayName: cleanName,
        role: role,
        targetLevel: assignedLevel,
        createdAt: now,
        currentDay: 1,
        lastCompletedDayDate: '',
        streak: 0,
        jlptTargetDate: '',
        accountStatus: 'Active'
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
        : 'Pendaftaran berhasil! Kelas Anda aktif di level ' + newUser.targetLevel + ' (Day 1).'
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
    if (existing.accountStatus === 'Blocked') {
      return { ok: false, error: 'Akun Anda sedang dinonaktifkan oleh Admin. Hubungi Pengajar untuk akses kembali.' };
    }
    var pinJustActivated = false;
    if (!existing.pinHash) {
      // Akun Google Workspace lama tanpa PIN (misal Admin): aktifkan 6-digit PIN pertama secara atomik
      var pinLock = LockService.getScriptLock();
      pinLock.waitLock(15000);
      try {
        var fresh = findUserByEmail_(cleanEmail);
        if (!fresh) {
          return { ok: false, error: 'Akun tidak ditemukan. Silakan daftar terlebih dahulu.' };
        }
        if (!fresh.pinHash) {
          var activatedHash = hashPin_(cleanEmail, cleanPin);
          var uSheet = ensureSheetReady_(SHEET_NAMES.USERS);
          uSheet.getRange(fresh.rowIndex, COL_USERS.PIN_HASH + 1).setValue(activatedHash);
          SpreadsheetApp.flush();
      clearExecutionMemo_();
          existing.pinHash = activatedHash;
          pinJustActivated = true;
        } else {
          existing.pinHash = fresh.pinHash;
        }
      } finally {
        pinLock.releaseLock();
      }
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
      dashboard: dashboard,
      message: pinJustActivated ? 'PIN 6 digit berhasil diaktifkan untuk akun Anda!' : ''
    };
  } catch (err) {
    return { ok: false, error: err.message || 'Gagal masuk ke sistem.' };
  }
}

function apiUpdateTargetLevel(clientToken, targetLevel) {
  try {
    var session = requireAuth_(clientToken);
    if (session.user.role !== 'Admin') {
      return { ok: false, error: 'Kelas level akun Anda dikunci di ' + (session.user.targetLevel || 'N4') + '. Hubungi Pengajar/Admin untuk naik kelas.' };
    }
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
      clearExecutionMemo_();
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

/**
 * ============================================================================
 * ADMIN: KELOLA KELAS SISWA, BLOKIR AKUN, & KODE UNDANGAN SEKALI PAKAI (v2.5)
 * ============================================================================
 */
function apiAdminListUsers(clientToken) {
  try {
    requireAdmin_(clientToken);
    var sheet = ensureSheetReady_(SHEET_NAMES.USERS);
    var lastRow = sheet.getLastRow();
    var presenceSnap = getOnlinePresenceSnapshot_();
    var users = [];
    if (lastRow > 1) {
      var rows = sheet.getRange(2, 1, lastRow - 1, 12).getDisplayValues();
      for (var i = 0; i < rows.length; i++) {
        var r = rows[i];
        var em = String(r[COL_USERS.EMAIL] || '').toLowerCase().trim();
        if (!em) continue;
        var pr = presenceSnap.byEmail[em] || null;
        users.push({
          userId: r[COL_USERS.USER_ID],
          email: em,
          displayName: r[COL_USERS.NAME] || 'Pengguna',
          role: r[COL_USERS.ROLE] || 'Learner',
          targetLevel: String(r[COL_USERS.TARGET_LVL] || 'ALL').toUpperCase().trim(),
          currentDay: parseInt(r[COL_USERS.CURRENT_DAY], 10) || 1,
          streak: parseInt(r[COL_USERS.STREAK], 10) || 0,
          accountStatus: String(r[COL_USERS.ACCOUNT_STATUS] || '').trim() || 'Active',
          createdAt: r[COL_USERS.CREATED_AT],
          presenceStatus: pr ? pr.status : 'offline',
          presenceActivity: pr ? pr.activity : '',
          presenceAgoSec: pr ? pr.agoSec : -1,
          presenceLastSeenJST: pr ? pr.lastSeenJST : ''
        });
      }
    }
    return {
      ok: true,
      users: users,
      presence: {
        onlineCount: presenceSnap.onlineCount,
        recentCount: presenceSnap.recentCount,
        activeList: presenceSnap.activeList
      }
    };
  } catch (err) {
    return { ok: false, error: err.message || 'Gagal memuat daftar siswa.' };
  }
}

/**
 * Heartbeat ringan berbasis RAM CacheService (0 penulisan ke Google Sheets)
 */
function apiPingPresence(clientToken, activityLabel) {
  try {
    var session = requireAuth_(clientToken);
    recordUserPresence_(session.user, activityLabel || 'Membuka Meja Makan');
    return { ok: true, ts: Date.now() };
  } catch (err) {
    return { ok: false, error: err.message || 'Gagal memperbarui status online.' };
  }
}

/**
 * Snapshot cepat khusus Admin untuk menyegarkan Live Monitor tanpa membaca ulang seluruh tab Sheets
 */
function apiAdminGetOnlinePresence(clientToken) {
  try {
    var session = requireAdmin_(clientToken);
    recordUserPresence_(session.user, 'Memantau Dapur Materi (Admin)');
    var snap = getOnlinePresenceSnapshot_();
    return {
      ok: true,
      presence: {
        onlineCount: snap.onlineCount,
        recentCount: snap.recentCount,
        activeList: snap.activeList,
        checkedAtJST: getNowJST_()
      }
    };
  } catch (err) {
    return { ok: false, error: err.message || 'Gagal memuat status online.' };
  }
}

function apiAdminUpdateUser(clientToken, targetEmail, newLevel, newStatus) {
  try {
    var session = requireAdmin_(clientToken);
    var cleanEmail = String(targetEmail || '').toLowerCase().trim();
    var lvl = String(newLevel || '').toUpperCase().trim();
    var st = (String(newStatus || '').trim() === 'Blocked') ? 'Blocked' : 'Active';
    var allowed = ['ALL', 'N5', 'N4', 'N3', 'N2', 'N1'];
    if (allowed.indexOf(lvl) === -1) {
      return { ok: false, error: 'Level JLPT tidak valid.' };
    }
    if (cleanEmail === session.user.email && st === 'Blocked') {
      return { ok: false, error: 'Anda tidak dapat memblokir akun Admin Anda sendiri.' };
    }

    var lock = LockService.getScriptLock();
    lock.waitLock(15000);
    try {
      var found = findUserByEmail_(cleanEmail);
      if (!found) return { ok: false, error: 'Akun siswa tidak ditemukan.' };
      var sheet = ensureSheetReady_(SHEET_NAMES.USERS);
      sheet.getRange(found.rowIndex, COL_USERS.TARGET_LVL + 1).setValue(lvl);
      sheet.getRange(found.rowIndex, COL_USERS.ACCOUNT_STATUS + 1).setValue(st);
      SpreadsheetApp.flush();
      clearExecutionMemo_();
    } finally {
      lock.releaseLock();
    }

    return {
      ok: true,
      email: cleanEmail,
      targetLevel: lvl,
      accountStatus: st,
      message: 'Akun ' + cleanEmail + ' diperbarui: Kelas ' + lvl + ' (' + st + ').'
    };
  } catch (err) {
    return { ok: false, error: err.message || 'Gagal memperbarui data siswa.' };
  }
}

function randomInviteSegment_(len) {
  var chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  var out = '';
  for (var i = 0; i < len; i++) {
    out += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return out;
}

function apiAdminListInviteCodes(clientToken) {
  try {
    requireAdmin_(clientToken);
    var sheet = ensureSheetReady_(SHEET_NAMES.INVITECODES);
    var lastRow = sheet.getLastRow();
    var codes = [];
    if (lastRow > 1) {
      var rows = sheet.getRange(2, 1, lastRow - 1, 7).getDisplayValues();
      for (var i = rows.length - 1; i >= 0; i--) {
        var r = rows[i];
        if (!r[COL_INVITE.CODE]) continue;
        codes.push({
          codeId: r[COL_INVITE.CODE_ID],
          code: r[COL_INVITE.CODE],
          targetLevel: r[COL_INVITE.TARGET_LVL] || 'N4',
          status: r[COL_INVITE.STATUS] || 'Active',
          usedByEmail: r[COL_INVITE.USED_BY] || '',
          note: r[COL_INVITE.NOTE] || '',
          createdAt: r[COL_INVITE.CREATED_AT] || ''
        });
      }
    }
    return { ok: true, codes: codes };
  } catch (err) {
    return { ok: false, error: err.message || 'Gagal memuat kode undangan.' };
  }
}

function apiAdminGenerateInviteCodes(clientToken, targetLevel, count, note) {
  try {
    requireAdmin_(clientToken);
    var lvl = String(targetLevel || 'N4').toUpperCase().trim();
    if (['N5', 'N4', 'N3', 'N2', 'N1', 'ALL'].indexOf(lvl) === -1) {
      return { ok: false, error: 'Pilih level kelas valid (N5–N1).' };
    }
    var qty = Math.max(1, Math.min(20, parseInt(count, 10) || 1));
    var cleanNote = String(note || '').trim().slice(0, 80);

    var lock = LockService.getScriptLock();
    lock.waitLock(15000);
    var created = [];
    try {
      var sheet = ensureSheetReady_(SHEET_NAMES.INVITECODES);
      var existingSet = {};
      var lastRow = sheet.getLastRow();
      if (lastRow > 1) {
        var cur = sheet.getRange(2, 1, lastRow - 1, 2).getDisplayValues();
        for (var e = 0; e < cur.length; e++) {
          existingSet[String(cur[e][1] || '').toUpperCase().trim()] = true;
        }
      }

      var ym = getYearMonthJST_();
      var nextIdStr = generateNextId_(sheet, COL_INVITE.CODE_ID, 'INV', ym);
      var seq = parseInt(nextIdStr.split('-')[2], 10) || 1;
      var now = getNowJST_();
      var newRows = [];

      for (var c = 0; c < qty; c++) {
        var code = '';
        var tries = 0;
        do {
          code = 'NT-' + lvl + '-' + randomInviteSegment_(4);
          tries++;
        } while (existingSet[code] && tries < 20);
        existingSet[code] = true;

        var cid = formatSequentialId_('INV-' + ym + '-', seq + c);
        newRows.push([cid, code, lvl, 'Active', '', cleanNote, now]);
        created.push({
          codeId: cid,
          code: code,
          targetLevel: lvl,
          status: 'Active',
          usedByEmail: '',
          note: cleanNote,
          createdAt: now
        });
      }

      sheet.getRange(sheet.getLastRow() + 1, 1, newRows.length, 7).setValues(newRows);
      SpreadsheetApp.flush();
      clearExecutionMemo_();
    } finally {
      lock.releaseLock();
    }

    return {
      ok: true,
      created: created,
      message: 'Berhasil membuat ' + created.length + ' kode undangan sekali pakai untuk kelas ' + lvl + '!'
    };
  } catch (err) {
    return { ok: false, error: err.message || 'Gagal membuat kode undangan.' };
  }
}

function apiAdminRevokeInviteCode(clientToken, codeId) {
  try {
    requireAdmin_(clientToken);
    var cleanId = String(codeId || '').trim();
    if (!cleanId) return { ok: false, error: 'CodeID tidak valid.' };

    var lock = LockService.getScriptLock();
    lock.waitLock(15000);
    try {
      var sheet = ensureSheetReady_(SHEET_NAMES.INVITECODES);
      var lastRow = sheet.getLastRow();
      if (lastRow <= 1) return { ok: false, error: 'Kode tidak ditemukan.' };
      var rows = sheet.getRange(2, 1, lastRow - 1, 4).getDisplayValues();
      var targetRow = -1;
      for (var i = 0; i < rows.length; i++) {
        if (String(rows[i][COL_INVITE.CODE_ID] || '').trim() === cleanId) {
          if (String(rows[i][COL_INVITE.STATUS] || '').trim() === 'Used') {
            return { ok: false, error: 'Kode sudah terpakai dan tidak perlu dicabut.' };
          }
          targetRow = i + 2;
          break;
        }
      }
      if (targetRow === -1) return { ok: false, error: 'Kode undangan tidak ditemukan.' };
      sheet.getRange(targetRow, COL_INVITE.STATUS + 1).setValue('Revoked');
      SpreadsheetApp.flush();
      clearExecutionMemo_();
    } finally {
      lock.releaseLock();
    }

    return { ok: true, codeId: cleanId, message: 'Kode undangan dicabut (tidak dapat dipakai daftar lagi).' };
  } catch (err) {
    return { ok: false, error: err.message || 'Gagal mencabut kode undangan.' };
  }
}

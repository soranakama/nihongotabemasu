/**
 * ============================================================================
 * NIHONGO TABEMASU (日本語食べます) — code.gs
 * Entry Point Web App (doGet), Template Include, & API Bootstrap
 * ============================================================================
 */

function doGet(e) {
  if (e && e.parameter && e.parameter.ping === '1') {
    return ContentService
      .createTextOutput(JSON.stringify({ ok: true, service: 'Nihongo Tabemasu GAS API', version: '2.4' }))
      .setMimeType(ContentService.MimeType.JSON);
  }
  var template = HtmlService.createTemplateFromFile('index');
  return template
    .evaluate()
    .setTitle('Nihongo Tabemasu — 日本語食べます')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1.0, maximum-scale=5.0');
}

/**
 * Router HTTP POST JSON untuk Frontend Hybrid (Vercel / Hosting Eksternal).
 * Menerima body text/plain berisi JSON { fn: "api...", args: [...] } agar bebas CORS preflight.
 */
function doPost(e) {
  try {
    var raw = (e && e.postData && e.postData.contents) ? String(e.postData.contents) : '{}';
    var req = JSON.parse(raw);
    var fnName = String((req && req.fn) || '').trim();
    var args = Array.isArray(req && req.args) ? req.args : [];

    var handlers = {
      apiBootstrap: apiBootstrap,
      apiGetDashboard: apiGetDashboard,
      apiRegister: apiRegister,
      apiLogin: apiLogin,
      apiUpdateTargetLevel: apiUpdateTargetLevel,
      apiStartAsagohan: apiStartAsagohan,
      apiSaveAsagohanCheckpoint: apiSaveAsagohanCheckpoint,
      apiStartHirugohan: apiStartHirugohan,
      apiSubmitHirugohan: apiSubmitHirugohan,
      apiStartBangohan: apiStartBangohan,
      apiSubmitBangohan: apiSubmitBangohan,
      apiGetLeaderboard: apiGetLeaderboard,
      apiStartNgemil: apiStartNgemil,
      apiToggleHardMark: apiToggleHardMark,
      apiLogStudyMinutes: apiLogStudyMinutes,
      apiGetCalendarStats: apiGetCalendarStats,
      apiUpdateJlptDate: apiUpdateJlptDate,
      apiGetBunpouNotes: apiGetBunpouNotes,
      apiSearchStudyMaterials: apiSearchStudyMaterials,
      apiAdminListUsers: apiAdminListUsers,
      apiAdminUpdateUser: apiAdminUpdateUser,
      apiAdminListInviteCodes: apiAdminListInviteCodes,
      apiAdminGenerateInviteCodes: apiAdminGenerateInviteCodes,
      apiAdminRevokeInviteCode: apiAdminRevokeInviteCode,
      apiPingPresence: apiPingPresence,
      apiAdminGetOnlinePresence: apiAdminGetOnlinePresence,
      apiListMaterials: apiListMaterials,
      apiGetNextMaterialId: apiGetNextMaterialId,
      apiSaveMaterial: apiSaveMaterial,
      apiDeleteMaterial: apiDeleteMaterial,
      apiBulkImportMaterials: apiBulkImportMaterials,
      apiGetGeminiKeyStatus: apiGetGeminiKeyStatus,
      apiSaveGeminiApiKey: apiSaveGeminiApiKey,
      apiExtractMaterialFromFile: apiExtractMaterialFromFile
    };

    var fn = handlers[fnName];
    if (typeof fn !== 'function') {
      return ContentService
        .createTextOutput(JSON.stringify({ ok: false, error: 'Endpoint API tidak dikenal: ' + fnName }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    var result = fn.apply(null, args);
    return ContentService
      .createTextOutput(JSON.stringify(result))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService
      .createTextOutput(JSON.stringify({ ok: false, error: (err && err.message) ? err.message : 'Gagal memproses permintaan API.' }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

/**
 * Helper untuk menyisipkan berkas partial HTML (css.html, js.html)
 */
function include(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}

/**
 * Bootstrap awal saat aplikasi dibuka di browser klien.
 * Memeriksa auto-deteksi Google Workspace atau token sesi tersimpan.
 */
function apiBootstrap(clientToken) {
  try {
    ensureSheetReady_(SHEET_NAMES.USERS);
    var session = resolveActiveSession_(clientToken);
    if (!session.authenticated) {
      return {
        ok: true,
        authenticated: false,
        todayJST: getStudyDateJST_(),
        secondsUntilReset: getSecondsUntilStudyResetJST_()
      };
    }

    recordUserPresence_(session.user, 'Membuka Meja Makan');
    var dashboard = buildDashboardPayload_(session.user);
    return {
      ok: true,
      authenticated: true,
      authMode: session.authMode,
      token: session.token,
      user: session.user,
      dashboard: dashboard
    };
  } catch (err) {
    return {
      ok: false,
      error: err.message || 'Gagal memuat aplikasi.'
    };
  }
}

/**
 * Mengambil ulang data Dashboard Meja Makan (untuk tombol Refresh Data)
 */
function apiGetDashboard(clientToken, viewDay, forceClearCache) {
  try {
    var session = requireAuth_(clientToken);
    if (forceClearCache) {
      invalidateMaterialCache_();
    }
    recordUserPresence_(session.user, viewDay ? ('Melihat Day ' + viewDay) : 'Membuka Meja Makan');
    var dashboard = buildDashboardPayload_(session.user, viewDay);
    return {
      ok: true,
      user: session.user,
      dashboard: dashboard
    };
  } catch (err) {
    return {
      ok: false,
      error: err.message || 'Gagal memperbarui Dashboard.'
    };
  }
}

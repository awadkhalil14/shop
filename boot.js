/* ============ boot ============ */
(function () {
  function boot() {
    UI.initShell();
    DB.load().then(function () {
      try { Seed.demoTransactions(); } catch (e) { }
      try { autoBackup(); } catch (e) { }
      UI.go('cashier', {}, { root: true, tab: 'cashier' });
    });
  }

  function autoBackup() {
    var S = DB.get();
    var last = S.settings.lastAutoBackup || '';
    if (last) {
      var d = new Date(last).getTime();
      if (!isNaN(d) && (Date.now() - d) < 7 * 864e5) return;
    }
    if (!window.Native || !Native.backup) return;
    var r = String(Native.backup(JSON.stringify(S), 'shop-backup-auto-' + DB.today() + '.json'));
    if (r.indexOf('ERR:') === 0) return;
    S.settings.lastAutoBackup = DB.today();
    DB.save();
  }

  document.getElementById('backBtn').addEventListener('click', function () { UI.back(); });

  window.__androidBack = function () {
    try { return UI.back(); } catch (e) { return false; }
  };

  window.__scanResult = function (code) {
    try {
      if (UI.handleScan(code)) return;
      if (UI.stack().length && UI.stack()[UI.stack().length - 1].name !== 'cashier') {
        UI.stack().length = 0;
        UI.go('cashier', {}, { root: true, tab: 'cashier' });
      }
      Cashier.scanResult(code);
    } catch (e) {
      try { console.error('scan failed', e); } catch (e2) { }
      UI.toast('حصل خطأ، جرّب تاني', 'err');
    }
  };

  window.__onResume = function () {
    try { UI.paint(); } catch (e) { }
  };
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) window.__onResume();
  });
  window.addEventListener('focus', function () { window.__onResume(); });

  window.__restoreData = function (text) {
    try {
      var obj = JSON.parse(text);
      if (!obj || !obj.products || !obj.invoices) { UI.toast('الملف مش نسخة صحيحة', 'err'); return; }
      var s = DB.get();
      Object.keys(s).forEach(function (k) { delete s[k]; });
      Object.assign(s, obj);
      DB.save();
      UI.toast('تم استرجاع النسخة');
      UI.paint();
    } catch (e) {
      UI.toast('الملف تالف', 'err');
    }
  };

  window.addEventListener('pagehide', function () { DB.flush(); });
  document.addEventListener('visibilitychange', function () { if (document.hidden) DB.flush(); });

  boot();
})();

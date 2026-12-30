/* native-web.js — بديل جسر الأندرويد في نسخة المتصفح
   بيخلي الحفظ والاسترجاع والطباعة والمشاركة والمسح تشتغل من غير تطبيق. */
(function () {
  if (window.Native && window.Native.backup) return;

  function download(name, text, mime) {
    try {
      var blob = new Blob([text], { type: (mime || 'application/json') + ';charset=utf-8' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = name;
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      setTimeout(function () {
        try { document.body.removeChild(a); URL.revokeObjectURL(url); } catch (e) { }
      }, 4000);
      return 'Download/' + name;
    } catch (e) {
      return 'ERR:' + (e && e.message ? e.message : 'download failed');
    }
  }

  window.Native = {
    version: function () { return '1.5-web'; },

    backup: function (json, name) {
      var n = name || ('shop-backup-' + new Date().toISOString().slice(0, 10) + '.json');
      return download(n, json, 'application/json');
    },

    exportCsv: function (csv, name) {
      var n = name || ('export-' + new Date().toISOString().slice(0, 10) + '.csv');
      return download(n, csv, 'text/csv');
    },

    restore: function () {
      var inp = document.createElement('input');
      inp.type = 'file';
      inp.accept = '.json,application/json';
      inp.style.display = 'none';
      document.body.appendChild(inp);
      inp.addEventListener('change', function () {
        var f = inp.files && inp.files[0];
        if (!f) return;
        var fr = new FileReader();
        fr.onload = function () {
          try {
            if (window.__restoreData) window.__restoreData(String(fr.result));
          } catch (e) { }
          setTimeout(function () { try { document.body.removeChild(inp); } catch (e) { } }, 500);
        };
        fr.readAsText(f);
      });
      inp.click();
    },

    share: function (text) {
      try {
        if (navigator.share) {
          navigator.share({ text: text }).catch(function () { });
          return;
        }
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(function () {
            if (window.UI && UI.toast) UI.toast('اتنسخ على الحافظة');
          }).catch(function () { });
          return;
        }
        window.prompt('انسخ النص:', text);
      } catch (e) { }
    },

    print: function (html) {
      try {
        var fr = document.createElement('iframe');
        fr.style.cssText = 'position:fixed;width:0;height:0;border:0;left:-9999px';
        document.body.appendChild(fr);
        var d = fr.contentWindow.document;
        d.open(); d.write(html); d.close();
        setTimeout(function () {
          try { fr.contentWindow.focus(); fr.contentWindow.print(); } catch (e) { }
          setTimeout(function () { try { document.body.removeChild(fr); } catch (e) { } }, 60000);
        }, 400);
      } catch (e) {
        if (window.UI && UI.toast) UI.toast('الطباعة مش متاحة في المتصفح ده', 'err');
      }
    },

    buzz: function () {
      try { if (navigator.vibrate) navigator.vibrate(12); } catch (e) { }
    },

    toast: function (msg) {
      try { if (window.UI && UI.toast) UI.toast(String(msg)); } catch (e) { }
    },

    /* المسح بالكاميرا في المتصفح (Chrome على أندرويد بيدعم BarcodeDetector) */
    scan: function () {
      var supported = ('BarcodeDetector' in window) && navigator.mediaDevices && navigator.mediaDevices.getUserMedia;
      if (!supported) {
        if (window.UI && UI.toast) UI.toast('المسح بالكاميرا محتاج Chrome حديث، أو استخدم تطبيق الأندرويد', 'err');
        return;
      }
      var box = document.createElement('div');
      box.style.cssText = 'position:fixed;inset:0;background:#000;z-index:99999;display:flex;flex-direction:column';
      box.innerHTML = '<div style="color:#fff;font:14px sans-serif;padding:10px;text-align:center">وجّه الكاميرا على الباركود</div>' +
        '<video playsinline muted style="flex:1;width:100%;object-fit:cover;background:#000"></video>' +
        '<button style="margin:12px;padding:12px;font:16px sans-serif;border:0;border-radius:10px">إلغاء</button>';
      document.body.appendChild(box);
      var video = box.querySelector('video');
      var btn = box.querySelector('button');
      var stream = null, stopped = false, timer = null;

      function stop() {
        if (stopped) return;
        stopped = true;
        if (timer) clearInterval(timer);
        try { if (stream) stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) { }
        try { document.body.removeChild(box); } catch (e) { }
      }
      btn.addEventListener('click', stop);

      navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }).then(function (s) {
        stream = s;
        video.srcObject = s;
        return video.play();
      }).then(function () {
        var detector = new window.BarcodeDetector();
        timer = setInterval(function () {
          if (stopped || video.readyState < 2) return;
          detector.detect(video).then(function (codes) {
            if (!codes || !codes.length) return;
            var val = codes[0].rawValue;
            stop();
            if (window.__scanResult) window.__scanResult(val);
          }).catch(function () { });
        }, 350);
      }).catch(function () {
        stop();
        if (window.UI && UI.toast) UI.toast('مش قادر أفتح الكاميرا — اسمح للموقع بالكاميرا', 'err');
      });
    }
  };
})();

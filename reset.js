/* ============ reset (تصفير) ============ */
var Reset = (function () {
  var OPTIONS = [
    { k: 'invoices', t: 'الفواتير والمرتجعات', d: 'بيمسح كل الفواتير والمرتجعات والتحصيلات. الأصناف والمخزون بيفضلوا زي ما هما.', fn: 'resetInvoices' },
    { k: 'stock', t: 'المخزون والحركات', d: 'بيصفّر كميات كل الأصناف والتصنيع والجرد. الأصناف نفسها بتفضل.', fn: 'resetStock' },
    { k: 'products', t: 'الأصناف', d: 'بيمسح كل الأصناف والخامات والوصفات.', fn: 'resetProducts' },
    { k: 'customers', t: 'العملاء', d: 'بيمسح كل العملاء وأرصدتهم.', fn: 'resetCustomers' },
    { k: 'suppliers', t: 'الموردين', d: 'بيمسح كل الموردين وأرصدتهم.', fn: 'resetSuppliers' },
    { k: 'treasury', t: 'الخزينة والمصروفات', d: 'بيمسح حركات الخزينة والمصروفات.', fn: 'resetTreasury' }
  ];

  function autoBackup(tag) {
    var json = JSON.stringify(DB.get());
    var name = 'shop-backup-before-' + tag + '-' + DB.today() + '-' + ('0' + new Date().getHours()).slice(-2) + ('0' + new Date().getMinutes()).slice(-2) + '.json';
    try {
      if (window.Native && Native.backup) {
        var r = String(Native.backup(json, name));
        if (r.indexOf('ERR:') === 0) {
          localStorage.setItem('shop_autobackup', json);
          return 'اتحفظت نسخة داخلية (تعذر حفظ الملف)';
        }
        return 'نسخة احتياطية: ' + r;
      }
      localStorage.setItem('shop_autobackup', json);
      return 'اتحفظت نسخة داخلية';
    } catch (e) {
      try { localStorage.setItem('shop_autobackup', json); } catch (e2) { }
      return 'اتحفظت نسخة داخلية';
    }
  }

  function ask(option) {
    var body = UI.el('div');
    body.appendChild(UI.el('div', { class: 'card', style: 'border-color:#F0C9C4;background:#FCEDEB' },
      '<b style="color:#B3261E">' + option.t + '</b><div class="small" style="margin-top:4px">' + option.d + '</div>' +
      '<div class="small" style="margin-top:6px">قبل التصفير هيتم حفظ نسخة احتياطية تلقائي في فولدر Download.</div>'));
    var inp = UI.input({ placeholder: 'اكتب: تصفير' });
    body.appendChild(UI.field('للتأكيد اكتب كلمة «تصفير»', inp));
    UI.sheet({
      title: 'تصفير: ' + option.t, body: body,
      actions: [{
        label: 'تنفيذ التصفير', kind: 'danger', wide: true, onclick: function () {
          if (DB.norm(inp.value) !== 'تصفير') { UI.toast('اكتب كلمة تصفير للتأكيد', 'err'); return; }
          var msg = autoBackup(option.k);
          DB[option.fn]();
          UI.closeSheet();
          UI.toast('تم التصفير · ' + msg);
          UI.paint();
        }
      }]
    });
  }

  function render() {
    UI.setTitle('تصفير البيانات', 'نسخة احتياطية تلقائية قبل أي تصفير');
    var wrap = UI.el('div');
    wrap.appendChild(UI.el('div', { class: 'card small' },
      '<b>خد بالك:</b> التصفير مش بيترجع. عشان كده البرنامج بيحفظ نسخة احتياطية لوحده قبل أي تصفير، وبيطلب منك تكتب كلمة «تصفير» قبل ما ينفذ.'));

    var box = UI.el('div', { class: 'card tight' });
    OPTIONS.forEach(function (o) {
      var row = UI.el('div', { class: 'lrow' });
      row.innerHTML = '<div class="tx"><b>' + o.t + '</b><span>' + o.d + '</span></div><div class="rv"><span class="badge red">تصفير</span></div>';
      row.addEventListener('click', function () { ask(o); });
      box.appendChild(row);
    });
    wrap.appendChild(box);

    var full = UI.el('button', { class: 'btn danger wide', style: 'margin-top:12px' }, 'تصفير كامل (كل حاجة)');
    full.addEventListener('click', function () {
      ask({ k: 'full', t: 'تصفير كامل', d: 'بيمسح كل البيانات: أصناف، مخزون، فواتير، عملاء، موردين، خزينة. وبيبدأ من الصفر.', fn: 'empty' });
    });
    wrap.appendChild(full);
    return wrap;
  }

  return { render: render };
})();
UI.reg('reset', Reset.render);

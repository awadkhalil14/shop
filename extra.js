/* ============ export to Excel (CSV) + categories ============ */
var Extra = (function () {
  function cell(v) {
    var s = (v === null || v === undefined) ? '' : String(v);
    if (/[",\n;]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
    return s;
  }
  function toCsv(rows) {
    return '\ufeffsep=,\n' + rows.map(function (r) {
      return r.map(cell).join(',');
    }).join('\r\n');
  }
  function save(name, rows) {
    var csv = toCsv(rows);
    if (!(window.Native && window.Native.exportCsv)) {
      try { localStorage.setItem('shop_csv', csv); } catch (e) { }
      UI.toast('التصدير بيتحفظ في فولدر Download من التطبيق', 'err');
      return;
    }
    var res = String(window.Native.exportCsv(csv, name));
    if (res.indexOf('ERR:') === 0) UI.toast('مش قادر أحفظ: ' + res.slice(4), 'err');
    else UI.toast('اتحفظ في ' + res);
  }
  function num(v) { return DB.round(+v || 0, 2); }

  function productsCsv() {
    var rows = [['الصنف', 'التصنيف', 'الباركود', 'الوحدة', 'المتاح', 'التكلفة', 'قطاعي', 'نصف جملة', 'جملة', 'قيمة المخزون']];
    Rep.stockRows().forEach(function (r) {
      var p = DB.product(r.pid);
      var pr = DB.priceLevels(p);
      rows.push([r.name, r.cat, p.barcode || '', p.unitName, num(r.qty), num(r.cost), num(pr.retail), num(pr.semi), num(pr.wholesale), num(r.value)]);
    });
    return rows;
  }
  function invoicesCsv() {
    var TYPES = { sale: 'بيع', sale_return: 'مرتجع بيع', purchase: 'شراء', purchase_return: 'مرتجع شراء' };
    var rows = [['رقم', 'النوع', 'التاريخ', 'الوقت', 'الطرف', 'الإجمالي', 'الخصم', 'المدفوع', 'الباقي', 'الربح']];
    DB.get().invoices.slice().sort(function (a, b) { return a.ts < b.ts ? 1 : -1; }).forEach(function (i) {
      var c = i.customerId ? DB.customer(i.customerId) : null;
      var s = i.supplierId ? DB.supplier(i.supplierId) : null;
      rows.push([i.no, TYPES[i.type] || i.type, String(i.ts).slice(0, 10), String(i.ts).slice(11, 16),
        c ? c.name : s ? s.name : 'نقدي', num(i.total), num(i.saved || 0), num(i.paid || 0),
        num((i.total || 0) - (i.paid || 0)), num(i.profit || 0)]);
    });
    return rows;
  }
  function customersCsv() {
    var rows = [['العميل', 'التليفون', 'الرصيد', 'ملاحظة']];
    DB.get().customers.filter(function (c) { return !c.archived; }).forEach(function (c) {
      rows.push([c.name, c.phone || '', num(c.balance || 0), c.note || '']);
    });
    return rows;
  }
  function cashCsv() {
    var rows = [['التاريخ', 'النوع', 'البيان', 'داخل', 'خارج']];
    DB.get().cash.slice().sort(function (a, b) { return a.ts < b.ts ? 1 : -1; }).forEach(function (c) {
      rows.push([String(c.ts).slice(0, 10), c.type === 'in' ? 'داخل' : 'خارج', c.note || c.kind || '', c.type === 'in' ? num(c.amount) : '', c.type === 'in' ? '' : num(c.amount)]);
    });
    return rows;
  }

  function exportScreen() {
    UI.setTitle('تصدير Excel', 'ملفات CSV تفتح على الكمبيوتر');
    var wrap = UI.el('div');
    wrap.appendChild(UI.el('div', { class: 'card small' },
      'الملفات بتتحفظ في فولدر <b>Download</b> على الموبايل وبتفتح بـ Excel أو Google Sheets. الملف بيكون بالعربي وبالأسعار الحالية.'));
    var items = [
      ['الأصناف والمخزون', 'الاسم والباركود والأسعار والكميات', productsCsv, 'products'],
      ['الفواتير', 'كل الفواتير والمرتجعات والإجماليات', invoicesCsv, 'invoices'],
      ['العملاء', 'الأسماء والتليفونات والأرصدة', customersCsv, 'customers'],
      ['الخزينة', 'الداخل والخارج والمصروفات', cashCsv, 'cash']
    ];
    var box = UI.el('div', { class: 'card tight' });
    items.forEach(function (it) {
      var row = UI.el('div', { class: 'lrow' });
      row.innerHTML = '<div class="tx"><b>' + it[0] + '</b><span>' + it[1] + '</span></div><div class="rv"><span class="badge gray">CSV</span></div>';
      row.addEventListener('click', function () {
        save(it[3] + '-' + DB.today() + '.csv', it[2]());
      });
      box.appendChild(row);
    });
    wrap.appendChild(box);
    return wrap;
  }

  /* ---------- categories ---------- */
  function counts() {
    var map = {};
    DB.get().products.filter(function (p) { return !p.archived; }).forEach(function (p) {
      var c = p.cat || 'عام';
      map[c] = (map[c] || 0) + 1;
    });
    return map;
  }

  function renameSheet(old, after) {
    var body = UI.el('div');
    var inp = UI.input({ value: old, list: 'cats' });
    body.appendChild(UI.field('اسم التصنيف', inp));
    body.appendChild(UI.el('div', { class: 'small muted' }, 'لو الاسم موجود قبل كده، أصناف التصنيف ده هتتضم ليه.'));
    UI.sheet({
      title: 'تعديل تصنيف', body: body,
      actions: [{ label: 'حفظ', kind: 'primary', wide: true, onclick: function () {
        var nv = inp.value.trim();
        if (!nv) { UI.toast('اكتب الاسم', 'err'); return; }
        var n = 0;
        DB.get().products.forEach(function (p) { if ((p.cat || 'عام') === old) { p.cat = nv; n++; } });
        DB.save(); UI.closeSheet(); UI.toast('اتعدل ' + n + ' صنف');
        if (after) after(); else UI.paint();
      } }]
    });
  }

  function categoriesScreen() {
    UI.setTitle('التصنيفات', 'تعديل أسماء تصنيفات الأصناف');
    var wrap = UI.el('div');
    function draw() {
      wrap.innerHTML = '';
      var map = counts();
      var names = Object.keys(map).sort(function (a, b) { return a.localeCompare(b, 'ar'); });
      var box = UI.el('div', { class: 'card tight' });
      if (!names.length) box.innerHTML = '<div class="emptyState">مفيش أصناف</div>';
      names.forEach(function (n) {
        var row = UI.el('div', { class: 'lrow' });
        row.innerHTML = '<div class="tx"><b>' + n + '</b><span>' + map[n] + ' صنف</span></div><div class="rv"><span class="badge gray">تعديل</span></div>';
        row.addEventListener('click', function () { renameSheet(n, draw); });
        box.appendChild(row);
      });
      wrap.appendChild(box);
      wrap.appendChild(UI.el('div', { class: 'small muted', style: 'margin-top:8px' }, 'التصنيف بيتكتب من شاشة الصنف نفسه، وهنا بتغيّر اسمه لكل الأصناف مرة واحدة.'));
    }
    draw();
    return wrap;
  }

  return { exportScreen: exportScreen, categoriesScreen: categoriesScreen };
})();
UI.reg('export', Extra.exportScreen);
UI.reg('categories', Extra.categoriesScreen);

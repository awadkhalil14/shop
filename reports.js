/* ============ reports, treasury, backup ============ */
var Reports = (function () {
  var period = 'today';

  function range(key) {
    var today = DB.today();
    var d = new Date();
    if (key === 'today') return { from: today, to: today, label: 'النهاردة ' + fmt.date(Date.now()) };
    if (key === 'yesterday') { var y = new Date(Date.now() - 864e5); return { from: DB.ymd(y), to: DB.ymd(y), label: 'امبارح ' + fmt.date(y) }; }
    if (key === 'week') return { from: DB.ymd(new Date(Date.now() - 6 * 864e5)), to: today, label: 'آخر 7 أيام' };
    if (key === 'month') return { from: DB.ymd(new Date(Date.now() - 29 * 864e5)), to: today, label: 'آخر 30 يوم' };
    return { from: '2000-01-01', to: today, label: 'كل الفترات' };
  }

  function render() {
    var r = range(period);
    var st = Rep.stats(r.from, r.to);
    UI.setTitle('التقارير', r.label);
    var wrap = UI.el('div');

    var pills = UI.el('div', { class: 'pillRow' });
    [['today', 'النهاردة'], ['yesterday', 'امبارح'], ['week', 'أسبوع'], ['month', 'شهر'], ['all', 'الكل']].forEach(function (p) {
      var b = UI.el('button', { class: 'pill' + (period === p[0] ? ' on' : ''), text: p[1] });
      b.addEventListener('click', function () { period = p[0]; UI.paint(); });
      pills.appendChild(b);
    });
    wrap.appendChild(pills);

    var stats = UI.el('div', { class: 'stats' });
    stats.innerHTML =
      '<div class="stat"><div class="k">المبيعات</div><div class="v num">' + fmt.money(st.sales) + '</div></div>' +
      '<div class="stat"><div class="k">الربح</div><div class="v num">' + fmt.money(st.profit) + '</div></div>' +
      '<div class="stat"><div class="k">عدد الفواتير</div><div class="v num">' + st.salesCount + '</div></div>' +
      '<div class="stat"><div class="k">مرتجعات</div><div class="v num">' + fmt.money(st.returns) + '</div></div>';
    wrap.appendChild(stats);

    var box = UI.el('div', { class: 'card tight' });
    var items = [
      ['sales', 'تقرير المبيعات', 'يوم بيوم مع الإجماليات', 'doc'],
      ['profit', 'الأرباح', 'الربح من كل فاتورة بالتكلفة', 'chart'],
      ['top', 'أفضل الأصناف', 'الأكثر مبيعاً وربحاً', 'box'],
      ['stock', 'قيمة المخزون', 'الكميات والتكلفة والقيمة', 'box'],
      ['low', 'أصناف خلصت أو قربت', 'تنبيهات النواقص', 'box'],
      ['movement', 'حركة صنف', 'داخل وخارج صنف واحد', 'doc'],
      ['treasury', 'الخزينة والمصروفات', 'الكاش اللي في الدرج', 'chart'],
      ['dayclose', 'تقفيل اليوم', 'ملخص اليوم وحفظه', 'doc']
    ];
    items.forEach(function (it) {
      var row = UI.el('div', { class: 'lrow' });
      row.innerHTML = '<div class="ic">' + UI.icons[it[3]] + '</div><div class="tx"><b>' + it[1] + '</b><span>' + it[2] + '</span></div>';
      row.addEventListener('click', function () { UI.go('report', { kind: it[0] }); });
      box.appendChild(row);
    });
    wrap.appendChild(box);

    var more = UI.el('div', { class: 'card tight', style: 'margin-top:10px' });
    [['backup', 'النسخة الاحتياطية', 'حفظ البيانات على الموبايل واسترجاعها', 'box'],
     ['settings', 'إعدادات المحل', 'الاسم والتليفون والفاتورة', 'doc']].forEach(function (it) {
      var row = UI.el('div', { class: 'lrow' });
      row.innerHTML = '<div class="ic">' + UI.icons[it[3]] + '</div><div class="tx"><b>' + it[1] + '</b><span>' + it[2] + '</span></div>';
      row.addEventListener('click', function () { UI.go(it[0]); });
      more.appendChild(row);
    });
    wrap.appendChild(more);
    return wrap;
  }

  /* ---------- generic report screen ---------- */
  function reportScreen(params) {
    var kind = params.kind;
    var r = range(period);
    var wrap = UI.el('div');
    var S = DB.get();

    function back() {
      var b = UI.el('button', { class: 'btn ghost sm', style: 'margin-bottom:8px' }, '← رجوع للتقارير');
      b.addEventListener('click', function () { UI.back(); });
      return b;
    }
    wrap.appendChild(back());

    if (kind === 'sales') {
      UI.setTitle('تقرير المبيعات', r.label);
      var days = Rep.byDay(r.from, r.to);
      var st = Rep.stats(r.from, r.to);
      var s1 = UI.el('div', { class: 'stats' });
      s1.innerHTML = '<div class="stat"><span class="k">إجمالي المبيعات</span><div class="v num">' + fmt.money(st.sales) + '</div></div>' +
        '<div class="stat"><span class="k">المرتجعات</span><div class="v num">' + fmt.money(st.returns) + '</div></div>' +
        '<div class="stat"><span class="k">الخصومات</span><div class="v num">' + fmt.money(st.disc) + '</div></div>' +
        '<div class="stat"><span class="k">صافي الكاش</span><div class="v num">' + fmt.money(st.netCash) + '</div></div>';
      wrap.appendChild(s1);
      wrap.appendChild(UI.table([
        { k: 'day', label: 'اليوم' }, { k: 'count', label: 'فواتير', align: 'c' },
        { k: 'sales', label: 'مبيعات', align: 'l' }, { k: 'returns', label: 'مرتجع', align: 'l' }, { k: 'profit', label: 'ربح', align: 'l' }
      ], days.map(function (d) {
        return { day: fmt.date(d.day), count: d.count, sales: fmt.money(d.sales), returns: fmt.money(d.returns), profit: fmt.money(d.profit) };
      }), { empty: 'مفيش مبيعات في الفترة دي' }));
      return wrap;
    }

    if (kind === 'profit') {
      UI.setTitle('الأرباح', r.label);
      var list = Rep.invoices(r.from, r.to, ['sale', 'sale_return']).slice(0, 200);
      var tot = list.reduce(function (a, i) { return a + (i.total - (i.cost || 0)); }, 0);
      var s2 = UI.el('div', { class: 'stats' });
      s2.innerHTML = '<div class="stat wide"><div class="k">إجمالي الربح</div><div class="v num">' + fmt.money(tot) + '</div></div>';
      wrap.appendChild(s2);
      wrap.appendChild(UI.table([
        { k: 'no', label: 'رقم' }, { k: 'date', label: 'تاريخ' }, { k: 'type', label: 'نوع' },
        { k: 'total', label: 'إجمالي', align: 'l' }, { k: 'cost', label: 'تكلفة', align: 'l' }, { k: 'profit', label: 'ربح', align: 'l' }
      ], list.map(function (i) {
        return { no: i.no, date: fmt.shortDate(i.ts), type: Receipt.types[i.type], total: fmt.money(i.total), cost: fmt.money(i.cost || 0), profit: fmt.money(i.total - (i.cost || 0)), _id: i.id };
      }), { empty: 'مفيش فواتير', onRow: function (row) { UI.go('receipt', { id: row._id }); } }));
      return wrap;
    }

    if (kind === 'top') {
      UI.setTitle('أفضل الأصناف', r.label);
      var top = Rep.topProducts(r.from, r.to, 30);
      wrap.appendChild(UI.table([
        { k: 'name', label: 'الصنف' }, { k: 'qty', label: 'كمية', align: 'l' },
        { k: 'total', label: 'مبيعات', align: 'l' }, { k: 'profit', label: 'ربح', align: 'l' }
      ], top.map(function (t) {
        var p = DB.product(t.pid);
        return { name: t.name, qty: p ? DB.stockLabel(p, t.qty) : fmt.qty(t.qty), total: fmt.money(t.total), profit: fmt.money(t.profit) };
      }), { empty: 'مفيش مبيعات' }));
      return wrap;
    }

    if (kind === 'stock') {
      UI.setTitle('قيمة المخزون', 'حسب التكلفة');
      var rows = Rep.stockRows();
      var val = rows.reduce(function (a, x) { return a + x.value; }, 0);
      var ret = rows.reduce(function (a, x) { return a + x.retail; }, 0);
      var s3 = UI.el('div', { class: 'stats' });
      s3.innerHTML = '<div class="stat"><div class="k">قيمة المخزون (تكلفة)</div><div class="v num">' + fmt.money(val) + '</div></div>' +
        '<div class="stat"><div class="k">قيمته بسعر البيع</div><div class="v num">' + fmt.money(ret) + '</div></div>';
      wrap.appendChild(s3);
      wrap.appendChild(UI.table([
        { k: 'name', label: 'الصنف' }, { k: 'qty', label: 'المتاح' }, { k: 'cost', label: 'تكلفة', align: 'l' }, { k: 'value', label: 'قيمة', align: 'l' }
      ], rows.map(function (x) {
        var p = DB.product(x.pid);
        return { name: x.name, qty: DB.stockLabel(p, x.qty), cost: fmt.money(x.cost), value: fmt.money(x.value) };
      }), { empty: 'مفيش أصناف' }));
      return wrap;
    }

    if (kind === 'low') {
      UI.setTitle('أصناف ناقصة', 'اللي خلص أو قرب يخلص');
      var low = Rep.lowStockList();
      if (!low.length) { wrap.appendChild(UI.el('div', { class: 'emptyState' }, '<b>تمام</b>مفيش أصناف ناقصة')); return wrap; }
      wrap.appendChild(UI.table([
        { k: 'name', label: 'الصنف' }, { k: 'qty', label: 'المتاح' }, { k: 'min', label: 'حد التنبيه', align: 'l' }
      ], low.map(function (x) {
        var p = DB.product(x.pid);
        return { name: x.name, qty: '<span class="danger">' + DB.stockLabel(p, x.qty) + '</span>', min: fmt.qty(x.min) };
      })));
      return wrap;
    }

    if (kind === 'movement') {
      UI.setTitle('حركة صنف', r.label);
      var sel = UI.select(DB.get().products.map(function (p) { return { v: p.id, t: p.name }; }), params.pid || (DB.get().products[0] || {}).id);
      sel.addEventListener('change', function () { UI.replace('report', { kind: 'movement', pid: sel.value }); });
      wrap.appendChild(UI.field('الصنف', sel));
      var mv = Rep.movement(sel.value, r.from, r.to);
      wrap.appendChild(UI.table([
        { k: 'date', label: 'تاريخ' }, { k: 'kind', label: 'الحركة' }, { k: 'no', label: 'رقم' },
        { k: 'qty', label: 'كمية', align: 'l' }, { k: 'price', label: 'سعر', align: 'l' }
      ], mv.map(function (m) {
        return { date: fmt.shortDate(m.ts), kind: m.kind, no: m.no, qty: (m.qty > 0 ? '+' : '') + fmt.qty(m.qty), price: fmt.money(m.price) };
      }), { empty: 'مفيش حركة' }));
      return wrap;
    }

    if (kind === 'treasury') {
      UI.setTitle('الخزينة', 'الكاش والمصروفات');
      var bal = Biz.cashBalance();
      var s4 = UI.el('div', { class: 'stats' });
      s4.innerHTML = '<div class="stat wide"><div class="k">الرصيد الحالي في الخزينة</div><div class="v num">' + fmt.money(bal) + '</div></div>';
      wrap.appendChild(s4);
      var rowb = UI.el('div', { class: 'row', style: 'gap:8px;margin-bottom:10px' });
      var exp = UI.el('button', { class: 'btn', style: 'flex:1' }, 'مصروف جديد');
      exp.addEventListener('click', function () { expenseSheet(); });
      var mov = UI.el('button', { class: 'btn ghost', style: 'flex:1' }, 'إيداع / سحب');
      mov.addEventListener('click', function () { cashSheet(); });
      rowb.appendChild(exp); rowb.appendChild(mov);
      wrap.appendChild(rowb);
      var entries = S.cash.slice().sort(function (a, b) { return a.ts < b.ts ? 1 : -1; }).slice(0, 100);
      wrap.appendChild(UI.table([
        { k: 'date', label: 'تاريخ' }, { k: 'reason', label: 'البيان' },
        { k: 'in', label: 'داخل', align: 'l' }, { k: 'out', label: 'خارج', align: 'l' }
      ], entries.map(function (c) {
        return { date: fmt.shortDate(c.ts) + ' ' + fmt.time(c.ts), reason: c.reason, in: c.type === 'in' ? fmt.money(c.amount) : '-', out: c.type === 'out' ? fmt.money(c.amount) : '-' };
      }), { empty: 'مفيش حركة خزينة' }));
      var eh = UI.el('h3', { style: 'margin:14px 0 6px;font-size:14px;color:#0A4438', text: 'المصروفات' });
      wrap.appendChild(eh);
      var exps = Rep.expenses(r.from, r.to);
      wrap.appendChild(UI.table([
        { k: 'date', label: 'تاريخ' }, { k: 'cat', label: 'البند' }, { k: 'note', label: 'ملاحظة' }, { k: 'amount', label: 'مبلغ', align: 'l' }
      ], exps.map(function (e) {
        return { date: fmt.shortDate(e.ts), cat: e.cat, note: e.note || '-', amount: fmt.money(e.amount) };
      }), { empty: 'مفيش مصروفات في الفترة' }));
      return wrap;
    }

    if (kind === 'dayclose') {
      var day = params.day || DB.today();
      UI.setTitle('تقفيل اليوم', fmt.date(day));
      var sm = Rep.daySummary(day);
      var s5 = UI.el('div', { class: 'stats' });
      s5.innerHTML =
        '<div class="stat"><div class="k">مبيعات اليوم</div><div class="v num">' + fmt.money(sm.sales) + '</div></div>' +
        '<div class="stat"><div class="k">الربح</div><div class="v num">' + fmt.money(sm.profit) + '</div></div>' +
        '<div class="stat"><div class="k">مرتجعات</div><div class="v num">' + fmt.money(sm.returns) + '</div></div>' +
        '<div class="stat"><div class="k">مشتريات</div><div class="v num">' + fmt.money(sm.purchases) + '</div></div>' +
        '<div class="stat"><div class="k">مصروفات</div><div class="v num">' + fmt.money(sm.expenses) + '</div></div>' +
        '<div class="stat"><div class="k">عدد الفواتير</div><div class="v num">' + sm.salesCount + '</div></div>' +
        '<div class="stat wide"><div class="k">المتوقع في الدرج آخر اليوم</div><div class="v num">' + fmt.money(sm.closeCash) + '</div></div>';
      wrap.appendChild(s5);
      if (sm.top.length) {
        wrap.appendChild(UI.table([{ k: 'name', label: 'أكثر الأصناف مبيعاً' }, { k: 'total', label: 'قيمة', align: 'l' }],
          sm.top.map(function (t) { return { name: t.name, total: fmt.money(t.total) }; })));
      }
      var closed = S.daycloses.filter(function (d) { return d.day === day; })[0];
      if (closed) {
        wrap.appendChild(UI.el('div', { class: 'card mt8' }, '<b>اليوم ده مقفول</b><div class="small muted">' + fmt.dateTime(closed.ts) + ' · المتوقع ' + fmt.money(closed.closeCash) + '</div>'));
      } else {
        var btn = UI.el('button', { class: 'btn wide', style: 'margin-top:10px' }, 'تقفيل اليوم');
        btn.addEventListener('click', function () {
          UI.confirm('تقفل يوم ' + fmt.date(day) + '؟ الحفظ ده بيحفظ صورة من أرقام اليوم.').then(function (ok) {
            if (!ok) return;
            S.daycloses.push({ id: DB.uid('d'), day: day, ts: DB.nowIso(), sales: sm.sales, profit: sm.profit, returns: sm.returns, expenses: sm.expenses, closeCash: sm.closeCash, count: sm.salesCount });
            DB.save(); UI.toast('تم تقفيل اليوم'); UI.paint();
          });
        });
        wrap.appendChild(btn);
      }
      return wrap;
    }
    return wrap;
  }

  function expenseSheet() {
    var body = UI.el('div');
    var amount = UI.input({ inputmode: 'decimal', placeholder: '0' });
    var cat = UI.select([
      { v: 'كهرباء ومياه', t: 'كهرباء ومياه' }, { v: 'إيجار', t: 'إيجار' }, { v: 'عمالة', t: 'عمالة' },
      { v: 'مواصلات', t: 'مواصلات' }, { v: 'نثريات', t: 'نثريات' }, { v: 'مصروفات عامة', t: 'مصروفات عامة' }
    ], 'نثريات');
    var note = UI.input({ placeholder: 'ملاحظة (اختياري)' });
    body.appendChild(UI.field('المبلغ', amount));
    body.appendChild(UI.field('البند', cat));
    body.appendChild(UI.field('ملاحظة', note));
    UI.sheet({ title: 'مصروف جديد', body: body, actions: [{ label: 'حفظ', kind: 'primary', wide: true, onclick: function () {
      var res = Biz.addExpense(parseFloat(amount.value) || 0, cat.value, note.value);
      if (res.error) { UI.toast(res.error, 'err'); return; }
      UI.closeSheet(); UI.toast('تم تسجيل المصروف'); UI.paint();
    } }] });
  }

  function cashSheet() {
    var body = UI.el('div');
    var type = UI.select([{ v: 'in', t: 'إيداع في الخزينة' }, { v: 'out', t: 'سحب من الخزينة' }], 'in');
    var amount = UI.input({ inputmode: 'decimal', placeholder: '0' });
    var reason = UI.input({ placeholder: 'البيان' });
    body.appendChild(UI.field('النوع', type));
    body.appendChild(UI.field('المبلغ', amount));
    body.appendChild(UI.field('البيان', reason));
    UI.sheet({ title: 'حركة خزينة', body: body, actions: [{ label: 'حفظ', kind: 'primary', wide: true, onclick: function () {
      var res = Biz.cashMove(type.value, parseFloat(amount.value) || 0, reason.value);
      if (res.error) { UI.toast(res.error, 'err'); return; }
      UI.closeSheet(); UI.toast('تم الحفظ'); UI.paint();
    } }] });
  }

  /* ---------- backup ---------- */
  function backupScreen() {
    UI.setTitle('النسخة الاحتياطية', 'البيانات على الموبايل');
    var wrap = UI.el('div');
    var info = UI.el('div', { class: 'card' });
    var counts = 'أصناف ' + DB.get().products.length + ' · فواتير ' + DB.get().invoices.length + ' · عملاء ' + DB.get().customers.length;
    info.innerHTML = '<h3>كل بياناتك محفوظة على الموبايل</h3><div class="small muted">' + counts + '</div>' +
      '<div class="small muted mt8">النسخة الاحتياطية بتحفظ ملف فيه كل حاجة. خليها على الموبايل أو ابعتها لنفسك.</div>';
    wrap.appendChild(info);

    var b1 = UI.el('button', { class: 'btn wide' }, 'حفظ نسخة احتياطية');
    b1.addEventListener('click', function () {
      var json = JSON.stringify(DB.get());
      var name = 'shop-backup-' + DB.today() + '-' + ('0' + new Date().getHours()).slice(-2) + ('0' + new Date().getMinutes()).slice(-2) + '.json';
      if (window.Native && Native.backup) {
        var res = Native.backup(json, name);
        if (String(res).indexOf('ERR:') === 0) UI.toast('مش قادر أحفظ: ' + res.slice(4), 'err');
        else UI.toast('تم الحفظ في ' + res);
      } else {
        try { localStorage.setItem('shop_backup', json); UI.toast('اتحفظت نسخة محلية'); } catch (e) { UI.toast('فشل الحفظ', 'err'); }
      }
    });
    wrap.appendChild(b1);

    var b2 = UI.el('button', { class: 'btn ghost wide', style: 'margin-top:8px' }, 'استرجاع نسخة احتياطية');
    b2.addEventListener('click', function () {
      UI.confirm('الاسترجاع هيمسح البيانات الحالية ويحط مكانها النسخة. متأكد؟').then(function (ok) {
        if (!ok) return;
        if (window.Native && Native.restore) Native.restore();
        else UI.toast('الاسترجاع من التطبيق');
      });
    });
    wrap.appendChild(b2);

    var b3 = UI.el('button', { class: 'btn ghost wide', style: 'margin-top:8px;color:#B3261E' }, 'بدء من جديد (مسح كل البيانات)');
    b3.addEventListener('click', function () {
      UI.confirm('ده هيمسح كل الأصناف والفواتير والعملاء من البرنامج ويبدأ من الصفر. متأكد؟', 'امسح وابدأ من جديد').then(function (ok) {
        if (!ok) return;
        DB.empty();
        UI.toast('تم مسح البيانات');
        UI.stack().length = 0;
        UI.go('cashier', {}, { root: true, tab: 'cashier' });
      });
    });
    wrap.appendChild(b3);
    return wrap;
  }

  function settingsScreen() {
    var S = DB.get();
    UI.setTitle('إعدادات المحل', 'الاسم وبيانات الفاتورة');
    var wrap = UI.el('div');
    var name = UI.input({ value: S.settings.shopName || '' });
    var phone = UI.input({ value: S.settings.phone || '' });
    var address = UI.input({ value: S.settings.address || '' });
    var footer = UI.input({ value: S.settings.footer || '' });
    wrap.appendChild(UI.field('اسم المحل', name));
    wrap.appendChild(UI.field('التليفون', phone));
    wrap.appendChild(UI.field('العنوان', address));
    wrap.appendChild(UI.field('عبارة آخر الفاتورة', footer));
    var btn = UI.el('button', { class: 'btn wide', style: 'margin-top:6px' }, 'حفظ الإعدادات');
    btn.addEventListener('click', function () {
      S.settings.shopName = name.value.trim();
      S.settings.phone = phone.value.trim();
      S.settings.address = address.value.trim();
      S.settings.footer = footer.value.trim();
      DB.save(); UI.toast('تم الحفظ'); UI.back();
    });
    wrap.appendChild(btn);
    return wrap;
  }

  return { render: render, report: reportScreen, backup: backupScreen, settings: settingsScreen, range: range };
})();
UI.reg('reports', Reports.render);
UI.reg('report', Reports.report);
UI.reg('backup', Reports.backup);
UI.reg('settings', Reports.settings);

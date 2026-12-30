/* ============ purchases, suppliers, production ============ */
var Buys = (function () {
  var draft = null; // {supplierId, lines:[{pid,unit,qty,cost}], paid, note}

  /* ---------- purchases list ---------- */
  function purchasesScreen() {
    UI.setTitle('المشتريات', 'فواتير الشراء والمرتجعات');
    var wrap = UI.el('div');
    var invs = DB.get().invoices.filter(function (i) { return i.type === 'purchase' || i.type === 'purchase_return'; })
      .sort(function (a, b) { return a.ts < b.ts ? 1 : -1; }).slice(0, 80);
    var rows = invs.map(function (i) {
      var s = i.supplierId ? DB.supplier(i.supplierId) : null;
      return {
        no: (i.type === 'purchase' ? 'ش' : 'ر') + ' ' + i.no, date: fmt.date(i.ts),
        sup: s ? s.name : '-', total: fmt.money(i.total),
        st: i.paid >= i.total ? '<span class="badge">مدفوعة</span>' : (i.paid > 0 ? '<span class="badge amber">جزئي</span>' : '<span class="badge red">آجل</span>'),
        _id: i.id
      };
    });
    wrap.appendChild(UI.table([
      { k: 'no', label: 'رقم' }, { k: 'date', label: 'تاريخ' }, { k: 'sup', label: 'المورد' },
      { k: 'total', label: 'إجمالي', align: 'l' }, { k: 'st', label: 'الحالة', align: 'c' }
    ], rows, { empty: 'مفيش مشتريات', onRow: function (r) { UI.go('receipt', { id: r._id }); } }));
    UI.setActions([{ label: '＋ شراء', onclick: newPurchase }]);
    return wrap;
  }

  /* ---------- new purchase ---------- */
  function newPurchase() {
    draft = { supplierId: null, lines: [], paid: 0, note: '' };
    UI.go('purchaseNew');
  }

  function purchaseNewScreen() {
    if (!draft) draft = { supplierId: null, lines: [], paid: 0, note: '' };
    UI.setTitle('فاتورة شراء جديدة', 'اختار المورد والأصناف');
    var wrap = UI.el('div');
    var supSel = UI.select([{ v: '', t: 'بدون مورد (نقدي)' }].concat(DB.get().suppliers.map(function (s) { return { v: s.id, t: s.name }; })), draft.supplierId || '');
    supSel.addEventListener('change', function () { draft.supplierId = supSel.value || null; });
    wrap.appendChild(UI.field('المورد', supSel));

    var box = UI.el('div', { class: 'card tight' });
    if (!draft.lines.length) box.innerHTML = '<div class="emptyState">ضيف الأصناف اللي اشتريتها</div>';
    else {
      draft.lines.forEach(function (l, i) {
        var p = DB.product(l.pid);
        var row = UI.el('div', { class: 'lrow' });
        row.innerHTML = '<div class="tx"><b>' + p.name + '</b><span>' + fmt.qty(l.qty) + ' ' + (l.unit === 'base' ? p.baseName : p.unitName) + ' × ' + fmt.money(l.cost * (l.unit === 'base' ? p.perBase : 1)) + '</span></div>' +
          '<div class="rv num">' + fmt.money(l.qty * l.cost * (l.unit === 'base' ? p.perBase : 1)) + '</div>';
        row.addEventListener('click', function () { lineSheet(i); });
        box.appendChild(row);
      });
    }
    wrap.appendChild(box);
    var addBtn = UI.el('button', { class: 'btn ghost wide', style: 'margin-top:8px' }, '＋ إضافة صنف');
    addBtn.addEventListener('click', function () { lineSheet(-1); });
    wrap.appendChild(addBtn);

    var total = draft.lines.reduce(function (a, l) { return a + l.qty * l.cost * (l.unit === 'base' ? (DB.product(l.pid).perBase || 1) : 1); }, 0);
    var paidInp = UI.input({ value: draft.paid || DB.round(total, 2), inputmode: 'decimal' });
    var card = UI.el('div', { class: 'card mt8' });
    card.innerHTML = '<div class="grand"><span>الإجمالي</span><b class="num">' + fmt.money(total) + '</b></div>';
    wrap.appendChild(card);
    wrap.appendChild(UI.field('المدفوع', paidInp, 'لو دفعت أقل، الباقي يتحسب على المورد'));
    var noteInp = UI.input({ value: draft.note, placeholder: 'ملاحظة (اختياري)' });
    wrap.appendChild(UI.field('ملاحظة', noteInp));

    var save = UI.el('button', { class: 'btn wide', style: 'margin-top:8px' }, 'حفظ فاتورة الشراء');
    save.addEventListener('click', function () {
      if (!draft.lines.length) { UI.toast('ضيف صنف واحد على الأقل', 'err'); return; }
      var res = Biz.createPurchase({
        supplierId: draft.supplierId,
        lines: draft.lines.map(function (l) {
          var p = DB.product(l.pid);
          var per = l.unit === 'base' ? p.perBase : 1;
          return { pid: l.pid, qtyStock: DB.round(l.qty * per, 3), unitLabel: l.unit === 'base' ? p.baseName : p.unitName, qtyShown: l.qty, priceShown: DB.round(l.cost * per, 3), costPerStock: l.cost };
        }),
        paid: parseFloat(paidInp.value) || 0, note: noteInp.value
      });
      if (res.error) { UI.toast(res.error, 'err'); return; }
      draft = null;
      UI.toast('تم حفظ فاتورة الشراء');
      UI.replace('receipt', { id: res.invoice.id });
    });
    wrap.appendChild(save);
    return wrap;
  }

  function lineSheet(idx) {
    var isNew = idx < 0;
    var cur = isNew ? { pid: null, unit: 'base', qty: 1, cost: 0 } : draft.lines[idx];
    var body = UI.el('div');
    var q = '';
    var prodList = DB.get().products.filter(function (p) { return !p.archived; });
    var sel = UI.select([{ v: '', t: 'اختار الصنف' }].concat(prodList.map(function (p) { return { v: p.id, t: p.name }; })), cur.pid || '');
    var unitSel = UI.select([], 'base');
    var qty = UI.input({ value: cur.qty, inputmode: 'decimal' });
    var cost = UI.input({ value: cur.cost || '', inputmode: 'decimal' });
    var info = UI.el('div', { class: 'small muted' });
    function drawUnits() {
      var p = DB.product(sel.value);
      unitSel.innerHTML = '';
      if (!p) return;
      var opts = [];
      if (p.kind === 'count') { opts.push({ v: 'base', t: p.baseName + ' (' + p.perBase + ')' }); opts.push({ v: 'sub', t: p.unitName }); }
      else opts.push({ v: 'sub', t: p.unitName });
      opts.forEach(function (o) { var e = UI.el('option', { value: o.v }); e.textContent = o.t; if (o.v === cur.unit) e.selected = true; unitSel.appendChild(e); });
      if (!cost.value) cost.value = p.cost || '';
      info.textContent = 'المتاح حالياً: ' + DB.stockLabel(p, DB.stockOf(p.id)) + ' · التكلفة الحالية: ' + fmt.money(p.cost || 0);
    }
    sel.addEventListener('change', function () { cur.pid = sel.value; drawUnits(); });
    body.appendChild(UI.field('الصنف', sel));
    body.appendChild(UI.field('الوحدة', unitSel));
    body.appendChild(UI.field('الكمية', qty));
    body.appendChild(UI.field('سعر الوحدة', cost));
    body.appendChild(info);
    drawUnits();

    UI.sheet({
      title: isNew ? 'إضافة صنف للشراء' : 'تعديل الصنف', body: body, tall: true,
      actions: [
        { label: 'حفظ', kind: 'primary', wide: true, onclick: function () {
          if (!sel.value) { UI.toast('اختار الصنف', 'err'); return; }
          var p = DB.product(sel.value);
          var per = unitSel.value === 'base' ? p.perBase : 1;
          var unitCost = parseFloat(cost.value) || 0;
          if (unitCost <= 0) { UI.toast('اكتب سعر الشراء', 'err'); return; }
          var rec = { pid: sel.value, unit: unitSel.value, qty: parseFloat(qty.value) || 0, cost: DB.round(unitCost / per, 3) };
          if (isNew) draft.lines.push(rec); else draft.lines[idx] = rec;
          UI.closeSheet(); UI.paint();
        } },
        isNew ? null : { label: 'حذف', kind: 'ghost', wide: true, onclick: function () { draft.lines.splice(idx, 1); UI.closeSheet(); UI.paint(); } }
      ].filter(Boolean)
    });
  }

  /* ---------- suppliers ---------- */
  function suppliersScreen() {
    UI.setTitle('الموردين', 'الأرصدة والمدفوعات');
    var wrap = UI.el('div');
    var box = UI.el('div', { class: 'card tight' });
    DB.get().suppliers.forEach(function (s) {
      var row = UI.el('div', { class: 'lrow' });
      row.innerHTML = '<div class="tx"><b>' + s.name + '</b><span>' + (s.phone || '') + '</span></div>' +
        '<div class="rv num">' + (s.balance > 0.009 ? '<span class="badge red">علينا ' + fmt.money(s.balance) + '</span>' : '<span class="badge">مسدد</span>') + '</div>';
      row.addEventListener('click', function () { UI.go('supplierPage', { id: s.id }); });
      box.appendChild(row);
    });
    if (!DB.get().suppliers.length) box.innerHTML = '<div class="emptyState">مفيش موردين</div>';
    wrap.appendChild(box);
    UI.setActions([{ label: '＋ مورد', onclick: function () {
      var body = UI.el('div');
      var name = UI.input({ placeholder: 'اسم المورد' });
      var phone = UI.input({ placeholder: 'تليفون', inputmode: 'tel' });
      body.appendChild(UI.field('الاسم', name));
      body.appendChild(UI.field('التليفون', phone));
      UI.sheet({ title: 'مورد جديد', body: body, actions: [{ label: 'حفظ', kind: 'primary', wide: true, onclick: function () {
        if (!name.value.trim()) { UI.toast('اكتب الاسم', 'err'); return; }
        DB.get().suppliers.push({ id: DB.uid('s'), name: name.value.trim(), phone: phone.value.trim(), balance: 0 });
        DB.save(); UI.closeSheet(); UI.paint();
      } }] });
    } }]);
    return wrap;
  }

  function supplierPage(params) {
    var s = DB.supplier(params.id);
    if (!s) return UI.el('div', { class: 'emptyState', text: 'المورد مش موجود' });
    UI.setTitle(s.name, s.phone || '');
    var wrap = UI.el('div');
    var st = Rep.supplierStatement(s.id);
    var stats = UI.el('div', { class: 'stats' });
    stats.innerHTML = '<div class="stat wide"><div class="k">الرصيد المستحق للمورد</div><div class="v num">' + fmt.money(s.balance) + '</div></div>';
    wrap.appendChild(stats);
    var pay = UI.el('button', { class: 'btn wide', style: 'margin-bottom:10px' }, 'سداد مبلغ');
    pay.addEventListener('click', function () { paySheet('supplier', s.id); });
    wrap.appendChild(pay);
    var rows = st.rows.map(function (r) {
      return { date: fmt.date(r.ts), kind: r.kind, no: r.no, credit: r.credit ? fmt.money(r.credit) : '-', debit: r.debit ? fmt.money(r.debit) : '-', bal: fmt.money(r.balance) };
    });
    wrap.appendChild(UI.table([
      { k: 'date', label: 'تاريخ' }, { k: 'kind', label: 'الحركة' }, { k: 'no', label: 'رقم' },
      { k: 'credit', label: 'علينا', align: 'l' }, { k: 'debit', label: 'دفعنا', align: 'l' }, { k: 'bal', label: 'الرصيد', align: 'l' }
    ], rows, { empty: 'مفيش حركة' }));
    return wrap;
  }

  function paySheet(kind, id) {
    var body = UI.el('div');
    var party = kind === 'customer' ? DB.customer(id) : DB.supplier(id);
    var amount = UI.input({ inputmode: 'decimal', placeholder: '0' });
    var note = UI.input({ placeholder: 'ملاحظة (اختياري)' });
    body.appendChild(UI.el('div', { class: 'small muted', style: 'margin-bottom:8px' }, (kind === 'customer' ? 'على العميل: ' : 'للمورد: ') + fmt.money(party.balance)));
    body.appendChild(UI.field('المبلغ', amount));
    body.appendChild(UI.field('ملاحظة', note));
    UI.sheet({
      title: kind === 'customer' ? 'تحصيل من عميل' : 'سداد لمورد', body: body,
      actions: [{ label: 'حفظ', kind: 'primary', wide: true, onclick: function () {
        var v = parseFloat(amount.value) || 0;
        var res = kind === 'customer' ? Biz.payCustomer(id, v, note.value) : Biz.paySupplier(id, v, note.value);
        if (res.error) { UI.toast(res.error, 'err'); return; }
        UI.closeSheet(); UI.toast('تم الحفظ'); UI.paint();
      } }]
    });
  }

  /* ---------- production ---------- */
  function produceScreen() {
    UI.setTitle('التصنيع', 'تشغيل دفعات من الوصفات');
    var wrap = UI.el('div');
    var made = DB.get().products.filter(function (p) { return p.recipe && p.recipe.length; });
    var box = UI.el('div', { class: 'card tight' });
    if (!made.length) box.innerHTML = '<div class="emptyState"><b>مفيش وصفات</b>افتح أي صنف وضيف وصفة الخامات</div>';
    made.forEach(function (p) {
      var canMake = 99;
      p.recipe.forEach(function (r) {
        var avail = DB.stockOf(r.pid) / (r.qty || 1);
        if (avail < canMake) canMake = Math.floor(avail);
      });
      var row = UI.el('div', { class: 'lrow' });
      row.innerHTML = '<div class="tx"><b>' + p.name + '</b><span>المتاح: ' + DB.stockLabel(p, DB.stockOf(p.id)) + ' · تكفي ' + Math.max(0, canMake) + ' دفعة</span></div>' +
        '<div class="rv"><span class="badge ' + (canMake > 0 ? '' : 'red') + '">' + (canMake > 0 ? 'متاح' : 'خامات ناقصة') + '</span></div>';
      row.addEventListener('click', function () { produceSheet(p.id); });
      box.appendChild(row);
    });
    wrap.appendChild(box);
    var recent = DB.get().productions.slice().sort(function (a, b) { return a.ts < b.ts ? 1 : -1; }).slice(0, 15);
    if (recent.length) {
      var h = UI.el('h3', { style: 'margin:14px 0 6px;font-size:14px;color:#0A4438', text: 'آخر الدفعات' });
      wrap.appendChild(h);
      wrap.appendChild(UI.table([
        { k: 'date', label: 'تاريخ' }, { k: 'name', label: 'الصنف' }, { k: 'qty', label: 'الكمية', align: 'l' }, { k: 'cost', label: 'تكلفة الوحدة', align: 'l' }
      ], recent.map(function (p) { return { date: fmt.date(p.ts), name: p.name, qty: fmt.qty(p.qty), cost: fmt.money(p.unitCost) }; })));
    }
    return wrap;
  }

  function produceSheet(pid) {
    var p = DB.product(pid);
    var body = UI.el('div');
    var batches = UI.input({ value: 1, inputmode: 'numeric' });
    var info = UI.el('div', { class: 'card', style: 'margin-top:8px' });
    function draw() {
      var n = Math.max(1, parseInt(batches.value) || 1);
      var rows = p.recipe.map(function (r) {
        var m = DB.product(r.pid);
        var need = r.qty * n;
        var have = DB.stockOf(r.pid);
        return '<div class="row between small" style="padding:3px 0"><span>' + (m ? m.name : '') + '</span><span class="num ' + (have < need ? 'danger' : '') + '">' + fmt.qty(need) + ' / ' + fmt.qty(have) + '</span></div>';
      }).join('');
      var est = 0;
      p.recipe.forEach(function (r) { est += r.qty * n * DB.avgCost(r.pid); });
      est += (p.laborPerBatch || 0) * n;
      var qty = (p.batchSize || 1) * n;
      info.innerHTML = '<h3>هتطلع ' + fmt.qty(qty) + ' ' + p.unitName + '</h3>' + rows +
        '<div class="hr"></div><div class="row between small"><span>تكلفة متوقعة</span><span class="num bold">' + fmt.money(est) + '</span></div>' +
        '<div class="row between small"><span>تكلفة الوحدة</span><span class="num">' + fmt.money(qty ? est / qty : 0) + '</span></div>';
    }
    batches.addEventListener('input', draw);
    body.appendChild(UI.field('عدد الدفعات', batches));
    body.appendChild(info);
    draw();
    UI.sheet({
      title: 'تشغيل تصنيع: ' + p.name, body: body, tall: true,
      actions: [{ label: 'تشغيل الدفعة', kind: 'primary', wide: true, onclick: function () {
        var res = Biz.produce(pid, Math.max(1, parseInt(batches.value) || 1));
        if (res.error) { UI.toast(res.error, 'err'); return; }
        UI.closeSheet(); UI.toast('تم التصنيع · تكلفة الوحدة ' + fmt.money(res.production.unitCost)); UI.paint();
      } }]
    });
  }

  return {
    purchases: purchasesScreen, purchaseNew: purchaseNewScreen, suppliers: suppliersScreen,
    supplierPage: supplierPage, produce: produceScreen, paySheet: paySheet
  };
})();
UI.reg('purchases', Buys.purchases);
UI.reg('purchaseNew', Buys.purchaseNew);
UI.reg('suppliers', Buys.suppliers);
UI.reg('supplierPage', Buys.supplierPage);
UI.reg('produce', Buys.produce);

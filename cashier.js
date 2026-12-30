/* ============ cashier ============ */
var Cashier = (function () {
  var cart = [];
  var mode = 'retail';
  var customerId = null;
  var invDisc = { type: '', value: 0 };
  var note = '';
  var q = '';

  var MODES = [
    { v: 'retail', t: 'قطاعي' },
    { v: 'semi', t: 'نصف جملة' },
    { v: 'wholesale', t: 'جملة' },
    { v: 'auto', t: 'تلقائي' }
  ];

  function unitLabel(p, unit) { return p.kind === 'weight' ? (p.unitName || 'كجم') : (unit === 'base' ? p.baseName : p.unitName); }
  function perOf(p, unit) { return p.kind === 'count' && unit === 'base' ? (p.perBase || 1) : 1; }

  function addProduct(pid, unit) {
    var p = DB.product(pid);
    if (!p) return false;
    if (p.forSale === false) { UI.toast('«' + p.name + '» مادة خام مش للبيع', 'err'); return false; }
    unit = unit || 'sub';
    var per = perOf(p, unit);
    var exist = cart.filter(function (c) { return c.pid === pid && c.unit === unit; })[0];
    var step = p.kind === 'weight' ? 1 : per;
    if (exist) {
      var want = DB.round(exist.qtyStock + step, 3);
      if (!DB.get().settings.allowNegative && want > DB.stockOf(pid) + 0.0001) { UI.toast('المتاح من ' + p.name + ': ' + DB.stockLabel(p, DB.stockOf(pid)), 'err'); return false; }
      exist.qtyStock = want;
      if (!exist.manual) exist.pricePerStock = DB.priceForUnit(p, mode, exist.qtyStock, unit);
    } else {
      if (!DB.get().settings.allowNegative && step > DB.stockOf(pid) + 0.0001) { UI.toast('المتاح من ' + p.name + ': ' + DB.stockLabel(p, DB.stockOf(pid)), 'err'); return false; }
      cart.push({ pid: pid, unit: unit, qtyStock: DB.round(step, 3), pricePerStock: DB.priceForUnit(p, mode, step, unit), discType: '', discValue: 0, manual: false });
    }
    if (navigator.vibrate) navigator.vibrate(12);
    if (window.Native && Native.buzz) { try { Native.buzz(15); } catch (e) {} }
    UI.paint();
    return true;
  }

  function rowCalc(row) {
    var p = DB.product(row.pid);
    var gross = DB.round(row.qtyStock * row.pricePerStock, 2);
    var disc = 0;
    if (row.discType === 'pct') disc = DB.round(gross * row.discValue / 100, 2);
    else if (row.discType === 'val') disc = Math.min(gross, DB.round(row.discValue, 2));
    return { p: p, gross: gross, disc: disc, net: DB.round(gross - disc, 2) };
  }

  function totals() {
    var sub = 0, ldisc = 0;
    cart.forEach(function (r) { var c = rowCalc(r); sub += c.gross; ldisc += c.disc; });
    var t = Biz.invoiceTotals(cart.map(function (r) { var c = rowCalc(r); return { gross: c.gross, disc: c.disc }; }), invDisc);
    return t;
  }

  /* ---------- suggestions ---------- */
  function suggestList() {
    var list;
    if (q) list = DB.searchProducts(q, 14);
    else {
      var top = Rep.topProducts(DB.today(), DB.today(), 8);
      if (!top.length) top = Rep.topProducts('2000-01-01', DB.today(), 8);
      list = top.map(function (t) { return DB.product(t.pid); }).filter(Boolean);
    }
    return list;
  }

  function render() {
    var wrap = UI.el('div');
    var S = DB.get();

    /* header */
    UI.setTitle('كاشير', S.settings.shopName + ' · ' + fmt.dayName(Date.now()) + ' ' + fmt.date(Date.now()));

    /* today + last invoice */
    var st = Rep.stats(DB.today(), DB.today());
    var strip = UI.el('div', { class: 'strip' });
    strip.innerHTML = '<span>النهاردة <b>' + st.salesCount + '</b> فاتورة · <b class="num">' + fmt.money(st.sales) + '</b> ج · ربح <b class="num">' + fmt.money(st.profit) + '</b></span>';
    var lastSale = DB.get().invoices.filter(function (i) { return i.type === 'sale'; }).sort(function (a, b) { return a.ts < b.ts ? 1 : -1; })[0];
    if (lastSale) {
      var lb = UI.el('button', { class: 'miniBtn' }, 'آخر فاتورة ' + lastSale.no);
      lb.addEventListener('click', function () { UI.go('receipt', { id: lastSale.id }); });
      strip.appendChild(lb);
    }
    wrap.appendChild(strip);

    /* low stock warning */
    var lows = Rep.stockRows().filter(function (r) { return r.low; });
    if (lows.length) {
      var ws = UI.el('div', { class: 'warnStrip' });
      ws.innerHTML = '<span>' + lows.length + ' صنف خلص أو قرب يخلص</span><span class="go">اعرض ›</span>';
      ws.addEventListener('click', function () { Stock.setFilter('low'); UI.go('stock', {}, { tab: 'stock' }); });
      wrap.appendChild(ws);
    }

    /* mode + search */
    var head = UI.el('div', { class: 'cashHead' });
    var priceRow = UI.el('div', { class: 'row', style: 'gap:8px;align-items:flex-end' });
    var modeSel = UI.select(MODES.map(function (m) { return { v: m.v, t: 'سعر ' + m.t }; }), mode);
    modeSel.addEventListener('change', function () {
      mode = modeSel.value;
      cart.forEach(function (r) { if (!r.manual) { var p = DB.product(r.pid); r.pricePerStock = DB.priceForUnit(p, mode, r.qtyStock, r.unit); } });
      UI.paint();
    });
    var modeField = UI.field('نوع السعر', modeSel);
    modeField.style.flex = '1';
    modeField.style.marginBottom = '0';
    priceRow.appendChild(modeField);
    head.appendChild(priceRow);

    var sb = UI.el('div', { class: 'searchBox', style: 'margin-top:8px' });
    var inp = UI.el('input', { class: 'inp', placeholder: 'اكتب اسم الصنف أو امسح الباركود', value: q, inputmode: 'search' });
    inp.addEventListener('input', function () { q = inp.value; drawSuggest(); });
    inp.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        var p = DB.byBarcode(q) || DB.searchProducts(q, 1)[0];
        if (p) { q = ''; inp.value = ''; drawSuggest(); addProduct(p.id, 'sub'); }
      }
    });
    sb.appendChild(UI.el('span', { class: 'si' }, UI.icons.search));
    sb.appendChild(inp);
    var sug = UI.el('div', { class: 'suggest hide' });
    sb.appendChild(sug);
    var scanBtn = UI.el('button', { class: 'btn soft', style: 'flex:0 0 auto;width:52px;padding:0', title: 'مسح باركود' });
    scanBtn.innerHTML = UI.icons.scan;
    scanBtn.addEventListener('click', function () { UI.scan(scanResult); });
    var searchRow = UI.el('div', { class: 'row', style: 'gap:8px;align-items:flex-start;margin-top:8px' });
    sb.style.flex = '1';
    searchRow.appendChild(sb);
    searchRow.appendChild(scanBtn);
    head.appendChild(searchRow);

    function drawSuggest() {
      if (!q.trim()) { sug.classList.add('hide'); sug.innerHTML = ''; return; }
      var list = suggestList();
      if (!list.length) { sug.classList.add('hide'); return; }
      sug.innerHTML = '';
      list.forEach(function (p) {
        if (!p) return;
        var st = DB.stockOf(p.id);
        var price = DB.priceFor(p, mode, 1);
        var it = UI.el('div', { class: 'sItem' });
        it.innerHTML = '<div class="nm">' + p.name + '<div class="st">' + (st > 0.0001 ? DB.stockLabel(p, st) : 'خلص') + '</div></div>' +
          '<div class="pr num">' + fmt.money(price) + '<div class="st">' + (p.kind === 'weight' ? 'الكيلو' : p.unitName) + '</div></div>';
        it.addEventListener('click', function () { q = ''; inp.value = ''; sug.classList.add('hide'); addProduct(p.id, 'sub'); });
        sug.appendChild(it);
      });
      sug.classList.remove('hide');
    }
    drawSuggest();
    wrap.appendChild(head);

    /* cart */
    if (!cart.length) {
      var e = UI.el('div', { class: 'emptyState' });
      e.innerHTML = '<b>ابدأ البيعة</b>اكتب أول حرفين من اسم الصنف أو امسح الباركود';
      wrap.appendChild(e);
      var top = Rep.topProducts('2000-01-01', DB.today(), 6).map(function (t) { return DB.product(t.pid); }).filter(Boolean);
      if (top.length) {
        var h = UI.el('h3', { style: 'margin:4px 0 6px;font-size:13px;color:#0A4438', text: 'الأكثر مبيعاً' });
        wrap.appendChild(h);
        var quickBox = UI.el('div', { class: 'card tight' });
        top.forEach(function (p) {
          var st = DB.stockOf(p.id);
          var row = UI.el('div', { class: 'lrow' });
          row.innerHTML = '<div class="tx"><b>' + p.name + '</b><span>' + (st > 0.0001 ? DB.stockLabel(p, st) : 'خلص') + '</span></div>' +
            '<div class="rv num">' + fmt.money(DB.priceFor(p, mode, 1)) + '</div>';
          row.addEventListener('click', function () { addProduct(p.id, 'sub'); });
          quickBox.appendChild(row);
        });
        wrap.appendChild(quickBox);
      }
    } else {
      var box = UI.el('div', { class: 'cart' });
      cart.forEach(function (r, idx) {
        var c = rowCalc(r);
        var row = UI.el('div', { class: 'cartRow' });
        var nm = UI.el('div', { class: 'nm' });
        nm.innerHTML = '<b>' + c.p.name + '</b><span>' + DB.round(r.qtyStock / perOf(c.p, r.unit), 3) + ' × ' + unitLabel(c.p, r.unit) + ' · ' + fmt.money(r.pricePerStock * perOf(c.p, r.unit)) + (c.disc ? ' · خصم ' + fmt.money(c.disc) : '') + '</span>';
        nm.addEventListener('click', function () { lineSheet(idx); });
        var qb = UI.el('div', { class: 'qtyBox' });
        var minus = UI.el('button', { text: '−' });
        var qi = UI.el('input', { value: DB.round(r.qtyStock / perOf(c.p, r.unit), 3), inputmode: 'decimal' });
        var plus = UI.el('button', { text: '+' });
        var step = c.p.kind === 'weight' ? 1 : perOf(c.p, r.unit);
        minus.addEventListener('click', function () {
          var nq = DB.round(r.qtyStock - step, 3);
          if (nq <= 0.0001) { cart.splice(idx, 1); } else { r.qtyStock = nq; if (!r.manual) r.pricePerStock = DB.priceForUnit(c.p, mode, nq, r.unit); }
          UI.paint();
        });
        plus.addEventListener('click', function () {
          var nq = DB.round(r.qtyStock + step, 3);
          if (!DB.get().settings.allowNegative && nq > DB.stockOf(r.pid) + 0.0001) { UI.toast('المتاح: ' + DB.stockLabel(c.p, DB.stockOf(r.pid)), 'err'); return; }
          r.qtyStock = nq; if (!r.manual) r.pricePerStock = DB.priceForUnit(c.p, mode, nq, r.unit); UI.paint();
        });
        qi.addEventListener('change', function () {
          var v = parseFloat(qi.value);
          if (!(v > 0)) { qi.value = DB.round(r.qtyStock / perOf(c.p, r.unit), 3); return; }
          r.qtyStock = DB.round(v * perOf(c.p, r.unit), 3);
          if (!DB.get().settings.allowNegative && r.qtyStock > DB.stockOf(r.pid) + 0.0001) { UI.toast('المتاح: ' + DB.stockLabel(c.p, DB.stockOf(r.pid)), 'err'); }
          if (!r.manual) r.pricePerStock = DB.priceFor(c.p, mode, r.qtyStock);
          UI.paint();
        });
        qb.appendChild(minus); qb.appendChild(qi); qb.appendChild(plus);
        row.appendChild(nm); row.appendChild(qb);
        var tt = UI.el('div', { class: 'tt num', text: fmt.money(c.net) });
        row.appendChild(tt);
        box.appendChild(row);
      });
      wrap.appendChild(box);

      /* totals + pay */
      var t = totals();
      var bar = UI.el('div', { class: 'bar' });
      var lines = '';
      if (t.lineDisc) lines += '<div class="totalLine"><span>خصم أصناف</span><span class="num">-' + fmt.money(t.lineDisc) + '</span></div>';
      if (t.invDisc) lines += '<div class="totalLine"><span>خصم الفاتورة</span><span class="num">-' + fmt.money(t.invDisc) + '</span></div>';
      if (t.saved) lines += '<div class="totalLine"><span>وفّرت</span><span class="num">' + fmt.money(t.saved) + '</span></div>';
      bar.innerHTML = '<div class="totalLine"><span>' + cart.length + ' صنف · ' + (DB.customer(customerId) ? DB.customer(customerId).name : 'عميل نقدي') + '</span><span></span></div>' + lines +
        '<div class="grand"><span>الإجمالي</span><b class="num">' + fmt.money(t.total) + '</b></div>';
      var row = UI.el('div', { class: 'row', style: 'gap:8px' });
      var discBtn = UI.el('button', { class: 'btn ghost sm', style: 'flex:0 0 auto' }, 'خصم');
      discBtn.addEventListener('click', invDiscSheet);
      var payBtn = UI.el('button', { class: 'btn', style: 'flex:1' }, 'دفع');
      payBtn.addEventListener('click', paySheet);
      row.appendChild(discBtn); row.appendChild(payBtn);
      bar.appendChild(row);
      wrap.appendChild(bar);
    }
    return wrap;
  }

  /* ---------- line sheet ---------- */
  function lineSheet(idx) {
    var r = cart[idx];
    var p = DB.product(r.pid);
    var body = UI.el('div');
    var unitSel = UI.el('div', { class: 'segRow mb8' });
    if (p.kind === 'count') {
      ['sub', 'base'].forEach(function (u) {
        unitSel.appendChild(UI.chip(u === 'base' ? p.baseName + ' (' + p.perBase + ')' : p.unitName, r.unit === u, function () {
          r.unit = u;
          r.qtyStock = DB.round(perOf(p, u), 3);
          if (!r.manual) r.pricePerStock = DB.priceForUnit(p, mode, r.qtyStock, r.unit);
          UI.closeSheet(); UI.paint(); lineSheet(idx);
        }));
      });
    }
    var qtyInp = UI.input({ value: DB.round(r.qtyStock / perOf(p, r.unit), 3), inputmode: 'decimal' });
    var priceInp = UI.input({ value: DB.round(r.pricePerStock * perOf(p, r.unit), 3), inputmode: 'decimal' });
    var discType = UI.select([{ v: '', t: 'بدون خصم' }, { v: 'pct', t: 'نسبة %' }, { v: 'val', t: 'مبلغ' }], r.discType);
    var discVal = UI.input({ value: r.discValue || '', inputmode: 'decimal', placeholder: '0' });
    var floor = DB.floorPriceUnit(p, r.unit);
    body.appendChild(unitSel);
    body.appendChild(UI.field('الكمية (' + unitLabel(p, r.unit) + ')', qtyInp));
    body.appendChild(UI.field('السعر للـ' + unitLabel(p, r.unit), priceInp, 'أقل سعر مسموح: ' + fmt.money(floor * perOf(p, r.unit)) + ' (سعر الجملة)'));
    var dr = UI.el('div', { class: 'row', style: 'gap:8px' });
    dr.appendChild(UI.field('الخصم', discType, ''));
    dr.appendChild(UI.field('القيمة', discVal, ''));
    body.appendChild(dr);
    var info = UI.el('div', { class: 'small muted' });
    function refresh() {
      var qv = parseFloat(qtyInp.value) || 0;
      var pv = parseFloat(priceInp.value) || 0;
      var gross = DB.round(qv * pv, 2);
      var dt = discType.value, dv = parseFloat(discVal.value) || 0;
      var disc = dt === 'pct' ? DB.round(gross * dv / 100, 2) : dt === 'val' ? Math.min(gross, dv) : 0;
      var net = DB.round(gross - disc, 2);
      var perU = perOf(p, r.unit);
      var effUnit = qv > 0 ? net / qv : 0;
      var warn = '';
      if (qv > 0 && effUnit < floor * perU - 0.0001) warn = '<div style="color:#B57614;margin-top:4px">تنبيه: بعد الخصم سعر ال' + unitLabel(p, r.unit) + ' (' + fmt.money(effUnit) + ') أقل من سعر الجملة</div>';
      info.innerHTML = 'الإجمالي: ' + fmt.money(gross) + (disc ? ' · بعد الخصم: ' + fmt.money(net) : '') +
        ' · التكلفة: ' + fmt.money(DB.round(qv * perU * DB.avgCost(p.id), 2)) + warn;
    }
    [qtyInp, priceInp, discVal].forEach(function (i) { i.addEventListener('input', refresh); });
    discType.addEventListener('change', refresh);
    refresh();
    body.appendChild(info);

    UI.sheet({
      title: p.name, body: body,
      actions: [
        { label: 'حفظ', kind: 'primary', wide: true, onclick: function () {
          var qv = parseFloat(qtyInp.value) || 0;
          var pv = parseFloat(priceInp.value) || 0;
          if (qv <= 0) { UI.toast('الكمية غلط', 'err'); return; }
          var per = perOf(p, r.unit);
          var stockQty = DB.round(qv * per, 3);
          var unitFloor = floor * per;
          if (pv < unitFloor - 0.0001) { UI.toast('ممنوع البيع تحت سعر الجملة (' + fmt.money(unitFloor) + ')', 'err'); return; }
          if (!DB.get().settings.allowNegative && stockQty > DB.stockOf(p.id) + 0.0001) { UI.toast('المتاح: ' + DB.stockLabel(p, DB.stockOf(p.id)), 'err'); return; }
          r.qtyStock = stockQty;
          r.pricePerStock = DB.round(pv / per, 3);
          r.manual = true;
          r.discType = discType.value;
          r.discValue = parseFloat(discVal.value) || 0;
          UI.closeSheet(); UI.paint();
        } },
        { label: 'حذف الصنف', kind: 'ghost', wide: true, onclick: function () { cart.splice(idx, 1); UI.closeSheet(); UI.paint(); } }
      ]
    });
  }

  /* ---------- invoice discount ---------- */
  function invDiscSheet() {
    var body = UI.el('div');
    var type = UI.select([{ v: '', t: 'بدون خصم' }, { v: 'pct', t: 'نسبة %' }, { v: 'val', t: 'مبلغ ثابت' }], invDisc.type);
    var val = UI.input({ value: invDisc.value || '', inputmode: 'decimal', placeholder: '0' });
    body.appendChild(UI.field('نوع الخصم', type));
    body.appendChild(UI.field('القيمة', val));
    var t = totals();
    var info = UI.el('div', { class: 'small muted' }, 'الإجمالي قبل الخصم: ' + fmt.money(t.sub - t.lineDisc));
    body.appendChild(info);
    UI.sheet({
      title: 'خصم على الفاتورة', body: body,
      actions: [
        { label: 'تطبيق', kind: 'primary', wide: true, onclick: function () {
          invDisc = { type: type.value, value: parseFloat(val.value) || 0 };
          UI.closeSheet(); UI.paint();
        } },
        { label: 'مسح الخصم', kind: 'ghost', wide: true, onclick: function () { invDisc = { type: '', value: 0 }; UI.closeSheet(); UI.paint(); } }
      ]
    });
  }

  /* ---------- payment ---------- */
  function paySheet() {
    var t = totals();
    if (t.total <= 0) { UI.toast('الإجمالي صفر', 'err'); return; }
    var body = UI.el('div');
    var custSel = UI.select([{ v: '', t: 'عميل نقدي' }].concat(DB.get().customers.filter(function (c) { return !c.archived; }).map(function (c) { return { v: c.id, t: c.name }; })), customerId || '');
    var modeNote = UI.el('div', { class: 'small muted', style: 'margin-top:2px' });
    var paidInp = UI.input({ value: t.total, inputmode: 'decimal' });
    var method = 'cash';
    var methodRow = UI.el('div', { class: 'segRow' });
    [{ v: 'cash', t: 'كاش' }, { v: 'credit', t: 'آجل' }, { v: 'part', t: 'دفعة جزئية' }].forEach(function (m) {
      methodRow.appendChild(UI.chip(m.t, method === m.v, function () {
        method = m.v;
        Array.prototype.forEach.call(methodRow.children, function (c, i) { c.className = 'chip' + ((['cash', 'credit', 'part'][i] === method) ? ' on' : ''); });
        if (method === 'cash') paidInp.value = t.total;
        if (method === 'credit') paidInp.value = 0;
        calc();
      }));
    });
    var changeEl = UI.el('div', { class: 'small bold', style: 'margin-top:6px' });
    function calc() {
      var paid = parseFloat(paidInp.value) || 0;
      var rest = DB.round(t.total - paid, 2);
      changeEl.innerHTML = rest > 0.009 ? '<span style="color:#B57614">الباقي على العميل: ' + fmt.money(rest) + '</span>' : '<span style="color:#0E5B4C">الباقي للعميل (فكة): ' + fmt.money(-rest) + '</span>';
    }
    paidInp.addEventListener('input', calc);
    var noteInp = UI.input({ value: note, placeholder: 'ملاحظة على الفاتورة (اختياري)' });

    body.appendChild(UI.field('العميل', custSel));
    body.appendChild(modeNote);
    body.appendChild(UI.field('طريقة الدفع', methodRow));
    body.appendChild(UI.field('المدفوع', paidInp));
    body.appendChild(changeEl);
    body.appendChild(UI.field('ملاحظة', noteInp));
    var sum = UI.el('div', { class: 'card tight', style: 'padding:10px;margin-top:6px' });
    function drawSum() {
      sum.innerHTML = '<div class="totalLine"><span>الإجمالي</span><span class="num bold">' + fmt.money(t.total) + '</span></div>' +
        (t.saved ? '<div class="totalLine"><span>وفّرت</span><span class="num">' + fmt.money(t.saved) + '</span></div>' : '');
    }
    drawSum();
    body.appendChild(sum);
    calc();

    /* سعر العميل: يطبّق آخر نوع سعر اتباع بيه للعميل ده */
    custSel.addEventListener('change', function () {
      var c = DB.customer(custSel.value);
      modeNote.textContent = '';
      if (!c || !c.lastMode) return;
      var m = MODES.filter(function (x) { return x.v === c.lastMode; })[0];
      if (!m) return;
      if (c.lastMode !== mode) {
        mode = c.lastMode;
        cart.forEach(function (r) { if (!r.manual) { var pp = DB.product(r.pid); r.pricePerStock = DB.priceFor(pp, mode, r.qtyStock); } });
        t = totals();
        paidInp.value = t.total;
        drawSum();
        calc();
      }
      modeNote.textContent = 'آخر سعر اتباع بيه للعميل: ' + m.t + ' — الأسعار متظبطة عليه';
    });

    UI.sheet({
      title: 'إتمام البيعة', body: body, tall: true,
      actions: [{ label: 'تأكيد وحفظ الفاتورة', kind: 'primary', wide: true, onclick: function () {
        var paid = parseFloat(paidInp.value) || 0;
        if (method === 'credit') paid = 0;
        if (method === 'cash') paid = Math.max(paid, t.total);
        var cid = custSel.value || null;
        var res = Biz.createSale({
          mode: mode,
          lines: cart.map(function (r) {
            var p = DB.product(r.pid);
            var per = perOf(p, r.unit);
            return { pid: r.pid, qtyStock: r.qtyStock, unitLabel: unitLabel(p, r.unit), qtyShown: DB.round(r.qtyStock / per, 3), priceShown: DB.round(r.pricePerStock * per, 3), pricePerStock: r.pricePerStock, discType: r.discType, discValue: r.discValue };
          }),
          customerId: cid, invoiceDisc: invDisc, paid: paid, method: method, note: noteInp.value || '',
          allowNegative: DB.get().settings.allowNegative
        });
        if (res.error) { UI.toast(res.error, 'err'); return; }
        var cc = cid ? DB.customer(cid) : null;
        if (cc) { cc.lastMode = mode; DB.save(); }
        cart = []; invDisc = { type: '', value: 0 }; customerId = null; note = '';
        UI.closeSheet();
        UI.toast('تم حفظ الفاتورة ' + res.invoice.no);
        UI.go('receipt', { id: res.invoice.id });
      } }]
    });
  }

  function scanResult(code) {
    code = String(code || '').trim();
    if (!code) return;
    var p = DB.byBarcode(code);
    if (!p) {
      UI.confirm('الباركود ' + code + ' مش مسجل على أي صنف.\nتحب تضيفه كصنف جديد؟', 'أضيف صنف جديد').then(function (ok) {
        if (ok) Stock.productSheet(null, code);
      });
      return;
    }
    if (addProduct(p.id, 'sub')) UI.toast('تمت إضافة ' + p.name);
  }

  function reset() { cart = []; invDisc = { type: '', value: 0 }; customerId = null; note = ''; }

  return { render: render, reset: reset, addProduct: addProduct, scanResult: scanResult, cart: function () { return cart; } };
})();
UI.reg('cashier', Cashier.render);

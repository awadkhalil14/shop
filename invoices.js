/* ============ invoices + customers ============ */
var Invoices = (function () {
  var filter = 'all', q = '';
  var TYPES = { sale: 'بيع', sale_return: 'مرتجع بيع', purchase: 'شراء', purchase_return: 'مرتجع شراء' };

  function render() {
    var wrap = UI.el('div');
    UI.setTitle('الفواتير', 'بيع وشراء ومرتجعات');
    var pills = UI.el('div', { class: 'pillRow' });
    [['all', 'الكل'], ['sale', 'بيع'], ['sale_return', 'مرتجع بيع'], ['purchase', 'شراء'], ['purchase_return', 'مرتجع شراء']].forEach(function (f) {
      var b = UI.el('button', { class: 'pill' + (filter === f[0] ? ' on' : ''), text: f[1] });
      b.addEventListener('click', function () { filter = f[0]; UI.paint(); });
      pills.appendChild(b);
    });
    wrap.appendChild(pills);

    var sb = UI.el('div', { class: 'searchBox mb8' });
    var inp = UI.el('input', { class: 'inp', placeholder: 'بحث برقم الفاتورة أو اسم العميل', value: q });
    inp.addEventListener('input', function () { q = inp.value; draw(); });
    sb.appendChild(UI.el('span', { class: 'si' }, UI.icons.search));
    sb.appendChild(inp);
    wrap.appendChild(sb);

    var holder = UI.el('div');
    wrap.appendChild(holder);

    function draw() {
      holder.innerHTML = '';
      var list = DB.get().invoices.slice().sort(function (a, b) { return a.ts < b.ts ? 1 : -1; });
      if (filter !== 'all') list = list.filter(function (i) { return i.type === filter; });
      if (q) {
        var nq = DB.norm(q);
        list = list.filter(function (i) {
          var c = i.customerId ? DB.customer(i.customerId) : null;
          var s = i.supplierId ? DB.supplier(i.supplierId) : null;
          return String(i.no).indexOf(q) >= 0 || (c && DB.norm(c.name).indexOf(nq) >= 0) || (s && DB.norm(s.name).indexOf(nq) >= 0);
        });
      }
      var total = list.reduce(function (a, i) { return a + i.total; }, 0);
      var rows = list.slice(0, 120).map(function (i) {
        var c = i.customerId ? DB.customer(i.customerId) : null;
        var s = i.supplierId ? DB.supplier(i.supplierId) : null;
        var rest = DB.round(i.total - (i.paid || 0), 2);
        var pre = i.type === 'sale_return' ? 'ر' : i.type === 'purchase' ? 'ش' : i.type === 'purchase_return' ? 'رش' : '';
        return {
          no: pre + i.no, type: TYPES[i.type], who: c ? c.name : s ? s.name : 'نقدي',
          date: fmt.shortDate(i.ts), total: fmt.money(i.total),
          st: i.type === 'sale' ? (rest > 0.009 ? '<span class="badge amber">باقي ' + fmt.money(rest) + '</span>' : '<span class="badge">مدفوعة</span>') :
            (i.type === 'purchase' ? (rest > 0.009 ? '<span class="badge red">آجل</span>' : '<span class="badge">مدفوعة</span>') : '<span class="badge gray">مرتجع</span>'),
          _id: i.id
        };
      });
      holder.appendChild(UI.table([
        { k: 'no', label: 'رقم', w: '58px' }, { k: 'type', label: 'نوع', w: '78px' }, { k: 'who', label: 'الطرف' },
        { k: 'date', label: 'تاريخ' }, { k: 'total', label: 'إجمالي', align: 'l' }, { k: 'st', label: 'الحالة', align: 'c' }
      ], rows, { empty: 'مفيش فواتير', onRow: function (r) { UI.go('receipt', { id: r._id }); } }));
      if (filter !== 'all') {
        var foot = UI.el('div', { class: 'card', style: 'margin-top:8px' });
        foot.innerHTML = '<div class="row between"><span class="muted small">' + list.length + ' فاتورة</span><span class="bold num">' + fmt.money(total) + ' ج</span></div>';
        holder.appendChild(foot);
      }
    }
    draw();

    UI.setActions([
      { label: filter === 'purchase' || filter === 'purchase_return' ? '＋ شراء' : '＋ بيع', onclick: function () {
        if (filter === 'purchase' || filter === 'purchase_return') UI.go('purchaseNew');
        else UI.go('cashier', {}, { tab: 'cashier' });
      } }
    ]);
    return wrap;
  }

  /* ---------- returns ---------- */
  function returnForm(params) {
    var inv = DB.invoice(params.id);
    if (!inv) return UI.el('div', { class: 'emptyState', text: 'الفاتورة مش موجودة' });
    var isSale = inv.type === 'sale';
    UI.setTitle(isSale ? 'مرتجع بيع' : 'مرتجع شراء', 'من فاتورة ' + inv.no);
    var picks = {};
    var wrap = UI.el('div');
    var note = UI.el('div', { class: 'card small muted' }, 'حدد الكميات الراجعة. الكمية المتاحة للارتجاع محدودة باللي اتباع في الفاتورة.');
    wrap.appendChild(note);
    var box = UI.el('div', { class: 'card tight' });
    inv.lines.forEach(function (l, i) {
      var max = Biz.returnableQty(inv, l.pid);
      var p = DB.product(l.pid);
      var row = UI.el('div', { class: 'lrow' });
      var per = Receipt.perOf(l);
      var maxShown = DB.round(max / per, 3);
      row.innerHTML = '<div class="tx"><b>' + l.name + '</b><span>اتبيع ' + fmt.qty(maxShown) + ' ' + (l.unitLabel || '') + ' · سعر ' + fmt.money(l.price * per) + '</span></div>';
      var inp = UI.input({ inputmode: 'decimal', placeholder: '0', style: 'width:78px;text-align:center' });
      if (max <= 0.0001) { inp.disabled = true; inp.placeholder = 'خلص'; }
      inp.addEventListener('input', function () {
        var v = Math.min(parseFloat(inp.value) || 0, maxShown);
        if (v > 0) picks[l.pid] = v * per; else delete picks[l.pid];
        drawTotal();
      });
      row.appendChild(inp);
      box.appendChild(row);
    });
    wrap.appendChild(box);

    var totalEl = UI.el('div', { class: 'card mt8' });
    function drawTotal() {
      var total = 0;
      Object.keys(picks).forEach(function (pid) {
        var line = inv.lines.filter(function (l) { return l.pid === pid; })[0];
        total += picks[pid] * (line.qty ? line.net / line.qty : line.price);
      });
      totalEl.innerHTML = '<div class="grand"><span>قيمة المرتجع</span><b class="num">' + fmt.money(total) + '</b></div>' +
        '<div class="small muted">' + (isSale ? 'هيترجع للعميل نقداً أو يخصم من حسابه لو عليه باقي' : 'هيخصم من حساب المورد') + '</div>';
    }
    drawTotal();
    wrap.appendChild(totalEl);

    var btn = UI.el('button', { class: 'btn wide', style: 'margin-top:8px' }, 'حفظ المرتجع');
    btn.addEventListener('click', function () {
      var arr = Object.keys(picks).map(function (pid) { return { pid: pid, qty: picks[pid] }; });
      if (!arr.length) { UI.toast('حدد كمية', 'err'); return; }
      var res = isSale ? Biz.createSaleReturn(inv.id, arr, {}) : Biz.createPurchaseReturn(inv.id, arr, {});
      if (res.error) { UI.toast(res.error, 'err'); return; }
      UI.toast('تم حفظ المرتجع');
      UI.replace('receipt', { id: res.invoice.id });
    });
    wrap.appendChild(btn);
    return wrap;
  }

  /* ---------- customers ---------- */
  function customersScreen() {
    var list = DB.get().customers.filter(function (c) { return !c.archived; });
    var totalDebt = list.reduce(function (a, c) { return a + (c.balance > 0 ? c.balance : 0); }, 0);
    UI.setTitle('العملاء', list.length + ' عميل · إجمالي المستحق ' + fmt.money(totalDebt) + ' ج');
    var wrap = UI.el('div');
    var qc = '';
    var sb = UI.el('div', { class: 'searchBox mb8' });
    var inp = UI.el('input', { class: 'inp', placeholder: 'بحث باسم العميل أو التليفون' });
    sb.appendChild(UI.el('span', { class: 'si' }, UI.icons.search));
    sb.appendChild(inp);
    wrap.appendChild(sb);
    var box = UI.el('div', { class: 'card tight' });
    wrap.appendChild(box);
    inp.addEventListener('input', function () { qc = inp.value; draw(); });
    function draw() {
      box.innerHTML = '';
      var rows = list.filter(function (c) { return !qc || DB.norm(c.name).indexOf(DB.norm(qc)) >= 0 || (c.phone || '').indexOf(qc) >= 0; });
      if (!rows.length) { box.innerHTML = '<div class="emptyState">مفيش عملاء مطابقين</div>'; return; }
      rows.forEach(function (c) {
        var row = UI.el('div', { class: 'lrow' });
        row.innerHTML = '<div class="tx"><b>' + c.name + '</b><span>' + (c.phone || 'بدون تليفون') + '</span></div>' +
          '<div class="rv num">' + (c.balance > 0.009 ? '<span class="badge red">' + fmt.money(c.balance) + '</span>' : '<span class="badge">مسدد</span>') + '</div>';
        row.addEventListener('click', function () { UI.go('customerPage', { id: c.id }); });
        box.appendChild(row);
      });
    }
    draw();
    UI.setActions([{ label: '＋ عميل', onclick: function () { customerSheet(null); } }]);
    return wrap;
  }

  function customerSheet(id) {
    var c = id ? DB.customer(id) : null;
    var body = UI.el('div');
    var name = UI.input({ value: c ? c.name : '', placeholder: 'اسم العميل' });
    var phone = UI.input({ value: c ? c.phone : '', placeholder: 'تليفون', inputmode: 'tel' });
    var note = UI.input({ value: c && c.note ? c.note : '', placeholder: 'ملاحظة (اختياري)' });
    body.appendChild(UI.field('الاسم', name));
    body.appendChild(UI.field('التليفون', phone));
    body.appendChild(UI.field('ملاحظة', note));
    UI.sheet({
      title: c ? 'تعديل عميل' : 'عميل جديد', body: body,
      actions: [
        { label: 'حفظ', kind: 'primary', wide: true, onclick: function () {
          if (!name.value.trim()) { UI.toast('اكتب الاسم', 'err'); return; }
          if (c) {
            c.name = name.value.trim(); c.phone = phone.value.trim(); c.note = note.value.trim();
          } else {
            DB.get().customers.push({ id: DB.uid('c'), name: name.value.trim(), phone: phone.value.trim(), note: note.value.trim(), balance: 0, archived: false });
          }
          DB.save(); UI.closeSheet(); UI.toast('تم الحفظ'); UI.paint();
        } },
        c ? { label: 'مسح العميل', kind: 'ghost', wide: true, onclick: function () {
          UI.confirm('تمسح العميل «' + c.name + '»؟ الفواتير القديمة بتفضل في السجل.').then(function (ok) {
            if (!ok) return;
            c.archived = true;
            DB.save(); UI.closeSheet(); UI.toast('تم مسح العميل');
            UI.stack().length = 1; UI.paint(); UI.go('customers');
          });
        } } : null
      ].filter(Boolean)
    });
  }

  function customerPage(params) {
    var c = DB.customer(params.id);
    if (!c) return UI.el('div', { class: 'emptyState', text: 'العميل مش موجود' });
    UI.setTitle(c.name, c.phone || '');
    var wrap = UI.el('div');
    var st = Rep.customerStatement(c.id);
    var stats = UI.el('div', { class: 'stats' });
    stats.innerHTML = '<div class="stat wide"><div class="k">الباقي على العميل</div><div class="v num">' + fmt.money(c.balance) + '</div></div>';
    wrap.appendChild(stats);
    var topRow = UI.el('div', { class: 'row', style: 'gap:8px;margin-bottom:8px' });
    var editBtn = UI.el('button', { class: 'btn ghost sm', style: 'flex:1' }, 'تعديل البيانات');
    editBtn.addEventListener('click', function () { customerSheet(c.id); });
    var delBtn = UI.el('button', { class: 'btn ghost sm', style: 'flex:1;color:#B3261E' }, 'مسح العميل');
    delBtn.addEventListener('click', function () {
      UI.confirm('تمسح العميل «' + c.name + '»؟').then(function (ok) {
        if (!ok) return;
        c.archived = true; DB.save(); UI.toast('تم المسح');
        UI.stack().length = 1; UI.paint(); UI.go('customers');
      });
    });
    topRow.appendChild(editBtn); topRow.appendChild(delBtn);
    wrap.appendChild(topRow);
    var row = UI.el('div', { class: 'row', style: 'gap:8px;margin-bottom:10px' });
    var pay = UI.el('button', { class: 'btn', style: 'flex:1' }, 'تحصيل');
    pay.addEventListener('click', function () { Buys.paySheet('customer', c.id); });
    var inv = UI.el('button', { class: 'btn ghost', style: 'flex:1' }, 'فاتورة جديدة');
    inv.addEventListener('click', function () { UI.go('cashier', {}, { tab: 'cashier' }); });
    row.appendChild(pay); row.appendChild(inv);
    wrap.appendChild(row);

    var rows = st.rows.map(function (r) {
      return { date: fmt.date(r.ts), kind: r.kind, no: r.no, debit: r.debit ? fmt.money(r.debit) : '-', credit: r.credit ? fmt.money(r.credit) : '-', bal: fmt.money(r.balance), note: r.note || '' };
    });
    wrap.appendChild(UI.table([
      { k: 'date', label: 'تاريخ' }, { k: 'kind', label: 'الحركة' }, { k: 'no', label: 'رقم' },
      { k: 'debit', label: 'عليه', align: 'l' }, { k: 'credit', label: 'له', align: 'l' }, { k: 'bal', label: 'الرصيد', align: 'l' }
    ], rows, { empty: 'مفيش حركة على العميل' }));
    return wrap;
  }

  return { render: render, returnForm: returnForm, customers: customersScreen, customerPage: customerPage, customerSheet: customerSheet };
})();
UI.reg('invoices', Invoices.render);
UI.reg('returnForm', Invoices.returnForm);
UI.reg('customers', Invoices.customers);
UI.reg('customerPage', Invoices.customerPage);

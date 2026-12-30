/* ============ receipt view ============ */
var Receipt = (function () {
  var TYPES = { sale: 'فاتورة بيع', sale_return: 'مرتجع بيع', purchase: 'فاتورة شراء', purchase_return: 'مرتجع شراء' };

  function perOf(l) {
    if (l.qtyShown && l.qty) return l.qty / l.qtyShown;
    return 1;
  }
  function linesRows(inv) {
    return inv.lines.map(function (l) {
      var p = DB.product(l.pid);
      var unit = l.unitLabel || (p ? p.unitName : '');
      var per = perOf(l);
      return {
        name: l.name, qty: DB.round(l.qty / per, 3), unit: unit,
        price: DB.round(l.price * per, 3), total: l.net,
        disc: l.disc || 0
      };
    });
  }

  function html(inv) {
    var S = DB.get();
    var c = inv.customerId ? DB.customer(inv.customerId) : null;
    var sp = inv.supplierId ? DB.supplier(inv.supplierId) : null;
    var rows = linesRows(inv).map(function (r) {
      return '<tr><td>' + r.name + '</td><td>' + fmt.qty(r.qty) + ' ' + r.unit + '</td><td>' + fmt.money(r.price) + '</td><td>' + fmt.money(r.total) + '</td></tr>';
    }).join('');
    var disc = (inv.lineDisc || 0) + (inv.invDisc || 0);
    return '<!DOCTYPE html><html dir="rtl" lang="ar"><head><meta charset="utf-8"><style>' +
      'body{font-family:sans-serif;direction:rtl;padding:8px;font-size:12px;color:#000;width:72mm;margin:0 auto}' +
      'h2{text-align:center;margin:0 0 2px;font-size:15px}.c{text-align:center;font-size:10.5px;margin-bottom:6px}' +
      'table{width:100%;border-collapse:collapse;margin:6px 0}th,td{padding:3px 2px;border-bottom:1px dotted #999;text-align:right;font-size:11.5px}' +
      '.t{display:flex;justify-content:space-between;padding:2px 0}.b{font-weight:bold;border-top:1px solid #000;margin-top:4px;padding-top:4px;font-size:13px}' +
      '.f{text-align:center;margin-top:8px;font-size:10.5px}' +
      '</style></head><body>' +
      '<h2>' + (S.settings.shopName || '') + '</h2>' +
      '<div class="c">' + (S.settings.address || '') + (S.settings.phone ? ' · ' + S.settings.phone : '') + '</div>' +
      '<div class="c">' + TYPES[inv.type] + ' رقم ' + inv.no + ' · ' + fmt.dateTime(inv.ts) + '</div>' +
      (c ? '<div class="c">العميل: ' + c.name + '</div>' : '') +
      (sp ? '<div class="c">المورد: ' + sp.name + '</div>' : '') +
      '<table><thead><tr><th>الصنف</th><th>كمية</th><th>سعر</th><th>إجمالي</th></tr></thead><tbody>' + rows + '</tbody></table>' +
      '<div class="t"><span>الإجمالي</span><span>' + fmt.money(inv.sub) + '</span></div>' +
      (disc ? '<div class="t"><span>الخصم</span><span>-' + fmt.money(disc) + '</span></div>' : '') +
      '<div class="t b"><span>المطلوب</span><span>' + fmt.money(inv.total) + '</span></div>' +
      (inv.type === 'sale' ? '<div class="t"><span>المدفوع</span><span>' + fmt.money(inv.paid) + '</span></div>' : '') +
      (inv.type === 'sale' && DB.round(inv.total - inv.paid, 2) > 0.009 ? '<div class="t"><span>الباقي</span><span>' + fmt.money(inv.total - inv.paid) + '</span></div>' : '') +
      (inv.saved ? '<div class="t"><span>وفّرت</span><span>' + fmt.money(inv.saved) + '</span></div>' : '') +
      (inv.note ? '<div class="c" style="margin-top:6px">' + inv.note + '</div>' : '') +
      '<div class="f">' + (S.settings.footer || '') + '</div>' +
      '</body></html>';
  }

  function shareText(inv) {
    var c = inv.customerId ? DB.customer(inv.customerId) : null;
    var lines = linesRows(inv).map(function (r) {
      return '• ' + r.name + ' — ' + fmt.qty(r.qty) + ' ' + r.unit + ' × ' + fmt.money(r.price) + ' = ' + fmt.money(r.total);
    }).join('\n');
    return (DB.get().settings.shopName || '') + '\n' + TYPES[inv.type] + ' رقم ' + inv.no + '\n' + fmt.dateTime(inv.ts) + '\n' +
      (c ? 'العميل: ' + c.name + '\n' : '') + lines + '\n' +
      (inv.saved ? 'الخصم: ' + fmt.money(inv.saved) + '\n' : '') +
      'الإجمالي: ' + fmt.money(inv.total) + '\n' +
      (inv.type === 'sale' ? 'المدفوع: ' + fmt.money(inv.paid) + (DB.round(inv.total - inv.paid, 2) > 0.009 ? '\nالباقي: ' + fmt.money(inv.total - inv.paid) : '') + '\n' : '') +
      (DB.get().settings.footer || '');
  }

  function view(params) {
    var inv = DB.invoice(params.id);
    if (!inv) return UI.el('div', { class: 'emptyState', text: 'الفاتورة مش موجودة' });
    UI.setTitle(TYPES[inv.type] + ' ' + inv.no, fmt.dateTime(inv.ts));
    var wrap = UI.el('div');
    var c = inv.customerId ? DB.customer(inv.customerId) : null;
    var sp = inv.supplierId ? DB.supplier(inv.supplierId) : null;

    var head = UI.el('div', { class: 'card' });
    head.innerHTML = '<div class="row between"><div class="bold">' + TYPES[inv.type] + ' رقم ' + inv.no + '</div><div class="small muted">' + fmt.dateTime(inv.ts) + '</div></div>' +
      '<div class="small muted mt8">' + (c ? 'العميل: <b>' + c.name + '</b>' : sp ? 'المورد: <b>' + sp.name + '</b>' : 'عميل نقدي') +
      (inv.ofInvoiceNo ? ' · من فاتورة ' + inv.ofInvoiceNo : '') + '</div>' +
      (inv.note ? '<div class="small muted mt8">ملاحظة: ' + inv.note + '</div>' : '');
    wrap.appendChild(head);

    var rows = linesRows(inv).map(function (r) {
      return { name: r.name, qty: fmt.qty(r.qty) + ' ' + r.unit, price: fmt.money(r.price), disc: r.disc ? fmt.money(r.disc) : '-', total: fmt.money(r.total) };
    });
    var cols = [
      { k: 'name', label: 'الصنف' }, { k: 'qty', label: 'كمية' },
      { k: 'price', label: 'سعر' }, { k: 'disc', label: 'خصم' }, { k: 'total', label: 'إجمالي', align: 'l' }
    ];
    wrap.appendChild(UI.table(cols, rows));

    var t = UI.el('div', { class: 'card mt8' });
    var disc = (inv.lineDisc || 0) + (inv.invDisc || 0);
    var rest = DB.round(inv.total - (inv.paid || 0), 2);
    t.innerHTML = '<div class="totalLine"><span>الإجمالي قبل الخصم</span><span class="num">' + fmt.money(inv.sub) + '</span></div>' +
      (disc ? '<div class="totalLine"><span>الخصم</span><span class="num">-' + fmt.money(disc) + '</span></div>' : '') +
      '<div class="grand"><span>المطلوب</span><b class="num">' + fmt.money(inv.total) + '</b></div>' +
      (inv.type === 'sale' ? '<div class="totalLine"><span>المدفوع</span><span class="num">' + fmt.money(inv.paid) + '</span></div>' +
        (rest > 0.009 ? '<div class="totalLine"><span>الباقي على العميل</span><span class="num" style="color:#B57614">' + fmt.money(rest) + '</span></div>' : '') : '') +
      (inv.saved ? '<div class="totalLine"><span>وفّرت</span><span class="num">' + fmt.money(inv.saved) + '</span></div>' : '') +
      '<div class="hr"></div><div class="totalLine"><span>الربح</span><span class="num">' + fmt.money(inv.profit != null ? inv.profit : (inv.total - (inv.cost || 0))) + '</span></div>';
    wrap.appendChild(t);

    if (inv.returns && inv.returns.length) {
      var rr = UI.el('div', { class: 'card' });
      rr.innerHTML = '<h3>مرتجعات على الفاتورة</h3>' + inv.returns.map(function (r) {
        return '<div class="row between small" style="padding:4px 0"><span>مرتجع ' + r.no + '</span><span class="num">' + fmt.money(r.total) + '</span></div>';
      }).join('');
      wrap.appendChild(rr);
    }

    var btns = UI.el('div', { class: 'row', style: 'gap:8px;margin-top:10px' });
    var printBtn = UI.el('button', { class: 'btn soft', style: 'flex:1' }, 'طباعة');
    printBtn.addEventListener('click', function () {
      if (window.Native && Native.print) Native.print(html(inv), 'invoice-' + inv.no);
      else UI.toast('الطباعة من التطبيق');
    });
    var shareBtn = UI.el('button', { class: 'btn ghost', style: 'flex:1' }, 'مشاركة');
    shareBtn.addEventListener('click', function () {
      if (window.Native && Native.share) Native.share(shareText(inv));
      else UI.toast('المشاركة من التطبيق');
    });
    btns.appendChild(printBtn); btns.appendChild(shareBtn);
    wrap.appendChild(btns);

    if (inv.type === 'sale' || inv.type === 'purchase') {
      var retBtn = UI.el('button', { class: 'btn ghost wide', style: 'margin-top:8px' }, inv.type === 'sale' ? 'عمل مرتجع من الفاتورة' : 'مرتجع شراء');
      retBtn.addEventListener('click', function () { UI.go('returnForm', { id: inv.id }); });
      wrap.appendChild(retBtn);
    }
    return wrap;
  }

  return { view: view, html: html, shareText: shareText, types: TYPES, perOf: perOf };
})();
UI.reg('receipt', Receipt.view);

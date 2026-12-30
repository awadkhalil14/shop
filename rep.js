/* ============ reports ============ */
var Rep = (function () {
  function S() { return DB.get(); }
  function dayOf(ts) { return String(ts).slice(0, 10); }
  function inRange(ts, from, to) { var d = dayOf(ts); return d >= from && d <= to; }

  function invoices(from, to, types) {
    return S().invoices.filter(function (i) {
      if (types && types.indexOf(i.type) < 0) return false;
      return inRange(i.ts, from, to);
    }).sort(function (a, b) { return a.ts < b.ts ? 1 : -1; });
  }

  function stats(from, to) {
    var out = { sales: 0, salesCount: 0, returns: 0, returnsCount: 0, purchases: 0, purchaseReturns: 0, disc: 0, cost: 0, profit: 0, cashIn: 0, cashOut: 0 };
    invoices(from, to).forEach(function (i) {
      if (i.type === 'sale') { out.sales += i.total; out.salesCount++; out.disc += (i.saved || 0); out.cost += i.cost || 0; }
      else if (i.type === 'sale_return') { out.returns += i.total; out.returnsCount++; out.cost -= (i.cost || 0); }
      else if (i.type === 'purchase') out.purchases += i.total;
      else if (i.type === 'purchase_return') out.purchaseReturns += i.total;
    });
    S().cash.forEach(function (c) {
      if (!inRange(c.ts, from, to)) return;
      if (c.type === 'in') out.cashIn += c.amount; else out.cashOut += c.amount;
    });
    ['sales', 'returns', 'purchases', 'purchaseReturns', 'disc', 'cost', 'profit', 'cashIn', 'cashOut'].forEach(function (k) { out[k] = DB.round(out[k], 2); });
    out.profit = DB.round(out.sales - out.returns - out.cost, 2);
    out.netCash = DB.round(out.cashIn - out.cashOut, 2);
    return out;
  }

  function byDay(from, to) {
    var map = {};
    function row(d) { if (!map[d]) map[d] = { day: d, sales: 0, returns: 0, count: 0, profit: 0, purchases: 0 }; return map[d]; }
    invoices(from, to).forEach(function (i) {
      var r = row(dayOf(i.ts));
      if (i.type === 'sale') { r.sales += i.total; r.count++; r.profit += (i.total - (i.cost || 0)); }
      else if (i.type === 'sale_return') { r.returns += i.total; r.profit -= (i.total - (i.cost || 0)); }
      else if (i.type === 'purchase') r.purchases += i.total;
    });
    return Object.keys(map).sort().reverse().map(function (k) {
      var r = map[k];
      ['sales', 'returns', 'profit', 'purchases'].forEach(function (x) { r[x] = DB.round(r[x], 2); });
      return r;
    });
  }

  function topProducts(from, to, limit) {
    var map = {};
    invoices(from, to, ['sale', 'sale_return']).forEach(function (i) {
      var sign = i.type === 'sale' ? 1 : -1;
      i.lines.forEach(function (l) {
        var m = map[l.pid] || (map[l.pid] = { pid: l.pid, name: l.name, qty: 0, total: 0, profit: 0 });
        m.qty += sign * l.qty;
        m.total += sign * l.net;
        m.profit += sign * (l.net - (l.cost || 0));
      });
    });
    return Object.keys(map).map(function (k) { return map[k]; })
      .sort(function (a, b) { return b.total - a.total; }).slice(0, limit || 20)
      .map(function (m) { m.total = DB.round(m.total, 2); m.profit = DB.round(m.profit, 2); m.qty = DB.round(m.qty, 3); return m; });
  }

  function stockRows() {
    return S().products.filter(function (p) { return !p.archived; }).map(function (p) {
      var qty = DB.stockOf(p.id);
      var cost = DB.avgCost(p.id);
      return {
        pid: p.id, name: p.name, cat: p.cat, kind: p.kind, qty: qty, cost: DB.round(cost, 2),
        value: DB.round(qty * cost, 2), retail: DB.round(qty * (DB.priceLevels(p).retail || 0), 2),
        min: +p.minStock || 0, low: qty <= (+p.minStock || 0) + 0.0001
      };
    }).sort(function (a, b) { return a.name.localeCompare(b.name, 'ar'); });
  }

  function lowStockList() {
    return stockRows().filter(function (r) { return r.low; });
  }

  function movement(pid, from, to) {
    var rows = [];
    invoices(from, to).forEach(function (i) {
      i.lines.forEach(function (l) {
        if (l.pid !== pid) return;
        var dir = (i.type === 'sale' || i.type === 'purchase_return') ? -1 : 1;
        rows.push({ ts: i.ts, kind: i.type === 'sale' ? 'بيع' : i.type === 'sale_return' ? 'مرتجع بيع' : i.type === 'purchase' ? 'شراء' : 'مرتجع شراء', no: i.no, qty: dir * l.qty, price: l.price });
      });
    });
    S().productions.forEach(function (p) {
      if (!inRange(p.ts, from, to)) return;
      p.lines.forEach(function (l) { if (l.pid === pid) rows.push({ ts: p.ts, kind: 'استهلاك تصنيع', no: '-', qty: -l.qty, price: l.qty ? l.cost / l.qty : 0 }); });
      if (p.pid === pid) rows.push({ ts: p.ts, kind: 'إنتاج', no: '-', qty: p.qty, price: p.unitCost });
    });
    S().stocktakes.forEach(function (st) {
      if (!inRange(st.ts, from, to)) return;
      st.lines.forEach(function (l) { if (l.pid === pid && l.diff) rows.push({ ts: st.ts, kind: 'تسوية جرد', no: '-', qty: l.diff, price: 0 }); });
    });
    return rows.sort(function (a, b) { return a.ts < b.ts ? 1 : -1; });
  }

  function customerStatement(cid) {
    var c = DB.customer(cid);
    var rows = [];
    if (!c) return { customer: null, rows: [] };
    S().invoices.forEach(function (i) {
      if (i.customerId !== cid) return;
      if (i.type === 'sale') {
        rows.push({ ts: i.ts, kind: 'فاتورة بيع', no: i.no, debit: i.total, credit: 0, note: i.paid >= i.total ? 'مدفوعة' : (i.paid > 0 ? 'مدفوع ' + fmt.money(i.paid) : 'آجل') });
      } else if (i.type === 'sale_return') {
        rows.push({ ts: i.ts, kind: 'مرتجع', no: i.no, debit: 0, credit: i.total, note: 'من فاتورة ' + i.ofInvoiceNo });
      }
    });
    S().payments.forEach(function (p) {
      if (p.party === 'customer' && p.partyId === cid) rows.push({ ts: p.ts, kind: 'تحصيل', no: '-', debit: 0, credit: p.amount, note: p.note || '' });
    });
    rows.sort(function (a, b) { return a.ts < b.ts ? -1 : 1; });
    var bal = 0;
    rows.forEach(function (r) { bal = DB.round(bal + r.debit - r.credit, 2); r.balance = bal; });
    return { customer: c, rows: rows, balance: bal };
  }

  function supplierStatement(sid) {
    var s = DB.supplier(sid);
    var rows = [];
    if (!s) return { supplier: null, rows: [] };
    S().invoices.forEach(function (i) {
      if (i.supplierId !== sid) return;
      if (i.type === 'purchase') rows.push({ ts: i.ts, kind: 'فاتورة شراء', no: i.no, debit: 0, credit: i.total, note: i.paid >= i.total ? 'مدفوعة' : 'آجل' });
      else if (i.type === 'purchase_return') rows.push({ ts: i.ts, kind: 'مرتجع شراء', no: i.no, debit: i.total, credit: 0, note: 'من ' + i.ofInvoiceNo });
    });
    S().payments.forEach(function (p) {
      if (p.party === 'supplier' && p.partyId === sid) rows.push({ ts: p.ts, kind: 'سداد', no: '-', debit: p.amount, credit: 0, note: p.note || '' });
    });
    rows.sort(function (a, b) { return a.ts < b.ts ? -1 : 1; });
    var bal = 0;
    rows.forEach(function (r) { bal = DB.round(bal + r.credit - r.debit, 2); r.balance = bal; });
    return { supplier: s, rows: rows, balance: bal };
  }

  function expenses(from, to) {
    return S().expenses.filter(function (e) { return inRange(e.ts, from, to); })
      .sort(function (a, b) { return a.ts < b.ts ? 1 : -1; });
  }

  function daySummary(day) {
    var st = stats(day, day);
    var cashStart = 0;
    S().cash.forEach(function (c) { if (dayOf(c.ts) < day) cashStart += (c.type === 'in' ? 1 : -1) * c.amount; });
    st.openCash = DB.round(cashStart, 2);
    st.closeCash = DB.round(cashStart + st.netCash, 2);
    st.expenses = DB.round(expenses(day, day).reduce(function (a, e) { return a + e.amount; }, 0), 2);
    st.top = topProducts(day, day, 5);
    return st;
  }

  return {
    invoices: invoices, stats: stats, byDay: byDay, topProducts: topProducts, stockRows: stockRows,
    lowStockList: lowStockList, movement: movement, customerStatement: customerStatement,
    supplierStatement: supplierStatement, expenses: expenses, daySummary: daySummary, dayOf: dayOf
  };
})();

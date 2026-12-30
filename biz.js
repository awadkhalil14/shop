/* ============ business transactions ============ */
var Biz = (function () {
  function S() { return DB.get(); }
  function r2(n) { return DB.round(n, 2); }
  function r3(n) { return DB.round(n, 3); }

  function nextNo(type) {
    var c = S().settings.counters;
    if (type === 'sale') { c.sale = (c.sale || 1000) + 1; return c.sale; }
    if (type === 'sale_return') { c.sale_return = (c.sale_return || 0) + 1; return c.sale_return; }
    if (type === 'purchase') { c.purchase = (c.purchase || 0) + 1; return c.purchase; }
    c.purchase_return = (c.purchase_return || 0) + 1; return c.purchase_return;
  }

  function lineCalc(l, p) {
    var qty = r3(l.qtyStock);
    var gross = r2(qty * l.pricePerStock);
    var disc = 0;
    if (l.discType === 'pct') disc = r2(gross * (+l.discValue || 0) / 100);
    else if (l.discType === 'val') disc = Math.min(gross, r2(+l.discValue || 0));
    if (disc < 0) disc = 0;
    return { qty: qty, gross: gross, disc: disc, net: r2(gross - disc) };
  }

  function invoiceTotals(lines, invDisc) {
    var sub = 0, lineDisc = 0;
    lines.forEach(function (l) { sub += l.gross; lineDisc += l.disc; });
    sub = r2(sub); lineDisc = r2(lineDisc);
    var afterLines = r2(sub - lineDisc);
    var idisc = 0;
    if (invDisc && invDisc.type === 'pct') idisc = r2(afterLines * (+invDisc.value || 0) / 100);
    else if (invDisc && invDisc.type === 'val') idisc = Math.min(afterLines, r2(+invDisc.value || 0));
    if (idisc < 0) idisc = 0;
    return { sub: sub, lineDisc: lineDisc, invDisc: idisc, total: r2(afterLines - idisc), saved: r2(lineDisc + idisc) };
  }

  function cashAdd(type, amount, reason, ref) {
    if (!amount) return;
    S().cash.push({ id: DB.uid('c'), ts: DB.nowIso(), type: type, amount: r2(Math.abs(amount)), reason: reason || '', ref: ref || '' });
  }

  /* ---------- sale ---------- */
  function createSale(o) {
    var lines = [], costTotal = 0, error = null;
    o.lines.forEach(function (raw) {
      var p = DB.product(raw.pid);
      if (!p) return;
      var qty = r3(raw.qtyStock);
      if (qty <= 0) return;
      var floor = DB.floorPrice(p);
      if (raw.pricePerStock < floor - 0.0001) {
        error = 'سعر «' + p.name + '» أقل من سعر الجملة (' + fmt.money(floor) + ')';
        return;
      }
      if (!o.allowNegative && DB.stockOf(p.id) + 0.0001 < qty) {
        error = 'الكمية المطلوبة من «' + p.name + '» أكبر من المتاح';
        return;
      }
      var lc = lineCalc(raw, p);
      var out = DB.fifoOut(p.id, qty);
      costTotal += out.cost;
      lines.push({
        pid: p.id, name: p.name, unitLabel: raw.unitLabel, perBase: p.perBase || 1,
        qty: lc.qty, price: r3(raw.pricePerStock), qtyShown: r3(raw.qtyShown),
        priceShown: r3(raw.priceShown), gross: lc.gross, disc: lc.disc, discType: raw.discType || '',
        discValue: +raw.discValue || 0, cost: r2(out.cost), net: lc.net
      });
    });
    if (error) return { error: error };
    if (!lines.length) return { error: 'الفاتورة فاضية' };

    var t = invoiceTotals(lines, o.invoiceDisc);
    var paid = Math.min(r2(+o.paid || 0), t.total);
    var inv = {
      id: DB.uid('i'), type: 'sale', no: nextNo('sale'), ts: DB.nowIso(),
      customerId: o.customerId || null, lines: lines,
      sub: t.sub, lineDisc: t.lineDisc, invDisc: t.invDisc, invDiscType: (o.invoiceDisc || {}).type || '',
      invDiscValue: +(o.invoiceDisc || {}).value || 0,
      total: t.total, saved: t.saved, cost: r2(costTotal),
      paid: paid, method: o.method || 'cash', mode: o.mode || 'retail',
      note: o.note || '', returns: []
    };
    inv.profit = r2(inv.total - inv.cost);
    S().invoices.push(inv);

    if (paid > 0) cashAdd('in', paid, 'بيع فاتورة ' + inv.no, inv.id);
    var rest = r2(t.total - paid);
    if (rest > 0.009) {
      var c = DB.customer(o.customerId);
      if (c) { c.balance = r2(c.balance + rest); }
      else { inv.note = (inv.note ? inv.note + ' - ' : '') + 'آجل بدون عميل'; }
    }
    DB.save();
    return { invoice: inv };
  }

  /* ---------- sale return ---------- */
  function returnableQty(inv, pid) {
    var sold = 0, returned = 0;
    inv.lines.forEach(function (l) { if (l.pid === pid) sold += l.qty; });
    (inv.returns || []).forEach(function (rt) {
      rt.lines.forEach(function (l) { if (l.pid === pid) returned += l.qty; });
    });
    return r3(sold - returned);
  }

  function createSaleReturn(invId, picks, o) {
    var inv = DB.invoice(invId);
    if (!inv) return { error: 'الفاتورة مش موجودة' };
    o = o || {};
    var lines = [], total = 0, cost = 0;
    for (var i = 0; i < picks.length; i++) {
      var pk = picks[i];
      var max = returnableQty(inv, pk.pid);
      var qty = r3(Math.min(pk.qty, max));
      if (qty <= 0) continue;
      var src = inv.lines.filter(function (l) { return l.pid === pk.pid; })[0];
      var unitPrice = src && src.qty ? src.net / src.qty : 0;
      var unitCost = src && src.qty ? src.cost / src.qty : 0;
      var amount = r2(qty * unitPrice);
      total += amount; cost += qty * unitCost;
      DB.addBatch(pk.pid, qty, unitCost, 'return');
      lines.push({ pid: pk.pid, name: src ? src.name : '', qty: qty, price: r3(unitPrice), cost: r2(qty * unitCost), net: amount, unitLabel: src ? src.unitLabel : '', qtyShown: qty, priceShown: r3(unitPrice) });
    }
    if (!lines.length) return { error: 'مفيش كميات للارتجاع' };
    total = r2(total); cost = r2(cost);
    var ret = {
      id: DB.uid('r'), type: 'sale_return', no: nextNo('sale_return'), ts: DB.nowIso(),
      customerId: inv.customerId || null, lines: lines, sub: total, lineDisc: 0, invDisc: 0,
      total: total, saved: 0, cost: cost, paid: total, method: o.method || 'cash', mode: inv.mode,
      note: o.note || '', ofInvoice: inv.id, ofInvoiceNo: inv.no, returns: []
    };
    ret.profit = r2(-total + cost);
    S().invoices.push(ret);
    inv.returns = inv.returns || [];
    inv.returns.push({ id: ret.id, no: ret.no, ts: ret.ts, total: total, lines: lines.map(function (l) { return { pid: l.pid, qty: l.qty }; }) });

    var c = DB.customer(inv.customerId);
    if (c && c.balance > 0.009) {
      var apply = Math.min(c.balance, total);
      c.balance = r2(c.balance - apply);
      var back = r2(total - apply);
      if (back > 0.009) cashAdd('out', back, 'مرتجع فاتورة ' + inv.no, ret.id);
    } else {
      cashAdd('out', total, 'مرتجع فاتورة ' + inv.no, ret.id);
    }
    DB.save();
    return { invoice: ret };
  }

  /* ---------- purchase ---------- */
  function createPurchase(o) {
    var lines = [], total = 0;
    o.lines.forEach(function (raw) {
      var p = DB.product(raw.pid);
      if (!p || !(raw.qtyStock > 0)) return;
      var qty = r3(raw.qtyStock), cost = r3(raw.costPerStock);
      DB.addBatch(p.id, qty, cost, 'purchase');
      var amount = r2(qty * cost);
      total += amount;
      lines.push({ pid: p.id, name: p.name, qty: qty, price: cost, net: amount, unitLabel: raw.unitLabel, qtyShown: raw.qtyShown, priceShown: raw.priceShown, gross: amount, disc: 0, cost: amount });
    });
    if (!lines.length) return { error: 'الفاتورة فاضية' };
    total = r2(total);
    var paid = Math.min(r2(+o.paid || 0), total);
    var inv = {
      id: DB.uid('i'), type: 'purchase', no: nextNo('purchase'), ts: DB.nowIso(),
      supplierId: o.supplierId || null, lines: lines, sub: total, lineDisc: 0, invDisc: 0,
      total: total, saved: 0, cost: total, paid: paid, method: o.method || 'cash',
      note: o.note || '', returns: []
    };
    S().invoices.push(inv);
    if (paid > 0) cashAdd('out', paid, 'مشتريات فاتورة ' + inv.no, inv.id);
    var rest = r2(total - paid);
    if (rest > 0.009) {
      var s = DB.supplier(o.supplierId);
      if (s) s.balance = r2(s.balance + rest);
    }
    DB.save();
    return { invoice: inv };
  }

  function createPurchaseReturn(invId, picks, o) {
    var inv = DB.invoice(invId);
    if (!inv) return { error: 'الفاتورة مش موجودة' };
    o = o || {};
    var lines = [], total = 0;
    picks.forEach(function (pk) {
      var max = returnableQty(inv, pk.pid);
      var qty = r3(Math.min(pk.qty, max));
      if (qty <= 0) return;
      var src = inv.lines.filter(function (l) { return l.pid === pk.pid; })[0];
      var unitCost = src ? src.price : 0;
      var amount = r2(qty * unitCost);
      total += amount;
      DB.fifoOut(pk.pid, qty);
      lines.push({ pid: pk.pid, name: src.name, qty: qty, price: unitCost, cost: amount, net: amount, unitLabel: src.unitLabel, qtyShown: qty, priceShown: unitCost, gross: amount, disc: 0 });
    });
    if (!lines.length) return { error: 'مفيش كميات للارتجاع' };
    total = r2(total);
    var ret = {
      id: DB.uid('r'), type: 'purchase_return', no: nextNo('purchase_return'), ts: DB.nowIso(),
      supplierId: inv.supplierId || null, lines: lines, sub: total, lineDisc: 0, invDisc: 0,
      total: total, saved: 0, cost: total, paid: 0, method: o.method || 'credit',
      note: o.note || '', ofInvoice: inv.id, ofInvoiceNo: inv.no, returns: []
    };
    S().invoices.push(ret);
    inv.returns = inv.returns || [];
    inv.returns.push({ id: ret.id, no: ret.no, ts: ret.ts, total: total, lines: lines.map(function (l) { return { pid: l.pid, qty: l.qty }; }) });
    var s = DB.supplier(inv.supplierId);
    if (s && s.balance > 0.009) {
      var apply = Math.min(s.balance, total);
      s.balance = r2(s.balance - apply);
      var back = r2(total - apply);
      if (back > 0.009) cashAdd('in', back, 'مرتجع شراء ' + inv.no, ret.id);
    } else {
      cashAdd('in', total, 'مرتجع شراء ' + inv.no, ret.id);
    }
    DB.save();
    return { invoice: ret };
  }

  /* ---------- manufacturing ---------- */
  function produce(pid, batches) {
    var p = DB.product(pid);
    if (!p || !p.recipe || !p.recipe.length) return { error: 'مفيش وصفة للصنف ده' };
    var n = +batches || 1;
    if (n <= 0) return { error: 'عدد الدفعات غلط' };
    var need = p.recipe.map(function (r) {
      return { pid: r.pid, qty: r3(r.qty * n), name: (DB.product(r.pid) || {}).name || '' };
    });
    for (var i = 0; i < need.length; i++) {
      if (DB.stockOf(need[i].pid) + 0.0001 < need[i].qty) {
        return { error: 'الخامة «' + need[i].name + '» مش كافية (محتاج ' + fmt.qty(need[i].qty) + ')' };
      }
    }
    var matCost = 0, used = [];
    need.forEach(function (nd) {
      var out = DB.fifoOut(nd.pid, nd.qty);
      matCost += out.cost;
      used.push({ pid: nd.pid, name: nd.name, qty: nd.qty, cost: r2(out.cost) });
    });
    var labor = r2((+p.laborPerBatch || 0) * n);
    var produced = r3((p.batchSize || 1) * n);
    var unitCost = produced > 0 ? (matCost + labor) / produced : 0;
    DB.addBatch(p.id, produced, unitCost, 'production');
    var prod = { id: DB.uid('p'), ts: DB.nowIso(), pid: p.id, name: p.name, batches: n, qty: produced, unitCost: r3(unitCost), matCost: r2(matCost), labor: labor, lines: used };
    S().productions.push(prod);
    DB.save();
    return { production: prod };
  }

  /* ---------- stocktake ---------- */
  function saveStocktake(lines, note) {
    var rec = { id: DB.uid('s'), ts: DB.nowIso(), note: note || '', lines: [] };
    var totalDiffCost = 0;
    lines.forEach(function (l) {
      var p = DB.product(l.pid);
      if (!p) return;
      var system = DB.stockOf(l.pid);
      var counted = r3(l.counted);
      var diff = r3(counted - system);
      if (Math.abs(diff) < 0.0001) { rec.lines.push({ pid: p.id, name: p.name, system: system, counted: counted, diff: 0 }); return; }
      if (diff < 0) {
        var out = DB.fifoOut(p.id, -diff);
        totalDiffCost += -out.cost;
        rec.lines.push({ pid: p.id, name: p.name, system: system, counted: counted, diff: diff, cost: r2(-out.cost) });
      } else {
        var c = DB.avgCost(p.id);
        DB.addBatch(p.id, diff, c, 'stocktake');
        totalDiffCost -= diff * c;
        rec.lines.push({ pid: p.id, name: p.name, system: system, counted: counted, diff: diff, cost: r2(diff * c) });
      }
    });
    rec.diffCost = r2(totalDiffCost);
    S().stocktakes.push(rec);
    DB.save();
    return { stocktake: rec };
  }

  /* ---------- money ---------- */
  function payCustomer(cid, amount, note) {
    var c = DB.customer(cid);
    if (!c) return { error: 'العميل مش موجود' };
    amount = r2(+amount || 0);
    if (amount <= 0) return { error: 'المبلغ غلط' };
    c.balance = r2(c.balance - amount);
    S().payments.push({ id: DB.uid('p'), ts: DB.nowIso(), party: 'customer', partyId: cid, amount: amount, note: note || '' });
    cashAdd('in', amount, 'تحصيل من ' + c.name, cid);
    DB.save();
    return { ok: true };
  }
  function paySupplier(sid, amount, note) {
    var s = DB.supplier(sid);
    if (!s) return { error: 'المورد مش موجود' };
    amount = r2(+amount || 0);
    if (amount <= 0) return { error: 'المبلغ غلط' };
    s.balance = r2(s.balance - amount);
    S().payments.push({ id: DB.uid('p'), ts: DB.nowIso(), party: 'supplier', partyId: sid, amount: amount, note: note || '' });
    cashAdd('out', amount, 'سداد لـ ' + s.name, sid);
    DB.save();
    return { ok: true };
  }
  function addExpense(amount, cat, note) {
    amount = r2(+amount || 0);
    if (amount <= 0) return { error: 'المبلغ غلط' };
    S().expenses.push({ id: DB.uid('e'), ts: DB.nowIso(), amount: amount, cat: cat || 'مصروفات عامة', note: note || '' });
    cashAdd('out', amount, 'مصروف: ' + (cat || 'عام'), '');
    DB.save();
    return { ok: true };
  }
  function cashMove(type, amount, reason) {
    amount = r2(+amount || 0);
    if (amount <= 0) return { error: 'المبلغ غلط' };
    cashAdd(type, amount, reason || (type === 'in' ? 'إيداع' : 'سحب'), '');
    DB.save();
    return { ok: true };
  }
  function cashBalance() {
    var t = 0;
    S().cash.forEach(function (c) { t += (c.type === 'in' ? 1 : -1) * c.amount; });
    return r2(t);
  }

  return {
    createSale: createSale, createSaleReturn: createSaleReturn, returnableQty: returnableQty,
    createPurchase: createPurchase, createPurchaseReturn: createPurchaseReturn,
    produce: produce, saveStocktake: saveStocktake,
    payCustomer: payCustomer, paySupplier: paySupplier, addExpense: addExpense, cashMove: cashMove,
    cashBalance: cashBalance, invoiceTotals: invoiceTotals, lineCalc: lineCalc, r2: r2, r3: r3
  };
})();

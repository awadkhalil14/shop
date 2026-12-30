/* ============ core storage + helpers ============ */
var DB = (function () {
  var KEY = 'shop_db_v1';
  var state = null;
  var saveTimer = null;
  var readyResolve;
  var ready = new Promise(function (r) { readyResolve = r; });

  function uid(p) { return (p || 'x') + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function today() { var d = new Date(); return ymd(d); }
  function ymd(d) {
    var m = d.getMonth() + 1, day = d.getDate();
    return d.getFullYear() + '-' + (m < 10 ? '0' + m : m) + '-' + (day < 10 ? '0' + day : day);
  }
  function nowIso() { return new Date().toISOString(); }
  function round(n, p) { var f = Math.pow(10, p == null ? 2 : p); return Math.round((+n + Number.EPSILON) * f) / f; }

  /* --- persistence: IndexedDB with localStorage fallback --- */
  var idb = null;
  function openIdb() {
    return new Promise(function (res, rej) {
      try {
        var r = indexedDB.open('shopapp', 1);
        r.onupgradeneeded = function () { r.result.createObjectStore('kv'); };
        r.onsuccess = function () { idb = r.result; res(idb); };
        r.onerror = function () { rej(r.error); };
      } catch (e) { rej(e); }
    });
  }
  function idbGet(k) {
    return new Promise(function (res) {
      if (!idb) return res(null);
      try {
        var t = idb.transaction('kv', 'readonly').objectStore('kv').get(k);
        t.onsuccess = function () { res(t.result || null); };
        t.onerror = function () { res(null); };
      } catch (e) { res(null); }
    });
  }
  function idbSet(k, v) {
    return new Promise(function (res) {
      if (!idb) return res(false);
      try {
        var t = idb.transaction('kv', 'readwrite');
        t.objectStore('kv').put(v, k);
        t.oncomplete = function () { res(true); };
        t.onerror = function () { res(false); };
      } catch (e) { res(false); }
    });
  }

  function save() {
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(flush, 200);
  }
  function flush() {
    saveTimer = null;
    if (!state) return Promise.resolve();
    var json = JSON.stringify(state);
    return idbSet('state', json).then(function (ok) {
      if (!ok) { try { localStorage.setItem(KEY, json); } catch (e) {} }
      return ok;
    });
  }

  function load() {
    return openIdb().catch(function () { idb = null; }).then(function () {
      return idbGet('state');
    }).then(function (json) {
      if (!json) { try { json = localStorage.getItem(KEY); } catch (e) { json = null; } }
      if (json) {
        try { state = JSON.parse(json); } catch (e) { state = null; }
      }
      if (!state) { state = Seed.build(); }
      migrate(state);
      readyResolve(state);
      return state;
    });
  }

  function migrate(s) {
    s.settings = s.settings || {};
    ['products', 'batches', 'invoices', 'customers', 'suppliers', 'cash', 'expenses', 'stocktakes', 'productions', 'daycloses', 'payments'].forEach(function (k) {
      if (!s[k]) s[k] = [];
    });
    if (!s.settings.counters) s.settings.counters = { sale: 1000, sale_return: 0, purchase: 0, purchase_return: 0 };
    if (s.settings.lowStockDays == null) s.settings.lowStockDays = 3;
  }

  /* --- lookups --- */
  function S() { return state; }
  function product(id) { return state.products.filter(function (p) { return p.id === id; })[0]; }
  function customer(id) { return state.customers.filter(function (c) { return c.id === id; })[0]; }
  function supplier(id) { return state.suppliers.filter(function (s) { return s.id === id; })[0]; }
  function invoice(id) { return state.invoices.filter(function (i) { return i.id === id; })[0]; }

  function norm(s) {
    return String(s == null ? '' : s)
      .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
      .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
      .replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
      .replace(/\s+/g, ' ')
      .trim().toLowerCase();
  }

  function searchProducts(q, limit) {
    q = norm(q);
    var out = state.products.filter(function (p) { return !p.archived && p.forSale !== false; });
    if (q) {
      out = out.filter(function (p) {
        return norm(p.name).indexOf(q) >= 0 || norm(p.cat).indexOf(q) >= 0 ||
          (p.barcode && p.barcode.indexOf(q) >= 0);
      }).sort(function (a, b) {
        var ia = norm(a.name).indexOf(q), ib = norm(b.name).indexOf(q);
        return ia - ib || a.name.localeCompare(b.name, 'ar');
      });
    }
    return out.slice(0, limit || 20);
  }

  function byBarcode(code) {
    code = String(code || '').trim();
    if (!code) return null;
    return state.products.filter(function (p) { return p.barcode === code && !p.archived; })[0] || null;
  }

  /* --- stock (always in stock units: piece for count, kg for weight) --- */
  function stockOf(pid) {
    var t = 0;
    state.batches.forEach(function (b) { if (b.pid === pid) t += b.qty; });
    return round(t, 3);
  }
  function batchesOf(pid) {
    return state.batches.filter(function (b) { return b.pid === pid && b.qty > 0.0001; })
      .sort(function (a, b) { return a.ts < b.ts ? -1 : a.ts > b.ts ? 1 : 0; });
  }
  function avgCost(pid) {
    var q = 0, v = 0;
    batchesOf(pid).forEach(function (b) { q += b.qty; v += b.qty * b.cost; });
    return q > 0 ? round(v / q, 4) : (product(pid) ? product(pid).cost || 0 : 0);
  }
  /* FIFO out: returns {qty, cost} actually consumed */
  function fifoOut(pid, qty) {
    var need = round(qty, 3), cost = 0, taken = 0;
    var list = batchesOf(pid);
    for (var i = 0; i < list.length && need > 0.0001; i++) {
      var b = list[i];
      var take = Math.min(b.qty, need);
      b.qty = round(b.qty - take, 3);
      need = round(need - take, 3);
      cost += take * b.cost;
      taken += take;
    }
    if (need > 0.0001) { // allow negative stock only when explicitly permitted
      cost += need * (product(pid) ? (product(pid).cost || 0) : 0);
      taken += need;
      addBatch(pid, -need, product(pid) ? (product(pid).cost || 0) : 0, 'neg');
    }
    return { qty: round(taken, 3), cost: round(cost, 4) };
  }
  function addBatch(pid, qty, cost, source, ts) {
    if (Math.abs(qty) < 0.0001) return null;
    var b = { id: uid('b'), pid: pid, qty: round(qty, 3), cost: round(cost, 4), ts: ts || nowIso(), source: source || '' };
    state.batches.push(b);
    var p = product(pid);
    if (p && qty > 0 && cost > 0 && source !== 'return') p.cost = round(cost, 3);
    return b;
  }

  /* --- pricing --- */
  /* price is stored per stock unit (piece or kg) */
  function isBig(p) { return p && p.kind === 'count' && (+p.perBase || 1) > 1; }

  /* سعر الوحدة الصغيرة (قطعة/كيس): سعر القطعة لو مكتوب، وإلا سعر الكرتونة ÷ عدد القطع */
  function priceLevels(p) {
    var pr = p.prices || {};
    var out = { retail: +pr.retail || 0, semi: +pr.semi || 0, wholesale: +pr.wholesale || 0 };
    if (p.carton && isBig(p)) {
      var per = +p.perBase || 1;
      ['retail', 'semi', 'wholesale'].forEach(function (k) {
        var ex = +((p.piece || {})[k]) || 0;
        var c = +((p.carton || {})[k]) || 0;
        if (ex > 0) out[k] = ex;
        else if (c > 0) out[k] = round(c / per, 3);
      });
    }
    return out;
  }

  /* سعر الوحدة الكبيرة (الكرتونة) لكل مستوى */
  function cartonPrices(p) {
    var per = +p.perBase || 1;
    if (p.carton && isBig(p)) {
      var cp = p.carton, pc = p.piece || {};
      var out = { retail: 0, semi: 0, wholesale: 0 };
      ['retail', 'semi', 'wholesale'].forEach(function (k) {
        var c = +cp[k] || 0, ex = +pc[k] || 0;
        if (c > 0) out[k] = c;
        else if (ex > 0) out[k] = round(ex * per, 3);
      });
      if (!out.semi) out.semi = out.retail;
      if (!out.wholesale) out.wholesale = out.semi || out.retail;
      return out;
    }
    var l = priceLevels(p);
    return { retail: round(l.retail * per, 3), semi: round(l.semi * per, 3), wholesale: round(l.wholesale * per, 3) };
  }

  /* السعر الفعلي للوحدة اللي بتتباع (قطعة أو كرتونة) */
  function priceForUnit(p, mode, qtyStock, unit) {
    var per = (p && p.kind === 'count' && unit === 'base') ? (+p.perBase || 1) : 1;
    if (per > 1) {
      var cp = cartonPrices(p);
      if (mode === 'auto') {
        var hasTier = (p.tiers || []).some(function (t) {
          return qtyStock >= (t.from != null ? t.from : (t.qty || 0)) && (!t.to || qtyStock <= t.to);
        });
        if (!hasTier) {
          if (qtyStock >= per && cp.wholesale) return round(cp.wholesale / per, 3);
          if (qtyStock >= per / 2 && cp.semi) return round(cp.semi / per, 3);
        }
        return priceFor(p, mode, qtyStock);
      }
      var lvl = mode === 'wholesale' ? cp.wholesale : mode === 'semi' ? cp.semi : cp.retail;
      if (!lvl) lvl = cp.retail;
      if (lvl > 0) return round(lvl / per, 3);
    }
    return priceFor(p, mode, qtyStock);
  }

  /* أقل سعر مسموح للوحدة دي (الجملة) */
  function floorPriceUnit(p, unit) {
    var per = (p && p.kind === 'count' && unit === 'base') ? (+p.perBase || 1) : 1;
    if (per > 1) {
      var cp = cartonPrices(p);
      var w = cp.wholesale || cp.retail;
      if (w > 0) return round(w / per, 3);
    }
    return floorPrice(p);
  }
  function floorPrice(p) {
    var l = priceLevels(p);
    return l.wholesale > 0 ? l.wholesale : (+p.cost || 0);
  }
  function priceFor(p, mode, qtyStock) {
    var l = priceLevels(p);
    var base = l.retail;
    if (mode === 'wholesale') base = l.wholesale || l.semi || l.retail;
    else if (mode === 'semi') base = l.semi || l.retail;
    else if (mode === 'auto') {
      var tiers = (p.tiers || []).map(function (t) {
        return { from: (t.from != null ? t.from : (t.qty || 0)), to: (t.to || 0), price: t.price };
      }).filter(function (t) { return qtyStock >= t.from && (!t.to || qtyStock <= t.to); })
        .sort(function (a, b) { return b.from - a.from; });
      var picked = tiers.length ? tiers[0].price : null;
      if (picked) base = picked;
      else if (p.kind === 'count' && p.perBase > 1 && qtyStock >= p.perBase && l.wholesale) base = l.wholesale;
      else if (p.kind === 'count' && p.perBase > 1 && qtyStock >= p.perBase / 2 && l.semi) base = l.semi;
    }
    return round(base || 0, 3);
  }
  function stockLabel(p, qty) {
    if (p.kind === 'weight') return fmt.qty(qty) + ' ' + (p.unitName || 'كجم');
    var per = p.perBase || 1;
    var boxes = Math.floor(Math.abs(qty) / per + 1e-9);
    var pieces = round(Math.abs(qty) - boxes * per, 3);
    var sign = qty < 0 ? '-' : '';
    var parts = [];
    if (boxes) parts.push(fmt.num(boxes) + ' ' + (p.baseName || 'كرتونة'));
    if (pieces > 0.0001 || !boxes) parts.push(fmt.num(pieces) + ' ' + (p.unitName || 'قطعة'));
    return sign + parts.join(' + ');
  }

  return {
    ready: function () { return ready; },
    load: load, save: save, flush: flush,
    get: S, uid: uid, today: today, ymd: ymd, nowIso: nowIso, round: round, norm: norm,
    product: product, customer: customer, supplier: supplier, invoice: invoice,
    searchProducts: searchProducts, byBarcode: byBarcode,
    stockOf: stockOf, batchesOf: batchesOf, avgCost: avgCost, fifoOut: fifoOut, addBatch: addBatch,
    priceLevels: priceLevels, floorPrice: floorPrice, priceFor: priceFor, stockLabel: stockLabel,
    cartonPrices: cartonPrices, priceForUnit: priceForUnit, floorPriceUnit: floorPriceUnit, isBig: isBig,
    reset: function () { state = Seed.build(); save(); },
    resetInvoices: function () {
      state.invoices = []; state.payments = [];
      state.customers.forEach(function (c) { c.balance = 0; });
      state.suppliers.forEach(function (s) { s.balance = 0; });
      save();
    },
    resetStock: function () {
      state.batches = []; state.productions = []; state.stocktakes = [];
      save();
    },
    resetProducts: function () {
      state.products = []; state.batches = []; state.productions = [];
      save();
    },
    resetCustomers: function () {
      state.customers = [];
      state.payments = state.payments.filter(function (p) { return p.party !== 'customer'; });
      state.invoices.forEach(function (i) { if (i.customerId) i.customerId = null; });
      save();
    },
    resetSuppliers: function () {
      state.suppliers = [];
      state.payments = state.payments.filter(function (p) { return p.party !== 'supplier'; });
      state.invoices.forEach(function (i) { if (i.supplierId) i.supplierId = null; });
      save();
    },
    resetTreasury: function () { state.cash = []; state.expenses = []; save(); },
    empty: function () {
      var keep = (state && state.settings) || {};
      keep.counters = { sale: 1000, sale_return: 0, purchase: 0, purchase_return: 0 };
      keep.demoDone = true;
      state = {
        v: 1, settings: keep,
        products: [], batches: [], invoices: [], customers: [], suppliers: [], cash: [],
        expenses: [], stocktakes: [], productions: [], daycloses: [], payments: []
      };
      save();
      return state;
    }
  };
})();

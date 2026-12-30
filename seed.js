/* ============ demo data ============ */
var Seed = (function () {
  function P(id, name, cat, kind, baseName, unitName, perBase, retail, semi, whole, cost, min, barcode, extra) {
    var p = {
      id: id, name: name, cat: cat, kind: kind, baseName: baseName, unitName: unitName, perBase: perBase,
      prices: { retail: retail, semi: semi, wholesale: whole }, cost: cost, minStock: min,
      barcode: barcode || '', forSale: true, archived: false, tiers: []
    };
    if (extra) Object.keys(extra).forEach(function (k) { p[k] = extra[k]; });
    return p;
  }

  function build() {
    var s = {
      v: 1,
      settings: {
        shopName: 'عوض خليل للمنظفات',
        phone: '01018380154',
        address: 'كفر سعد البلد - دمياط',
        footer: 'شكراً لتعاملكم معنا',
        counters: { sale: 1000, sale_return: 0, purchase: 0, purchase_return: 0 },
        allowNegative: false, lowStockDays: 3, demoDone: false
      },
      products: [
        P('p_oxi2', 'أوكسى 2 كجم', 'مساحيق', 'count', 'كرتونة', 'كيس', 6, 135, 131, 128, 118, 6, '6221001000011'),
        P('p_oxi1', 'أوكسى 1 كجم', 'مساحيق', 'count', 'كرتونة', 'كيس', 12, 70, 68, 66, 61, 12, '6221001000028'),
        P('p_bahi2', 'باهي 2 كجم', 'مساحيق', 'count', 'كرتونة', 'كيس', 6, 120, 116, 113, 104, 6, '6221001000035'),
        P('p_pearl', 'بيرل 1.5 كجم', 'مساحيق', 'count', 'كرتونة', 'كيس', 6, 100, 97, 94, 86, 6, '6221001000042'),
        P('p_brexw', 'بريكس أبيض 1 لتر', 'منظفات سائلة', 'count', 'كرتونة', 'زجاجة', 12, 22, 21.5, 21, 18, 12, '6221001000059'),
        P('p_brexc', 'بريكس ألوان 1 لتر', 'منظفات سائلة', 'count', 'كرتونة', 'زجاجة', 12, 50, 48.5, 47, 43, 12, '6221001000066'),
        P('p_brexf', 'بريكس أرضيات 1 لتر', 'منظفات سائلة', 'count', 'كرتونة', 'زجاجة', 12, 17.5, 17, 16.5, 14.5, 24, '6221001000073'),
        P('p_persol', 'بيرسول 500 مل', 'معطرات وحشرية', 'count', 'كرتونة', 'زجاجة', 12, 50, 48, 46, 43, 12, '6221001000080'),
        P('p_ragon', 'راجون 300 مل', 'معطرات وحشرية', 'count', 'كرتونة', 'زجاجة', 12, 30, 29, 28, 25.5, 12, '6221001000097'),
        P('p_pure', 'بيور سائل أطباق (كيلو)', 'منظفات سائلة', 'weight', '', 'كجم', 1, 15, 14.5, 14, 10.5, 20, ''),
        P('p_citrus', 'سوبر سيتريس (كيلو)', 'منظفات سائلة', 'weight', '', 'كجم', 1, 40, 38, 36, 27, 10, '', { own: true }),
        P('p_napkin', 'مناديل مبللة', 'معطرات وحشرية', 'count', 'كرتونة', 'باكو', 24, 25, 24, 23, 20, 24, '6221001000103'),
        P('m_chlor', 'كلور خام (كيلو)', 'مواد خام', 'weight', '', 'كجم', 1, 0, 0, 0, 9, 0, '', { forSale: false }),
        P('m_citrus', 'مادة سيتريس مركزة (كيلو)', 'مواد خام', 'weight', '', 'كجم', 1, 0, 0, 0, 22, 0, '', { forSale: false })
      ],
      batches: [], invoices: [], customers: [], suppliers: [], cash: [], expenses: [],
      stocktakes: [], productions: [], daycloses: [], payments: []
    };
    // recipe for own product
    var citrus = s.products.filter(function (p) { return p.id === 'p_citrus'; })[0];
    citrus.recipe = [{ pid: 'm_citrus', qty: 7 }, { pid: 'm_chlor', qty: 2 }];
    citrus.batchSize = 10; citrus.laborPerBatch = 15;

    var opening = {
      p_oxi2: 48, p_oxi1: 60, p_bahi2: 30, p_pearl: 24, p_brexw: 60, p_brexc: 24,
      p_brexf: 36, p_persol: 24, p_ragon: 36, p_pure: 180, p_citrus: 40, p_napkin: 48,
      m_chlor: 60, m_citrus: 80
    };
    var now = new Date(Date.now() - 9 * 864e5).toISOString();
    Object.keys(opening).forEach(function (pid, idx) {
      var p = s.products.filter(function (x) { return x.id === pid; })[0];
      s.batches.push({ id: 'b_open_' + idx, pid: pid, qty: opening[pid], cost: p.cost, ts: now, source: 'opening' });
    });

    s.customers = [
      { id: 'c_ragab', name: 'عم رجب - بقالة', phone: '01123456789', balance: 0, archived: false },
      { id: 'c_nour', name: 'كافيه النور', phone: '01234567890', balance: 0, archived: false },
      { id: 'c_gazzar', name: 'محمد الجزار', phone: '01098765432', balance: 0, archived: false }
    ];
    s.suppliers = [
      { id: 's_nile', name: 'شركة النيل للمنظفات', phone: '0403334455', balance: 0 },
      { id: 's_delta', name: 'مصنع الدلتا للكيماويات', phone: '0402223344', balance: 0 }
    ];
    return s;
  }

  /* a few demo invoices so reports aren't empty on first open */
  function demoTransactions() {
    var S = DB.get();
    if (S.settings.demoDone) return;
    function dayAgo(n) { var d = new Date(Date.now() - n * 864e5); return d.toISOString(); }
    function mk(pid, qty, unit, mode) {
      var p = DB.product(pid);
      var per = p.kind === 'count' ? (unit === 'base' ? p.perBase : 1) : 1;
      var qtyStock = qty * per;
      var price = DB.priceFor(p, mode || 'retail', qtyStock);
      return { pid: pid, qtyStock: qtyStock, unitLabel: unit === 'base' ? p.baseName : p.unitName, qtyShown: qty, priceShown: DB.round(price * per, 3), pricePerStock: price, discType: '', discValue: 0 };
    }
    function run(daysAgo, mode, items, opts) {
      opts = opts || {};
      if (opts.paid == null) opts.paid = opts.customerId ? 0 : 1e9;
      var before = S.cash.length;
      var res = Biz.createSale(Object.assign({ mode: mode, lines: items, paid: opts.paid, customerId: opts.customerId || null }, {}));
      if (res.error) { console.warn('seed', res.error); return; }
      var inv = res.invoice;
      inv.ts = dayAgo(daysAgo);
      for (var i = before; i < S.cash.length; i++) S.cash[i].ts = inv.ts;
    }
    run(4, 'retail', [mk('p_oxi2', 2, 'sub', 'retail'), mk('p_brexw', 4, 'sub', 'retail')], {});
    run(3, 'wholesale', [mk('p_oxi1', 1, 'base', 'wholesale')], { customerId: 'c_ragab' });
    run(2, 'retail', [mk('p_pure', 5, 'sub', 'retail'), mk('p_napkin', 2, 'sub', 'retail')], {});
    run(1, 'semi', [mk('p_citrus', 6, 'sub', 'semi'), mk('p_brexc', 1, 'base', 'semi')], { customerId: 'c_nour' });
    run(0, 'retail', [mk('p_persol', 2, 'sub', 'retail'), mk('p_brexf', 6, 'sub', 'retail')], {});
    var before2 = S.cash.length;
    var pr = Biz.createPurchase({ supplierId: 's_nile', lines: [{ pid: 'p_oxi2', qtyStock: 24, unitLabel: 'كرتونة', qtyShown: 4, priceShown: 700, costPerStock: 117 }], paid: 0 });
    if (pr && pr.invoice) {
      pr.invoice.ts = dayAgo(2);
      for (var j = before2; j < S.cash.length; j++) S.cash[j].ts = pr.invoice.ts;
    }
    S.settings.demoDone = true;
    DB.save();
  }

  return { build: build, demoTransactions: demoTransactions };
})();

/* ============ stock: products, product page, stocktake ============ */
var Stock = (function () {
  var q = '', filter = 'all';

  function render() {
    var wrap = UI.el('div');
    UI.setTitle('المخزون', DB.get().products.length + ' صنف · قيمة المخزون ' + fmt.money(Rep.stockRows().reduce(function (a, r) { return a + r.value; }, 0)) + ' ج');

    var srchRow = UI.el('div', { class: 'row', style: 'gap:8px;align-items:flex-start;margin-bottom:8px' });
    var sb = UI.el('div', { class: 'searchBox' });
    sb.style.flex = '1';
    var inp = UI.el('input', { class: 'inp', placeholder: 'بحث بالاسم أو الباركود', value: q });
    inp.addEventListener('input', function () { q = inp.value; redraw(); });
    inp.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter') return;
      var p = DB.byBarcode(inp.value.trim());
      if (p) { UI.go('product', { id: p.id }); }
    });
    sb.appendChild(UI.el('span', { class: 'si' }, UI.icons.search));
    sb.appendChild(inp);
    var scanBtn = UI.el('button', { class: 'btn soft', style: 'flex:0 0 auto;width:52px;height:44px;padding:0', title: 'مسح باركود' });
    scanBtn.innerHTML = UI.icons.scan;
    scanBtn.addEventListener('click', function () { UI.scan(scanToProduct); });
    srchRow.appendChild(sb);
    srchRow.appendChild(scanBtn);
    wrap.appendChild(srchRow);

    var pills = UI.el('div', { class: 'pillRow' });
    [['all', 'الكل'], ['low', 'قرب يخلص'], ['raw', 'مواد خام'], ['sell', 'أصناف البيع']].forEach(function (f) {
      var b = UI.el('button', { class: 'pill' + (filter === f[0] ? ' on' : ''), text: f[1] });
      b.addEventListener('click', function () { filter = f[0]; UI.paint(); });
      pills.appendChild(b);
    });
    wrap.appendChild(pills);

    var listWrap = UI.el('div', { class: 'card tight' });
    wrap.appendChild(listWrap);

    function redraw() {
      listWrap.innerHTML = '';
      var rows = Rep.stockRows();
      if (q) {
        var nq = DB.norm(q), rq = q.trim();
        rows = rows.filter(function (r) {
          if (DB.norm(r.name).indexOf(nq) >= 0) return true;
          var p = DB.product(r.pid);
          return !!(p && p.barcode && String(p.barcode).indexOf(rq) >= 0);
        });
      }
      if (filter === 'low') rows = rows.filter(function (r) { return r.low; });
      if (filter === 'raw') rows = rows.filter(function (r) { var p = DB.product(r.pid); return p.forSale === false; });
      if (filter === 'sell') rows = rows.filter(function (r) { var p = DB.product(r.pid); return p.forSale !== false; });
      if (!rows.length) { listWrap.innerHTML = '<div class="emptyState">مفيش أصناف مطابقة</div>'; return; }
      rows.forEach(function (r) {
        var p = DB.product(r.pid);
        var row = UI.el('div', { class: 'lrow' });
        row.innerHTML = '<div class="tx"><b>' + r.name + '</b><span>' + r.cat + ' · ' + DB.stockLabel(p, r.qty) + '</span>' +
          (p.barcode ? '<span class="bc">باركود ' + p.barcode + '</span>' : '') + '</div>' +
          '<div class="rv num">' + (p.forSale === false ? '<span class="badge gray">خامة</span>' : fmt.money(DB.priceLevels(p).retail)) +
          (r.low ? '<div class="badge red">خلص</div>' : '') + '</div>';
        row.addEventListener('click', function () { UI.go('product', { id: r.pid }); });
        listWrap.appendChild(row);
      });
    }
    redraw();
    UI.setActions([
      { label: '＋ صنف', onclick: function () { productSheet(null); } }
    ]);
    return wrap;
  }

  /* ---------- barcode helpers ---------- */
  function askNewProduct(code) {
    UI.confirm('الباركود ' + code + ' مش مسجل على أي صنف.\nتحب تضيف صنف جديد بالباركود ده؟', 'أضيف صنف جديد').then(function (ok) {
      if (ok) productSheet(null, code);
    });
  }

  function scanToProduct(code) {
    code = String(code || '').trim();
    if (!code) return;
    var p = DB.byBarcode(code);
    if (p) { UI.go('product', { id: p.id }); UI.toast('الصنف: ' + p.name); return; }
    askNewProduct(code);
  }

  /* ---------- add / edit product ---------- */
  function productSheet(pid, presetBarcode) {
    var p = pid ? DB.product(pid) : null;
    var body = UI.el('div');
    var name = UI.input({ value: p ? p.name : '', placeholder: 'مثال: أوكسى 2 كجم' });
    var barcode = UI.input({ value: p ? (p.barcode || '') : (presetBarcode || ''), placeholder: 'باركود (اختياري)', inputmode: 'numeric' });
    var cat = UI.input({ value: p ? p.cat : '', placeholder: 'التصنيف', list: 'cats' });
    var kind = UI.select([{ v: 'count', t: 'بالقطعة (كرتونة ← قطعة)' }, { v: 'weight', t: 'بالكيلو / اللتر' }], p ? p.kind : 'count');
    var baseName = UI.input({ value: p ? p.baseName : 'كرتونة', placeholder: 'اسم الوحدة الكبيرة' });
    var unitName = UI.input({ value: p ? p.unitName : 'قطعة', placeholder: 'اسم الوحدة الصغيرة' });
    var perBase = UI.input({ value: p ? p.perBase : 12, inputmode: 'numeric' });
    function prePiece(k) {
      if (!p) return '';
      if (!p.carton || !DB.isBig(p)) return p.prices[k] || '';
      return (p.piece && p.piece[k]) ? p.piece[k] : '';
    }
    function preCarton(k) { return p ? (DB.cartonPrices(p)[k] || '') : ''; }
    var retail = UI.input({ value: prePiece('retail'), inputmode: 'decimal', placeholder: 'سعر القطعة (تلقائي)' });
    var semi = UI.input({ value: prePiece('semi'), inputmode: 'decimal', placeholder: 'سعر القطعة (تلقائي)' });
    var whole = UI.input({ value: prePiece('wholesale'), inputmode: 'decimal', placeholder: 'سعر القطعة (تلقائي)' });
    var cRetail = UI.input({ value: preCarton('retail'), inputmode: 'decimal', placeholder: 'سعر الكرتونة' });
    var cSemi = UI.input({ value: preCarton('semi'), inputmode: 'decimal', placeholder: 'سعر الكرتونة' });
    var cWhole = UI.input({ value: preCarton('wholesale'), inputmode: 'decimal', placeholder: 'سعر الكرتونة' });
    var cost = UI.input({ value: p ? p.cost : '', inputmode: 'decimal', placeholder: 'سعر التكلفة' });
    var minStock = UI.input({ value: p ? p.minStock : 0, inputmode: 'decimal', placeholder: 'حد التنبيه' });
    var forSale = UI.select([{ v: '1', t: 'صنف للبيع' }, { v: '0', t: 'مادة خام (مش للبيع)' }], p && p.forSale === false ? '0' : '1');

    var unitBox = UI.el('div');
    function drawUnits() {
      unitBox.innerHTML = '';
      if (kind.value === 'count') {
        unitBox.appendChild(UI.field('الوحدة الكبيرة', baseName, 'مثال: كرتونة'));
        unitBox.appendChild(UI.field('الوحدة الصغيرة', unitName, 'مثال: كيس / زجاجة'));
        unitBox.appendChild(UI.field('الوحدة الكبيرة = كام ' + (unitName.value || 'قطعة'), perBase, 'عدد القطع في الكرتونة — منه بيتحسب سعر القطعة التلقائي'));
      } else {
        unitBox.appendChild(UI.field('وحدة الوزن', unitName, 'مثال: كجم / لتر'));
      }
    }
    kind.addEventListener('change', drawUnits);
    unitName.addEventListener('input', function () { if (kind.value === 'count') drawUnits(); });

    body.appendChild(UI.field('اسم الصنف', name));
    var bcRow = UI.el('div', { class: 'row', style: 'gap:8px;align-items:flex-end' });
    var bcField = UI.field('الباركود', barcode, 'امسح الباركود بالكاميرا أو اكتبه');
    bcField.style.flex = '1';
    var bcScan = UI.el('button', { class: 'btn soft', style: 'flex:0 0 auto;width:52px;height:44px;padding:0', title: 'مسح الباركود' });
    bcScan.innerHTML = UI.icons.scan;
    bcScan.addEventListener('click', function () {
      UI.scan(function (code) {
        code = String(code || '').trim();
        if (!code) return;
        barcode.value = code;
        var other = DB.byBarcode(code);
        if (other && (!p || other.id !== p.id)) UI.toast('الباركود ده مسجل على: ' + other.name, 'err');
        else UI.toast('اتقرأ الباركود ' + code);
      });
    });
    bcRow.appendChild(bcField);
    bcRow.appendChild(bcScan);
    body.appendChild(bcRow);
    body.appendChild(UI.field('التصنيف', cat));
    body.appendChild(UI.field('نوع الوحدة', kind));
    body.appendChild(unitBox);
    drawUnits();
    body.appendChild(UI.field('نوع الصنف', forSale));
    body.appendChild(UI.el('div', { class: 'hr' }));
    var cartonHead = UI.el('div', { class: 'flabel' });
    var cartonRow = UI.el('div', { class: 'row', style: 'gap:8px' });
    cartonRow.appendChild(UI.field('قطاعي', cRetail));
    cartonRow.appendChild(UI.field('نصف جملة', cSemi));
    cartonRow.appendChild(UI.field('جملة', cWhole));
    var pieceHead = UI.el('div', { class: 'flabel' });
    var pr = UI.el('div', { class: 'row', style: 'gap:8px' });
    pr.appendChild(UI.field('قطاعي', retail));
    pr.appendChild(UI.field('نصف جملة', semi));
    pr.appendChild(UI.field('جملة', whole));
    var pieceHint = UI.el('div', { class: 'small muted' }, 'سعر القطعة لو سيبته فاضي البرنامج بيحسبه لوحده = سعر الكرتونة ÷ عدد القطع. لو كتبته، بيمشي كلامك ومش بيتغير لما تعدّل سعر الكرتونة.');
    body.appendChild(cartonHead);
    body.appendChild(cartonRow);
    body.appendChild(pieceHead);
    body.appendChild(pr);
    body.appendChild(pieceHint);

    function refreshPrices() {
      var per = Math.max(1, parseInt(perBase.value) || 1);
      var big = kind.value === 'count' && per > 1;
      var bn = baseName.value.trim() || 'الكرتونة';
      var un = unitName.value.trim() || 'قطعة';
      cartonHead.textContent = 'سعر ' + bn + ' (الوحدة الكبيرة)';
      pieceHead.textContent = 'سعر ' + un + ' (الوحدة الصغيرة)';
      cartonHead.style.display = big ? '' : 'none';
      cartonRow.style.display = big ? '' : 'none';
      pieceHint.style.display = big ? '' : 'none';
      [['retail', cRetail, retail], ['semi', cSemi, semi], ['wholesale', cWhole, whole]].forEach(function (t) {
        var cv = parseFloat(t[1].value) || 0;
        var auto = big && cv > 0 ? DB.round(cv / per, 3) : 0;
        t[2].placeholder = auto > 0 ? 'تلقائي ' + auto : ('سعر ' + un);
      });
    }
    [cRetail, cSemi, cWhole].forEach(function (i) { i.addEventListener('input', refreshPrices); });
    [perBase, baseName, unitName].forEach(function (i) { i.addEventListener('input', refreshPrices); });
    kind.addEventListener('change', refreshPrices);
    refreshPrices();
    var pc = UI.el('div', { class: 'row', style: 'gap:8px' });
    pc.appendChild(UI.field('التكلفة', cost));
    pc.appendChild(UI.field('حد التنبيه', minStock));
    body.appendChild(pc);
    body.appendChild(UI.el('div', { class: 'small muted' }, 'ممنوع البيع تحت سعر الجملة (أو التكلفة لو مفيش جملة).'));

    UI.sheet({
      title: p ? 'تعديل صنف' : 'صنف جديد', body: body, tall: true,
      actions: [{ label: 'حفظ الصنف', kind: 'primary', wide: true, onclick: function () {
        if (!name.value.trim()) { UI.toast('اكتب اسم الصنف', 'err'); return; }
        var bcode = barcode.value.trim();
        if (bcode) {
          var dup = DB.byBarcode(bcode);
          if (dup && (!p || dup.id !== p.id)) { UI.toast('الباركود ده مسجل بالفعل على: ' + dup.name, 'err'); return; }
        }
        var obj = p || { id: DB.uid('p'), archived: false, tiers: [] };
        obj.name = name.value.trim();
        obj.barcode = barcode.value.trim();
        obj.cat = cat.value.trim() || 'عام';
        obj.kind = kind.value;
        obj.baseName = baseName.value.trim() || 'كرتونة';
        obj.unitName = unitName.value.trim() || (kind.value === 'weight' ? 'كجم' : 'قطعة');
        obj.perBase = kind.value === 'count' ? Math.max(1, parseInt(perBase.value) || 1) : 1;
        var perN = obj.perBase || 1;
        if (obj.kind === 'count' && perN > 1) {
          obj.carton = { retail: parseFloat(cRetail.value) || 0, semi: parseFloat(cSemi.value) || 0, wholesale: parseFloat(cWhole.value) || 0 };
          obj.piece = { retail: parseFloat(retail.value) || 0, semi: parseFloat(semi.value) || 0, wholesale: parseFloat(whole.value) || 0 };
          obj.prices = {
            retail: obj.piece.retail > 0 ? obj.piece.retail : DB.round(obj.carton.retail / perN, 3),
            semi: obj.piece.semi > 0 ? obj.piece.semi : DB.round((obj.carton.semi || obj.carton.retail) / perN, 3),
            wholesale: obj.piece.wholesale > 0 ? obj.piece.wholesale : DB.round((obj.carton.wholesale || obj.carton.semi || obj.carton.retail) / perN, 3)
          };
        } else {
          obj.carton = null;
          obj.piece = null;
          obj.prices = { retail: parseFloat(retail.value) || 0, semi: parseFloat(semi.value) || 0, wholesale: parseFloat(whole.value) || 0 };
        }
        obj.cost = parseFloat(cost.value) || 0;
        obj.minStock = parseFloat(minStock.value) || 0;
        obj.forSale = forSale.value === '1';
        if (!p) {
          DB.get().products.push(obj);
          if (obj.cost > 0) DB.addBatch(obj.id, 0, obj.cost, 'opening');
        }
        DB.save(); UI.closeSheet(); UI.toast('تم حفظ ' + obj.name);
        if (p) UI.paint(); else UI.paint();
      } }]
    });
  }

  /* ---------- product page ---------- */
  function productPage(params) {
    var p = DB.product(params.id);
    if (!p) return UI.el('div', { class: 'emptyState', text: 'الصنف مش موجود' });
    var qty = DB.stockOf(p.id);
    var cost = DB.avgCost(p.id);
    var pr = DB.priceLevels(p);
    UI.setTitle(p.name, p.cat + (p.barcode ? ' · ' + p.barcode : ''));

    var wrap = UI.el('div');
    var st = UI.el('div', { class: 'stats' });
    st.innerHTML = '<div class="stat"><div class="k">المتاح</div><div class="v">' + DB.stockLabel(p, qty) + '</div></div>' +
      '<div class="stat"><div class="k">قيمة المخزون</div><div class="v num">' + fmt.money(qty * cost) + '</div></div>' +
      '<div class="stat"><div class="k">التكلفة (FIFO)</div><div class="v num">' + fmt.money(cost) + '</div></div>' +
      '<div class="stat"><div class="k">سعر الجملة</div><div class="v num">' + fmt.money(pr.wholesale || 0) + '</div></div>';
    wrap.appendChild(st);

    var pc = UI.el('div', { class: 'card' });
    var cp = DB.cartonPrices(p);
    var big = DB.isBig(p);
    function autoTag(k) { return (p.piece && p.piece[k] > 0) ? '' : ' <span class="small muted">(تلقائي)</span>'; }
    pc.innerHTML = '<h3>الأسعار</h3>' +
      '<div class="row between small" style="padding:3px 0"><span>قطاعي · ' + p.unitName + '</span><span class="num bold">' + fmt.money(pr.retail) + autoTag('retail') + '</span></div>' +
      '<div class="row between small" style="padding:3px 0"><span>نصف جملة · ' + p.unitName + '</span><span class="num">' + fmt.money(pr.semi) + autoTag('semi') + '</span></div>' +
      '<div class="row between small" style="padding:3px 0"><span>جملة · ' + p.unitName + '</span><span class="num">' + fmt.money(pr.wholesale) + autoTag('wholesale') + '</span></div>' +
      (big ? '<div class="hr"></div>' +
        '<div class="row between small" style="padding:3px 0"><span>' + p.baseName + ' قطاعي (' + p.perBase + ' ' + p.unitName + ')</span><span class="num bold">' + fmt.money(cp.retail) + '</span></div>' +
        '<div class="row between small" style="padding:3px 0"><span>' + p.baseName + ' جملة</span><span class="num">' + fmt.money(cp.wholesale) + '</span></div>' : '');
    wrap.appendChild(pc);

    /* quantity tiers */
    var tierCard = UI.el('div', { class: 'card' });
    function drawTiers() {
      var list = (p.tiers || []).slice().sort(function (a, b) { return (a.from || 0) - (b.from || 0); });
      tierCard.innerHTML = '<div class="row between"><h3 style="margin:0">تسعير تلقائي بالكمية</h3></div>' +
        (list.length
          ? list.map(function (t) {
            return '<div class="row between small" style="padding:4px 0;border-top:1px solid #DCE3E0">' +
              '<span>من ' + fmt.qty(t.from || 0) + ' ' + (t.to ? 'لـ ' + fmt.qty(t.to) : 'وطالع') + ' ' + p.unitName + '</span>' +
              '<span class="num bold">' + fmt.money(t.price) + ' / ' + p.unitName + '</span></div>';
          }).join('')
          : '<div class="small muted" style="margin-top:6px">مفيش شرائح. في وضع «تلقائي» الكاشير بيستخدم سعر القطاعي، ولو الكمية وصلت كرتونة بيستخدم سعر الجملة.</div>') +
        '<button class="btn ghost sm wide" id="tierEdit" style="margin-top:8px">تعديل الشرائح</button>';
      var b = tierCard.querySelector('#tierEdit');
      if (b) b.addEventListener('click', function () { tiersSheet(p.id, drawTiers); });
    }
    drawTiers();
    wrap.appendChild(tierCard);

    var btns = UI.el('div', { class: 'row', style: 'gap:8px' });
    var ed = UI.el('button', { class: 'btn soft', style: 'flex:1' }, 'تعديل');
    ed.addEventListener('click', function () { productSheet(p.id); });
    var rec = UI.el('button', { class: 'btn ghost', style: 'flex:1' }, p.recipe ? 'تعديل الوصفة' : 'إضافة وصفة');
    rec.addEventListener('click', function () { recipeSheet(p.id); });
    btns.appendChild(ed); btns.appendChild(rec);
    wrap.appendChild(btns);
    var addStock = UI.el('button', { class: 'btn ghost wide', style: 'margin-top:8px' }, 'إضافة كمية للمخزون (رصيد افتتاحي)');
    addStock.addEventListener('click', function () {
      var body = UI.el('div');
      var qty = UI.input({ inputmode: 'decimal', placeholder: '0' });
      var costInp = UI.input({ value: DB.avgCost(p.id) || p.cost || '', inputmode: 'decimal' });
      body.appendChild(UI.field('الكمية (' + (p.kind === 'weight' ? p.unitName : p.unitName) + ')', qty));
      body.appendChild(UI.field('التكلفة للوحدة', costInp));
      UI.sheet({ title: 'إضافة كمية: ' + p.name, body: body, actions: [{ label: 'إضافة', kind: 'primary', wide: true, onclick: function () {
        var v = parseFloat(qty.value) || 0;
        if (v <= 0) { UI.toast('الكمية غلط', 'err'); return; }
        DB.addBatch(p.id, v, parseFloat(costInp.value) || 0, 'opening');
        DB.save(); UI.closeSheet(); UI.toast('تم إضافة ' + fmt.qty(v) + ' ' + p.unitName); UI.paint();
      } }] });
    });
    wrap.appendChild(addStock);

    if (p.recipe && p.recipe.length) {
      var rc = UI.el('div', { class: 'card mt8' });
      rc.innerHTML = '<h3>الوصفة · الدفعة = ' + fmt.qty(p.batchSize || 1) + ' ' + p.unitName + '</h3>' +
        p.recipe.map(function (r) {
          var m = DB.product(r.pid);
          return '<div class="row between small" style="padding:3px 0"><span>' + (m ? m.name : '') + '</span><span class="num">' + fmt.qty(r.qty) + ' ' + (m ? m.unitName : '') + '</span></div>';
        }).join('') +
        '<div class="row between small" style="padding:3px 0"><span>تعبئة وعمالة للدفعة</span><span class="num">' + fmt.money(p.laborPerBatch || 0) + '</span></div>';
      wrap.appendChild(rc);
    }

    var from = new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10);
    var mv = Rep.movement(p.id, from, DB.today());
    var mvRows = mv.slice(0, 30).map(function (m) {
      return { ts: fmt.shortDate(m.ts), kind: m.kind, no: m.no, qty: (m.qty > 0 ? '+' : '') + fmt.qty(m.qty), price: fmt.money(m.price) };
    });
    var title = UI.el('h3', { style: 'margin:12px 0 6px;font-size:14px;color:#0A4438', text: 'حركة الصنف (30 يوم)' });
    wrap.appendChild(title);
    wrap.appendChild(UI.table([
      { k: 'ts', label: 'التاريخ' }, { k: 'kind', label: 'الحركة' }, { k: 'no', label: 'رقم' },
      { k: 'qty', label: 'كمية', align: 'l' }, { k: 'price', label: 'سعر', align: 'l' }
    ], mvRows, { empty: 'مفيش حركة في الفترة دي' }));
    return wrap;
  }

  /* ---------- quantity tiers ---------- */
  function tiersSheet(pid, after) {
    var p = DB.product(pid);
    var list = (p.tiers || []).map(function (t) { return { from: t.from || 0, to: t.to || 0, price: t.price }; });
    var body = UI.el('div');
    body.appendChild(UI.el('div', { class: 'small muted', style: 'margin-bottom:8px' },
      'الكمية بالـ' + p.unitName + ' (لو الكمية اللي في الفاتورة وقعت في الشريحة، السعر بيتطبق لوحده في وضع «تلقائي»). سيب «لـ» فاضي لو الشريحة مفتوحة.'));
    var box = UI.el('div');
    body.appendChild(box);
    var addBtn = UI.el('button', { class: 'btn ghost sm wide', style: 'margin-top:6px' }, '＋ إضافة شريحة');
    addBtn.addEventListener('click', function () { list.push({ from: 1, to: 0, price: 0 }); draw(); });
    body.appendChild(addBtn);
    function draw() {
      box.innerHTML = '';
      if (!list.length) { box.innerHTML = '<div class="small muted" style="padding:6px 0">مفيش شرائح</div>'; return; }
      list.forEach(function (t, i) {
        var row = UI.el('div', { class: 'row', style: 'gap:6px;margin-bottom:6px' });
        var from = UI.input({ value: t.from, inputmode: 'decimal', placeholder: 'من', style: 'text-align:center' });
        var to = UI.input({ value: t.to || '', inputmode: 'decimal', placeholder: 'لـ', style: 'text-align:center' });
        var price = UI.input({ value: t.price || '', inputmode: 'decimal', placeholder: 'السعر', style: 'text-align:center' });
        from.addEventListener('input', function () { t.from = parseFloat(from.value) || 0; });
        to.addEventListener('input', function () { t.to = parseFloat(to.value) || 0; });
        price.addEventListener('input', function () { t.price = parseFloat(price.value) || 0; });
        var del = UI.el('button', { class: 'iconBtn' }, UI.icons.trash);
        del.addEventListener('click', function () { list.splice(i, 1); draw(); });
        row.appendChild(from); row.appendChild(to); row.appendChild(price); row.appendChild(del);
        box.appendChild(row);
      });
    }
    draw();
    UI.sheet({
      title: 'شرائح الكمية: ' + p.name, body: body, tall: true,
      actions: [{
        label: 'حفظ الشرائح', kind: 'primary', wide: true, onclick: function () {
          var clean = list.filter(function (t) { return t.price > 0 && t.from > 0; })
            .sort(function (a, b) { return a.from - b.from; });
          for (var i = 0; i < clean.length; i++) {
            var fl = DB.floorPrice(p);
            if (clean[i].price < fl - 0.0001) { UI.toast('سعر الشريحة أقل من سعر الجملة (' + fmt.money(fl) + ')', 'err'); return; }
            if (clean[i].to && clean[i].to < clean[i].from) { UI.toast('مدى الشريحة غلط', 'err'); return; }
          }
          p.tiers = clean;
          DB.save(); UI.closeSheet(); UI.toast('تم حفظ الشرائح');
          if (after) after(); else UI.paint();
        }
      }]
    });
  }

  /* ---------- recipe ---------- */
  function recipeSheet(pid) {
    var p = DB.product(pid);
    var mats = DB.get().products.filter(function (x) { return x.forSale === false; });
    var lines = (p.recipe || []).map(function (r) { return { pid: r.pid, qty: r.qty }; });
    var body = UI.el('div');
    var batchSize = UI.input({ value: p.batchSize || 10, inputmode: 'decimal' });
    var labor = UI.input({ value: p.laborPerBatch || 0, inputmode: 'decimal' });
    body.appendChild(UI.field('الدفعة تطلع كام ' + p.unitName, batchSize));
    body.appendChild(UI.field('تعبئة وعمالة للدفعة (جنيه)', labor));
    var listBox = UI.el('div');
    body.appendChild(UI.el('div', { class: 'flabel', text: 'الخامات المستهلكة في الدفعة' }));
    body.appendChild(listBox);
    var addRow = UI.el('button', { class: 'btn ghost sm wide', style: 'margin-top:6px' }, '＋ إضافة خامة');
    addRow.addEventListener('click', function () { lines.push({ pid: mats[0] ? mats[0].id : '', qty: 1 }); drawLines(); });
    body.appendChild(addRow);

    function drawLines() {
      listBox.innerHTML = '';
      if (!lines.length) { listBox.innerHTML = '<div class="small muted" style="padding:6px 0">مفيش خامات — اختار من المواد الخام</div>'; return; }
      lines.forEach(function (l, i) {
        var r = UI.el('div', { class: 'row', style: 'gap:6px;margin-bottom:6px' });
        var sel = UI.select(mats.map(function (m) { return { v: m.id, t: m.name }; }), l.pid);
        sel.addEventListener('change', function () { l.pid = sel.value; });
        var qin = UI.input({ value: l.qty, inputmode: 'decimal' });
        qin.addEventListener('input', function () { l.qty = parseFloat(qin.value) || 0; });
        var del = UI.el('button', { class: 'iconBtn' }, UI.icons.trash);
        del.addEventListener('click', function () { lines.splice(i, 1); drawLines(); });
        r.appendChild(sel); r.appendChild(qin); r.appendChild(del);
        listBox.appendChild(r);
      });
    }
    drawLines();

    UI.sheet({
      title: 'وصفة ' + p.name, body: body, tall: true,
      actions: [{ label: 'حفظ الوصفة', kind: 'primary', wide: true, onclick: function () {
        p.recipe = lines.filter(function (l) { return l.pid && l.qty > 0; });
        p.batchSize = parseFloat(batchSize.value) || 1;
        p.laborPerBatch = parseFloat(labor.value) || 0;
        DB.save(); UI.closeSheet(); UI.toast('تم حفظ الوصفة'); UI.paint();
      } }]
    });
  }

  /* ---------- stocktake ---------- */
  function stocktakeScreen() {
    var counts = {};
    UI.setTitle('الجرد', 'اكتب الكمية الفعلية اللي عدّيتها');
    var wrap = UI.el('div');
    var hint = UI.el('div', { class: 'card small muted' }, 'اكتب الكمية الفعلية بالقطعة (أو بالكيلو للأصناف الوزنية). سيب الصنف فاضي لو مش عايز تعدله — الفرق هيتسجل تلقائي.');
    wrap.appendChild(hint);

    var map = {};

    var srchRow = UI.el('div', { class: 'row', style: 'gap:8px;align-items:flex-start;margin-bottom:6px' });
    var sb = UI.el('div', { class: 'searchBox' });
    sb.style.flex = '1';
    var inp = UI.el('input', { class: 'inp', placeholder: 'دوّر على صنف بالاسم أو الباركود' });
    sb.appendChild(UI.el('span', { class: 'si' }, UI.icons.search));
    sb.appendChild(inp);
    var scanBtn = UI.el('button', { class: 'btn soft', style: 'flex:0 0 auto;width:52px;height:44px;padding:0', title: 'مسح باركود' });
    scanBtn.innerHTML = UI.icons.scan;
    scanBtn.addEventListener('click', function () {
      UI.scan(function (code) {
        code = String(code || '').trim();
        if (!code) return;
        var p = DB.byBarcode(code);
        if (p && map[p.id]) { jumpTo(p.id); UI.toast('الصنف: ' + p.name); return; }
        UI.toast('الباركود ' + code + ' مش مسجل على أي صنف', 'err');
      });
    });
    srchRow.appendChild(sb);
    srchRow.appendChild(scanBtn);
    wrap.appendChild(srchRow);

    var matches = UI.el('div', { class: 'row wrap', style: 'gap:6px;margin:0 0 8px' });
    wrap.appendChild(matches);

    var rows = Rep.stockRows();
    var box = UI.el('div', { class: 'card tight' });
    rows.forEach(function (r) {
      var p = DB.product(r.pid);
      var row = UI.el('div', { class: 'lrow' });
      row.innerHTML = '<div class="tx"><b>' + r.name + '</b><span>النظام: ' + DB.stockLabel(p, r.qty) + '</span>' +
        (p.barcode ? '<span class="bc">باركود ' + p.barcode + '</span>' : '') + '</div>';
      var qi = UI.input({ inputmode: 'decimal', placeholder: String(r.qty), style: 'width:88px;text-align:center' });
      qi.addEventListener('input', function () {
        var v = parseFloat(qi.value);
        if (isNaN(v)) delete counts[r.pid]; else counts[r.pid] = v;
        saveBtn.textContent = 'حفظ الجرد (' + Object.keys(counts).length + ')';
      });
      row.appendChild(qi);
      box.appendChild(row);
      map[r.pid] = { row: row, inp: qi, name: r.name, barcode: p.barcode || '' };
    });
    wrap.appendChild(box);

    function jumpTo(pid) {
      var m = map[pid];
      if (!m) return;
      Array.prototype.forEach.call(box.children, function (c) { c.classList.remove('hit'); });
      m.row.classList.add('hit');
      try { m.row.scrollIntoView({ block: 'center' }); } catch (e) { m.row.scrollIntoView(); }
      setTimeout(function () {
        try { m.inp.focus(); if (m.inp.select) m.inp.select(); } catch (e) { }
      }, 220);
    }

    function drawMatches() {
      matches.innerHTML = '';
      var v = inp.value.trim();
      if (!v) return;
      var nq = DB.norm(v);
      var hits = Object.keys(map).filter(function (pid) {
        var m = map[pid];
        return DB.norm(m.name).indexOf(nq) >= 0 || (m.barcode && m.barcode.indexOf(v) >= 0);
      }).slice(0, 5);
      if (!hits.length) { matches.innerHTML = '<span class="small muted">مفيش صنف بالاسم ده</span>'; return; }
      hits.forEach(function (pid) {
        matches.appendChild(UI.chip(map[pid].name, false, function () { jumpTo(pid); }));
      });
    }
    inp.addEventListener('input', drawMatches);
    inp.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter') return;
      var first = matches.querySelector('button');
      if (first) first.click();
    });

    var saveBtn = UI.el('button', { class: 'btn wide', style: 'margin-top:10px' }, 'حفظ الجرد');
    saveBtn.addEventListener('click', function () {
      var keys = Object.keys(counts);
      if (!keys.length) { UI.toast('مفيش كميات اتكتبت', 'err'); return; }
      var lines = keys.map(function (pid) {
        return { pid: pid, counted: DB.round(counts[pid], 3) };
      });
      Biz.saveStocktake(lines, 'جرد');
      UI.toast('تم حفظ الجرد');
      UI.back();
    });
    wrap.appendChild(saveBtn);
    return wrap;
  }

  function setFilter(f) { filter = f || 'all'; q = ''; }

  return { render: render, productSheet: productSheet, productPage: productPage, recipeSheet: recipeSheet, tiersSheet: tiersSheet, stocktake: stocktakeScreen, setFilter: setFilter };
})();
UI.reg('stock', Stock.render);
UI.reg('product', Stock.productPage);
UI.reg('stocktake', Stock.stocktake);

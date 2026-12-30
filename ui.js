/* ============ ui kit + router ============ */
var fmt = (function () {
  function nf(n, max) {
    if (n == null || isNaN(n)) n = 0;
    var v = Math.round(n * Math.pow(10, max)) / Math.pow(10, max);
    var parts = String(Math.abs(v)).split('.');
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return (v < 0 ? '\u200E-' : '') + parts.join('.');
  }
  return {
    num: function (n) { return nf(n, 2); },
    money: function (n) { return nf(n, 2); },
    qty: function (n) { return nf(n, 3); },
    int: function (n) { return nf(n, 0); },
    pct: function (n) { return nf(n, 1) + '%'; },
    date: function (ts) { var d = new Date(ts); return ('0' + d.getDate()).slice(-2) + '/' + ('0' + (d.getMonth() + 1)).slice(-2) + '/' + d.getFullYear(); },
    shortDate: function (ts) { var d = new Date(ts); return ('0' + d.getDate()).slice(-2) + '/' + ('0' + (d.getMonth() + 1)).slice(-2); },
    time: function (ts) { var d = new Date(ts); var h = d.getHours(); var m = ('0' + d.getMinutes()).slice(-2); var ap = h < 12 ? 'ص' : 'م'; h = h % 12 || 12; return h + ':' + m + ' ' + ap; },
    dateTime: function (ts) { return fmt.date(ts) + ' - ' + fmt.time(ts); },
    dayName: function (ts) { var d = new Date(ts); return ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'][d.getDay()]; }
  };
})();

var UI = (function () {
  var stack = [];
  var tabs = [
    { id: 'cashier', label: 'كاشير', icon: 'cart' },
    { id: 'stock', label: 'مخزون', icon: 'box' },
    { id: 'invoices', label: 'فواتير', icon: 'doc' },
    { id: 'reports', label: 'تقارير', icon: 'chart' },
    { id: 'more', label: 'المزيد', icon: 'more' }
  ];
  var screens = {};

  var ICONS = {
    cart: '<svg viewBox="0 0 24 24"><path d="M3 4h2l2.4 10.2A2 2 0 0 0 9.4 16H18a2 2 0 0 0 2-1.6L21.6 8H6.2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><circle cx="9.5" cy="19.5" r="1.5" fill="currentColor"/><circle cx="17.5" cy="19.5" r="1.5" fill="currentColor"/></svg>',
    box: '<svg viewBox="0 0 24 24"><path d="M3.5 7.5 12 3l8.5 4.5v9L12 21l-8.5-4.5z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M3.5 7.5 12 12l8.5-4.5M12 12v9" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>',
    doc: '<svg viewBox="0 0 24 24"><path d="M6 3h8l4 4v14H6z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M14 3v4h4M9 12h6M9 16h6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
    chart: '<svg viewBox="0 0 24 24"><path d="M4 20h16" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><rect x="6" y="11" width="3.4" height="6" fill="currentColor"/><rect x="11.2" y="7" width="3.4" height="10" fill="currentColor"/><rect x="16.4" y="13" width="3.4" height="4" fill="currentColor"/></svg>',
    back: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
    search: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M16 16l4.5 4.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
    x: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    trash: '<svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg>',
    print: '<svg viewBox="0 0 24 24"><path d="M7 8V3h10v5M7 18H5a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-2" fill="none" stroke="currentColor" stroke-width="1.7"/><rect x="7" y="14" width="10" height="7" fill="none" stroke="currentColor" stroke-width="1.7"/></svg>',
    more: '<svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="1.9" fill="currentColor"/><circle cx="12" cy="12" r="1.9" fill="currentColor"/><circle cx="19" cy="12" r="1.9" fill="currentColor"/></svg>',
    scan: '<svg viewBox="0 0 24 24"><path d="M4 8V5.5A1.5 1.5 0 0 1 5.5 4H8M16 4h2.5A1.5 1.5 0 0 1 20 5.5V8M20 16v2.5a1.5 1.5 0 0 1-1.5 1.5H16M8 20H5.5A1.5 1.5 0 0 1 4 18.5V16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/><path d="M4 12h16" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>',
    share: '<svg viewBox="0 0 24 24"><circle cx="18" cy="5" r="2.6" fill="none" stroke="currentColor" stroke-width="1.7"/><circle cx="6" cy="12" r="2.6" fill="none" stroke="currentColor" stroke-width="1.7"/><circle cx="18" cy="19" r="2.6" fill="none" stroke="currentColor" stroke-width="1.7"/><path d="M8.4 10.8l7.2-4.2M8.4 13.2l7.2 4.2" stroke="currentColor" stroke-width="1.7"/></svg>'
  };

  function el(tag, attrs, html) {
    var e = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      if (k === 'class') e.className = attrs[k];
      else if (k === 'text') e.textContent = attrs[k];
      else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), attrs[k]);
      else e.setAttribute(k, attrs[k]);
    });
    if (html != null) e.innerHTML = html;
    return e;
  }

  function reg(name, fn) { screens[name] = fn; }

  function initShell() {
    var b = document.getElementById('backBtn');
    if (b) b.innerHTML = ICONS.back;
  }

  function renderTabs(active) {
    var nav = document.getElementById('tabs');
    nav.innerHTML = '';
    tabs.forEach(function (t) {
      var b = el('button', { class: 'tab' + (active === t.id ? ' on' : ''), onclick: function () {
        if (stack.length === 1 && stack[0].tab === t.id) return;
        stack = [];
        go(t.id, {}, { root: true, tab: t.id });
      } });
      b.innerHTML = '<span class="ico">' + ICONS[t.icon] + '</span><span class="lb">' + t.label + '</span>';
      nav.appendChild(b);
    });
  }

  function renderActions() {
    var top = stack[stack.length - 1];
    if (!top) return;
    var actions = document.getElementById('hActions');
    actions.innerHTML = '';
    (top.actions || []).forEach(function (a) {
      var b = el('button', { class: 'hbtn', onclick: a.onclick, title: a.title || '' });
      if (a.icon) b.innerHTML = ICONS[a.icon]; else b.textContent = a.label;
      actions.appendChild(b);
    });
  }

  function paint() {
    var top = stack[stack.length - 1];
    if (!top) return;
    top.actions = null;
    document.getElementById('hTitle').textContent = top.title || '';
    document.getElementById('hSub').textContent = top.sub || '';
    var backBtn = document.getElementById('backBtn');
    if (stack.length > 1) { backBtn.classList.remove('hide'); } else { backBtn.classList.add('hide'); }
    renderTabs(top.tab || '');
    var view = document.getElementById('view');
    view.innerHTML = '';
    var node = screens[top.name](top.params || {}, top);
    if (node) view.appendChild(node);
    renderActions();
    view.scrollTop = 0;
  }

  function go(name, params, opts) {
    opts = opts || {};
    if (opts.root) stack = [];
    stack.push({ name: name, params: params || {}, tab: opts.tab || (stack.length ? stack[stack.length - 1].tab : name) });
    paint();
  }
  function replace(name, params, opts) {
    if (stack.length) stack.pop();
    go(name, params, opts);
  }
  function back() {
    if (stack.length > 1) { stack.pop(); paint(); return true; }
    return false;
  }
  function setTitle(t, sub) {
    if (!stack.length) return;
    stack[stack.length - 1].title = t;
    if (sub !== undefined) stack[stack.length - 1].sub = sub;
    document.getElementById('hTitle').textContent = t;
    document.getElementById('hSub').textContent = sub || '';
  }
  function setActions(list) {
    if (!stack.length) return;
    stack[stack.length - 1].actions = list;
    renderActions();
  }

  var toastTimer = null;
  function toast(msg, kind) {
    var t = document.getElementById('toast');
    t.textContent = msg;
    t.className = 'toast show' + (kind ? ' ' + kind : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.className = 'toast'; }, 2200);
  }

  function closeSheet() {
    var s = document.getElementById('sheetWrap');
    if (s) s.remove();
  }

  function sheet(opts) {
    closeSheet();
    var wrap = el('div', { id: 'sheetWrap', class: 'sheetWrap' });
    var bd = el('div', { class: 'backdrop', onclick: function () { if (opts.dismissable !== false) closeSheet(); } });
    var sh = el('div', { class: 'sheet' + (opts.tall ? ' tall' : '') });
    var head = el('div', { class: 'sheetHead' });
    head.innerHTML = '<div class="sheetTitle">' + (opts.title || '') + '</div>';
    var x = el('button', { class: 'iconBtn', onclick: closeSheet }, ICONS.x);
    head.appendChild(x);
    sh.appendChild(head);
    var body = el('div', { class: 'sheetBody' });
    if (typeof opts.body === 'string') body.innerHTML = opts.body; else if (opts.body) body.appendChild(opts.body);
    sh.appendChild(body);
    if (opts.actions && opts.actions.length) {
      var foot = el('div', { class: 'sheetFoot' });
      opts.actions.forEach(function (a) {
        var b = el('button', { class: 'btn ' + (a.kind || 'primary') + (a.wide ? ' wide' : ''), onclick: a.onclick });
        b.textContent = a.label;
        foot.appendChild(b);
      });
      sh.appendChild(foot);
    }
    wrap.appendChild(bd);
    wrap.appendChild(sh);
    document.body.appendChild(wrap);
    if (opts.onMount) opts.onMount(body);
    return { wrap: wrap, body: body, close: closeSheet };
  }

  function confirmBox(msg, okLabel) {
    return new Promise(function (res) {
      var body = el('div', { class: 'confirmBody' }, '<p>' + msg + '</p>');
      sheet({
        title: 'تأكيد', body: body,
        actions: [
          { label: okLabel || 'موافق', kind: 'primary', wide: true, onclick: function () { closeSheet(); res(true); } },
          { label: 'إلغاء', kind: 'ghost', wide: true, onclick: function () { closeSheet(); res(false); } }
        ]
      });
    });
  }

  function table(cols, rows, opts) {
    opts = opts || {};
    var wrap = el('div', { class: 'tblWrap' });
    var t = el('table', { class: 'tbl' });
    var thead = el('thead');
    var tr = el('tr');
    cols.forEach(function (c) {
      var th = el('th', { class: c.align ? 'a' + c.align : '' });
      th.textContent = c.label;
      if (c.w) th.style.width = c.w;
      tr.appendChild(th);
    });
    thead.appendChild(tr);
    t.appendChild(thead);
    var tb = el('tbody');
    if (!rows.length) {
      var empty = el('tr');
      empty.innerHTML = '<td colspan="' + cols.length + '" class="empty">' + (opts.empty || 'مفيش بيانات') + '</td>';
      tb.appendChild(empty);
    }
    rows.forEach(function (r, i) {
      var row = el('tr', { class: (opts.onRow ? 'clickable ' : '') + (r._cls || '') });
      cols.forEach(function (c) {
        var td = el('td', { class: (c.align ? 'a' + c.align : '') + (c.cls ? ' ' + c.cls : '') });
        var v = c.fmt ? c.fmt(r[c.k], r, i) : r[c.k];
        if (v == null) v = '';
        if (typeof v === 'string' && v.slice(0, 1) === '<') td.innerHTML = v; else td.textContent = v;
        row.appendChild(td);
      });
      if (opts.onRow) row.addEventListener('click', function () { opts.onRow(r, i); });
      tb.appendChild(row);
    });
    t.appendChild(tb);
    wrap.appendChild(t);
    return wrap;
  }

  function field(label, inputEl, hint) {
    var f = el('label', { class: 'field' });
    f.appendChild(el('span', { class: 'flabel', text: label }));
    f.appendChild(inputEl);
    if (hint) f.appendChild(el('span', { class: 'fhint', text: hint }));
    return f;
  }

  function input(attrs) { return el('input', Object.assign({ class: 'inp', type: 'text' }, attrs || {})); }
  function select(options, value, attrs) {
    var s = el('select', Object.assign({ class: 'inp' }, attrs || {}));
    options.forEach(function (o) {
      var op = el('option', { value: o.v }, '');
      op.textContent = o.t;
      if (String(o.v) === String(value)) op.selected = true;
      s.appendChild(op);
    });
    return s;
  }

  function money(v) { return '<span class="num">' + fmt.money(v) + '</span>'; }
  function chip(label, on, onclick) {
    return el('button', { class: 'chip' + (on ? ' on' : ''), onclick: onclick, text: label });
  }

  /* ---------- camera scan routing ---------- */
  var scanHandler = null;
  function scan(fn) {
    scanHandler = fn || null;
    if (window.Native && window.Native.scan) { try { window.Native.scan(); return; } catch (e) { } }
    toast('المسح بالكاميرا جوه التطبيق', 'err');
  }
  function handleScan(code) {
    var fn = scanHandler;
    scanHandler = null;
    if (!fn) return false;
    fn(String(code || '').trim());
    return true;
  }

  return {
    el: el, reg: reg, initShell: initShell, go: go, replace: replace, back: back, paint: paint, setTitle: setTitle, setActions: setActions,
    toast: toast, sheet: sheet, closeSheet: closeSheet, confirm: confirmBox, table: table, field: field,
    input: input, select: select, icons: ICONS, chip: chip, stack: function () { return stack; },
    scan: scan, handleScan: handleScan, tabs: tabs
  };
})();

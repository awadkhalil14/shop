/* ============ more / management screen ============ */
var More = (function () {
  function render() {
    UI.setTitle('المزيد', 'كل الإدارة في مكان واحد');
    var S = DB.get();
    var wrap = UI.el('div');
    var groups = [
      {
        title: 'البيع والشراء',
        items: [
          ['العملاء', S.customers.filter(function (c) { return !c.archived; }).length + ' عميل · أرصدة وكشف حساب وتحصيل', function () { UI.go('customers'); }, 'doc'],
          ['الموردين', S.suppliers.length + ' مورد · أرصدة وسداد', function () { UI.go('suppliers'); }, 'box'],
          ['المشتريات', 'فواتير الشراء ومرتجع الشراء', function () { UI.go('purchases'); }, 'cart']
        ]
      },
      {
        title: 'المخزون',
        items: [
          ['الجرد', 'عدّ البضاعة وتسوية الفرق', function () { UI.go('stocktake'); }, 'box'],
          ['التصنيع', 'تشغيل دفعات من الوصفات', function () { UI.go('produce'); }, 'chart'],
          ['التصنيفات', 'تعديل أسماء تصنيفات الأصناف', function () { UI.go('categories'); }, 'doc']
        ]
      },
      {
        title: 'الفلوس والبيانات',
        items: [
          ['الخزينة والمصروفات', 'الكاش اللي في الدرج', function () { UI.go('report', { kind: 'treasury' }); }, 'chart'],
          ['النسخة الاحتياطية', 'حفظ واسترجاع (نسخة تلقائية كل أسبوع)', function () { UI.go('backup'); }, 'doc'],
          ['تصدير Excel', 'أصناف وفواتير وعملاء وخزينة', function () { UI.go('export'); }, 'box'],
          ['تصفير البيانات', 'تصفير كامل أو جزء', function () { UI.go('reset'); }, 'trash'],
          ['إعدادات المحل', 'الاسم والتليفون والفاتورة', function () { UI.go('settings'); }, 'doc']
        ]
      }
    ];
    groups.forEach(function (g) {
      var h = UI.el('h3', { style: 'margin:10px 2px 6px;font-size:13px;color:#0A4438', text: g.title });
      wrap.appendChild(h);
      var box = UI.el('div', { class: 'card tight' });
      g.items.forEach(function (it) {
        var row = UI.el('div', { class: 'lrow' });
        row.innerHTML = '<div class="ic">' + (UI.icons[it[3]] || '') + '</div><div class="tx"><b>' + it[0] + '</b><span>' + it[1] + '</span></div>';
        row.addEventListener('click', it[2]);
        box.appendChild(row);
      });
      wrap.appendChild(box);
    });
    return wrap;
  }
  return { render: render };
})();
UI.reg('more', More.render);

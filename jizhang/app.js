(function () {
  'use strict';

  /* ========== 存储键 & 默认分类 ========== */
  const LS = {
    records: 'ljb_records_v1',
    expCats: 'ljb_exp_cats_v1',
    incCats: 'ljb_inc_cats_v1'
  };

  const DEFAULT_EXP = [
    { id: 'food',    name: '餐饮', emoji: '🍜', color: '#fff1e6', iconBg: '#fff1e6' },
    { id: 'transport',name: '交通', emoji: '🚌', color: '#e6f0ff', iconBg: '#e6f0ff' },
    { id: 'shopping',name: '购物', emoji: '🛍️', color: '#ffe6f0', iconBg: '#ffe6f0' },
    { id: 'housing', name: '居住', emoji: '🏠', color: '#efe8ff', iconBg: '#efe8ff' },
    { id: 'entertain',name:'娱乐', emoji: '🎮', color: '#e6f7f5', iconBg: '#e6f7f5' },
    { id: 'medical', name: '医疗', emoji: '💊', color: '#e6f7e9', iconBg: '#e6f7e9' },
    { id: 'education',name:'教育', emoji: '📚', color: '#fff6e0', iconBg: '#fff6e0' },
    { id: 'comm',    name: '通讯', emoji: '📱', color: '#e8f0f5', iconBg: '#e8f0f5' },
    { id: 'other',   name: '其他', emoji: '💡', color: '#f0f1f5', iconBg: '#f0f1f5' }
  ];

  const DEFAULT_INC = [
    { id: 'salary',  name: '工资', emoji: '💰', color: '#e6f7e9', iconBg: '#e6f7e9' },
    { id: 'parttime',name: '兼职', emoji: '💼', color: '#e6f7f5', iconBg: '#e6f7f5' },
    { id: 'invest',  name: '理财', emoji: '📈', color: '#e6f0ff', iconBg: '#e6f0ff' },
    { id: 'bonus',   name: '红包', emoji: '🧧', color: '#ffe6e6', iconBg: '#ffe6e6' },
    { id: 'gift',    name: '其他', emoji: '🎁', color: '#f0f1f5', iconBg: '#f0f1f5' }
  ];

  const PIE_COLORS = ['#4f46e5','#e5484d','#f59e0b','#199a6b','#8b5cf6','#06b6d4','#ec4899','#84cc16','#f97316','#64748b','#0ea5e9','#a855f7'];

  /* ========== 状态 ========== */
  let records = [];
  let expCats = [];
  let incCats = [];
  let currentMonth = '';
  let modalType = 'expense';
  let selectedCat = null;
  let editingId = null;
  let catManageType = 'expense';
  let trendChart = null, pieChart = null;

  /* ========== 工具函数 ========== */
  const $ = (id) => document.getElementById(id);
  const pad = (n) => String(n).padStart(2, '0');

  function getMonthKey(date) {
    return date.slice(0, 7);
  }
  function todayStr() {
    const d = new Date();
    return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
  }
  function shiftMonth(monthKey, delta) {
    const [y, m] = monthKey.split('-').map(Number);
    const d = new Date(y, m - 1 + delta, 1);
    return `${d.getFullYear()}-${pad(d.getMonth()+1)}`;
  }
  function monthLabel(monthKey) {
    const [y, m] = monthKey.split('-');
    return `${y}年${Number(m)}月`;
  }
  function fmtMoney(n) {
    return '¥' + Number(n).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function fmtMoneyShort(n) {
    return '¥' + Number(n).toLocaleString('zh-CN', { maximumFractionDigits: 0 });
  }
  function dateDisplay(dateStr) {
    const [y, m, d] = dateStr.split('-');
    const wd = ['周日','周一','周二','周三','周四','周五','周六'];
    const day = new Date(Number(y), Number(m)-1, Number(d)).getDay();
    return `${Number(m)}月${Number(d)}日 ${wd[day]}`;
  }
  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  }

  function loadData() {
    try { records = JSON.parse(localStorage.getItem(LS.records)) || []; } catch { records = []; }
    try {
      expCats = JSON.parse(localStorage.getItem(LS.expCats));
      if (!Array.isArray(expCats) || !expCats.length) expCats = DEFAULT_EXP.map(c => ({...c}));
    } catch { expCats = DEFAULT_EXP.map(c => ({...c})); }
    try {
      incCats = JSON.parse(localStorage.getItem(LS.incCats));
      if (!Array.isArray(incCats) || !incCats.length) incCats = DEFAULT_INC.map(c => ({...c}));
    } catch { incCats = DEFAULT_INC.map(c => ({...c})); }
  }
  function saveRecords() { localStorage.setItem(LS.records, JSON.stringify(records)); }
  function saveCats() {
    localStorage.setItem(LS.expCats, JSON.stringify(expCats));
    localStorage.setItem(LS.incCats, JSON.stringify(incCats));
  }
  function getCats(type) { return type === 'expense' ? expCats : incCats; }
  function findCat(type, id) {
    const list = getCats(type);
    return list.find(c => c.id === id) || { name: '其他', emoji: '📌', color: '#f0f1f5' };
  }

  /* ========== Toast & 确认框 ========== */
  let toastTimer = null;
  function toast(msg) {
    const t = $('toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 1800);
  }
  let confirmCb = null;
  function showConfirm(title, msg, onOk, danger) {
    $('confirmTitle').textContent = title;
    $('confirmMsg').textContent = msg;
    const ok = $('confirmOk');
    ok.classList.toggle('danger', !!danger);
    confirmCb = onOk;
    $('confirmOverlay').classList.add('show');
  }
  function closeConfirm() { $('confirmOverlay').classList.remove('show'); confirmCb = null; }

  /* ========== 渲染：明细页 ========== */
  function renderList() {
    const monthRecords = records.filter(r => getMonthKey(r.date) === currentMonth);
    let expense = 0, income = 0;
    monthRecords.forEach(r => {
      if (r.type === 'expense') expense += r.amount; else income += r.amount;
    });
    $('monthExpense').textContent = fmtMoney(expense);
    $('monthIncome').textContent = fmtMoney(income);
    const balance = income - expense;
    $('monthBalance').textContent = fmtMoney(balance);
    $('recordCount').textContent = `共 ${monthRecords.length} 笔`;

    const list = $('recordList');
    const empty = $('emptyState');
    if (monthRecords.length === 0) {
      list.innerHTML = '';
      empty.classList.add('show');
      return;
    }
    empty.classList.remove('show');

    // 按日期分组，日期倒序
    const groups = {};
    monthRecords.forEach(r => {
      (groups[r.date] = groups[r.date] || []).push(r);
    });
    const dates = Object.keys(groups).sort((a, b) => b.localeCompare(a));

    let html = '';
    dates.forEach(date => {
      const dayRecords = groups[date];
      let dayExp = 0, dayInc = 0;
      dayRecords.forEach(r => r.type === 'expense' ? dayExp += r.amount : dayInc += r.amount);
      let sumText = [];
      if (dayExp) sumText.push('支 ' + fmtMoney(dayExp));
      if (dayInc) sumText.push('收 ' + fmtMoney(dayInc));
      html += `<div class="date-group">
        <div class="date-group-header"><span>${dateDisplay(date)}</span><span class="day-sum">${sumText.join('  ')}</span></div>`;
      dayRecords.sort((a, b) => b.createdAt - a.createdAt);
      dayRecords.forEach(r => {
        const cat = findCat(r.type, r.catId);
        const sign = r.type === 'expense' ? '-' : '+';
        html += `<div class="record-item" data-id="${r.id}">
          <div class="cat-icon" style="background:${cat.color}">${cat.emoji}</div>
          <div class="record-info">
            <div class="record-cat">${esc(cat.name)}</div>
            ${r.note ? `<div class="record-note">${esc(r.note)}</div>` : ''}
          </div>
          <div class="record-amount ${r.type}">${sign}${fmtMoney(r.amount)}</div>
        </div>`;
      });
      html += '</div>';
    });
    list.innerHTML = html;

    // 绑定点击事件
    list.querySelectorAll('.record-item').forEach(el => {
      el.addEventListener('click', () => openModal(el.dataset.id));
    });
  }

  /* ========== 渲染：统计页 ========== */
  function renderStats() {
    const monthRecords = records.filter(r => getMonthKey(r.date) === currentMonth);
    let expense = 0, income = 0;
    monthRecords.forEach(r => r.type === 'expense' ? expense += r.amount : income += r.amount);

    // 收支对比
    const max = Math.max(expense, income, 1);
    $('compareExpense').style.width = (expense / max * 100) + '%';
    $('compareIncome').style.width = (income / max * 100) + '%';
    $('compareExpenseVal').textContent = fmtMoneyShort(expense);
    $('compareIncomeVal').textContent = fmtMoneyShort(income);

    if (typeof Chart === 'undefined') return;

    // 近6个月支出趋势
    const months = [];
    for (let i = 5; i >= 0; i--) months.push(shiftMonth(currentMonth, -i));
    const trendData = months.map(mk =>
      records.filter(r => getMonthKey(r.date) === mk && r.type === 'expense')
             .reduce((s, r) => s + r.amount, 0)
    );
    const trendCtx = $('trendChart').getContext('2d');
    if (trendChart) trendChart.destroy();
    trendChart = new Chart(trendCtx, {
      type: 'bar',
      data: {
        labels: months.map(m => Number(m.split('-')[1]) + '月'),
        datasets: [{
          data: trendData,
          backgroundColor: months.map((m, i) => i === 5 ? '#4f46e5' : '#c7d2fe'),
          borderRadius: 6,
          barThickness: 26
        }]
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { display: false }, tooltip: { callbacks: { label: c => fmtMoney(c.parsed.y) } } },
        scales: {
          x: { grid: { display: false }, ticks: { color: '#8b90a0', font: { size: 11 } } },
          y: { beginAtZero: true, grid: { color: '#f0f1f5' }, ticks: { color: '#b8bdc9', font: { size: 10 }, callback: v => '¥' + v } }
        }
      }
    });

    // 分类占比
    const catMap = {};
    monthRecords.filter(r => r.type === 'expense').forEach(r => {
      catMap[r.catId] = (catMap[r.catId] || 0) + r.amount;
    });
    const entries = Object.entries(catMap).sort((a, b) => b[1] - a[1]);
    const pieCtx = $('pieChart').getContext('2d');
    if (pieChart) pieChart.destroy();

    if (entries.length === 0) {
      // 无数据显示提示
      pieChart = new Chart(pieCtx, {
        type: 'doughnut',
        data: { labels: ['暂无支出'], datasets: [{ data: [1], backgroundColor: ['#eceef3'] }] },
        options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: { enabled: false } } }
      });
      $('categoryLegend').innerHTML = '<div style="grid-column:1/-1;text-align:center;color:var(--text-light);font-size:12px;padding:8px">本月暂无支出记录</div>';
      return;
    }

    const labels = entries.map(([id]) => findCat('expense', id).name);
    const values = entries.map(([, v]) => v);
    const colors = entries.map((_, i) => PIE_COLORS[i % PIE_COLORS.length]);
    pieChart = new Chart(pieCtx, {
      type: 'doughnut',
      data: { labels, datasets: [{ data: values, backgroundColor: colors, borderWidth: 2, borderColor: '#fff' }] },
      options: {
        responsive: true, maintainAspectRatio: false,
        cutout: '62%',
        plugins: {
          legend: { display: false },
          tooltip: { callbacks: { label: c => ` ${c.label}: ${fmtMoney(c.parsed)} (${(c.parsed/values.reduce((a,b)=>a+b,0)*100).toFixed(1)}%)` } }
        }
      }
    });
    $('categoryLegend').innerHTML = entries.map(([id, v], i) =>
      `<div class="legend-item"><span class="legend-dot" style="background:${colors[i]}"></span><span class="legend-name">${esc(findCat('expense', id).name)}</span><span class="legend-val">${fmtMoneyShort(v)}</span></div>`
    ).join('');
  }

  /* ========== 渲染：设置页 ========== */
  function renderSettings() {
    $('storageInfo').textContent = `共 ${records.length} 笔记录 · 分类 ${expCats.length + incCats.length} 个`;
    renderCatManage();
  }
  function renderCatManage() {
    const render = (list, type) => list.map(c => {
      const custom = !DEFAULT_EXP.concat(DEFAULT_INC).some(d => d.id === c.id);
      return `<span class="cat-tag"><span class="tag-emoji">${c.emoji}</span>${esc(c.name)}${custom ? `<span class="tag-del" data-type="${type}" data-id="${c.id}">✕</span>` : ''}</span>`;
    }).join('');
    $('expenseCatsManage').innerHTML = render(expCats, 'expense');
    $('incomeCatsManage').innerHTML = render(incCats, 'income');
    $('expenseCatsManage').querySelectorAll('.tag-del').forEach(el => el.addEventListener('click', () => removeCat(el.dataset.type, el.dataset.id)));
    $('incomeCatsManage').querySelectorAll('.tag-del').forEach(el => el.addEventListener('click', () => removeCat(el.dataset.type, el.dataset.id)));
  }
  function removeCat(type, id) {
    const used = records.filter(r => r.type === type && r.catId === id).length;
    showConfirm('删除分类', used ? `「${findCat(type,id).name}」下有 ${used} 笔记录，删除后会归到「其他」。确认删除？` : '确认删除这个分类？', () => {
      if (type === 'expense') expCats = expCats.filter(c => c.id !== id);
      else incCats = incCats.filter(c => c.id !== id);
      records.forEach(r => { if (r.type === type && r.catId === id) r.catId = type === 'expense' ? 'other' : 'gift'; });
      saveCats(); saveRecords(); renderAll(); toast('分类已删除');
    }, true);
  }

  /* ========== 弹窗：记账 ========== */
  function openModal(id) {
    editingId = id || null;
    const r = id ? records.find(x => x.id === id) : null;
    $('modalTitle').textContent = r ? '编辑账单' : '记一笔';
    $('deleteBtn').style.display = r ? 'block' : 'none';

    modalType = r ? r.type : 'expense';
    updateTypeSwitch();
    $('amountInput').value = r ? r.amount : '';
    $('dateInput').value = r ? r.date : todayStr();
    $('noteInput').value = r ? (r.note || '') : '';

    const cats = getCats(modalType);
    selectedCat = r ? r.catId : cats[0].id;
    renderCategoryGrid();

    $('recordModal').classList.add('show');
    setTimeout(() => { if (!r) $('amountInput').focus(); }, 100);
  }
  function closeModal() { $('recordModal').classList.remove('show'); editingId = null; }
  function updateTypeSwitch() {
    document.querySelectorAll('.type-btn').forEach(b => b.classList.toggle('active', b.dataset.type === modalType));
  }
  function renderCategoryGrid() {
    const cats = getCats(modalType);
    if (!cats.some(c => c.id === selectedCat)) selectedCat = cats[0].id;
    $('categoryGrid').innerHTML = cats.map(c =>
      `<div class="cat-option ${c.id === selectedCat ? 'selected' : ''}" data-id="${c.id}">
        <div class="cat-emoji" style="background:${c.color}">${c.emoji}</div>
        <div class="cat-name">${esc(c.name)}</div>
      </div>`
    ).join('');
    $('categoryGrid').querySelectorAll('.cat-option').forEach(el => {
      el.addEventListener('click', () => {
        selectedCat = el.dataset.id;
        $('categoryGrid').querySelectorAll('.cat-option').forEach(o => o.classList.toggle('selected', o.dataset.id === selectedCat));
      });
    });
  }
  function saveRecord() {
    const amount = parseFloat($('amountInput').value);
    if (!amount || amount <= 0) { toast('请输入有效金额'); $('amountInput').focus(); return; }
    const date = $('dateInput').value || todayStr();
    const note = $('noteInput').value.trim();
    if (editingId) {
      const r = records.find(x => x.id === editingId);
      Object.assign(r, { type: modalType, amount, catId: selectedCat, date, note });
      toast('已更新');
    } else {
      records.push({ id: uid(), type: modalType, amount, catId: selectedCat, date, note, createdAt: Date.now() });
      toast('已记录');
    }
    // 如果记录的月份不是当前月，跳到那个月
    if (getMonthKey(date) !== currentMonth) currentMonth = getMonthKey(date);
    saveRecords();
    closeModal();
    renderAll();
  }
  function deleteRecord() {
    if (!editingId) return;
    showConfirm('删除记录', '确认删除这笔记录？', () => {
      records = records.filter(r => r.id !== editingId);
      saveRecords(); closeModal(); renderAll(); toast('已删除');
    }, true);
  }

  /* ========== CSV 导出 / 导入 ========== */
  function exportCSV() {
    if (records.length === 0) { toast('暂无数据可导出'); return; }
    const rows = [['日期','类型','分类','金额','备注']];
    const sorted = [...records].sort((a, b) => a.date.localeCompare(b.date));
    sorted.forEach(r => {
      const cat = findCat(r.type, r.catId);
      rows.push([r.date, r.type === 'expense' ? '支出' : '收入', cat.name, r.amount.toFixed(2), r.note || '']);
    });
    const csv = '\uFEFF' + rows.map(row => row.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(',')).join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `记账本_${todayStr()}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast(`已导出 ${records.length} 笔记录`);
  }

  function parseCSVLine(line) {
    const result = [];
    let cur = '', inQuote = false;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (c === '"') {
        if (inQuote && line[i+1] === '"') { cur += '"'; i++; }
        else inQuote = !inQuote;
      } else if (c === ',' && !inQuote) { result.push(cur); cur = ''; }
      else cur += c;
    }
    result.push(cur);
    return result;
  }
  function importCSV(file) {
    const reader = new FileReader();
    reader.onload = (e) => {
      let text = e.target.result.replace(/^\uFEFF/, '');
      const lines = text.split(/\r?\n/).filter(l => l.trim());
      if (lines.length < 2) { toast('文件为空或格式错误'); return; }
      const header = parseCSVLine(lines[0]);
      if (header[0] !== '日期' || header[1] !== '类型') { toast('CSV 格式不匹配'); return; }
      let added = 0;
      const existingIds = new Set(records.map(r => r.id));
      const existingKeys = new Set(records.map(r => `${r.date}|${r.type}|${r.amount}|${r.note}`));
      for (let i = 1; i < lines.length; i++) {
        const cols = parseCSVLine(lines[i]);
        if (cols.length < 4) continue;
        const date = cols[0].trim();
        const type = cols[1].trim() === '收入' ? 'income' : 'expense';
        const catName = cols[2].trim();
        const amount = parseFloat(cols[3]);
        const note = (cols[4] || '').trim();
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !amount || amount <= 0) continue;
        const key = `${date}|${type}|${amount}|${note}`;
        if (existingKeys.has(key)) continue; // 去重
        const cats = getCats(type);
        let cat = cats.find(c => c.name === catName);
        if (!cat) {
          cat = { id: 'custom_' + uid(), name: catName, emoji: '📌', color: '#f0f1f5' };
          cats.push(cat);
        }
        const id = uid();
        if (existingIds.has(id)) continue;
        records.push({ id, type, amount, catId: cat.id, date, note, createdAt: Date.now() + i });
        existingKeys.add(key);
        added++;
      }
      saveCats(); saveRecords(); renderAll();
      toast(`成功导入 ${added} 笔记录`);
    };
    reader.readAsText(file, 'UTF-8');
  }

  /* ========== 页面切换 ========== */
  function switchPage(page) {
    document.querySelectorAll('.page').forEach(p => p.classList.toggle('active', p.id === 'page-' + page));
    document.querySelectorAll('.tab-item').forEach(t => t.classList.toggle('active', t.dataset.page === page));
    if (page === 'stats') renderStats();
    if (page === 'settings') renderSettings();
    window.scrollTo(0, 0);
  }

  /* ========== 总渲染 ========== */
  function renderAll() {
    $('monthLabel').textContent = monthLabel(currentMonth);
    renderList();
    const activePage = document.querySelector('.page.active')?.id;
    if (activePage === 'page-stats') renderStats();
    if (activePage === 'page-settings') renderSettings();
  }

  /* ========== 事件绑定 ========== */
  function bindEvents() {
    $('prevMonth').addEventListener('click', () => { currentMonth = shiftMonth(currentMonth, -1); renderAll(); });
    $('nextMonth').addEventListener('click', () => { currentMonth = shiftMonth(currentMonth, 1); renderAll(); });

    document.querySelectorAll('.tab-item').forEach(t => t.addEventListener('click', () => switchPage(t.dataset.page)));

    $('addBtn').addEventListener('click', () => openModal());
    $('modalClose').addEventListener('click', closeModal);
    $('recordModal').addEventListener('click', e => { if (e.target === $('recordModal')) closeModal(); });
    $('saveBtn').addEventListener('click', saveRecord);
    $('deleteBtn').addEventListener('click', deleteRecord);

    document.querySelectorAll('.type-btn').forEach(b => b.addEventListener('click', () => {
      modalType = b.dataset.type;
      updateTypeSwitch();
      renderCategoryGrid();
    }));

    $('confirmCancel').addEventListener('click', closeConfirm);
    $('confirmOk').addEventListener('click', () => { const cb = confirmCb; closeConfirm(); if (cb) cb(); });
    $('confirmOverlay').addEventListener('click', e => { if (e.target === $('confirmOverlay')) closeConfirm(); });

    $('exportBtn').addEventListener('click', exportCSV);
    $('importBtn').addEventListener('click', () => $('importFile').click());
    $('importFile').addEventListener('change', e => {
      if (e.target.files[0]) importCSV(e.target.files[0]);
      e.target.value = '';
    });

    $('clearBtn').addEventListener('click', () => {
      showConfirm('清空数据', `将删除全部 ${records.length} 笔记录，且无法恢复。建议先导出备份。确认清空？`, () => {
        records = []; saveRecords(); renderAll(); toast('数据已清空');
      }, true);
    });

    $('catTypeToggle').addEventListener('click', e => {
      catManageType = catManageType === 'expense' ? 'income' : 'expense';
      e.target.dataset.type = catManageType;
      e.target.textContent = catManageType === 'expense' ? '支出' : '收入';
    });
    $('addCatBtn').addEventListener('click', () => {
      const name = $('newCatInput').value.trim();
      if (!name) { toast('请输入分类名称'); return; }
      const cats = getCats(catManageType);
      if (cats.some(c => c.name === name)) { toast('分类已存在'); return; }
      if (cats.length >= 20) { toast('分类数量已达上限'); return; }
      cats.push({ id: 'custom_' + uid(), name, emoji: '📌', color: '#f0f1f5' });
      $('newCatInput').value = '';
      saveCats(); renderCatManage(); toast('分类已添加');
    });
    $('newCatInput').addEventListener('keydown', e => { if (e.key === 'Enter') $('addCatBtn').click(); });

    // 回车保存
    $('amountInput').addEventListener('keydown', e => { if (e.key === 'Enter') saveRecord(); });
  }

  /* ========== Service Worker ========== */
  function registerSW() {
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('sw.js').catch(() => {});
      });
    }
  }

  /* ========== 初始化 ========== */
  function init() {
    loadData();
    currentMonth = getMonthKey(todayStr());
    bindEvents();
    renderAll();
    registerSW();
  }

  init();
})();

// =========================================
// EXPENSE TRACKER - script.js
// Dữ liệu lưu trong localStorage, không cần backend
// =========================================

// =========================================
// 1. DATA MANAGEMENT - Quản lý dữ liệu
// =========================================

// Lấy dữ liệu từ localStorage, trả về mảng rỗng nếu chưa có
function getTransactions() {
  return JSON.parse(localStorage.getItem('txs') || '[]');
}

// Lưu mảng giao dịch vào localStorage
function saveTransactions(txs) {
  localStorage.setItem('txs', JSON.stringify(txs));
}

// Lấy ngân sách tháng
function getBudget() {
  return parseFloat(localStorage.getItem('budget') || '0');
}

// Lưu ngân sách
function saveBudget(val) {
  localStorage.setItem('budget', val);
}

// Lấy thu nhập tháng
function getIncome() {
  return parseFloat(localStorage.getItem('income') || '0');
}

// Lưu thu nhập
function saveIncome(val) {
  localStorage.setItem('income', val);
}

// Lưu giao dịch gần nhất để hỗ trợ tính năng "lặp lại"
function saveLastTx(tx) {
  localStorage.setItem('lastTx', JSON.stringify(tx));
}

function getLastTx() {
  const v = localStorage.getItem('lastTx');
  return v ? JSON.parse(v) : null;
}

// =========================================
// 2. HELPERS - Các hàm tiện ích
// =========================================

// Chuyển chuỗi tiền tệ linh hoạt → số nguyên
// Hỗ trợ: "25k", "25.000", "25000", "25tr", "3,5tr"
function parseMoney(str) {
  if (!str) return NaN;
  let s = str.toString().toLowerCase().trim();
  // Bỏ khoảng trắng và dấu phẩy định dạng
  s = s.replace(/\s/g, '').replace(/,/g, '.');
  // Xử lý hậu tố "tr" (triệu) và "k" (nghìn)
  if (/tr$/.test(s)) return Math.round(parseFloat(s.replace('tr', '')) * 1_000_000);
  if (/k$/.test(s))  return Math.round(parseFloat(s.replace('k', '')) * 1_000);
  // Bỏ dấu chấm dùng làm phân cách hàng nghìn (25.000 → 25000)
  // Nếu có nhiều hơn 1 dấu chấm, bỏ tất cả
  const dots = (s.match(/\./g) || []).length;
  if (dots > 1) s = s.replace(/\./g, '');
  // Một dấu chấm: nếu phần thập phân đúng 3 chữ số → phân cách nghìn
  else if (dots === 1) {
    const parts = s.split('.');
    if (parts[1].length === 3) s = s.replace('.', '');
  }
  return parseFloat(s);
}

// Format số → chuỗi tiền tệ VND
function fmtMoney(n) {
  if (isNaN(n) || n === null || n === undefined) return '—';
  return n.toLocaleString('vi-VN') + ' ₫';
}

// Lấy ngày hôm nay dạng YYYY-MM-DD
function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

// Lấy tháng hiện tại dạng YYYY-MM
function thisMonthStr() {
  return new Date().toISOString().slice(0, 7);
}

// Lấy tháng trước dạng YYYY-MM
function lastMonthStr() {
  const d = new Date();
  d.setMonth(d.getMonth() - 1);
  return d.toISOString().slice(0, 7);
}

// Sinh id ngẫu nhiên
function genId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

// Hiển thị toast thông báo
function showToast(msg, duration = 2200) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(el._timer);
  el._timer = setTimeout(() => el.classList.remove('show'), duration);
}

// Danh mục → emoji icon
const CAT_ICONS = {
  'Ăn uống': '🍜',
  'Cafe / Trà sữa': '☕',
  'Đi lại': '🚗',
  'Học tập': '📚',
  'Mua sắm': '🛍️',
  'Giải trí': '🎮',
  'Sức khỏe': '💊',
  'Điện nước': '💡',
  'Tụ tập': '🎉',
  'Khác': '📦',
};

// Danh mục → màu hex cho chart
const CAT_COLORS = {
  'Ăn uống': '#f97316',
  'Cafe / Trà sữa': '#a855f7',
  'Đi lại': '#3b82f6',
  'Học tập': '#10b981',
  'Mua sắm': '#ec4899',
  'Giải trí': '#f59e0b',
  'Sức khỏe': '#ef4444',
  'Điện nước': '#6366f1',
  'Tụ tập': '#14b8a6',
  'Khác': '#8b5cf6',
};

// =========================================
// 3. CORE FUNCTIONS - Thêm / Xóa giao dịch
// =========================================

// Thêm 1 giao dịch mới
function addTransaction(amount, category, note, date) {
  if (!amount || isNaN(amount) || amount <= 0) {
    showToast('⚠️ Số tiền không hợp lệ!');
    return false;
  }
  const tx = { id: genId(), amount, category, note: note || '', date: date || todayStr() };
  const txs = getTransactions();
  txs.unshift(tx); // Thêm vào đầu mảng (mới nhất lên đầu)
  saveTransactions(txs);
  saveLastTx(tx);
  renderAll();
  showToast(`✅ Đã lưu: ${fmtMoney(amount)} — ${category}`);
  return true;
}

// Xóa 1 giao dịch theo id
function deleteTransaction(id) {
  const txs = getTransactions().filter(t => t.id !== id);
  saveTransactions(txs);
  renderAll();
  showToast('🗑️ Đã xóa giao dịch');
}

// =========================================
// 4. RENDER KPIs - Hiển thị số liệu tổng quan
// =========================================

function renderKPI() {
  const txs = getTransactions();
  const today = todayStr();
  const month = thisMonthStr();
  const budget = getBudget();

  // Tổng chi tiêu hôm nay
  const todayTotal = txs
    .filter(t => t.date === today)
    .reduce((s, t) => s + t.amount, 0);

  // Tổng chi tiêu tháng này
  const monthTotal = txs
    .filter(t => t.date.startsWith(month))
    .reduce((s, t) => s + t.amount, 0);

  document.getElementById('kpiToday').textContent = fmtMoney(todayTotal);
  document.getElementById('kpiMonth').textContent = fmtMoney(monthTotal);
  document.getElementById('kpiBudget').textContent = budget > 0 ? fmtMoney(budget) : 'Chưa đặt';

  // Còn lại
  const remainEl = document.getElementById('kpiRemain');
  const kpiRemainCard = remainEl.closest('.kpi-card');
  if (budget > 0) {
    const remain = budget - monthTotal;
    remainEl.textContent = fmtMoney(Math.abs(remain));
    if (remain < 0) {
      remainEl.textContent = '-' + fmtMoney(Math.abs(remain));
      kpiRemainCard.classList.add('over-budget');
      remainEl.style.color = 'var(--red)';
    } else {
      kpiRemainCard.classList.remove('over-budget');
      remainEl.style.color = 'var(--green)';
    }
  } else {
    remainEl.textContent = '—';
    kpiRemainCard.classList.remove('over-budget');
    remainEl.style.color = '';
  }

  // Progress bar
  renderProgressBar(monthTotal, budget);
  renderAlerts(monthTotal, budget);
  renderSuggestion(monthTotal, budget);
}

// Render thanh tiến trình ngân sách
function renderProgressBar(monthTotal, budget) {
  const fill = document.getElementById('budgetProgressFill');
  const pct = document.getElementById('budgetPercent');
  const label = document.getElementById('budgetProgressLabel');

  if (budget <= 0) {
    fill.style.width = '0%';
    pct.textContent = '—';
    label.textContent = 'Chưa đặt ngân sách';
    return;
  }

  const ratio = monthTotal / budget;
  const pctVal = Math.min(ratio * 100, 100);
  fill.style.width = pctVal.toFixed(1) + '%';
  pct.textContent = (ratio * 100).toFixed(1) + '%';
  label.textContent = fmtMoney(monthTotal) + ' / ' + fmtMoney(budget);

  fill.classList.remove('warn', 'over');
  if (ratio >= 1) fill.classList.add('over');
  else if (ratio >= 0.8) fill.classList.add('warn');
}

// Render cảnh báo ngân sách
function renderAlerts(monthTotal, budget) {
  const area = document.getElementById('alertArea');
  area.innerHTML = '';
  if (budget <= 0) return;

  const ratio = monthTotal / budget;
  if (ratio >= 1) {
    area.innerHTML += `<div class="alert alert-danger">🚨 Bạn đã vượt ngân sách tháng! Đã tiêu hơn ${fmtMoney(monthTotal - budget)}.</div>`;
  } else if (ratio >= 0.8) {
    area.innerHTML += `<div class="alert alert-warn">⚠️ Bạn đã dùng ${(ratio * 100).toFixed(0)}% ngân sách. Hãy chi tiêu cẩn thận hơn!</div>`;
  } else if (ratio <= 0.3) {
    area.innerHTML += `<div class="alert alert-success">🎉 Tuyệt vời! Bạn chỉ mới dùng ${(ratio * 100).toFixed(0)}% ngân sách.</div>`;
  }
}

// Render gợi ý chi tiêu / tiết kiệm
function renderSuggestion(monthTotal, budget) {
  const box = document.getElementById('suggestionBox');
  const income = getIncome();
  let html = '';

  // Ngày trong tháng
  const now = new Date();
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const dayOfMonth = now.getDate();
  const daysLeft = daysInMonth - dayOfMonth;

  if (budget > 0) {
    const remain = budget - monthTotal;
    if (remain > 0 && daysLeft > 0) {
      const dailyBudget = remain / daysLeft;
      html += `💡 Còn <strong>${daysLeft} ngày</strong> trong tháng. Bạn có thể chi tối đa <strong>${fmtMoney(Math.floor(dailyBudget))}/ngày</strong> để không vượt ngân sách.<br>`;
    }
  }

  if (income > 0) {
    const savingsTarget = income * 0.2; // Khuyến nghị tiết kiệm 20% thu nhập
    const maxSpend = income - savingsTarget;
    html += `🏦 Với thu nhập <strong>${fmtMoney(income)}</strong>, nên tiết kiệm ít nhất <strong>${fmtMoney(savingsTarget)}</strong> (20%) và chi tiêu tối đa <strong>${fmtMoney(maxSpend)}</strong>/tháng.`;
  }

  box.innerHTML = html;
}

// =========================================
// 5. RENDER TRANSACTIONS - Danh sách giao dịch
// =========================================

function renderTransactions() {
  const month = document.getElementById('filterMonth').value || thisMonthStr();
  const cat   = document.getElementById('filterCat').value;

  let txs = getTransactions().filter(t => t.date.startsWith(month));
  if (cat) txs = txs.filter(t => t.category === cat);

  const list = document.getElementById('txList');

  if (txs.length === 0) {
    list.innerHTML = '<div class="tx-empty">Không có giao dịch nào trong khoảng thời gian này. 🌿</div>';
    return;
  }

  list.innerHTML = txs.map(t => {
    const icon = CAT_ICONS[t.category] || '📦';
    const noteHtml = t.note ? `<span class="tx-note"> · ${t.note}</span>` : '';
    // Escape HTML để tránh XSS
    const safeNote = t.note.replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const safeNoteHtml = t.note ? `<span class="tx-note"> · ${safeNote}</span>` : '';
    return `
      <div class="tx-item" data-id="${t.id}">
        <div class="tx-cat-badge cat-${CSS.escape(t.category)}">${icon}</div>
        <div class="tx-body">
          <div class="tx-top">
            <span class="tx-cat-name">${t.category}</span>
            ${safeNoteHtml}
          </div>
          <div class="tx-date">${formatDate(t.date)}</div>
        </div>
        <div class="tx-amount">−${fmtMoney(t.amount)}</div>
        <button class="tx-delete" title="Xóa" onclick="deleteTransaction('${t.id}')">✕</button>
      </div>
    `;
  }).join('');
}

// Format ngày YYYY-MM-DD → "Thứ X, DD/MM/YYYY"
function formatDate(str) {
  const d = new Date(str + 'T00:00:00');
  const days = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
  return `${days[d.getDay()]}, ${d.getDate().toString().padStart(2,'0')}/${(d.getMonth()+1).toString().padStart(2,'0')}/${d.getFullYear()}`;
}

// =========================================
// 6. RENDER CHARTS - Biểu đồ
// =========================================

// Lưu tham chiếu chart để destroy trước khi tạo lại
let _chartPie = null, _chartBar = null, _chartCompare = null;

function renderCharts() {
  const month = document.getElementById('filterMonth').value || thisMonthStr();
  const txs = getTransactions().filter(t => t.date.startsWith(month));

  // --- Biểu đồ tròn: theo danh mục ---
  const catTotals = {};
  txs.forEach(t => { catTotals[t.category] = (catTotals[t.category] || 0) + t.amount; });
  const catKeys = Object.keys(catTotals);

  if (_chartPie) _chartPie.destroy();
  const ctxPie = document.getElementById('chartPie').getContext('2d');
  _chartPie = new Chart(ctxPie, {
    type: 'doughnut',
    data: {
      labels: catKeys.map(k => `${CAT_ICONS[k] || ''} ${k}`),
      datasets: [{
        data: catKeys.map(k => catTotals[k]),
        backgroundColor: catKeys.map(k => CAT_COLORS[k] || '#8b5cf6'),
        borderWidth: 2,
        borderColor: '#fff',
        hoverOffset: 6,
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { position: 'right', labels: { font: { family: 'Be Vietnam Pro', size: 12 }, boxWidth: 14, padding: 10 } },
        tooltip: {
          callbacks: {
            label: (ctx) => ` ${ctx.label}: ${fmtMoney(ctx.raw)} (${((ctx.raw / txs.reduce((s,t)=>s+t.amount,0))*100).toFixed(1)}%)`
          }
        }
      }
    }
  });

  // --- Biểu đồ cột: chi tiêu theo ngày ---
  const [year, mon] = month.split('-').map(Number);
  const daysInMonth = new Date(year, mon, 0).getDate();
  const dayLabels = Array.from({ length: daysInMonth }, (_, i) => (i + 1).toString());
  const dayTotals = Array(daysInMonth).fill(0);
  txs.forEach(t => {
    const day = parseInt(t.date.slice(8, 10)) - 1;
    dayTotals[day] += t.amount;
  });

  if (_chartBar) _chartBar.destroy();
  const ctxBar = document.getElementById('chartBar').getContext('2d');
  _chartBar = new Chart(ctxBar, {
    type: 'bar',
    data: {
      labels: dayLabels,
      datasets: [{
        label: 'Chi tiêu (₫)',
        data: dayTotals,
        backgroundColor: '#1a6cff33',
        borderColor: '#1a6cff',
        borderWidth: 1.5,
        borderRadius: 4,
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: {
        y: {
          ticks: { callback: v => (v >= 1000 ? (v/1000).toFixed(0)+'k' : v), font: { size: 11 } },
          grid: { color: '#f1f5f9' }
        },
        x: { ticks: { font: { size: 10 } }, grid: { display: false } }
      }
    }
  });

  // --- Biểu đồ so sánh 2 tháng gần nhất ---
  renderCompareChart(month);
}

function renderCompareChart(currentMonth) {
  const [y, m] = currentMonth.split('-').map(Number);
  const prevDate = new Date(y, m - 2, 1);
  const prevMonth = `${prevDate.getFullYear()}-${String(prevDate.getMonth()+1).padStart(2,'0')}`;

  const allTxs = getTransactions();
  const cats = Object.keys(CAT_ICONS);

  const currentData = cats.map(c =>
    allTxs.filter(t => t.date.startsWith(currentMonth) && t.category === c).reduce((s,t)=>s+t.amount, 0)
  );
  const prevData = cats.map(c =>
    allTxs.filter(t => t.date.startsWith(prevMonth) && t.category === c).reduce((s,t)=>s+t.amount, 0)
  );

  if (_chartCompare) _chartCompare.destroy();
  const ctxComp = document.getElementById('chartCompare').getContext('2d');
  _chartCompare = new Chart(ctxComp, {
    type: 'bar',
    data: {
      labels: cats.map(c => (CAT_ICONS[c] || '') + ' ' + c),
      datasets: [
        { label: `Tháng ${m}`, data: currentData, backgroundColor: '#1a6cff99', borderColor: '#1a6cff', borderWidth: 1.5, borderRadius: 4 },
        { label: `Tháng ${prevDate.getMonth()+1}`, data: prevData, backgroundColor: '#10b98166', borderColor: '#10b981', borderWidth: 1.5, borderRadius: 4 },
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { labels: { font: { family: 'Be Vietnam Pro', size: 12 }, boxWidth: 14 } } },
      scales: {
        y: { ticks: { callback: v => (v >= 1000 ? (v/1000).toFixed(0)+'k' : v), font: { size: 11 } }, grid: { color: '#f1f5f9' } },
        x: { ticks: { font: { size: 10 }, maxRotation: 30 }, grid: { display: false } }
      }
    }
  });
}

// =========================================
// 7. RENDER INSIGHTS - Nhận xét thông minh
// =========================================

function renderInsights() {
  const txs = getTransactions();
  const month = thisMonthStr();
  const prevMonth = lastMonthStr();
  const budget = getBudget();

  const monthTxs = txs.filter(t => t.date.startsWith(month));
  const prevMonthTxs = txs.filter(t => t.date.startsWith(prevMonth));
  const monthTotal = monthTxs.reduce((s,t) => s + t.amount, 0);
  const prevTotal = prevMonthTxs.reduce((s,t) => s + t.amount, 0);

  const insights = [];

  // Chưa ghi hôm nay
  const todayTxs = txs.filter(t => t.date === todayStr());
  if (todayTxs.length === 0) {
    insights.push({ type: 'warn', text: '📝 Hôm nay bạn chưa ghi khoản chi nào. Đừng quên ghi lại nhé!' });
  }

  // Danh mục tiêu nhiều nhất
  if (monthTxs.length > 0) {
    const catTotals = {};
    monthTxs.forEach(t => { catTotals[t.category] = (catTotals[t.category] || 0) + t.amount; });
    const topCat = Object.entries(catTotals).sort((a,b) => b[1]-a[1])[0];
    if (topCat) {
      insights.push({ type: 'info', text: `📊 Bạn đang tiêu nhiều nhất vào <strong>${topCat[0]}</strong> — ${fmtMoney(topCat[1])} tháng này.` });
    }
  }

  // So sánh với tháng trước
  if (prevTotal > 0) {
    const diff = monthTotal - prevTotal;
    if (diff > 0) {
      insights.push({ type: 'warn', text: `📈 Tháng này bạn chi tiêu <strong>nhiều hơn</strong> tháng trước ${fmtMoney(diff)}.` });
    } else {
      insights.push({ type: 'good', text: `📉 Tốt lắm! Tháng này bạn chi tiêu <strong>ít hơn</strong> tháng trước ${fmtMoney(Math.abs(diff))}.` });
    }
  }

  // Vượt ngân sách
  if (budget > 0) {
    const ratio = monthTotal / budget;
    if (ratio >= 1) {
      insights.push({ type: 'danger', text: `🚨 Chi tiêu tháng này đã <strong>vượt ngân sách</strong> ${fmtMoney(monthTotal - budget)}.` });
    } else if (ratio >= 0.8) {
      insights.push({ type: 'warn', text: `⚠️ Chi tiêu tháng này đã vượt <strong>${(ratio*100).toFixed(0)}%</strong> ngân sách.` });
    }
  }

  // Không có giao dịch tháng này
  if (monthTxs.length === 0) {
    insights.push({ type: 'info', text: '🌱 Tháng này chưa có khoản chi nào được ghi. Bắt đầu theo dõi từ hôm nay!' });
  }

  const list = document.getElementById('insightsList');
  if (insights.length === 0) {
    list.innerHTML = '<div class="insight-item good">✨ Mọi thứ đều ổn! Tiếp tục duy trì thói quen tốt nhé.</div>';
    return;
  }

  list.innerHTML = insights.map(i =>
    `<div class="insight-item ${i.type === 'warn' ? 'warn' : i.type === 'good' ? 'good' : i.type === 'danger' ? 'danger' : ''}">${i.text}</div>`
  ).join('');
}

// =========================================
// 8. RENDER REPEAT LAST - Giao dịch gần nhất
// =========================================

function renderRepeatLast() {
  const last = getLastTx();
  const area = document.getElementById('repeatLastArea');
  const label = document.getElementById('repeatLastLabel');
  if (last) {
    area.style.display = 'block';
    label.textContent = `${CAT_ICONS[last.category] || ''} ${last.category} — ${fmtMoney(last.amount)}${last.note ? ' (' + last.note + ')' : ''}`;
  } else {
    area.style.display = 'none';
  }
}

// =========================================
// 9. MASTER RENDER - Gọi tất cả hàm render
// =========================================

function renderAll() {
  renderKPI();
  renderTransactions();
  renderCharts();
  renderInsights();
  renderRepeatLast();
}

// =========================================
// 10. EVENT LISTENERS - Gắn sự kiện
// =========================================

document.addEventListener('DOMContentLoaded', () => {

  // Đặt ngày mặc định hôm nay
  document.getElementById('inputDate').value = todayStr();

  // Đặt filter tháng mặc định
  document.getElementById('filterMonth').value = thisMonthStr();

  // Điền giá trị ngân sách / thu nhập hiện tại nếu có
  const budget = getBudget();
  if (budget > 0) document.getElementById('inputBudget').value = budget.toLocaleString('vi-VN');
  const income = getIncome();
  if (income > 0) document.getElementById('inputIncome').value = income.toLocaleString('vi-VN');

  // Render lần đầu
  renderAll();

  // --- Nút lưu giao dịch thủ công ---
  document.getElementById('btnSave').addEventListener('click', () => {
    const rawAmount = document.getElementById('inputAmount').value;
    const amount = parseMoney(rawAmount);
    const category = document.getElementById('inputCategory').value;
    const note = document.getElementById('inputNote').value.trim();
    const date = document.getElementById('inputDate').value || todayStr();

    if (addTransaction(amount, category, note, date)) {
      // Reset form sau khi lưu thành công
      document.getElementById('inputAmount').value = '';
      document.getElementById('inputNote').value = '';
      document.getElementById('inputDate').value = todayStr();
    }
  });

  // Cho phép bấm Enter trong ô số tiền để lưu nhanh
  document.getElementById('inputAmount').addEventListener('keydown', e => {
    if (e.key === 'Enter') document.getElementById('btnSave').click();
  });

  // --- Các nút preset (nhập nhanh) ---
  document.querySelectorAll('.preset-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const amount = parseInt(btn.dataset.amount);
      const cat    = btn.dataset.cat;
      const note   = btn.dataset.note;
      addTransaction(amount, cat, note, todayStr());
    });
  });

  // --- Nút lặp lại giao dịch gần nhất ---
  document.getElementById('btnRepeatLast').addEventListener('click', () => {
    const last = getLastTx();
    if (last) {
      addTransaction(last.amount, last.category, last.note, todayStr());
    }
  });

  // --- Đặt ngân sách ---
  document.getElementById('btnSetBudget').addEventListener('click', () => {
    const val = parseMoney(document.getElementById('inputBudget').value);
    if (isNaN(val) || val <= 0) { showToast('⚠️ Ngân sách không hợp lệ!'); return; }
    saveBudget(val);
    renderAll();
    showToast(`💰 Đã đặt ngân sách: ${fmtMoney(val)}`);
  });

  // --- Đặt thu nhập ---
  document.getElementById('btnSetIncome').addEventListener('click', () => {
    const val = parseMoney(document.getElementById('inputIncome').value);
    if (isNaN(val) || val <= 0) { showToast('⚠️ Thu nhập không hợp lệ!'); return; }
    saveIncome(val);
    renderAll();
    showToast(`💵 Đã cập nhật thu nhập: ${fmtMoney(val)}`);
  });

  // --- Bộ lọc ---
  document.getElementById('filterMonth').addEventListener('change', renderAll);
  document.getElementById('filterCat').addEventListener('change', renderTransactions);

  // --- Xuất CSV ---
  document.getElementById('btnExportCSV').addEventListener('click', exportCSV);

  // --- Xóa toàn bộ dữ liệu (hỏi 3 lần) ---
  document.getElementById('btnClearAll').addEventListener('click', () => {
    if (!confirm('⚠️ Lần 1/3: Bạn có chắc muốn xóa TẤT CẢ dữ liệu không?')) return;
    if (!confirm('⚠️ Lần 2/3: Hành động này KHÔNG THỂ hoàn tác. Tiếp tục?')) return;
    if (!confirm('⚠️ Lần cuối (3/3): Xác nhận xóa toàn bộ dữ liệu chi tiêu?')) return;
    localStorage.clear();
    document.getElementById('inputBudget').value = '';
    document.getElementById('inputIncome').value = '';
    renderAll();
    showToast('🗑️ Đã xóa toàn bộ dữ liệu!', 3000);
  });
});

// =========================================
// 11. EXPORT CSV - Xuất dữ liệu
// =========================================

function exportCSV() {
  const txs = getTransactions();
  if (txs.length === 0) { showToast('⚠️ Chưa có dữ liệu để xuất!'); return; }

  const header = ['Ngày', 'Số tiền (VND)', 'Danh mục', 'Ghi chú'];
  const rows = txs.map(t => [
    t.date,
    t.amount,
    t.category,
    `"${t.note.replace(/"/g, '""')}"` // Escape dấu nháy kép trong ghi chú
  ]);

  // Thêm BOM UTF-8 để Excel đọc được tiếng Việt
  const bom = '\uFEFF';
  const csv = bom + [header, ...rows].map(r => r.join(',')).join('\n');

  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `chi-tieu-${thisMonthStr()}.csv`;
  a.click();
  URL.revokeObjectURL(url);
  showToast(`📥 Đã xuất ${txs.length} giao dịch!`);
}

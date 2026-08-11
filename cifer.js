const $ = selector => document.querySelector(selector);
const API_BASE = ['vhqled.com','www.vhqled.com'].includes(location.hostname) ? 'https://int.daquang.workers.dev' : '';
const state = { page: 1, total: 0, pageSize: 50, busy: false };
const clean = value => String(value ?? '').trim();
const escapeHtml = value => clean(value).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const statusName = row => clean(row.statusName) || ({R:'Có hiệu lực',P:'Tạm dừng nhập khẩu',P1:'Tạm dừng nhập khẩu',X:'Đã hủy',Z:'Thu hồi'}[row.status] || '—');
function setStatus(text, busy = false) { $('#statusText').textContent = text; $('#dot').style.background = busy ? '#e4a16f' : '#79d2a9'; }
function render(rows) {
  $('#tableBody').innerHTML = rows.map((row, index) => `<tr data-index="${index}"><td>${escapeHtml(row.registerTypeName)}</td><td class="code">${escapeHtml(row.regCo)}</td><td class="code">${escapeHtml(row.orgNo)}</td><td><b>${escapeHtml(row.enterpriseName)}</b></td><td>${escapeHtml(row.enterpriseAddress || row.province)}</td><td>${escapeHtml(row.startDate || '—')} → ${escapeHtml(row.endDate || '—')}</td><td><span class="cifer-status status-${escapeHtml(row.status)}">${escapeHtml(statusName(row))}</span></td></tr>`).join('');
  [...$('#tableBody').rows].forEach(row => row.onclick = () => showDetail(rows[Number(row.dataset.index)]));
  $('#message').style.display = rows.length ? 'none' : 'block';
  if (!rows.length) $('#message').textContent = 'Không có hồ sơ phù hợp.';
}
function showDetail(row) {
  const fields = [['Nhóm sản phẩm', row.registerTypeName],['Mã đăng ký Trung Quốc', row.regCo],['Mã đăng ký tại Việt Nam', row.orgNo],['Quốc gia', row.countryName],['Doanh nghiệp', row.enterpriseName],['Địa chỉ sản xuất', row.enterpriseAddress],['Tỉnh / khu vực', row.province],['Hiệu lực', `${row.startDate || '—'} → ${row.endDate || '—'}`],['Trạng thái', statusName(row)]];
  $('#detailTitle').textContent = clean(row.enterpriseName) || clean(row.regCo);
  $('#detailGrid').innerHTML = fields.map(([label,value]) => `<div><small>${escapeHtml(label)}</small><span>${escapeHtml(value || '—')}</span></div>`).join('');
  $('#detailDialog').showModal();
}
async function search(page = 1) {
  if (state.busy) return;
  state.busy = true; state.page = Math.max(page, 1); setStatus('Đang tải CIFER…', true);
  $('#message').style.display = 'block'; $('#message').textContent = 'Đang kết nối nguồn chính thức…';
  const payload = Object.fromEntries(new FormData($('#searchForm')).entries());
  state.pageSize = Number(payload.pageSize) || 50; payload.offset = (state.page - 1) * state.pageSize;
  try {
    const response = await fetch(`${API_BASE}/api/cifer/search`, { method:'POST', headers:{'content-type':'application/json'}, body:JSON.stringify(payload) });
    const data = await response.json();
    if (!response.ok || !data.ok) throw new Error(data.message || 'Không thể tải dữ liệu CIFER');
    const rows = data.data?.rows || []; state.total = Number(data.data?.total || 0); render(rows);
    $('#summary').textContent = `Trang ${state.page} · ${rows.length} hồ sơ · Tổng nguồn ${state.total.toLocaleString('vi-VN')}`;
    $('#pageInfo').textContent = `Trang ${state.page}`; $('#prevBtn').disabled = state.page <= 1; $('#nextBtn').disabled = state.page * state.pageSize >= state.total;
    setStatus('Đã đồng bộ');
  } catch (error) { render([]); $('#message').style.display = 'block'; $('#message').textContent = error.message; $('#summary').textContent = 'Tải dữ liệu thất bại'; setStatus('Lỗi kết nối'); }
  finally { state.busy = false; }
}
$('#searchForm').onsubmit = event => { event.preventDefault(); search(1); };
$('#resetBtn').onclick = () => { $('#searchForm').reset(); render([]); $('#summary').textContent = 'Chưa tải dữ liệu'; };
$('#prevBtn').onclick = () => search(state.page - 1); $('#nextBtn').onclick = () => search(state.page + 1);
$('#closeDetail').onclick = () => $('#detailDialog').close();
search(1);

const $ = (s) => document.querySelector(s);
const state = { rows: [], filtered: [], total: 0, page: 1, busy: false, request: 0 };
const ROW_HEIGHT=72,OVERSCAN=12,WINDOW_ROWS=60;
const defaultColumns = [
  ['country','Quốc gia'],['product','Sản phẩm'],['overseasOfficialRegNo','Mã nước ngoài'],['chinaRegNo','Mã Trung Quốc'],['corpNameEn','Doanh nghiệp (EN)'],['corpNameMo','Tên địa phương'],['corpType','Loại DN'],['validFrom','Hiệu lực từ'],['validTo','Hiệu lực đến'],['status','Trạng thái'],['view','Chi tiết']
];
let columns = JSON.parse(localStorage.getItem('chinaport-columns') || 'null') || defaultColumns.map(([key]) => ({key, visible:true}));

const labels = Object.fromEntries(defaultColumns);
const clean = value => String(value ?? '').replace(/\n+$/g,'').trim();
const fmtDate = value => clean(value).slice(0,10) || '—';
const statusLabel = value => value === '1' ? 'Còn hiệu lực' : value === '2' ? 'Tạm dừng' : clean(value) || '—';
function cell(row,key){
  const map={country:()=>`${clean(row.countryNameEn)}\n${clean(row.countryNameCn)}`,product:()=>`${clean(row.prodCategoryNameEn)}\n${clean(row.prodNameEn)||clean(row.prodNameCn)}`,corpType:()=>clean(row.corpTypeNameEn)||clean(row.corpTypeNameCn),validFrom:()=>fmtDate(row.validFrom),validTo:()=>fmtDate(row.validTo),status:()=>statusLabel(row.regState)};
  return map[key]?map[key]():clean(row[key]);
}
function setStatus(text,busy=false){$('#statusText').textContent=text;$('#dot').style.background=busy?'#e4a16f':'#79d2a9'}
function saveColumns(){localStorage.setItem('chinaport-columns',JSON.stringify(columns))}
function renderColumns(){
  const list=$('#columnList');list.innerHTML='';
  columns.forEach((col,index)=>{const item=document.createElement('div');item.draggable=true;item.dataset.index=index;item.innerHTML=`<input type="checkbox" ${col.visible?'checked':''}> ${labels[col.key]}`;item.querySelector('input').onchange=e=>{col.visible=e.target.checked;saveColumns();renderTable()};item.ondragstart=e=>e.dataTransfer.setData('text/plain',index);item.ondragover=e=>e.preventDefault();item.ondrop=e=>{e.preventDefault();const from=Number(e.dataTransfer.getData('text/plain'));const [moved]=columns.splice(from,1);columns.splice(index,0,moved);saveColumns();renderColumns();renderTable()};list.append(item)});
}
function renderTable(){
  const active=columns.filter(c=>c.visible), head=$('#tableHead'),body=$('#tableBody');head.innerHTML='';body.innerHTML='';
  active.forEach(c=>{const th=document.createElement('th');th.textContent=labels[c.key];head.append(th)});
  renderVirtualRows();
  $('#message').style.display=state.filtered.length?'none':'block';
  if(!state.filtered.length && state.rows.length)$('#message').textContent='Không có dòng nào khớp bộ lọc nhanh.';
}
function spacerRow(height,colspan){const tr=document.createElement('tr');tr.className='virtual-spacer';const td=document.createElement('td');td.colSpan=colspan;td.style.height=`${height}px`;td.style.padding='0';td.style.border='0';tr.append(td);return tr}
function renderVirtualRows(){
  const body=$('#tableBody'),wrap=$('#tableWrap'),active=columns.filter(c=>c.visible);body.innerHTML='';if(!state.filtered.length)return;
  const start=Math.max(0,Math.floor(wrap.scrollTop/ROW_HEIGHT)-OVERSCAN),end=Math.min(state.filtered.length,start+WINDOW_ROWS+OVERSCAN*2);
  if(start)body.append(spacerRow(start*ROW_HEIGHT,active.length));
  state.filtered.slice(start,end).forEach(row=>{const tr=document.createElement('tr');tr.className='data-row';active.forEach(c=>{const td=document.createElement('td');const content=document.createElement('div');content.className='cell-content';if(c.key==='view'){const b=document.createElement('button');b.className='view';b.textContent='Xem';b.onclick=()=>showDetail(row);content.append(b)}else{const value=cell(row,c.key)||'—';content.textContent=value;content.title=value;if(c.key.includes('RegNo'))td.className='code'}td.append(content);tr.append(td)});body.append(tr)});
  if(end<state.filtered.length)body.append(spacerRow((state.filtered.length-end)*ROW_HEIGHT,active.length));
}
function applyLive(){const q=$('#liveFilter').value.toLocaleLowerCase('vi').trim();state.filtered=!q?state.rows:state.rows.filter(r=>Object.values(r).some(v=>clean(v).toLocaleLowerCase('vi').includes(q)));$('#tableWrap').scrollTop=0;$('#summary').textContent=`Hiển thị ${state.filtered.length}/${state.rows.length} dòng đã tải · Tổng nguồn ${state.total.toLocaleString('vi-VN')}`;renderTable()}
function xmlEscape(value){return clean(value).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[char]))}
function exportXls(){
  if(!state.filtered.length){setStatus('Không có dữ liệu để xuất');return}
  const active=columns.filter(c=>c.visible&&c.key!=='view');
  const header=active.map(c=>`<Cell ss:StyleID="Header"><Data ss:Type="String">${xmlEscape(labels[c.key])}</Data></Cell>`).join('');
  const rows=state.filtered.map(row=>`<Row>${active.map(c=>`<Cell><Data ss:Type="String">${xmlEscape(cell(row,c.key)||'—')}</Data></Cell>`).join('')}</Row>`).join('');
  const xml=`<?xml version="1.0"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"><Styles><Style ss:ID="Header"><Font ss:Bold="1"/><Interior ss:Color="#DDEBF7" ss:Pattern="Solid"/></Style></Styles><Worksheet ss:Name="China Port"><Table><Row>${header}</Row>${rows}</Table></Worksheet></Workbook>`;
  const blob=new Blob(['\ufeff',xml],{type:'application/vnd.ms-excel;charset=utf-8'}),link=document.createElement('a');link.href=URL.createObjectURL(blob);link.download=`china-port-${new Date().toISOString().slice(0,10)}-${state.filtered.length}-dong.xls`;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(link.href),1000);setStatus(`Đã xuất ${state.filtered.length} dòng`)
}
async function search(page=1){
  const request=++state.request;state.busy=true;state.page=page;setStatus('Đang tải…',true);$('#message').style.display='block';$('#message').textContent='Đang kết nối China Port…';
  const formData=new FormData($('#searchForm')),payload=Object.fromEntries(formData.entries());const corpTypes=[...document.querySelectorAll('#corpTypeOptions input:checked')].map(input=>input.value);if(corpTypes.length)payload.corpTypeCode=corpTypes.join('|');payload.pageNum=page;
  try{const res=await fetch('/api/search',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});const data=await res.json();if(request!==state.request)return;if(!res.ok||data.code!==200)throw new Error(data.message||'Không thể tải dữ liệu');state.rows=data.data?.rows||[];state.total=Number(data.data?.total||0);$('#liveFilter').value='';applyLive();setStatus('Đã đồng bộ');}
  catch(e){if(request!==state.request)return;state.rows=[];state.filtered=[];state.total=0;renderTable();$('#message').style.display='block';$('#message').textContent=e.message;$('#summary').textContent='Tải dữ liệu thất bại';setStatus('Lỗi kết nối')}
  finally{if(request!==state.request)return;state.busy=false;const size=Number(payload.pageSize);$('#pageInfo').textContent=`Trang ${state.page}`;$('#prevBtn').disabled=state.page<=1;$('#nextBtn').disabled=state.page*size>=state.total}
}
function showDetail(row){const fields=[['Quốc gia',cell(row,'country')],['Tỉnh / bang',`${clean(row.provinceNameEn)} ${clean(row.provinceNameCn)}`],['Mã nước ngoài',row.overseasOfficialRegNo],['Mã Trung Quốc',row.chinaRegNo],['Doanh nghiệp (EN)',row.corpNameEn],['Tên địa phương',row.corpNameMo],['Địa chỉ',row.corpAddrNameEn||row.corpAddrNameMo],['Loại sản phẩm',row.prodTypeNameEn],['Nhóm sản phẩm',row.prodCategoryNameEn],['Tên sản phẩm',row.prodNameEn||row.prodNameCn],['Tên Latin',row.prodNameLa],['Loại doanh nghiệp',row.corpTypeNameEn],['Hiệu lực',`${fmtDate(row.validFrom)} → ${fmtDate(row.validTo)}`],['Trạng thái',statusLabel(row.regState)]];$('#detailTitle').textContent=clean(row.corpNameEn)||clean(row.chinaRegNo);const grid=$('#detailGrid');grid.className='detail-grid';grid.innerHTML='';fields.forEach(([k,v])=>{const d=document.createElement('div');const s=document.createElement('small');s.textContent=k;const x=document.createElement('span');x.textContent=clean(v)||'—';d.append(s,x);grid.append(d)});$('#detailDialog').showModal()}
async function loadCountries(){try{const res=await fetch('/api/countries');const json=await res.json();(json.data||[]).forEach(c=>{const o=document.createElement('option');o.value=c.countryCode;o.textContent=`[${c.countryIso}] ${c.countryNameEn} · ${c.countryNameCn}`;$('#countryCode').append(o)})}catch{$('#countryCode').innerHTML='<option value="">Không tải được danh sách quốc gia</option>'}}
function updateCorpTypeLabel(){const checked=[...document.querySelectorAll('#corpTypeOptions input:checked')];$('#corpTypeToggle').textContent=!checked.length?'Tất cả loại doanh nghiệp':checked.length===1?checked[0].dataset.label:`Đã chọn ${checked.length} loại`}
async function loadCorpTypes(){try{const res=await fetch('/api/params?level=corp');const json=await res.json();const box=$('#corpTypeOptions');(json.data||[]).forEach(c=>{const label=document.createElement('label'),input=document.createElement('input'),text=document.createElement('span');input.type='checkbox';input.value=c.corpTypeCode;input.dataset.label=clean(c.corpTypeNameEn);text.textContent=`${clean(c.corpTypeNameEn)} · ${clean(c.corpTypeNameCn)}`;input.onchange=e=>{updateCorpTypeLabel();scheduleSearch(e)};label.append(input,text);box.append(label)})}catch{$('#corpTypeOptions').textContent='Không tải được loại doanh nghiệp'}}
let liveTimer;function scheduleSearch(event){clearTimeout(liveTimer);liveTimer=setTimeout(()=>search(1),event?.target?.tagName==='SELECT'?150:650)}
let scrollFrame;$('#tableWrap').onscroll=()=>{if(scrollFrame)return;scrollFrame=requestAnimationFrame(()=>{scrollFrame=null;renderVirtualRows()})};$('#corpTypeToggle').onclick=()=>{const panel=$('#corpTypeOptions'),open=panel.classList.toggle('hidden');$('#corpTypeToggle').setAttribute('aria-expanded',String(!open))};document.addEventListener('click',e=>{if(!$('#corpTypeMulti').contains(e.target)){$('#corpTypeOptions').classList.add('hidden');$('#corpTypeToggle').setAttribute('aria-expanded','false')}});$('#searchForm').onsubmit=e=>{e.preventDefault();clearTimeout(liveTimer);search(1)};$('#searchForm').addEventListener('input',scheduleSearch);$('#searchForm').addEventListener('change',scheduleSearch);$('#resetBtn').onclick=()=>{$('#searchForm').reset();document.querySelectorAll('#corpTypeOptions input').forEach(input=>input.checked=false);updateCorpTypeLabel();$('#liveFilter').value='';scheduleSearch()};$('#liveFilter').oninput=applyLive;$('#clearLive').onclick=()=>{$('#liveFilter').value='';applyLive()};$('#exportBtn').onclick=exportXls;$('#columnsBtn').onclick=()=>$('#columnPanel').classList.toggle('hidden');$('#prevBtn').onclick=()=>search(state.page-1);$('#nextBtn').onclick=()=>search(state.page+1);$('#detailDialog .close').onclick=()=>$('#detailDialog').close();renderColumns();renderTable();loadCountries();loadCorpTypes();

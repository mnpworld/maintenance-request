/* ============================= RENDER: HEADER / NAV ============================= */
function roleOptionList(){
  const opts = [];
  state.allowedRoles.forEach(r => {
    if(r === 'tech' && state.techIdentities.length > 1){
      state.techIdentities.forEach((name, i) => { opts.push({ value:`tech|${i}`, label:`${ROLES.tech.icon} ${ROLES.tech.label} — ${name}` }); });
    } else if(r === 'tech'){
      const name = state.techIdentities[0];
      opts.push({ value:'tech|0', label:`${ROLES.tech.icon} ${ROLES.tech.label}` + (name ? ` — ${name}` : '') });
    } else { opts.push({ value:r, label:`${ROLES[r].icon} ${ROLES[r].label}` }); }
  });
  return opts;
}
function currentRoleValue(){
  if(state.role === 'tech'){
    const idx = state.techIdentities.indexOf(state.myTechName);
    return `tech|${idx >= 0 ? idx : 0}`;
  }
  return state.role;
}
function setRole(value){
  const [key, idxStr] = String(value).split('|');
  if(!state.allowedRoles.includes(key)) return;
  state.role = key; state.ui.actionFor=null; state.ui.actionType=null; state.ui.actionNote='';
  if(key === 'tech') state.myTechName = state.techIdentities[parseInt(idxStr, 10) || 0] || '';
  if(state.view==='settings' && state.role!=='admin') state.view='list';
  render();
}
function setView(v){ if(v==='settings' && state.role!=='admin') return; state.view = v; render(); }
function renderHeader(){
  const roleOpts = roleOptionList(); const curVal = currentRoleValue();
  const roleUi = roleOpts.length > 1
    ? `<select onchange="setRole(this.value)">${roleOpts.map(o => `<option value="${o.value}" ${curVal===o.value?'selected':''}>${o.label}</option>`).join('')}</select>`
    : `<span class="mono">${roleOpts[0] ? roleOpts[0].label : ''}</span>`;
  return `
  <header class="topbar"><div class="brand"><div class="logo">🛠</div><div><h1>ระบบแจ้งซ่อมเครื่องจักร</h1><div class="sub">Maintenance Work Order System</div></div></div>
    <div class="role-select"><span>บทบาทปัจจุบัน:</span>${roleUi}</div></header>
  <nav class="tabs">
    <button class="${state.view==='new'?'active':''}" onclick="setView('new')">➕ ใบคำร้อง/ใบแจ้งซ่อม</button>
    <button class="${state.view==='list'||state.view==='detail'?'active':''}" onclick="setView('list')">📋 รายการแจ้งซ่อม</button>
    <button class="${state.view==='notif'?'active':''}" onclick="setView('notif')">🔔 การแจ้งเตือน${unreadCountForRole(state.role)>0?`<span class="badge">${unreadCountForRole(state.role)}</span>`:''}</button>
    ${state.role==='admin' ? `<button class="${state.view==='settings'?'active':''}" onclick="setView('settings')">⚙️ ตั้งค่าข้อมูลหลัก</button>` : ''}
  </nav>`;
}

/* ============================= RENDER: NEW REQUEST ============================= */
function renderNew(){
  const f = state.form;
  const deptButtons = state.config.departments.map(d => `<button class="dept-btn ${f.dept===d.code?'selected':''}" onclick="selectDept('${d.code}')">${d.code}<span class="full-name">${escapeHtml(d.name)}</span></button>`).join('');
  let machineSection = '';
  if(f.dept){
    if(f.machineCode){
      machineSection = `<div class="selected-machine"><span><b class="mono">${escapeHtml(f.machineCode)}</b> — ${escapeHtml(f.machineName)}</span><button onclick="clearMachine()">เปลี่ยนเครื่อง</button></div>`;
    } else {
      const results = filteredMachines();
      const dropdown = state.showMachineDropdown ? `<div class="search-results">${results.length ? results.map(m=>`<div class="search-item" onclick="pickMachine('${m.code}', '${escapeHtml(m.name).replace(/'/g,"\\'")}')"><b class="code">${escapeHtml(m.code)}</b> — ${escapeHtml(m.name)}</div>`).join('') : `<div class="search-item" style="color:var(--slate)">ไม่พบรหัสเครื่องจักรของแผนก ${f.dept} — เพิ่มได้ที่หน้าตั้งค่า</div>`}</div>` : '';
      machineSection = `<div class="search-wrap"><input class="input" data-fid="machineSearch" placeholder="พิมพ์ค้นหารหัสหรือชื่อเครื่องจักรในแผนก ${f.dept}..." value="${escapeHtml(f.machineSearch)}" oninput="updateFormField('machineSearch', this.value)" onfocus="if(!state.showMachineDropdown){ state.showMachineDropdown=true; render(); }">${dropdown}</div>`;
    }
  } else machineSection = `<div style="color:var(--slate-light); font-size:13px;">กรุณาเลือกแผนกก่อน เพื่อกรองรหัสเครื่องจักรของแผนกนั้น</div>`;
  const photoThumbs = f.photos.map((p,i) => `<div class="photo-thumb"><img src="${p}"><button class="rm" onclick="removePhoto(${i})">✕</button></div>`).join('');
  return `
  <h2 class="view-title">ใบคำร้อง / ใบแจ้งซ่อม</h2>
  <p class="view-sub">กรอกรายละเอียดใบคำร้อง/ใบแจ้งซ่อม ระบบจะออกเลขที่เอกสารและแจ้งเตือนผู้อนุมัติให้อัตโนมัติ</p>
  <div class="card">
    <div class="field"><label class="field-label">1. เลือกแผนกที่ต้องการแจ้งซ่อม <span class="req-star">*</span></label><div class="dept-grid">${deptButtons}</div></div>
    <div class="docnum-box"><span class="doc-chip">${previewDocNumber(f.dept)}</span><span class="hint">เลขที่เอกสาร (รันอัตโนมัติตามแผนกที่เลือก — ยืนยันเมื่อกดส่ง)</span></div>
    <div class="field"><label class="field-label">2. ประเภทเอกสาร <span class="req-star">*</span></label><select class="input" onchange="updateFormField('docType', this.value)"><option value="">-- เลือกประเภทเอกสาร --</option><option value="request" ${f.docType==='request'?'selected':''}>1. ใบคำร้อง</option><option value="repair" ${f.docType==='repair'?'selected':''}>2. ใบแจ้งซ่อม</option></select></div>
    <div class="field"><label class="field-label">3. รหัสเครื่องจักร <span class="req-star">*</span></label>${machineSection}</div>
    <div class="field"><label class="field-label">4. อาการ / สาเหตุที่ต้องการแจ้งซ่อม <span class="req-star">*</span></label><textarea class="input" data-fid="cause" placeholder="อธิบายอาการเสีย หรือสาเหตุที่พบ..." oninput="updateFormField('cause', this.value)">${escapeHtml(f.cause)}</textarea></div>
    <div class="field"><label class="field-label">แนบรูปภาพประกอบ (สูงสุด 5 รูป)</label><label class="photo-drop" for="photoInput">📷 แตะเพื่อเลือกรูปภาพ หรือถ่ายภาพใหม่</label><input id="photoInput" type="file" accept="image/*" multiple style="display:none" onchange="handlePhotoInput(this.files)"><div class="photo-thumbs">${photoThumbs}</div></div>
    <div class="grid-2"><div class="field"><label class="field-label">5. วันที่ต้องการใช้งาน <span class="req-star">*</span></label><input class="input" data-fid="neededDate" type="date" value="${f.neededDate}" oninput="updateFormField('neededDate', this.value)"></div><div class="field"><label class="field-label">ชื่อผู้แจ้ง <span class="req-star">*</span></label><input class="input" data-fid="requestedBy" type="text" placeholder="ชื่อ-นามสกุล" value="${escapeHtml(f.requestedBy)}" oninput="updateFormField('requestedBy', this.value)"></div></div>
    <button class="btn btn-primary btn-block" onclick="submitOrder()">📨 ส่งเอกสาร</button>
  </div>`;
}

/* ============================= RENDER: LIST ============================= */
function renderList(){
  const deptOpts = ['ALL', ...state.config.departments.map(d=>d.code)];
  let orders = state.orders.filter(o => (state.filterStatus==='ALL' || o.status===state.filterStatus) && (state.filterDept==='ALL' || o.department===state.filterDept));
  const cards = orders.map(o => {
    const meta = STATUS_META[o.status];
    return `<div class="order-card" style="border-left-color:${meta.color}"><div class="order-top"><div><span class="doc-chip" style="font-size:14px; padding:3px 9px;">${o.docNumber}</span><span style="margin-left:8px; font-weight:600; color:var(--navy);">${o.department}</span>${o.docType ? `<span style="margin-left:8px; font-size:11.5px; color:var(--slate);">${DOC_TYPES[o.docType]||''}</span>` : ''}</div><span class="status-pill" style="color:${meta.color}; background:${meta.bg};">${meta.label}</span></div><div class="order-body"><div><b class="mono">${escapeHtml(o.machineCode)}</b> — ${escapeHtml(o.machineName)}</div><div class="cause">${escapeHtml(o.cause.length>90 ? o.cause.slice(0,90)+'…' : o.cause)}</div><div class="order-meta">ผู้แจ้ง: ${escapeHtml(o.requestedBy)} • ต้องการใช้งาน: ${fmtDate(o.neededDate)} • แจ้งเมื่อ ${fmtDateTime(o.createdAt)}</div></div><div class="order-actions"><button class="btn btn-outline btn-sm" onclick="openDetail('${o.id}')">ดูรายละเอียด →</button></div></div>`;
  }).join('');
  return `<h2 class="view-title">รายการแจ้งซ่อม</h2><p class="view-sub">ทั้งหมด ${state.orders.length} รายการ</p><div class="filters"><select onchange="state.filterDept=this.value; render();">${deptOpts.map(d=>`<option value="${d}" ${state.filterDept===d?'selected':''}>${d==='ALL'?'ทุกแผนก':d}</option>`).join('')}</select><select onchange="state.filterStatus=this.value; render();"><option value="ALL" ${state.filterStatus==='ALL'?'selected':''}>ทุกสถานะ</option>${Object.keys(STATUS_META).map(s=>`<option value="${s}" ${state.filterStatus===s?'selected':''}>${STATUS_META[s].label}</option>`).join('')}</select></div>${orders.length ? cards : `<div class="empty-state"><div class="big">🗒️</div>ยังไม่มีใบแจ้งซ่อมตามเงื่อนไขที่เลือก</div>`}`;
}

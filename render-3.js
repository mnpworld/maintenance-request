/* ============================= RENDER: NOTIFICATIONS ============================= */
async function markAllRead(){
  state.notifications.forEach(n => { if(state.role==='admin' || n.toRole===state.role) n.read = true; });
  await storeSet('notifications', state.notifications); render();
}
function renderNotif(){
  const mine = state.role === 'admin' ? state.notifications : state.notifications.filter(n => n.toRole === state.role);
  const items = mine.map(n => `<div class="notif-item ${n.read?'':'unread'}"><div class="notif-icon">🔔</div><div><div class="notif-text">${state.role==='admin' ? `<span class="status-pill" style="color:#6b7785; background:#eef0f2; margin-right:6px;">${ROLES[n.toRole] ? ROLES[n.toRole].label : n.toRole}</span>` : ''}<b class="mono">${n.docNumber}</b> — ${escapeHtml(n.message)}</div><div class="notif-time">${fmtDateTime(n.createdAt)}</div></div></div>`).join('');
  return `<h2 class="view-title">การแจ้งเตือน — ${ROLES[state.role].label}</h2><p class="view-sub">${state.role==='admin' ? 'การแจ้งเตือนในระบบของทุกบทบาทรวมกัน' : 'การแจ้งเตือนในระบบสำหรับบทบาทนี้'} (พร้อมส่งต่อไปยัง LINE หากตั้งค่า Webhook ไว้ในหน้าตั้งค่า)</p>${mine.length ? `<div style="margin-bottom:12px;"><button class="btn btn-outline btn-sm" onclick="markAllRead()">ทำเครื่องหมายว่าอ่านแล้วทั้งหมด</button></div>` : ''}${mine.length ? items : `<div class="empty-state"><div class="big">📭</div>ยังไม่มีการแจ้งเตือนสำหรับบทบาทนี้</div>`}`;
}

/* ============================= RENDER: SETTINGS ============================= */
function renderSettings(){
  const webhookRoleOpts = ['fm','gm','maint','tech','requester'].map(r=>`<option value="${r}">${ROLES[r].label}</option>`).join('');
  const webhookRows = ['fm','gm','maint','tech','requester'].map(r => `<tr><td>${ROLES[r].label}</td><td class="mono" style="word-break:break-all;">${state.config.lineWebhooks[r] ? escapeHtml(state.config.lineWebhooks[r]) : '<span style="color:var(--slate-light)">ยังไม่ได้ตั้งค่า</span>'}</td></tr>`).join('');
  return `<h2 class="view-title">ตั้งค่าข้อมูลหลัก</h2><p class="view-sub">ข้อมูลหลักจัดการที่ Google Sheet ส่วนนี้ตั้งค่าเฉพาะของแอป</p>
  <div class="settings-section card"><h3>แผนก · เครื่องจักร · ช่าง</h3><p class="desc">แก้ไข เพิ่ม หรือลบข้อมูลได้โดยตรงที่ Google Sheet — เปลี่ยนแล้วเข้าแอปอัตโนมัติภายในไม่กี่วินาที</p><div class="summary-stats"><div class="stat"><div class="num">${state.config.departments.length}</div><div class="lbl">แผนก</div></div><div class="stat"><div class="num">${state.config.machines.length}</div><div class="lbl">เครื่องจักร</div></div><div class="stat"><div class="num">${state.config.technicians.length}</div><div class="lbl">ช่าง</div></div></div><div class="summary-link"><div class="txt">เปิด <b>ระบบแจ้งซ่อมเครื่องจักร - Database</b> เพื่อแก้ไข</div><a href="${SHEET_URL}" target="_blank" rel="noopener">เปิด Sheet →</a></div></div>
  <div class="settings-section card"><h3>การเชื่อมต่อแจ้งเตือน LINE</h3><details class="info-toggle"><summary>LINE Notify ปิดให้บริการแล้ว — อ่านเพิ่มเติม</summary><p class="desc" style="margin-top:-2px;">ปิดให้บริการตั้งแต่ 31 มี.ค. 2568 การส่งข้อความ LINE จริงในปัจจุบันต้องใช้ LINE Official Account + Messaging API ซึ่งต้องมีระบบหลังบ้าน (server) เก็บ token อย่างปลอดภัย — ไม่สามารถฝังไว้ในหน้าเว็บนี้ได้โดยตรง ระบบนี้จึงมี "การแจ้งเตือนในระบบ" ให้ใช้งานได้ทันที และมีช่อง Webhook URL ด้านล่างสำหรับต่อยอด: หากท่านตั้งค่า relay ผ่าน Google Apps Script / n8n / Make.com ที่รับ POST แล้วส่งต่อเข้า LINE Messaging API เอง ระบบจะยิงข้อมูลไปที่ URL นั้นให้อัตโนมัติทุกครั้งที่มีการเปลี่ยนสถานะ</p></details><table class="mini"><tr><th>บทบาท</th><th>Webhook URL</th></tr>${webhookRows}</table><div class="inline-form"><select class="input" onchange="state.ui.newWebhookRole=this.value">${webhookRoleOpts}</select><input class="input" data-fid="newWebhookUrl" placeholder="https://..." oninput="state.ui.newWebhookUrl=this.value"><button class="btn btn-outline btn-sm" onclick="saveWebhook()">บันทึก</button></div></div>
  <div class="settings-section card"><h3>รีเซ็ตข้อมูลระบบ</h3><p class="desc">ล้างใบแจ้งซ่อม เลขที่เอกสาร และการแจ้งเตือนทั้งหมด (ไม่กระทบแผนก/เครื่องจักร/ช่างใน Sheet)</p>${state.ui.resetConfirming ? `<div class="reject-box"><p style="margin:0 0 10px; color:var(--danger); font-weight:600;">คำเตือน: จะลบใบแจ้งซ่อม การแจ้งเตือน และเลขที่เอกสารทั้งหมดอย่างถาวร ไม่สามารถย้อนกลับได้ และมีผลกับผู้ใช้งานทุกคนทันที</p><label class="field-label">พิมพ์คำว่า "ล้างข้อมูล" เพื่อยืนยัน</label><input class="input" data-fid="resetConfirmText" value="${escapeHtml(state.ui.resetConfirmText)}" oninput="state.ui.resetConfirmText=this.value" placeholder="ล้างข้อมูล"><div class="order-actions" style="margin-top:10px;"><button class="btn btn-danger-outline btn-sm" onclick="confirmResetAllData()">ยืนยันล้างข้อมูลทั้งหมด</button><button class="btn btn-outline btn-sm" onclick="cancelResetConfirm()">ยกเลิก</button></div></div>` : `<button class="btn btn-danger-outline btn-sm" onclick="openResetConfirm()">ล้างข้อมูลทั้งหมด</button>`}</div>`;
}

/* ============================= MAIN RENDER ============================= */
function render(){
  const app = document.getElementById('app');
  if(state.authStatus === 'loading'){ app.innerHTML = `<div style="padding:60px; text-align:center; color:var(--slate);">กำลังตรวจสอบสิทธิ์ผู้ใช้งาน...</div>`; return; }
  if(state.authStatus === 'denied'){
    app.innerHTML = `<div style="padding:60px; text-align:center; color:var(--slate);"><div style="font-size:48px;">🔒</div><h2 style="color:var(--ink);">ยังไม่ได้รับสิทธิ์ใช้งาน</h2><p>บัญชี LINE นี้ยังไม่ได้ลงทะเบียนบทบาทในระบบ กรุณาติดต่อผู้ดูแลระบบเพื่อขอสิทธิ์การใช้งาน</p>${state.lineUserId ? `<p class="mono" style="font-size:12px;">LINE ID: ${escapeHtml(state.lineUserId)}</p>` : ''}</div>`; return;
  }
  if(!state.loaded){ app.innerHTML = `<div style="padding:60px; text-align:center; color:var(--slate);">กำลังโหลดระบบ...</div>`; return; }
  const active = document.activeElement;
  const fid = active && app.contains(active) ? active.getAttribute('data-fid') : null;
  const selStart = fid && 'selectionStart' in active ? active.selectionStart : null;
  const selEnd = fid && 'selectionEnd' in active ? active.selectionEnd : null;
  let body = '';
  if(state.view==='new') body = renderNew();
  else if(state.view==='list') body = renderList();
  else if(state.view==='detail') body = renderDetail();
  else if(state.view==='notif') body = renderNotif();
  else if(state.view==='settings') body = state.role==='admin' ? renderSettings() : renderList();
  const updateBanner = state.updateAvailable ? `<div class="update-banner">🔄 มีการอัปเดตระบบเวอร์ชันใหม่ — กรุณารีเฟรชหน้าเพื่อใช้งานเวอร์ชันล่าสุด <button class="btn btn-primary btn-sm" onclick="location.reload()">รีเฟรชตอนนี้</button></div>` : '';
  app.innerHTML = updateBanner + renderHeader() + `<main>${body}</main>`;
  if(fid){
    const restored = app.querySelector(`[data-fid="${fid}"]`);
    if(restored){ restored.focus(); if(selStart != null && restored.setSelectionRange){ try{ restored.setSelectionRange(selStart, selEnd); }catch(e){} } }
  }
}

/* ============================= LIVE POLLING (near real-time sync) ============================= */
async function pollForUpdates(){
  try{
    const [cfg, orders, notifs] = await Promise.all([storeGet('config'), storeGet('orders'), storeGet('notifications')]);
    let changed = false;
    if(cfg && JSON.stringify(cfg) !== JSON.stringify(state.config)){ state.config = cfg; changed = true; }
    if(orders && JSON.stringify(orders) !== JSON.stringify(state.orders)){ state.orders = orders; changed = true; }
    if(notifs && JSON.stringify(notifs) !== JSON.stringify(state.notifications)){ state.notifications = notifs; changed = true; }
    if(changed) render();
  }catch(e){}
}

async function checkForUpdate(){
  if(state.updateAvailable) return;
  try{
    const res = await fetch('core-1.js?_v=' + Date.now(), { cache:'no-store' });
    const text = await res.text();
    const m = text.match(/const APP_VERSION\s*=\s*'([^']+)'/);
    if(m && m[1] !== APP_VERSION){ state.updateAvailable = true; render(); }
  }catch(e){}
}

/* ============================= INIT ============================= */
(async function init(){
  await authenticate(); render();
  if(state.authStatus !== 'ok') return;
  await loadAll();
  const params = new URLSearchParams(location.search);
  const linkOrderId = params.get('order'); const linkRole = params.get('role');
  if(linkRole && state.allowedRoles.includes(linkRole)){
    state.role = linkRole;
    if(linkRole === 'tech') state.myTechName = state.techIdentities[0] || '';
  }
  if(linkOrderId && getOrder(linkOrderId)){
    history.replaceState(null, '', location.pathname); await openDetail(linkOrderId);
  } else render();
  setInterval(pollForUpdates, 3000);
  setInterval(checkForUpdate, 120000);
  document.addEventListener('visibilitychange', () => { if(!document.hidden) pollForUpdates(); });
})();

/* ============================= ORDER ACTIONS ============================= */
function filteredMachines(){
  const dept = state.form.dept;
  if(!dept) return [];
  const q = (state.form.machineSearch||'').trim().toLowerCase();
  return state.config.machines.filter(m => m.dept === dept &&
    (!q || m.code.toLowerCase().includes(q) || m.name.toLowerCase().includes(q)));
}

async function openDetail(id){
  state.selectedOrderId = id;
  state.view = 'detail';
  state.ui.actionFor = null; state.ui.actionType = null; state.ui.actionNote='';
  const photos = await storeGet('photos:'+id);
  state.detailPhotos = photos || [];
  let changed = false;
  state.notifications.forEach(n => { if(n.orderId === id && (state.role === 'admin' || n.toRole === state.role) && !n.read){ n.read = true; changed = true; } });
  if(changed) await storeSet('notifications', state.notifications);
  render();
}
function backToList(){ state.view='list'; state.selectedOrderId=null; render(); }
function getOrder(id){ return state.orders.find(o => o.id === id); }
async function persistOrders(){ await storeSet('orders', state.orders); }
function openActionBox(id, type){
  state.ui.actionFor = id; state.ui.actionType = type; state.ui.actionNote = ''; state.ui.resubmitPhotos = [];
  render();
}
function closeActionBox(){
  state.ui.actionFor = null; state.ui.actionType = null; state.ui.actionNote = ''; state.ui.resubmitPhotos = [];
  render();
}
async function handleResubmitPhotoInput(files){
  const remaining = 5 - state.ui.resubmitPhotos.length;
  if(remaining <= 0){ toast('แนบรูปได้สูงสุด 5 รูปต่อครั้ง', true); return; }
  const list = Array.from(files).slice(0, remaining);
  for(const f of list){
    if(!f.type.startsWith('image/')) continue;
    try{ const dataUrl = await resizeImageFile(f, 900); state.ui.resubmitPhotos.push(dataUrl); }
    catch(e){ console.error(e); }
  }
  render();
}
function removeResubmitPhoto(idx){ state.ui.resubmitPhotos.splice(idx,1); render(); }
function confirmAction(id){
  const o = getOrder(id); if(!o) return;
  const type = state.ui.actionType;
  const note = state.ui.actionNote.trim();
  if(type !== 'approve' && type !== 'verify_pass' && !note){ toast('กรุณาระบุหมายเหตุ', true); return; }
  if(o.status === 'PENDING_FM'){
    if(type==='approve') approveFm(id, note);
    else if(type==='reject') rejectFm(id, note);
    else if(type==='needinfo') needInfoFm(id, note);
  } else if(o.status === 'PENDING_GM'){
    if(type==='approve') approveGm(id, note);
    else if(type==='reject') rejectGm(id, note);
    else if(type==='needinfo') needInfoGm(id, note);
  } else if((o.status === 'NEEDS_INFO_FM' || o.status === 'NEEDS_INFO_GM') && type === 'resubmit'){
    resubmitInfo(id, note);
  } else if(o.status === 'PENDING_VERIFY' && (type === 'verify_pass' || type === 'verify_fail')){
    verifyRepair(id, type, note);
  }
}
async function approveFm(id, note){
  const o = getOrder(id); if(!o) return;
  const n = (note||'').trim();
  o.approvals.fm = { status:'approved', by: ROLES.fm.label, at: nowIso(), note: n };
  o.status = 'PENDING_GM';
  o.statusHistory.push({ status:'PENDING_GM', at: nowIso(), note:'ผู้จัดการโรงงานอนุมัติแล้ว' + (n ? ' — หมายเหตุ: ' + n : '') });
  await persistOrders();
  await pushNotification('gm', id, o.docNumber, `ใบแจ้งซ่อมแผนก ${o.department} ผ่านการอนุมัติของผู้จัดการโรงงานแล้ว รอการอนุมัติของท่าน`);
  toast('อนุมัติแล้ว ส่งต่อให้ผู้จัดการทั่วไป'); closeActionBox();
}
async function rejectFm(id, note){
  const o = getOrder(id); if(!o) return;
  const reason = (note||'').trim() || 'ไม่ระบุเหตุผล';
  o.approvals.fm = { status:'rejected', by: ROLES.fm.label, at: nowIso(), note: reason };
  o.status = 'REJECTED';
  o.statusHistory.push({ status:'REJECTED', at: nowIso(), note:'ผู้จัดการโรงงานไม่อนุมัติ: ' + reason });
  await persistOrders();
  await pushNotification('requester', id, o.docNumber, `ใบแจ้งซ่อมของท่านไม่ได้รับการอนุมัติจากผู้จัดการโรงงาน (${reason})`);
  toast('บันทึกการไม่อนุมัติแล้ว'); closeActionBox();
}
async function needInfoFm(id, note){
  const o = getOrder(id); if(!o) return;
  const msg = (note||'').trim(); o.status = 'NEEDS_INFO_FM';
  o.statusHistory.push({ status:'NEEDS_INFO_FM', at: nowIso(), note:'ผู้จัดการโรงงานขอข้อมูลเพิ่มเติม: ' + msg });
  await persistOrders();
  await pushNotification('requester', id, o.docNumber, `ผู้จัดการโรงงานต้องการข้อมูลเพิ่มเติมสำหรับใบแจ้งซ่อมของท่าน: ${msg}`);
  toast('ส่งคำขอข้อมูลเพิ่มเติมแล้ว'); closeActionBox();
}
async function approveGm(id, note){
  const o = getOrder(id); if(!o) return;
  const n = (note||'').trim();
  o.approvals.gm = { status:'approved', by: ROLES.gm.label, at: nowIso(), note: n };
  o.status = 'PENDING_ASSIGN';
  o.statusHistory.push({ status:'PENDING_ASSIGN', at: nowIso(), note:'ผู้จัดการทั่วไปอนุมัติแล้ว' + (n ? ' — หมายเหตุ: ' + n : '') });
  await persistOrders();
  await pushNotification('maint', id, o.docNumber, `ใบแจ้งซ่อมแผนก ${o.department} ผ่านการอนุมัติครบแล้ว กรุณามอบหมายช่างผู้รับผิดชอบ`);
  toast('อนุมัติแล้ว ส่งต่อให้ผู้จัดการแผนกซ่อมบำรุง'); closeActionBox();
}
async function rejectGm(id, note){
  const o = getOrder(id); if(!o) return;
  const reason = (note||'').trim() || 'ไม่ระบุเหตุผล';
  o.approvals.gm = { status:'rejected', by: ROLES.gm.label, at: nowIso(), note: reason };
  o.status = 'REJECTED';
  o.statusHistory.push({ status:'REJECTED', at: nowIso(), note:'ผู้จัดการทั่วไปไม่อนุมัติ: ' + reason });
  await persistOrders();
  await pushNotification('requester', id, o.docNumber, `ใบแจ้งซ่อมของท่านไม่ได้รับการอนุมัติจากผู้จัดการทั่วไป (${reason})`);
  toast('บันทึกการไม่อนุมัติแล้ว'); closeActionBox();
}
async function needInfoGm(id, note){
  const o = getOrder(id); if(!o) return;
  const msg = (note||'').trim(); o.status = 'NEEDS_INFO_GM';
  o.statusHistory.push({ status:'NEEDS_INFO_GM', at: nowIso(), note:'ผู้จัดการทั่วไปขอข้อมูลเพิ่มเติม: ' + msg });
  await persistOrders();
  await pushNotification('requester', id, o.docNumber, `ผู้จัดการทั่วไปต้องการข้อมูลเพิ่มเติมสำหรับใบแจ้งซ่อมของท่าน: ${msg}`);
  toast('ส่งคำขอข้อมูลเพิ่มเติมแล้ว'); closeActionBox();
}
async function resubmitInfo(id, note){
  const o = getOrder(id); if(!o) return;
  const msg = (note||'').trim(); const newPhotos = state.ui.resubmitPhotos || [];
  const backTo = o.status === 'NEEDS_INFO_FM' ? 'PENDING_FM' : 'PENDING_GM';
  o.status = backTo;
  o.statusHistory.push({ status: backTo, at: nowIso(), note:'ผู้แจ้งซ่อมส่งข้อมูลเพิ่มเติม: ' + msg + (newPhotos.length ? ` (แนบรูปเพิ่ม ${newPhotos.length} รูป)` : '') });
  if(newPhotos.length){
    const existing = (await storeGet('photos:'+id)) || []; const merged = existing.concat(newPhotos);
    await storeSet('photos:'+id, merged); o.photoCount = merged.length;
    if(state.selectedOrderId === id) state.detailPhotos = merged;
  }
  await persistOrders();
  await pushNotification(backTo==='PENDING_FM' ? 'fm' : 'gm', id, o.docNumber, `ผู้แจ้งซ่อมส่งข้อมูลเพิ่มเติมสำหรับใบแจ้งซ่อมแผนก ${o.department} แล้ว กรุณาตรวจสอบอีกครั้ง`);
  toast('ส่งข้อมูลเพิ่มเติมแล้ว รอการอนุมัติอีกครั้ง'); closeActionBox();
}
function addAssignTechRow(){ state.ui.assignTechs.push(''); render(); }
function removeAssignTechRow(i){ state.ui.assignTechs.splice(i,1); render(); }
function setAssignTech(i, v){ state.ui.assignTechs[i] = v; }
async function assignTechnician(id){
  const o = getOrder(id); if(!o) return;
  const techs = [...new Set(state.ui.assignTechs.filter(Boolean))];
  const startDate = state.ui.assignStartDate; const endDate = state.ui.assignEndDate;
  const receivedBy = (state.ui.assignReceivedBy||'').trim(); const executionPlan = state.ui.assignExecutionPlan;
  if(!receivedBy){ toast('กรุณาระบุชื่อผู้จัดการที่รับใบแจ้งซ่อม', true); return; }
  if(!startDate || !endDate){ toast('กรุณากำหนดวันเริ่มงานและวันที่คาดว่าจะเสร็จก่อนมอบหมายงาน', true); return; }
  if(endDate < startDate){ toast('วันที่คาดว่าจะเสร็จต้องไม่ก่อนวันเริ่มงาน', true); return; }
  if(!techs.length){ toast('กรุณาเลือกชื่อช่างผู้รับผิดชอบอย่างน้อย 1 คน', true); return; }
  if(!executionPlan){ toast('กรุณาเลือกการดำเนินงาน', true); return; }
  o.assignment = { technicians: techs, assignedBy: ROLES.maint.label, assignedAt: nowIso(), startDate, endDate, executionPlan, receivedByName: receivedBy };
  o.status = 'ASSIGNED';
  o.statusHistory.push({ status:'ASSIGNED', at: nowIso(), note:`รับใบแจ้งซ่อมโดย ${receivedBy} — มอบหมายงานให้ ${techs.join(', ')} (กำหนดงาน ${fmtDate(startDate)} - ${fmtDate(endDate)}) — การดำเนินงาน: ${EXECUTION_PLAN_META[executionPlan]}` });
  await persistOrders();
  await pushNotification('requester', id, o.docNumber, `งานซ่อมของท่านถูกมอบหมายให้ ${techs.join(', ')} แล้ว สถานะ: รอดำเนินการ`);
  for(const tech of techs){
    await tryLineWebhook(tech, `[${o.docNumber}] คุณได้รับมอบหมายงานซ่อม\nแผนก: ${o.department}\nเครื่องจักร: ${o.machineCode} — ${o.machineName}\nอาการ/รายละเอียด: ${o.cause}\nกำหนดงาน: ${fmtDate(startDate)} - ${fmtDate(endDate)}\n${orderDeepLink(o.id, 'tech')}`);
  }
  state.ui.assignTechs = ['']; state.ui.assignStartDate = ''; state.ui.assignEndDate = ''; state.ui.assignReceivedBy = ''; state.ui.assignExecutionPlan = '';
  toast('มอบหมายงานเรียบร้อย'); render();
}

/* ============================= MAINTENANCE RECORD (ผจก.แผนกซ่อมบำรุง) ============================= */
function openMaintRecord(id){
  const o = getOrder(id); if(!o) return;
  const mr = o.maintRecord;
  state.ui.maintRecordFor = id;
  state.ui.maintRecordCause = mr ? mr.causeAnalysis : '';
  state.ui.maintRecordOpinion = mr ? mr.inspectorOpinion : '';
  state.ui.maintRecordParts = (mr && mr.parts && mr.parts.length) ? mr.parts.map(p=>({...p})) : [emptyPartRow()];
  render();
}
function closeMaintRecord(){
  state.ui.maintRecordFor = null; state.ui.maintRecordCause=''; state.ui.maintRecordOpinion='';
  state.ui.maintRecordParts = [emptyPartRow()];
  render();
}
function addMaintPartRow(){ state.ui.maintRecordParts.push(emptyPartRow()); render(); }
function removeMaintPartRow(i){ state.ui.maintRecordParts.splice(i,1); render(); }
function setMaintPart(i, field, v){ state.ui.maintRecordParts[i][field] = v; }
async function saveMaintRecord(id){
  const o = getOrder(id); if(!o) return;
  const cause = state.ui.maintRecordCause.trim();
  const opinion = state.ui.maintRecordOpinion;
  if(!cause){ toast('กรุณาระบุผลการวิเคราะห์สาเหตุ/อาการที่ชำรุด', true); return; }
  if(!opinion){ toast('กรุณาเลือกความคิดเห็นของช่างผู้ตรวจสอบ', true); return; }
  const parts = state.ui.maintRecordParts
    .filter(p => p.name.trim())
    .map(p => ({ name:p.name.trim(), qty:p.qty.trim(), unit:p.unit.trim(), price:p.price.trim(), shop:p.shop.trim(), note:p.note.trim() }));
  o.maintRecord = { causeAnalysis: cause, inspectorOpinion: opinion, parts, updatedBy: ROLES.maint.label, updatedAt: nowIso() };
  o.statusHistory.push({ status:o.status, at: nowIso(), note:'ผู้จัดการแผนกซ่อมบำรุงบันทึกข้อมูลซ่อมบำรุง (วิเคราะห์สาเหตุ/รายการอะไหล่)' });
  await persistOrders();
  toast('บันทึกข้อมูลซ่อมบำรุงเรียบร้อย');
  closeMaintRecord();
}
async function startRepair(id){
  const o = getOrder(id); if(!o) return;
  o.status = 'IN_PROGRESS';
  const techLabel = assignedTechs(o).join(', ') || 'ช่าง';
  o.statusHistory.push({ status:'IN_PROGRESS', at: nowIso(), note: techLabel + ' เริ่มดำเนินการซ่อม' });
  await persistOrders();
  await pushNotification('requester', id, o.docNumber, `งานซ่อมของท่านสถานะ: กำลังซ่อม`);
  toast('อัปเดตสถานะ: กำลังซ่อม'); render();
}
async function finishRepair(id){
  const o = getOrder(id); if(!o) return;
  o.status = 'PENDING_VERIFY';
  o.statusHistory.push({ status:'PENDING_VERIFY', at: nowIso(), note:'ซ่อมเสร็จสิ้น รอผู้แจ้งซ่อมตรวจสอบการใช้งาน' });
  await persistOrders();
  await pushNotification('requester', id, o.docNumber, `งานซ่อมของท่านเสร็จสิ้นแล้ว กรุณาตรวจสอบการใช้งานเครื่องจักร`);
  toast('อัปเดตสถานะ: รอผู้แจ้งตรวจสอบผลการซ่อม'); render();
}

/* ============================= REQUESTER VERIFICATION (ตรวจสอบผลการซ่อม) ============================= */
async function verifyRepair(id, type, note){
  const o = getOrder(id); if(!o) return;
  const n = (note||'').trim();
  if(type === 'verify_pass'){
    o.status = 'DONE';
    o.verification = { result:'pass', by:o.requestedBy, at: nowIso(), note:n };
    o.statusHistory.push({ status:'DONE', at: nowIso(), note:'ผู้แจ้งซ่อมตรวจสอบแล้ว: ผ่าน ใช้งานได้ปกติ' + (n ? ' — หมายเหตุ: ' + n : '') });
    await persistOrders();
    await pushNotification('maint', id, o.docNumber, `ผู้แจ้งซ่อมตรวจสอบแล้ว งานซ่อมแผนก ${o.department} ผ่าน ปิดงานเรียบร้อย`);
    for(const tech of assignedTechs(o)){
      await tryLineWebhook(tech, `[${o.docNumber}] ผู้แจ้งซ่อมตรวจสอบแล้ว งานซ่อมของคุณผ่าน ปิดงานเรียบร้อย ขอบคุณสำหรับการซ่อม${n ? '\nหมายเหตุจากผู้แจ้ง: ' + n : ''}\n${orderDeepLink(o.id, 'tech')}`);
    }
    toast('ยืนยันผลการซ่อมเรียบร้อย ปิดงาน');
  } else {
    if(!n){ toast('กรุณาระบุสาเหตุที่ต้องซ่อมเพิ่มเติม', true); return; }
    o.status = 'ASSIGNED';
    o.verification = { result:'fail', by:o.requestedBy, at: nowIso(), note:n };
    o.verificationHistory = [...(o.verificationHistory||[]), o.verification];
    o.statusHistory.push({ status:'ASSIGNED', at: nowIso(), note:'ผู้แจ้งซ่อมตรวจสอบแล้ว: ไม่ผ่าน ต้องซ่อมเพิ่มเติม เนื่องจาก ' + n });
    await persistOrders();
    const techs = assignedTechs(o);
    await pushNotification('maint', id, o.docNumber, `ผู้แจ้งซ่อมตรวจสอบพบว่างานซ่อมแผนก ${o.department} ไม่ผ่าน ต้องซ่อมเพิ่มเติม เนื่องจาก ${n}`);
    for(const tech of techs){
      await tryLineWebhook(tech, `[${o.docNumber}] ผู้แจ้งซ่อมตรวจสอบพบว่างานซ่อมไม่ผ่าน ต้องดำเนินการซ่อมเพิ่มเติม\nสาเหตุ: ${n}\n${orderDeepLink(o.id, 'tech')}`);
    }
    toast('ส่งกลับเพื่อซ่อมเพิ่มเติมแล้ว');
  }
  closeActionBox();
}

/* ============================= SETTINGS ACTIONS ============================= */
async function saveWebhook(){
  const role = state.ui.newWebhookRole;
  const prevUrl = state.config.lineWebhooks[role];
  state.config.lineWebhooks[role] = state.ui.newWebhookUrl.trim();
  const ok = await storeSet('config', state.config);
  if(!ok){
    state.config.lineWebhooks[role] = prevUrl;
    toast('บันทึก Webhook ไม่สำเร็จ (เชื่อมต่อฐานข้อมูลไม่ได้) กรุณาลองใหม่อีกครั้ง', true);
    render(); return;
  }
  toast('บันทึก Webhook สำหรับ ' + ROLES[role].label + ' แล้ว'); render();
}
function openResetConfirm(){ state.ui.resetConfirming = true; state.ui.resetConfirmText = ''; render(); }
function cancelResetConfirm(){ state.ui.resetConfirming = false; state.ui.resetConfirmText = ''; render(); }
async function confirmResetAllData(){
  if(state.ui.resetConfirmText.trim() !== 'ล้างข้อมูล'){
    toast('กรุณาพิมพ์คำว่า "ล้างข้อมูล" ให้ตรงเพื่อยืนยัน', true); return;
  }
  state.ui.resetConfirming = false; state.ui.resetConfirmText = '';
  await resetAllData();
}
async function resetAllData(){
  state.counters = {}; state.orders = []; state.notifications = [];
  await storeSet('counters', state.counters);
  await storeSet('orders', state.orders); await storeSet('notifications', state.notifications);
  toast('ล้างข้อมูลระบบเรียบร้อย'); render();
}

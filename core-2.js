/* ============================= NOTIFICATIONS ============================= */
function orderDeepLink(orderId, role){
  return `${APP_URL}?order=${encodeURIComponent(orderId)}&role=${encodeURIComponent(role)}`;
}
async function pushNotification(toRole, orderId, docNumber, message){
  const n = { id: uid(), toRole, orderId, docNumber, message, createdAt: nowIso(), read:false };
  state.notifications.unshift(n);
  await storeSet('notifications', state.notifications);
  await tryLineWebhook(toRole, `[${docNumber}] ${message}\n${orderDeepLink(orderId, toRole)}`);
}
function unreadCountForRole(role){
  if(role === 'admin') return state.notifications.filter(n => !n.read).length;
  return state.notifications.filter(n => n.toRole === role && !n.read).length;
}

/* ============================= PHOTO HANDLING ============================= */
function resizeImageFile(file, maxW){
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = e => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxW / img.width);
        const w = Math.round(img.width * scale), h = Math.round(img.height * scale);
        const canvas = document.createElement('canvas');
        canvas.width = w; canvas.height = h;
        canvas.getContext('2d').drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.6));
      };
      img.onerror = reject;
      img.src = e.target.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}
async function handlePhotoInput(files){
  const remaining = 5 - state.form.photos.length;
  if(remaining <= 0){ toast('แนบรูปได้สูงสุด 5 รูปต่อใบแจ้งซ่อม', true); return; }
  const list = Array.from(files).slice(0, remaining);
  for(const f of list){
    if(!f.type.startsWith('image/')) continue;
    try{
      const dataUrl = await resizeImageFile(f, 900);
      state.form.photos.push(dataUrl);
    }catch(e){ console.error(e); }
  }
  render();
}

/* ============================= FORM ACTIONS ============================= */
function selectDept(code){
  state.form.dept = code;
  state.form.machineCode = ''; state.form.machineName=''; state.form.machineSearch='';
  render();
}
function updateFormField(field, value){
  state.form[field] = value;
  if(field === 'machineSearch'){ state.showMachineDropdown = true; }
  render();
}
function pickMachine(code, name){
  state.form.machineCode = code; state.form.machineName = name; state.form.machineSearch=''; state.showMachineDropdown=false;
  render();
}
function clearMachine(){
  state.form.machineCode=''; state.form.machineName=''; render();
}
function removePhoto(idx){
  state.form.photos.splice(idx,1); render();
}

async function submitOrder(){
  const f = state.form;
  if(!f.dept){ toast('กรุณาเลือกแผนก', true); return; }
  if(!f.docType){ toast('กรุณาเลือกประเภทเอกสาร', true); return; }
  if(!f.machineCode){ toast('กรุณาเลือกรหัสเครื่องจักร', true); return; }
  if(!f.cause || !f.cause.trim()){ toast('กรุณาระบุอาการ/สาเหตุที่ต้องการแจ้งซ่อม', true); return; }
  if(!f.neededDate){ toast('กรุณาระบุวันที่ต้องการใช้งาน', true); return; }
  if(!f.requestedBy || !f.requestedBy.trim()){ toast('กรุณาระบุชื่อผู้แจ้ง', true); return; }

  // re-fetch counters right before incrementing to reduce race window
  const freshCounters = await storeGet('counters');
  const counters = freshCounters || state.counters;
  const yy = yyNow();
  const deptCounters = { ...(counters[f.dept] || {}) };
  const next = (deptCounters[yy] || 0) + 1;
  deptCounters[yy] = next;
  const newCounters = { ...counters, [f.dept]: deptCounters };
  const docNumber = f.dept + String(next).padStart(3,'0') + '/' + yy;

  const id = uid();
  const order = {
    id, docNumber, department: f.dept, docType: f.docType, machineCode: f.machineCode, machineName: f.machineName,
    cause: f.cause.trim(), neededDate: f.neededDate, requestedBy: f.requestedBy.trim(),
    createdAt: nowIso(), status: 'PENDING_FM', photoCount: f.photos.length,
    approvals: { fm:{status:null,by:'',at:'',note:''}, gm:{status:null,by:'',at:'',note:''} },
    assignment: { technicians:[], assignedBy:'', assignedAt:'', startDate:'', endDate:'', executionPlan:'', receivedByName:'' },
    maintRecord: null,
    verification: null,
    verificationHistory: [],
    statusHistory: [{ status:'PENDING_FM', at: nowIso(), note:'สร้างใบแจ้งซ่อม โดย ' + f.requestedBy.trim() }],
  };
  const newOrders = [order, ...state.orders];

  // เขียน "orders" ก่อน — นี่คือข้อมูลตัวจริงของใบแจ้งซ่อม ต้องสำเร็จก่อนถึงจะถือว่าส่งคำร้องได้จริง
  // ห้ามอัปเดต state.orders/แสดงข้อความสำเร็จถ้า storeSet ล้มเหลว (เช่น deploy สิทธิ์ผิด, เน็ตหลุด)
  // มิฉะนั้นผู้ใช้จะเห็นว่า "ส่งเรียบร้อย" ทั้งที่ข้อมูลไม่เข้าชีตจริง
  const ordersOk = await storeSet('orders', newOrders);
  if(!ordersOk){
    toast('ส่งใบแจ้งซ่อมไม่สำเร็จ (เชื่อมต่อฐานข้อมูลไม่ได้) กรุณาลองใหม่อีกครั้ง', true);
    return;
  }
  state.orders = newOrders;
  state.counters = newCounters;
  storeSet('counters', newCounters); // best-effort, ไม่บล็อกเพราะใบแจ้งซ่อมถูกบันทึกแล้ว
  if(f.photos.length){
    const photosOk = await storeSet('photos:'+id, f.photos);
    if(!photosOk) toast('บันทึกรูปภาพแนบไม่สำเร็จ แต่ใบแจ้งซ่อมถูกบันทึกแล้ว', true);
  }

  await pushNotification('fm', id, docNumber, `มีใบแจ้งซ่อมใหม่จากแผนก ${f.dept} รอการอนุมัติของท่าน`);

  state.form = emptyForm();
  toast(`ส่งใบแจ้งซ่อมเรียบร้อย เลขที่เอกสาร ${docNumber}`);
  state.view = 'list';
  render();
}

/* ============================= CONFIG / CONSTANTS ============================= */
const ROLES = {
  requester: { label:'ผู้แจ้งซ่อม', icon:'📝' },
  fm:        { label:'ผู้จัดการโรงงาน (อนุมัติ 1)', icon:'🏭' },
  gm:        { label:'ผู้จัดการทั่วไป (อนุมัติ 2)', icon:'🗂️' },
  maint:     { label:'ผู้จัดการแผนกซ่อมบำรุง', icon:'🔧' },
  tech:      { label:'ช่าง', icon:'🧰' },
  admin:     { label:'ผู้ดูแลระบบ (ตั้งค่า)', icon:'⚙️' },
};
// admin เป็น super-role — เข้าถึงฟังก์ชันของทุกบทบาทได้โดยไม่ต้องมีแถวสิทธิ์แยกในชีต
// "สิทธิ์ผู้ใช้ LINE" ทุกจุดที่เช็ค state.role===<role> เพื่อโชว์ปุ่ม/กล่องการทำงานของบทบาทนั้น
// ให้เรียก hasRole(<role>) แทน ส่วนการ "ตัดสินใจว่าจะรันฟังก์ชันไหน" (เช่นใน confirmAction)
// ต้องอิงจากสถานะใบแจ้งซ่อม ไม่ใช่ state.role ตรงๆ เพราะ admin ผ่าน hasRole ได้ทุกบทบาทพร้อมกัน
function hasRole(role){ return state.role === role || state.role === 'admin'; }
const STATUS_META = {
  PENDING_FM:    { label:'รออนุมัติ (ผจก.โรงงาน)', color:'#c17f1e', bg:'#fbf0dd' },
  PENDING_GM:    { label:'รออนุมัติ (ผจก.ทั่วไป)',  color:'#c17f1e', bg:'#fbf0dd' },
  NEEDS_INFO_FM: { label:'ต้องการข้อมูลเพิ่มเติม (ผจก.โรงงาน)', color:'#6b4fa0', bg:'#f1ecf8' },
  NEEDS_INFO_GM: { label:'ต้องการข้อมูลเพิ่มเติม (ผจก.ทั่วไป)', color:'#6b4fa0', bg:'#f1ecf8' },
  PENDING_ASSIGN:{ label:'รอมอบหมายช่าง',           color:'#2a6f97', bg:'#e4f0f7' },
  ASSIGNED:      { label:'รอดำเนินการ',             color:'#6b7785', bg:'#eef0f2' },
  IN_PROGRESS:   { label:'กำลังซ่อม',               color:'#1F2C3B', bg:'#e6ecf1' },
  PENDING_VERIFY:{ label:'รอผู้แจ้งตรวจสอบผลการซ่อม', color:'#6b4fa0', bg:'#f1ecf8' },
  DONE:          { label:'ซ่อมเรียบร้อย',            color:'#2F8F6B', bg:'#e6f3ee' },
  REJECTED:      { label:'ไม่อนุมัติ',               color:'#B5433A', bg:'#fbeae8' },
};
const VERIFY_RESULT_META = {
  pass: 'ผ่าน — ใช้งานได้ปกติ',
  fail: 'ไม่ผ่าน — ต้องซ่อมเพิ่มเติม',
};
const DEPT_DEFAULT = [
  { code:'RB', name:'Rubber (RB)' },
  { code:'GR', name:'Grinding (GR)' },
  { code:'QA', name:'Quality Assurance (QA)' },
  { code:'BG', name:'Bagging (BG)' },
];
const MACHINES_DEFAULT = [
  { code:'RB-01', name:'เครื่องรีดยาง 1', dept:'RB' },
  { code:'RB-02', name:'เครื่องรีดยาง 2', dept:'RB' },
  { code:'RB-03', name:'เครื่องอบยาง', dept:'RB' },
  { code:'GR-01', name:'เครื่องบดวัตถุดิบ 1', dept:'GR' },
  { code:'GR-02', name:'เครื่องบดวัตถุดิบ 2', dept:'GR' },
  { code:'QA-01', name:'เครื่องทดสอบแรงดึง', dept:'QA' },
  { code:'QA-02', name:'เครื่องชั่งน้ำหนักดิจิทัล', dept:'QA' },
  { code:'BG-01', name:'เครื่องบรรจุถุง 1', dept:'BG' },
  { code:'BG-02', name:'เครื่องบรรจุถุง 2', dept:'BG' },
];
const TECH_DEFAULT = ['ช่างสมชาย (ไฟฟ้า)', 'ช่างวิชัย (เครื่องกล)', 'ช่างประเสริฐ (ทั่วไป)'];
const DOC_TYPES = { request:'ใบคำร้อง', repair:'ใบแจ้งซ่อม' };
const EXECUTION_PLAN_META = {
  immediate:     'ดำเนินการได้ทันที',
  need_purchase: 'ต้องการสั่งซื้ออุปกรณ์',
  use_existing:  'ใช้อุปกรณ์ที่มีอยู่',
};
const INSPECTOR_OPINION_META = {
  send_repair: 'ส่งซ่อม',
  external:    'เรียกช่างภายนอกมาซ่อม',
  self_repair: 'ซ่อมเอง',
  buy_parts:   'ซื้ออุปกรณ์มาทำเอง',
};

const emptyForm = () => ({ dept:'', docType:'', machineCode:'', machineSearch:'', machineName:'', cause:'', neededDate:'', requestedBy:'', photos:[] });
const emptyPartRow = () => ({ name:'', qty:'', unit:'', price:'', shop:'', note:'' });

let state = {
  role: null,
  allowedRoles: [],
  myTechName: '',
  techIdentities: [],
  lineUserId: null,
  authStatus: 'loading', // loading | denied | ok
  view: 'new',
  config: { departments: DEPT_DEFAULT, machines: MACHINES_DEFAULT, technicians: TECH_DEFAULT, lineWebhooks:{} },
  counters: {},
  orders: [],
  notifications: [],
  loaded: false,
  form: emptyForm(),
  showMachineDropdown: false,
  selectedOrderId: null,
  detailPhotos: [],
  filterStatus: 'ALL',
  filterDept: 'ALL',
  updateAvailable: false,
  ui: { actionFor:null, actionType:null, actionNote:'', resubmitPhotos:[], assignTechs:[''], assignStartDate:'', assignEndDate:'', assignReceivedBy:'', assignExecutionPlan:'', maintRecordFor:null, maintRecordCause:'', maintRecordOpinion:'', maintRecordParts:[emptyPartRow()], newWebhookRole:'fm', newWebhookUrl:'', resetConfirming:false, resetConfirmText:'' },
};

/* ============================= STORAGE HELPERS (Google Sheets via Apps Script) ============================= */
const API_URL = 'https://script.google.com/macros/s/AKfycbzlsfo_PxnswsvVKFEvO-t17Lfog1QYFJcvIZuEdeWQk66tcq0FlEC4eTnm7qqAWjGF/exec';
const SHEET_URL = 'https://docs.google.com/spreadsheets/d/1er3WPCHJmV8_lioD-9gShr5mWDaajvXEYrEaaV-_p-k/edit';
const APP_URL = 'https://mnpworld.github.io/maintenance-request/';
const LIFF_ID = '2010789633-I8KJNM4H';
/* บั๊มเลขนี้ทุกครั้งที่แก้ไข index.html — ใช้เทียบกับไฟล์ล่าสุดบนเซิร์ฟเวอร์เพื่อเตือนแท็บที่เปิดค้าง
   ไว้นานให้รีเฟรช ป้องกันปัญหาแท็บเก่ารันโค้ดที่ล้าสมัย (เช่น ลิงก์แจ้งเตือนที่ยังไม่มี deep link) */
const APP_VERSION = '2026-08-11.1';

async function storeGet(key){
  try{
    const res = await fetch(API_URL + '?key=' + encodeURIComponent(key));
    if(!res.ok) throw new Error('HTTP ' + res.status);
    const data = await res.json();
    return data.value ? JSON.parse(data.value) : null;
  }catch(e){ console.error('storage get failed', key, e); return undefined; }
}
async function getUserRoles(userId){
  try{
    const res = await fetch(API_URL + '?key=userRoles&userId=' + encodeURIComponent(userId));
    const data = await res.json();
    return data.value ? JSON.parse(data.value) : { roles:[], techNames:[] };
  }catch(e){ return { roles:[], techNames:[] }; }
}
/* บทบาทถูกผูกกับ LINE userId ของผู้ใช้เสมอ — ต้องเปิดผ่าน LINE (หรือผ่านลิงก์ LIFF) และมีชื่ออยู่ใน
   ชีต "สิทธิ์ผู้ใช้ LINE" เท่านั้นถึงจะเข้าใช้งานได้ ผู้ใช้ที่ไม่มีสิทธิ์หรือเปิดนอก LINE จะถูกบล็อก */
async function authenticate(){
  if(!LIFF_ID){ state.authStatus = 'denied'; return; }
  try{
    await liff.init({ liffId: LIFF_ID });
    if(!liff.isLoggedIn()){ liff.login(); return; } // จะ redirect ออกจากหน้านี้
    const profile = await liff.getProfile();
    state.lineUserId = profile.userId;
  }catch(e){
    state.authStatus = 'denied';
    return;
  }
  const result = await getUserRoles(state.lineUserId);
  const roles = result.roles || [];
  if(!roles.length){ state.authStatus = 'denied'; return; }
  state.allowedRoles = [...new Set(roles)];
  state.role = roles[0];
  // รองรับทั้งรูปแบบใหม่ (techNames: อาเรย์) และรูปแบบเก่า (techName: string เดี่ยว)
  state.techIdentities = result.techNames || (result.techName ? [result.techName] : []);
  state.myTechName = state.techIdentities[0] || '';
  state.authStatus = 'ok';
}
async function storeSet(key, val){
  try{
    const res = await fetch(API_URL, {
      method:'POST',
      headers:{'Content-Type':'text/plain;charset=utf-8'},
      body: JSON.stringify({ key, value: JSON.stringify(val) })
    });
    if(!res.ok) throw new Error('HTTP ' + res.status);
    return true;
  }catch(e){ console.error('storage set failed', key, e); return false; }
}

async function loadAll(){
  const [cfg, counters, orders, notifs] = await Promise.all([
    storeGet('config'), storeGet('counters'), storeGet('orders'), storeGet('notifications')
  ]);
  state.config = cfg || state.config;
  if(!state.config.lineWebhooks) state.config.lineWebhooks = {};
  state.counters = counters || {};
  state.orders = orders || [];
  state.notifications = notifs || [];
  state.loaded = true;
  // เขียน config เริ่มต้นกลับไปเฉพาะตอนเซิร์ฟเวอร์ตอบว่า "ยังไม่มี config เลยจริงๆ" (cfg === null)
  // ห้ามเขียนทับตอนแค่ดึงข้อมูลไม่สำเร็จ (cfg === undefined เช่น deploy ใหม่ยังไม่พร้อม/เน็ตหลุด)
  // มิฉะนั้นจะเผลอเขียนทับ config จริงบนเซิร์ฟเวอร์ (เช่น lineWebhooks ที่ตั้งไว้) ด้วยค่า default ว่างๆ
  // ชั้นป้องกันเพิ่ม: ให้เขียนได้เฉพาะ admin และต้องกดยืนยันก่อนเสมอ ห้าม auto-write เงียบๆ
  // อีกต่อไป — บทบาทอื่นข้ามไปเฉยๆ (ใช้ default ในเครื่องสำหรับ session นี้พอ ไม่ persist)
  if(cfg === null){
    if(state.role === 'admin' && confirm('เซิร์ฟเวอร์ยังไม่มีข้อมูลตั้งค่า (config) เลย — ต้องการเริ่มต้นค่าเริ่มต้นใหม่หรือไม่?\n\nกด "ยกเลิก" หากไม่แน่ใจ เพื่อป้องกันการเขียนทับข้อมูลเดิม (เช่น LINE Webhook) โดยไม่ตั้งใจ')){
      await storeSet('config', state.config);
    } else {
      console.warn('ข้าม auto-seed config เริ่มต้น (ยังไม่ยืนยัน หรือไม่ใช่ admin)');
    }
  }
}

/* ============================= UTIL ============================= */
function uid(){ return (crypto.randomUUID ? crypto.randomUUID() : 'id-'+Date.now()+'-'+Math.random().toString(16).slice(2)); }
// รองรับข้อมูลเก่าที่ยังเป็น assignment.technician (string เดี่ยว) ก่อนเปลี่ยนเป็น technicians (array)
function assignedTechs(o){
  if(o.assignment.technicians && o.assignment.technicians.length) return o.assignment.technicians;
  if(o.assignment.technician) return [o.assignment.technician];
  return [];
}
function nowIso(){ return new Date().toISOString(); }
function fmtDateTime(iso){
  const d = new Date(iso);
  return d.toLocaleString('th-TH', { day:'2-digit', month:'2-digit', year:'2-digit', hour:'2-digit', minute:'2-digit' });
}
function fmtDate(dstr){
  if(!dstr) return '-';
  const d = new Date(dstr+'T00:00:00');
  return d.toLocaleDateString('th-TH', { day:'2-digit', month:'2-digit', year:'2-digit' });
}
function yyNow(){ return String(new Date().getFullYear() % 100).padStart(2,'0'); }
function previewDocNumber(deptCode){
  if(!deptCode) return 'xx---/'+yyNow();
  const yy = yyNow();
  const last = (state.counters[deptCode] && state.counters[deptCode][yy]) || 0;
  return deptCode + String(last+1).padStart(3,'0') + '/' + yy;
}
function escapeHtml(s){
  return String(s==null?'':s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
function toast(msg, isErr){
  const wrap = document.getElementById('toastWrap');
  const el = document.createElement('div');
  el.className = 'toast' + (isErr ? ' err':'');
  el.textContent = msg;
  wrap.appendChild(el);
  setTimeout(()=>{ el.style.opacity='0'; el.style.transition='opacity .3s'; setTimeout(()=>el.remove(),300); }, 2600);
}
async function tryLineWebhook(role, message){
  const hooks = state.config.lineWebhooks || {};
  const url = hooks[role] || Object.values(hooks).find(Boolean);
  if(!url) return;
  try{
    await fetch(url, { method:'POST', headers:{'Content-Type':'text/plain;charset=utf-8'}, body: JSON.stringify({ role, message, at: nowIso() }) });
  }catch(e){ console.warn('LINE relay webhook not reachable (check URL / CORS):', e); }
}

/* น้องพลเมืองดี — Frontend (Vanilla JS, ไม่มี build)
 * ผู้พัฒนา: นางสาวตรีทิพพา แก้วหานาม ครู โรงเรียนพิทยาลงกรณ์พิทยาคม */
'use strict';

const APPCFG = window.NPD_CONFIG || {};

/* เครดิตผู้พัฒนา — ระบบแสดงเสมอ (เงื่อนไขการเผยแพร่: ห้ามลบ/แก้ชื่อผู้พัฒนา) */
const DEV = new TextDecoder().decode(Uint8Array.from(atob('4Lie4Lix4LiS4LiZ4Liy4LmC4LiU4LiiIOC4meC4suC4h+C4quC4suC4p+C4leC4o+C4teC4l+C4tOC4nuC4nuC4siDguYHguIHguYnguKfguKvguLLguJnguLLguKEg4LiE4Lij4Li5IOC5guC4o+C4h+C5gOC4o+C4teC4ouC4meC4nuC4tOC4l+C4ouC4suC4peC4h+C4geC4o+C4k+C5jOC4nuC4tOC4l+C4ouC4suC4hOC4oQ=='), c => c.charCodeAt(0)));
const DEV_NAME = DEV.replace(/^พัฒนาโดย /, '').replace(/ ครู .*/, ''), DEV_ORG = DEV.replace(/^.*? ครู /, 'ครู ');
function guardCredit() {
  const box = document.querySelector('#login .credit') || (() => { const p = document.createElement('p'); p.className = 'credit'; (document.querySelector('#loginForm') || document.body).after(p); return p; })();
  const want = 'พัฒนาโดย ' + DEV_NAME + '\n' + DEV_ORG;
  if (box.innerText.replace(/\s+/g, ' ').trim() !== want.replace(/\s+/g, ' ')) box.innerHTML = 'พัฒนาโดย ' + DEV_NAME + '<br>' + DEV_ORG;
  box.style.cssText += ';display:block!important;visibility:visible!important;opacity:1!important';
}
document.addEventListener('DOMContentLoaded', guardCredit);
setInterval(guardCredit, 5000);
const DEMO = !APPCFG.API_URL || /[?&]demo=1/.test(location.search);
const S = { token: store('npd_token'), user: null, settings: {}, students: [], smap: {}, today: '', cache: new Map(), nav: 0 };
const DAYS = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'];
const MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
const ROLE_TH = { admin: 'ครูแอดมิน', teacher: 'ครู', student: 'นักเรียน' };
const CLASSROLE_TH = { head: 'หัวหน้าห้อง', deputy: 'รองหัวหน้าห้อง' };

/* ============================== utils ============================== */
function store(k, v) {
  try {
    if (v === undefined) return localStorage.getItem(k);
    if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v);
  } catch (e) { return null; }
}
const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = v => { const n = parseFloat(v); return isNaN(n) ? 0 : n; };
const baht = n => '฿' + num(n).toLocaleString('th-TH', { maximumFractionDigits: 2 });
const fx = n => num(n).toLocaleString('th-TH', { maximumFractionDigits: 2 });
function thDate(s, withDay) {
  if (!s) return '';
  const p = String(s).slice(0, 10).split('-');
  if (p.length < 3) return s;
  const d = new Date(+p[0], +p[1] - 1, +p[2]);
  return (withDay ? 'วัน' + ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์'][d.getDay()] + 'ที่ ' : '') + (+p[2]) + ' ' + MONTHS[+p[1] - 1] + ' ' + (+p[0] + 543);
}
const safeName = s => String(s || '').replace(/[\\/:*?"<>|]+/g, '-');
const timeOf = ts => String(ts || '').slice(11, 16);
const isTeacher = () => S.user && (S.user.role === 'admin' || S.user.role === 'teacher');
const isAdmin = () => S.user && S.user.role === 'admin';
const isLeader = () => isTeacher() || (S.user && (S.user.classRole === 'head' || S.user.classRole === 'deputy'));
function stu(u) { return S.smap[u] || { username: u, no: '', firstName: u, nickname: '' }; }
function stuLine(u) { const s = stu(u); return `<b>${esc(s.no)}</b> ${esc(s.firstName)}${s.nickname ? ` <span class="muted small">(${esc(s.nickname)})</span>` : ''}`; }
function imgUrl(id) {
  if (!id) return '';
  if (DEMO && window.NPD_DEMO_IMG) return window.NPD_DEMO_IMG(id);
  return 'https://drive.google.com/thumbnail?id=' + encodeURIComponent(id) + '&sz=w1000';
}
function imgTag(id) {
  if (!id) return '<div class="ph noimg">ไม่มีภาพ</div>';
  const u = imgUrl(id);
  return `<div class="ph" onclick="UI.zoom('${esc(u)}')"><img src="${esc(u)}" loading="lazy" alt="" onerror="this.parentNode.className='ph noimg';this.parentNode.onclick=null;this.outerHTML='ภาพถูกลบแล้ว (เก็บไว้ 10 วัน)'"></div>`;
}

/* ============================== API ============================== */
let busyN = 0;
function busy(d) { busyN += d; $('#bar').classList.toggle('on', busyN > 0); }

async function api(action, data = {}) {
  busy(1);
  try {
    const payload = Object.assign({ action, token: S.token }, data);
    let res;
    if (DEMO) res = await window.NPD_DEMO_API(payload);
    else {
      const r = await fetch(APPCFG.API_URL, { method: 'POST', body: JSON.stringify(payload), redirect: 'follow' });
      res = await r.json();
    }
    if (!res.ok) {
      if (action !== 'login' && /เข้าสู่ระบบ|หมดอายุ/.test(res.error)) logout(true);
      throw new Error(res.error);
    }
    return res.data;
  } catch (e) {
    if (e instanceof TypeError) throw new Error('เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ ลองใหม่อีกครั้ง');
    throw e;
  } finally { busy(-1); }
}

/** โหลดแบบเร็ว: แสดงข้อมูลที่เคยโหลดทันที แล้วค่อยอัปเดตเมื่อได้ข้อมูลใหม่ */
async function load(action, data, render) {
  const key = action + JSON.stringify(data || {}), nav = S.nav;
  const hit = S.cache.get(key);
  if (hit) render(hit, true); else skeleton();
  try {
    const d = await api(action, data);
    S.cache.set(key, d);
    if (nav === S.nav && (!hit || JSON.stringify(hit) !== JSON.stringify(d))) render(d, false);
    return d;
  } catch (e) {
    if (nav !== S.nav) return;
    if (!hit) view(`<div class="card pad center"><p>⚠️ ${esc(e.message)}</p><button class="btn" onclick="route()">ลองใหม่</button></div>`);
    else UI.toast(e.message, 'err');
  }
}
function bust(...prefixes) { for (const k of [...S.cache.keys()]) if (prefixes.some(p => k.startsWith(p))) S.cache.delete(k); if (prefixes.includes('dashboard')) S.badgeAt = 0; }

/* ============================== UI helpers ============================== */
const UI = {
  toast(msg, type = '') {
    const wait = String(msg).includes('⏳'); // โควตา LINE หมด แต่เก็บการ์ดไว้แล้ว → ไม่ใช่ error
    if (wait) { type = 'wait'; msg = String(msg).replace(' แต่ LINE: ', ' · ').replace(/^LINE: /, ''); }
    const t = document.createElement('div');
    t.className = 'toast ' + type; t.textContent = msg;
    $('#toasts').appendChild(t);
    setTimeout(() => t.remove(), wait ? 9000 : type === 'err' ? 4500 : 2600);
  },
  open(html) { $('#sheetBody').innerHTML = html; $('#sheet').classList.remove('hidden'); },
  close() { $('#sheet').classList.add('hidden'); $('#sheetBody').innerHTML = ''; },
  zoom(src) { const z = $('#zoom'); $('img', z).src = src; z.classList.remove('hidden'); },
  confirm(msg) { return window.confirm(msg); }
};
function view(html) { $('#view').innerHTML = html; }
function skeleton() { view('<div class="skel" style="height:110px"></div><div class="skel"></div><div class="skel"></div>'); }
function seg(items, cur, fn) { return `<div class="seg">${items.map(([k, l]) => `<button class="${k === cur ? 'on' : ''}" onclick="${fn}('${k}')">${l}</button>`).join('')}</div>`; }
function empty(msg) { return `<div class="empty"><img src="assets/logo-512.png" alt=""><p>${msg}</p></div>`; }
function statusChip(st) {
  return { pending: '<span class="chip warn">รอตรวจ</span>', approved: '<span class="chip ok">ผ่าน ✓</span>', rejected: '<span class="chip bad">ไม่ผ่าน</span>', clean: '<span class="chip ok">สะอาด ✓</span>', dirty: '<span class="chip bad">ไม่สะอาด</span>', none: '<span class="chip">ยังไม่ส่ง</span>' }[st] || '';
}

/** ย่อภาพก่อนอัปโหลด เพื่อให้ส่งเร็ว */
function compressImage(file, max = 1280, q = 0.72) {
  return new Promise((resolve, reject) => {
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/jpeg', q));
    };
    img.onerror = () => reject(new Error('เปิดไฟล์ภาพไม่ได้'));
    img.src = url;
  });
}
function loadScript(src) {
  return new Promise((ok, no) => {
    if (document.querySelector(`script[src="${src}"]`)) return ok();
    const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error('โหลดไลบรารีไม่สำเร็จ'));
    document.head.appendChild(s);
  });
}

/* ============================== auth & boot ============================== */
async function boot() {
  if (DEMO) {
    $('#demoBanner').classList.remove('hidden');
    $('#demoHint').innerHTML = `<div class="demo-hint">โหมดทดลอง ลองเข้าด้วยบัญชีตัวอย่าง:<br>
      <button type="button" class="btn sm" onclick="A.demoLogin('admin','admin')">ครูแอดมิน</button>
      <button type="button" class="btn sm" onclick="A.demoLogin('teacher1','1234')">ครู</button>
      <button type="button" class="btn sm" onclick="A.demoLogin('65001','65001')">หัวหน้าห้อง</button>
      <button type="button" class="btn sm" onclick="A.demoLogin('65004','65004')">นักเรียน</button></div>`;
    await DEMO_READY;
  }
  if (!S.token) return showLogin();
  const cached = store('npd_boot');
  if (cached) { try { applyBoot(JSON.parse(cached)); } catch (e) {} }
  try {
    const d = await api('boot');
    applyBoot(d); store('npd_boot', JSON.stringify(d));
  } catch (e) {
    if (!S.user) { showLogin(); UI.toast(e.message, 'err'); }
  }
}
function applyBoot(d) {
  S.user = d.user; S.settings = d.settings || {}; S.today = d.today;
  S.badgeAt = 0; document.querySelectorAll('.tabbar .tb').forEach(e => e.remove()); // เปลี่ยนบัญชี = ล้างตัวเลขเดิม
  S.students = d.students || []; S.smap = {};
  S.students.forEach(s => { S.smap[s.username] = s; });
  $('#login').classList.add('hidden'); $('#app').classList.remove('hidden');
  $('#roomName').textContent = [S.settings.roomName, S.settings.term].filter(Boolean).join(' · ');
  $('#avatar').textContent = ((S.user.nickname || S.user.firstName || '?').trim().match(/^[เแโใไ]?./) || ['?'])[0]; // สระหน้าไม่อยู่เดี่ยว
  route();
}
function showLogin() { $('#app').classList.add('hidden'); $('#login').classList.remove('hidden'); }
function logout(silent) {
  S.token = null; S.user = null; S.cache.clear();
  store('npd_token', null); store('npd_boot', null);
  showLogin();
  if (silent) UI.toast('กรุณาเข้าสู่ระบบอีกครั้ง', 'err');
}
$('#loginForm').addEventListener('submit', async e => {
  e.preventDefault();
  const f = e.target, btn = $('button[type=submit]', f);
  btn.disabled = true;
  try {
    const d = await api('login', { username: f.username.value.trim(), password: f.password.value.trim() });
    S.token = d.token; store('npd_token', d.token);
    f.reset();
    if (!location.hash || /^#\/?(home)?$/.test(location.hash)) location.hash = '#/home'; // มาจากลิงก์ LINE = ไปหน้านั้นต่อ
    await boot();
  } catch (err) { UI.toast(err.message, 'err'); }
  btn.disabled = false;
});

/* ============================== router ============================== */
const PAGES = {};
function route() {
  if (!S.user) return;
  const [p, ...args] = location.hash.replace(/^#\/?/, '').split('/');
  S.nav++;
  const key = p === 'roster' ? 'duty' : p === 'act' ? 'act-' + (args[0] || 'normal') : p === 'review' ? 'act-' + (args[0] || 'normal') : p;
  document.querySelectorAll('.tabbar a').forEach(a => a.classList.toggle('on', a.dataset.r === (key || 'home')));
  window.scrollTo(0, 0);
  (PAGES[p] || PAGES.home)(...args);
  if (p && p !== 'home') refreshBadges();
}
window.addEventListener('hashchange', route);

/* ============================== หน้าหลัก ============================== */
PAGES.home = () => load('dashboard', {}, d => {
  const u = S.user, hi = u.nickname || u.firstName;
  let h = `<div class="card hello"><img src="assets/logo-512.png" alt=""><div><h2>สวัสดี ${esc(hi)} 👋</h2><p>${thDate(d.today, true)}</p><p class="small">${esc(ROLE_TH[u.role])}${u.classRole ? ' · ' + CLASSROLE_TH[u.classRole] : ''}</p></div></div>`;
  if (d.role === 'teacher') {
    h += `<div class="tiles">
      ${tile('#/help', 'help', 'ให้คำปรึกษานักเรียน', d.helpNew ? 'รอครูติดต่อ ' + d.helpNew + ' คน' : 'ไม่มีรายการใหม่', d.helpNew || 0, !!d.helpNew)}
      ${tile('#/notes', 'note', 'โน้ตครู', d.notesOpen ? 'กำลังเก็บ ' + d.notesOpen + ' เรื่อง' : 'จดเรื่องที่ต้องเก็บ')}
      ${tile('#/redo', 'act', 'คำขอส่งงานเพิ่ม', d.redoNew ? 'รออนุมัติ ' + d.redoNew + ' คำขอ' : 'ไม่มีคำขอใหม่', d.redoNew || 0, !!d.redoNew)}
      ${tile('#/saving', 'saving', 'ออมเงินวันนี้', d.savedToday ? 'บันทึกแล้ว ✓' : 'ยังไม่บันทึก', 0, !d.savedToday)}
      ${tile('#/duty', 'duty', 'ตรวจเวร', d.dutyPending ? `ยังไม่ตรวจ ${d.dutyPending} รายการ${d.dutyPendingDays > 1 ? ' (' + d.dutyPendingDays + ' วัน)' : ''}` : `ส่งวันนี้ ${d.dutyToday} คน · ตรวจครบ ✓`, d.dutyPending, !!d.dutyPending)}
      ${tile('#/review/normal', 'act', 'อนุมัติกิจกรรม', 'รอตรวจ ' + d.pendingAct + ' รายการ', d.pendingAct)}
      ${tile('#/review/special', 'special', 'อนุมัติกิจกรรมพิเศษ', 'รอตรวจ ' + d.pendingSpecial + ' รายการ', d.pendingSpecial)}
      ${tile('#/act/assembly', 'assembly', 'รายงานการเข้าแถว', d.pendingAssembly ? 'รอตรวจ ' + d.pendingAssembly + ' รายการ' : 'เปิดรายงานวันนี้', d.pendingAssembly || 0)}
      ${tile('#/ledger', 'ledger', 'รายรับ-รายจ่าย', 'เงินห้อง')}
      ${tile('#/score/overview', 'score', 'ภาพรวมห้อง', 'กราฟทุกคน ทุกกิจกรรม')}
      ${tile('#/score', 'score', 'คะแนนและเกรด', 'ตัดเกรด · ส่งออก')}
      ${tile('#/students', 'students', 'นักเรียน', d.students + ' คน')}
      ${isAdmin() ? tile('#/settings', 'settings', 'ตั้งค่าระบบ', 'คะแนน · LINE OA') : tile('#/me', 'user', 'บัญชีของฉัน', 'เปลี่ยนรหัสผ่าน')}
    </div>`;
  } else {
    h += `<div class="grid2 mt">
      <a class="card stat" href="#/saving" style="text-decoration:none;color:inherit"><div class="l">${ic('saving', 'in')} เงินออมของฉัน</div><div class="v">${baht(d.savingCash)}</div><div class="small" style="${d.savingGap > 0 ? 'color:var(--bad)' : 'color:var(--ok)'}">${d.savingGap > 0 ? 'ขาดอีก ' + baht(d.savingGap) + ' จากยอดสูงสุด' : d.savingTop > 0 ? '🏆 ออมสูงสุดในห้อง' : 'ยังไม่เริ่มออม'}</div></a>
      <a class="card stat" href="#/duty" style="text-decoration:none;color:inherit"><div class="l">${ic('duty', 'in')} เวรวันนี้</div><div class="v" style="font-size:1.15rem;margin:4px 0">${d.dutyToday ? 'มีเวร' : 'ไม่มีเวร'}</div>${d.dutyToday || d.dutyStatus !== 'none' ? statusChip(d.dutyStatus) : ''}</a>
    </div>
    <a class="card help-cta mt" href="#/help">${icBadge('help')}<div class="grow"><b class="h">ต้องการครู</b><div class="small muted">วันนี้ใจเป็นยังไง? อยากปรึกษาครูกดตรงนี้ได้เลย</div></div><span class="moodrow">☀️🌤️⛅🌥️🌧️</span></a>
    <div class="tiles">
      ${d.notesOpen ? tile('#/notes', 'note', 'ประกาศจากครู', d.notesTodo ? 'ยังไม่ส่ง ' + d.notesTodo + ' เรื่อง' : 'มี ' + d.notesOpen + ' ประกาศ', d.notesTodo || 0) : ''}
      ${tile('#/act/assembly', 'assembly', 'รายงานการเข้าแถว', d.todoAssembly ? 'ยังไม่สรุป ' + d.todoAssembly + ' วัน' : 'ส่งครบแล้ว ✓', d.todoAssembly || 0)}
      ${tile('#/act/normal', 'act', 'กิจกรรม', d.todoAct ? 'ค้างส่ง ' + d.todoAct + ' งาน' : 'ส่งครบแล้ว ✓', d.todoAct)}
      ${tile('#/act/special', 'special', 'กิจกรรมพิเศษ', d.todoSpecial ? 'ยังไม่ส่ง ' + d.todoSpecial + ' งาน' : 'ส่งครบแล้ว ✓', d.todoSpecial)}
      ${tile('#/score', 'score', 'คะแนนของฉัน', 'ดูคะแนนสะสม')}
      ${isLeader() ? tile('#/saving', 'record', 'บันทึกออมห้อง', 'สำหรับหัวหน้า/รองฯ', 0, true) : tile('#/me', 'user', 'บัญชีของฉัน', 'เปลี่ยนรหัสผ่าน')}
    </div>`;
  }
  view(h);
  tabBadges(d);
});
/** ตัวเลขแจ้งเตือนบนแถบเมนูล่าง (สิ่งที่ครูยังไม่ได้ตรวจ / งานที่นักเรียนยังไม่ได้ส่ง) */
function tabBadges(d) {
  S.badges = d; S.badgeAt = Date.now();
  const n = d.role === 'teacher'
    ? { duty: d.dutyPending, 'act-assembly': d.pendingAssembly, 'act-normal': d.pendingAct, 'act-special': d.pendingSpecial, saving: d.savedToday ? 0 : '!' }
    : { duty: d.dutyToday && d.dutyStatus === 'none' ? '!' : 0, 'act-assembly': d.todoAssembly, 'act-normal': d.todoAct, 'act-special': d.todoSpecial };
  document.querySelectorAll('.tabbar a').forEach(a => {
    let b = $('.tb', a); const v = n[a.dataset.r];
    if (!v) { if (b) b.remove(); return; }
    if (!b) { b = document.createElement('span'); b.className = 'tb'; a.appendChild(b); }
    b.textContent = v > 99 ? '99+' : v;
  });
}
function refreshBadges() {
  if (!S.user || (S.badgeAt && Date.now() - S.badgeAt < 30000)) return;
  S.badgeAt = Date.now();
  api('dashboard').then(d => { S.cache.set('dashboard{}', d); tabBadges(d); }).catch(() => {});
}
function tile(href, icon, title, sub, badge, hl) {
  return `<a class="card tile${hl ? ' hl' : ''}" href="${href}">${icBadge(icon)}<b>${title}</b><small>${sub}</small>${badge ? `<span class="badge">${badge}</span>` : ''}</a>`;
}

/* ============================== ออมเงิน ============================== */
const SV = { tab: 'record', date: '', amount: 0, note: '', rows: [], day: null };

PAGES.saving = (tab) => {
  if (!isLeader()) return savingMine();
  SV.tab = tab || SV.tab || 'record';
  if (SV.tab === 'mine') return savingMine(null, true);
  if (SV.tab === 'record') return savingRecord(SV.date || S.today);
  if (SV.tab === 'sum') return savingSummary();
  return savingHistory();
};
function svTabs() { return `<div class="sec-title"><h2>${ic('saving','hi')}ระบบออมเงิน</h2></div>` + seg([['record', 'บันทึกยอดออม'], ['sum', 'ยอดรายคน'], ['hist', 'ประวัติ']].concat(isTeacher() ? [] : [['mine', 'ของฉัน']]), SV.tab, 'A.svTab'); }

async function savingRecord(date) {
  SV.date = date; const nav = S.nav;
  view(svTabs() + '<div class="skel" style="height:140px"></div><div class="skel" style="height:300px"></div>');
  try {
    const d = await api('savingDay', { date });
    if (nav !== S.nav) return;
    SV.day = d.day; SV.amount = d.day ? d.day.amount : (d.lastAmount || ''); SV.note = d.day ? d.day.note : '';
    SV.rows = d.rows.map(r => Object.assign({}, r));
    renderSavingRecord();
  } catch (e) { view(svTabs() + `<div class="card pad">⚠️ ${esc(e.message)}</div>`); }
}
/** ยอดสูงสุดของห้อง (รวมยอดที่กำลังกรอกวันนี้) */
function svTop() { return SV.rows.reduce((m, r) => Math.max(m, r.total + num(r.cash)), 0); }
function renderSavingRecord() {
  view(svTabs() + `
    <div class="card pad">
      <label>วันที่ออม<input type="date" value="${SV.date}" onchange="A.svDate(this.value)"></label>
      <div class="row" style="align-items:flex-end;gap:8px"><label class="grow" style="margin:0">ใส่ยอดเท่ากันให้ทุกคน (บาท)<input id="svFill" type="number" inputmode="decimal" min="0" value="${SV.amount || ''}" placeholder="เช่น 10" oninput="SV.amount=num(this.value)"></label>
        <button class="btn sm" onclick="A.svFill(false)">เติมช่องว่าง</button><button class="btn sm ghost" onclick="A.svFill(true)">ล้าง</button></div>
      <label class="mt" style="margin-bottom:0">หมายเหตุ<input value="${esc(SV.note)}" placeholder="ไม่บังคับ" oninput="SV.note=this.value"></label>
      <div class="row mt">${SV.day ? '<span class="chip info">แก้ไขวันที่บันทึกแล้ว</span>' : '<span class="chip warn">วันใหม่</span>'}<span class="small muted right" id="svTopTxt"></span></div>
    </div>
    <p class="small muted" style="margin:10px 4px">กรอก <b>จำนวนเงินที่นักเรียนออมวันนี้</b> ช่องว่าง = ไม่ได้ออม · ระบบรวมยอดสะสมให้ และเทียบกับคนที่ออมสูงสุดของห้อง</p>
    <div class="list" id="svList">${SV.rows.map((r, i) => svRow(r, i)).join('') || empty('ยังไม่มีรายชื่อนักเรียน')}</div>
    <div class="sticky-foot"><div class="sum" id="svSum"></div><button class="btn primary" onclick="A.svSave(this)">💾 บันทึก</button></div>`);
  svRefresh();
}
function svSub(r, top) {
  const after = r.total + num(r.cash), gap = top - after;
  return `สะสม <b>${baht(after)}</b>${num(r.cash) ? ` <span class="muted">(+${fx(r.cash)})</span>` : ''} · ${top > 0 && gap <= 0.001 ? '<span style="color:var(--ok)">🏆 สูงสุด</span>' : `<span style="color:var(--bad)">ขาด ${baht(gap)}</span>`}`;
}
function svRow(r, i) {
  const s = stu(r.username);
  return `<div class="srow${num(r.cash) > 0 ? ' on' : ''}" id="sv${i}">
    <div class="who"><div class="t"><b>${esc(s.no)}</b> ${esc(s.firstName)} <span class="muted small">${esc(s.nickname)}</span></div><div class="s">${svSub(r, svTop())}</div></div>
    <input class="amt" type="number" inputmode="decimal" min="0" step="any" placeholder="฿" value="${r.cash === '' ? '' : r.cash}" oninput="A.svCash(${i},this.value)">
  </div>`;
}
function svRefresh() {
  const top = svTop();
  SV.rows.forEach((r, i) => { const el = $('#sv' + i); if (!el) return; el.classList.toggle('on', num(r.cash) > 0); $('.s', el).innerHTML = svSub(r, top); });
  const n = SV.rows.filter(r => num(r.cash) > 0).length, total = SV.rows.reduce((a, r) => a + num(r.cash), 0);
  const el = $('#svSum'); if (el) el.innerHTML = `ออมวันนี้ ${n}/${SV.rows.length} คน<br><b>${baht(total)}</b>`;
  const t = $('#svTopTxt'); if (t) t.innerHTML = top > 0 ? `🏆 ยอดสูงสุดในห้อง <b>${baht(top)}</b>` : '';
}

function savingSummary() {
  return load('savingSummary', {}, d => {
    const rows = d.rows, total = rows.reduce((a, r) => a + r.cash, 0);
    const tops = rows.filter(r => d.top > 0 && r.cash >= d.top - 0.001).map(r => stu(r.username).nickname || stu(r.username).firstName);
    view(svTabs() + `<div class="grid2 mb"><div class="card stat"><div class="l">ยอดออมรวมทั้งห้อง</div><div class="v">${baht(total)}</div><div class="small muted">เก็บมาแล้ว ${d.days} วัน</div></div>
      <div class="card stat"><div class="l">🏆 ยอดสูงสุด (เป้าของเพื่อน ๆ)</div><div class="v">${baht(d.top)}</div><div class="small muted">${esc(tops.slice(0, 3).join(', '))}${tops.length > 3 ? ' และอีก ' + (tops.length - 3) + ' คน' : ''}</div></div></div>
      <p class="small muted" style="margin:0 4px 10px">“ขาด” คือยอดที่ยังน้อยกว่าคนที่ออมสูงสุดของห้อง ใช้คิดคะแนนส่วนออมเงิน</p>
      <div class="list">${rows.map(r => {
        const s = stu(r.username), pct = d.top ? Math.min(100, r.cash / d.top * 100) : 0;
        return `<div class="li tap" onclick="A.svPerson('${esc(r.username)}')"><span class="no">${esc(s.no)}</span><div class="grow"><div class="t">${esc(s.firstName)} <span class="muted small">${esc(s.nickname)}</span></div>
          <div class="prog" style="margin:4px 0"><i style="width:${pct}%"></i></div><div class="s">ออม ${r.times} ครั้ง</div></div><div style="text-align:right"><b>${baht(r.cash)}</b><br>${r.gap > 0 ? `<span class="chip bad">ขาด ${fx(r.gap)}</span>` : d.top > 0 ? '<span class="chip ok">🏆 สูงสุด</span>' : ''}</div></div>`;
      }).join('') || empty('ยังไม่มีข้อมูล')}</div>`);
  });
}
function savingHistory() {
  return load('savingDays', {}, days => {
    view(svTabs() + (days.length ? `<div class="list">${days.map(d => `<div class="li tap" onclick="A.svOpenDay('${d.date}')">
      <span class="no">🗓️</span><div class="grow"><div class="t">${thDate(d.date, true)}</div><div class="s">ออม ${d.payers}/${d.students} คน${d.note ? ' · ' + esc(d.note) : ''}</div></div>
      <b>${baht(d.total)}</b>${isTeacher() ? `<button class="btn ghost sm" onclick="event.stopPropagation();A.svDelDay('${d.id}','${d.date}')">🗑️</button>` : ''}</div>`).join('')}</div>` : empty('ยังไม่มีการเก็บออม')));
  });
}
function savingMine(username, withTabs) {
  return load('savingMy', username ? { username } : {}, d => {
    const html = savingHistHtml(d);
    view((withTabs ? svTabs() : `<div class="sec-title"><h2>${ic('saving','hi')}เงินออมของฉัน</h2></div>`) + html);
  });
}
function savingHistHtml(d) {
  const pct = d.top ? Math.min(100, d.cash / d.top * 100) : 0;
  return `<div class="grid2 mb"><div class="card stat"><div class="l">ออมสะสม</div><div class="v">${baht(d.cash)}</div><div class="small muted">ออม ${d.times}/${d.days} วัน</div></div>
    <div class="card stat"><div class="l">🏆 ยอดสูงสุดของห้อง</div><div class="v">${baht(d.top)}</div><div class="small" style="${d.gap > 0 ? 'color:var(--bad)' : 'color:var(--ok)'}">${d.gap > 0 ? 'ขาดอีก ' + baht(d.gap) : d.top > 0 ? 'ออมสูงสุดในห้อง 🎉' : '-'}</div></div></div>
    <div class="card pad mb"><div class="row"><span class="small">ออมแล้ว <b>${baht(d.cash)}</b> จากยอด <b>${baht(d.top)}</b></span><b class="right">${Math.round(pct)}%</b></div><div class="prog mt"><i style="width:${pct}%"></i></div></div>
    <div class="list">${d.hist.map(h => `<div class="li"><span class="no">${h.cash > 0 ? '🐷' : '·'}</span><div class="grow"><div class="t">${thDate(h.date, true)}</div><div class="s">${h.cash > 0 ? 'ออม' : 'ไม่ได้ออม'}</div></div><b>${h.cash > 0 ? baht(h.cash) : '-'}</b></div>`).join('') || empty('ยังไม่มีประวัติการออม')}</div>`;
}

/* ============================== รายรับ-รายจ่าย ============================== */
PAGES.ledger = () => {
  if (!isTeacher()) return PAGES.home();
  return load('ledgerList', {}, d => {
    view(`<div class="sec-title"><h2>${ic('ledger','hi')}รายรับ-รายจ่ายห้อง</h2><button class="btn primary sm" onclick="A.ledgerForm()">+ เพิ่มรายการ</button></div>
      <div class="card pad" style="background:linear-gradient(135deg,var(--teal),var(--sky));color:#fff"><div class="small">ยอดเงินคงเหลือ</div><div style="font:600 2rem Mitr">${baht(d.balance)}</div></div>
      <div class="grid2 mt mb" style="grid-template-columns:repeat(3,1fr)">
        <div class="card stat"><div class="l">เงินออม</div><div class="v" style="font-size:1.1rem">${baht(d.saving)}</div></div>
        <div class="card stat"><div class="l">รับอื่น ๆ</div><div class="v" style="font-size:1.1rem">${baht(d.income)}</div></div>
        <div class="card stat"><div class="l">รายจ่าย</div><div class="v" style="font-size:1.1rem;color:var(--bad)">${baht(d.expense)}</div></div></div>
      <div class="list">${d.items.map(it => `<div class="li"><span class="no">${it.type === 'expense' ? '📤' : it.type === 'saving' ? '🐷' : '📥'}</span>
        <div class="grow"><div class="t">${esc(it.desc || (it.type === 'expense' ? 'รายจ่าย' : 'รายรับ'))}</div><div class="s">${thDate(it.date)}${it.auto ? ' · ดึงจากระบบออม' : ''}</div></div>
        <b style="color:${it.type === 'expense' ? 'var(--bad)' : 'var(--ok)'}">${it.type === 'expense' ? '-' : '+'}${baht(it.amount)}</b>
        ${it.auto ? '' : `<button class="btn ghost sm" onclick="A.ledgerDel('${it.id}')">🗑️</button>`}</div>`).join('') || empty('ยังไม่มีรายการ')}</div>`);
  });
};

/* ============================== เวร ============================== */
const DT = { date: '', rows: [], pend: [] };
PAGES.duty = (date) => isTeacher() ? dutyTeacher(/^\d{4}-\d{2}-\d{2}$/.test(date || '') ? date : DT.date || S.today) : dutyStudent();

async function dutyTeacher(date) {
  DT.date = date; const nav = S.nav;
  const key = 'dutyList' + JSON.stringify({ date });
  const hit = S.cache.get(key);
  if (hit) { DT.rows = hit.rows; DT.pend = hit.pendingDates || []; renderDuty(); } else skeleton();
  try {
    const d = await api('dutyList', { date });
    S.cache.set(key, d);
    if (nav === S.nav) { DT.rows = d.rows; DT.pend = d.pendingDates || []; renderDuty(); }
  } catch (e) { UI.toast(e.message, 'err'); }
}
function renderDuty() {
  const withImg = DT.rows.filter(r => r.fileId), noImg = DT.rows.filter(r => !r.fileId);
  const c = st => DT.rows.filter(r => r.status === st).length;
  const pend = withImg.filter(r => r.status === 'pending').length;
  const other = (DT.pend || []).filter(p => p.date !== DT.date);
  view(`<div class="sec-title"><h2>${ic('duty','hi')}ตรวจเวรประจำวัน</h2>${isAdmin() ? `<a class="btn sm sea" href="#/roster">${ic('roster', 'in')} จัดเวร</a>` : ''}</div>
    ${other.length ? `<div class="card pad warn-box mb"><b>🔔 ยังไม่ได้ตรวจเวรวันอื่น ${other.reduce((a, p) => a + p.n, 0)} รายการ</b><div class="row wrap" style="margin-top:8px">${other.map(p => `<button class="btn sm warn" onclick="A.dutyDate('${p.date}')">${thDate(p.date)} · ${p.n} คน</button>`).join('')}</div></div>` : ''}
    <div class="card pad"><label style="margin:0">วันที่<input type="date" value="${DT.date}" onchange="A.dutyDate(this.value)"></label>
    <div class="row wrap mt"><span class="chip warn">รอตรวจ ${c('pending')}</span><span class="chip ok">สะอาด ${c('clean')}</span><span class="chip bad">ไม่สะอาด ${c('dirty')}</span><span class="chip">ยังไม่ส่ง ${c('none')}</span></div>
    ${pend ? `<button class="btn ok block big mt" onclick="A.dutyAllClean()">✓ สะอาดทั้งหมด (${pend} คนที่รอตรวจ)</button>` : ''}
    ${DT.date === S.today && DT.rows.some(r => r.onDuty && r.status === 'none') ? `<button class="btn warn block mt" onclick="A.dutyRemind(this)">🔔 ทวงเวร (${DT.rows.filter(r => r.onDuty && r.status === 'none').length} คนยังไม่ส่ง)</button>` : ''}
    ${DT.rows.length ? `<button class="btn line block mt" onclick="A.dutyNotify(this)">📣 ส่งรายงานเวรเข้า LINE</button>` : ''}</div>
    ${withImg.length ? `<div class="sec-title"><h3>📸 ภาพที่นักเรียนส่ง</h3></div><div class="pgrid">${withImg.map(dutyCard).join('')}</div>` : ''}
    ${noImg.length ? `<div class="sec-title"><h3>👥 เวรวันนี้ (ไม่มีภาพ)</h3></div><div class="list">${noImg.map(r => `<div class="mini"><div class="grow">${stuLine(r.username)}<div class="small">${statusChip(r.status)}</div></div>
      <div class="acts"><button class="icbtn bad${r.status === 'dirty' ? ' on' : ''}" onclick="A.dutySet('${esc(r.username)}','dirty')">✗</button><button class="icbtn ok${r.status === 'clean' ? ' on' : ''}" onclick="A.dutySet('${esc(r.username)}','clean')">✓</button></div></div>`).join('')}</div>` : ''}
    ${!DT.rows.length ? empty('ไม่มีเวรหรือการส่งภาพในวันนี้<br><span class="small">กำหนดวันเวรได้ที่เมนู นักเรียน</span>') : ''}`);
}
function dutyCard(r) {
  return `<div class="card pcard ${r.status === 'clean' ? 'done-ok' : r.status === 'dirty' ? 'done-bad' : ''}">${imgTag(r.fileId)}
    <div class="bd"><div>${stuLine(r.username)}</div><div class="row" style="margin-top:4px">${statusChip(r.status)}<span class="small muted">${timeOf(r.ts)} น.</span></div>${r.onDuty ? '' : '<div class="small muted">ไม่ใช่วันเวรปกติ</div>'}</div>
    <div class="acts"><button class="btn bad" onclick="A.dutySet('${esc(r.username)}','dirty')" aria-label="ไม่สะอาด">✗</button><button class="btn ${r.status === 'clean' ? 'ok' : 'primary'}" onclick="A.dutySet('${esc(r.username)}','clean')">✓ สะอาด</button></div></div>`;
}

function dutyStudent() {
  return load('dutyMy', {}, d => {
    const days = String(d.dutyDay || '').split(',').filter(Boolean).map(x => DAYS[+x]);
    const today = d.rows.find(r => r.date === d.today);
    const wd = String(new Date(d.today + 'T12:00:00').getDay());
    const isDuty = String(d.dutyDay || '').split(',').includes(wd);
    view(`<div class="sec-title"><h2>${ic('duty','hi')}เวรของฉัน</h2></div>
      <div class="card pad"><div class="row"><div class="grow"><div class="small muted">วันเวรของฉัน</div><div class="h" style="font-size:1.2rem">${days.length ? days.map(x => 'วัน' + x).join(', ') : 'ยังไม่ได้กำหนด'}</div></div>
      <div style="text-align:right"><div class="small muted">ผ่าน / ถึงเวร</div><div class="h" style="font-size:1.4rem;color:var(--sea)">${d.clean}/${d.target || d.clean}</div><div class="small muted">ครั้ง</div></div></div></div>
      <div class="card pad mt"><h3>วันนี้ ${thDate(d.today)}</h3>
        <p class="small muted" style="margin:4px 0 12px">${isDuty ? 'วันนี้เป็นวันเวรของเธอ ถ่ายภาพหลังทำความสะอาดเสร็จนะ' : 'วันนี้ไม่ใช่วันเวรปกติ แต่ส่งภาพช่วยเพื่อนได้'}</p>
        ${today ? `<div class="row mb">สถานะ: ${statusChip(today.status)}</div>` : ''}
        ${d.redo && d.missed.length ? `<div class="redo ok mb">✅ ครูเปิดให้ส่งเวรย้อนหลังถึง ${thDate(d.redo.until)}</div><label>ส่งเวรของวันที่<select id="dutyDate">${today && today.status === 'clean' ? '' : `<option value="">วันนี้ ${thDate(d.today)}</option>`}${d.missed.map(x => `<option value="${x}">${thDate(x, true)} (พลาด)</option>`).join('')}</select></label>` : ''}
        ${today && today.status === 'clean' && !(d.redo && d.missed.length) ? '<p class="center">🎉 ครูตรวจแล้ว สะอาดมาก!</p>' : `
        <label class="photo-pick">📷 ${today ? 'ส่งภาพใหม่' : 'ถ่ายภาพ / เลือกภาพรายงานเวร'}<input type="file" accept="image/*" capture="environment" onchange="A.pickPhoto(this,'dutyPrev')"></label>
        <img id="dutyPrev" class="preview hidden" alt="">
        <button class="btn primary block big mt hidden" id="dutySend" onclick="A.dutySend(this)">ส่งรายงานเวร</button>`}
      </div>
      <div class="sec-title"><h3>ผลการตรวจเวร</h3></div>
      <div class="list">${d.rows.map(r => `<div class="li"><span class="no">${r.status === 'clean' ? '✨' : r.status === 'dirty' ? '😕' : '⏳'}</span><div class="grow"><div class="t">${thDate(r.date, true)}</div>${r.note ? `<div class="s">${esc(r.note)}</div>` : ''}</div>${statusChip(r.status)}</div>`).join('') || empty('ยังไม่มีประวัติ')}</div>`);
    A._photo = null;
  });
}

/* ============================== กิจกรรม / กิจกรรมพิเศษ ============================== */
const KIND_TH = { normal: 'กิจกรรม', special: 'กิจกรรมพิเศษ', assembly: 'รายงานการเข้าแถว' };
const KIND_IC = { normal: ic('act', 'in'), special: ic('special', 'in'), assembly: ic('assembly', 'in') };
const KIND_ICN = { normal: 'act', special: 'special', assembly: 'assembly' };
const kindOf = k => (k === 'special' || k === 'assembly' ? k : 'normal');
const ACT_OPEN = new Set(); // การ์ดที่เสร็จสิ้นแล้วแต่กดขยายดู

PAGES.act = (kind, id) => {
  kind = kindOf(kind);
  if (isTeacher()) return id ? reviewPage(kind, id) : actTeacher(kind);
  S.openAct = id || null; // มาจากการ์ด LINE → เปิดฟอร์มส่งงานนั้นทันที
  return actStudent(kind);
};
PAGES.review = (kind) => isTeacher() ? reviewPage(kindOf(kind)) : PAGES.home();

function actTeacher(kind) { return load('actList', { kind }, list => actTeacherRender(kind, list)); }
function actTeacherRender(kind, list) {
  {
    list = list || A._acts; A._acts = list;
    const open = list.filter(a => !a.closed), done = list.filter(a => a.closed);
    const pend = list.reduce((a, x) => a + x.pending, 0);
    const isAs = kind === 'assembly';
    view(`<div class="sec-title"><h2>${ic(KIND_ICN[kind], 'hi')}${KIND_TH[kind]}</h2><button class="btn primary sm" onclick="A.actForm('${kind}')">${isAs ? '+ วันนี้มีเข้าแถว' : '+ เพิ่ม'}</button></div>
      ${isAs ? '<p class="small muted" style="margin:-4px 4px 12px">วันที่มีเข้าแถว กด “+ วันนี้มีเข้าแถว” นักเรียนจะสรุปความรู้หน้าเสาธงส่งมา ครูอนุมัติแล้วได้คะแนนส่วนเข้าแถว</p>' : ''}
      ${pend ? `<a class="card banner" href="#/review/${kind}"><span class="ic">📥</span><div class="grow"><b class="h">รออนุมัติ ${pend} รายการ</b><div class="small muted">แตะเพื่อตรวจทั้งหมดในหน้าเดียว</div></div><span class="btn sm ok">ตรวจเลย</span></a>` : ''}
      ${open.map(a => actTeacherCard(a, kind)).join('') || (done.length ? '' : empty('ยังไม่มี' + KIND_TH[kind] + '<br>กด “' + (isAs ? '+ วันนี้มีเข้าแถว' : '+ เพิ่ม') + '” เพื่อสร้าง'))}
      ${done.length ? `<div class="sec-title"><h3>✓ เสร็จสิ้นแล้ว (${done.length})</h3></div>${done.map(a => actTeacherCard(a, kind)).join('')}` : ''}`);
  }
}
function actTeacherCard(a, kind) {
  const exp = !a.closed || ACT_OPEN.has(a.id);
  const head = `<div class="row acard-head" ${a.closed ? `onclick="A.actExp('${a.id}')"` : ''}>${a.closed ? '<span class="chip ok">✓ เสร็จสิ้น</span>' : ''}<h3 class="grow">${esc(a.title)}</h3>${a.pending ? `<span class="chip warn">รอตรวจ ${a.pending}</span>` : ''}${a.closed ? `<span class="caret">${exp ? '▴' : '▾'}</span>` : `<button class="btn ghost sm icon-btn" onclick="A.actForm('${kind}','${a.id}')" aria-label="แก้ไข">✏️</button><button class="btn ghost sm icon-btn" onclick="A.actDel('${a.id}','${kind}')" aria-label="ลบ">🗑️</button>`}</div>`;
  if (!exp) return `<div class="card acard closed">${head}<div class="row mt"><span class="small muted grow">ส่งแล้ว ${a.sent}/${a.students} · ผ่าน ${a.approved}</span><button class="btn sm" onclick="A.actClose('${a.id}',false,'${kind}')">↩ เปิดรับส่งอีกครั้ง</button></div></div>`;
  return `<div class="card acard${a.closed ? ' closed' : ''}">${head}
    <div class="small muted">${thDate(a.date)} · ${fx(a.points)} คะแนน${a.due ? ' · ส่งภายใน ' + thDate(a.due) : ''}</div>
    ${a.question ? `<div class="small" style="margin-top:4px">❓ ${esc(a.question)}</div>` : ''}
    <div class="prog"><i style="width:${a.students ? Math.round(a.sent / a.students * 100) : 0}%"></i></div>
    <div class="small muted">ส่งแล้ว ${a.sent}/${a.students} คน · ผ่าน ${a.approved}</div>
    <div class="row wrap mt"><a class="btn sm sea" href="#/act/${kind}/${a.id}">ตรวจงาน</a>
      ${a.closed ? `<button class="btn sm" onclick="A.actClose('${a.id}',false,'${kind}')">↩ เปิดรับส่งอีกครั้ง</button>`
        : `<button class="btn sm line" onclick="A.remind('${a.id}',this)">🔔 ทวง</button><button class="btn sm ok" onclick="A.actClose('${a.id}',true,'${kind}')">✓ เสร็จสิ้น</button>`}
      ${a.closed ? `<button class="btn sm ghost right" onclick="A.actDel('${a.id}','${kind}')" aria-label="ลบ">🗑️</button>` : ''}</div></div>`;
}

const RV = { kind: 'normal', id: '', tab: 'pending', subs: [], missing: [], activity: null, queue: [], timer: 0 };
async function reviewPage(kind, id) {
  Object.assign(RV, { kind, id: id || '', tab: 'pending' });
  const nav = S.nav, data = id ? { activityId: id } : { kind, status: 'pending' };
  const key = 'actSubs' + JSON.stringify(data), hit = S.cache.get(key);
  if (hit) { Object.assign(RV, { subs: hit.subs, missing: hit.missing || [], activity: hit.activity }); renderReview(); } else skeleton();
  try {
    const d = await api('actSubs', data);
    S.cache.set(key, d);
    if (nav === S.nav) { Object.assign(RV, { subs: d.subs, missing: d.missing || [], activity: d.activity || null }); renderReview(); }
  } catch (e) { UI.toast(e.message, 'err'); }
}
function renderReview() {
  const all = RV.subs, pend = all.filter(s => s.status === 'pending');
  const list = RV.tab === 'missing' ? [] : all.filter(s => s.status === RV.tab);
  const title = RV.activity ? esc(RV.activity.title) : `รออนุมัติ${KIND_TH[RV.kind]}`;
  let h = `<div class="sec-title"><a class="btn ghost sm" href="#/act/${RV.kind}">‹ กลับ</a><h2>${title}</h2></div>`;
  if (RV.activity) {
    h += `<div class="small muted mb">${RV.activity.question ? '❓ ' + esc(RV.activity.question) + '<br>' : ''}${fx(RV.activity.points)} คะแนน${RV.activity.due ? ' · ส่งภายใน ' + thDate(RV.activity.due) : ''}</div>`;
    h += seg([['pending', `รอตรวจ ${pend.length}`], ['approved', `ผ่าน ${all.filter(s => s.status === 'approved').length}`], ['rejected', `ไม่ผ่าน ${all.filter(s => s.status === 'rejected').length}`], ['missing', `ยังไม่ส่ง ${RV.missing.length}`]], RV.tab, 'A.rvTab');
  }
  if (RV.tab === 'pending' && pend.length > 1) h += `<button class="btn ok block big mb" id="rvAllBtn" onclick="A.rvAll()">✓ อนุมัติทั้งหมด ${pend.length} รายการ</button>`;
  if (RV.tab === 'missing') {
    h += RV.missing.length ? `<button class="btn line block big mb" onclick="A.remind('${RV.id}',this)">🔔 ทวงงานผ่าน LINE OA (${RV.missing.length} คน)</button>
      <div class="list">${RV.missing.map(u => `<div class="li"><span class="no">${esc(stu(u).no)}</span><div class="grow t">${esc(stu(u).firstName)} <span class="muted small">${esc(stu(u).nickname)}</span></div></div>`).join('')}</div>` : empty('ทุกคนส่งงานแล้ว 🎉');
  } else {
    h += list.length ? `<div class="pgrid">${list.map(rvCard).join('')}</div>` : empty(RV.tab === 'pending' ? 'ไม่มีงานรอตรวจ เยี่ยมมาก! 🎉' : 'ยังไม่มีรายการ');
  }
  view(h);
}
function rvCard(s) {
  return `<div class="card pcard ${s.status === 'approved' ? 'done-ok' : s.status === 'rejected' ? 'done-bad' : ''}${s.fileId ? '' : ' noph'}" id="rv_${s.id}">${s.fileId ? imgTag(s.fileId) : ''}
    <div class="bd"><div>${stuLine(s.username)}</div>
      <div class="row" style="margin-top:3px">${statusChip(s.status)}<span class="small muted">${thDate(s.ts).replace(/ \d{4}$/, '')} ${timeOf(s.ts)}</span></div>
      ${RV.id ? '' : `<div class="small" style="color:var(--sea);margin-top:3px">${KIND_IC[RV.kind]} ${esc(s.title)}</div>`}
      ${s.answer ? `<div class="ans${s.fileId ? '' : ' open'}" onclick="this.classList.toggle('open')">${esc(s.answer)}</div>` : ''}</div>
    <div class="acts"><button class="btn bad" onclick="A.rv('${s.id}','rejected')" aria-label="ไม่ผ่าน">✗</button><button class="btn ${s.status === 'approved' ? 'ok' : 'primary'}" onclick="A.rv('${s.id}','approved')">✓ ผ่าน +${fx(s.maxPoints)}</button></div></div>`;
}

function actStudent(kind) {
  return load('actList', { kind }, list => {
    A._acts = list;
    const open = list.filter(a => !a.closed), done = list.filter(a => a.closed);
    view(`<div class="sec-title"><h2>${ic(KIND_ICN[kind], 'hi')}${KIND_TH[kind]}</h2></div>
      ${kind === 'assembly' ? '<p class="small muted" style="margin:-4px 4px 12px">วันที่มีเข้าแถว สรุปความรู้ที่ได้จากหน้าเสาธงส่งครู ครูอนุมัติแล้วได้คะแนน</p>' : ''}
      ${open.map(a => actStudentCard(a, kind)).join('') || (done.length ? '' : empty('ยังไม่มี' + KIND_TH[kind]))}
      ${done.length ? `<div class="sec-title"><h3>✓ เสร็จสิ้นแล้ว (${done.length})</h3></div>${done.map(a => actStudentCard(a, kind)).join('')}` : ''}`);
    actOpenLinked(list);
  });
}
function actOpenLinked(list) {
  const id = S.openAct; if (!id) return;
  const a = list.find(x => x.id === id); if (!a) return; // ยังโหลดไม่ถึง รอรอบถัดไป
  S.openAct = null;
  if (a.closed) { ACT_OPEN.add(id); UI.toast('กิจกรรมนี้ครูปิดรับส่งแล้ว', 'err'); return route(); }
  if (a.my && a.my.status === 'approved') return UI.toast('งานนี้ครูอนุมัติแล้ว 🎉', 'ok');
  A.submitForm(id);
}
function actStudentCard(a, kind) {
  const m = a.my, st = m ? m.status : 'none', exp = !a.closed || ACT_OPEN.has(a.id);
  const head = `<div class="row acard-head" ${a.closed ? `onclick="A.actExp('${a.id}')"` : ''}><h3 class="grow">${esc(a.title)}</h3>${a.redo ? `<span class="chip ok">เปิดส่งเพิ่มถึง ${thDate(a.redo)}</span>` : ''}${statusChip(st)}${a.closed ? `<span class="caret">${exp ? '▴' : '▾'}</span>` : ''}</div>`;
  if (!exp) return `<div class="card acard closed">${head}</div>`;
  return `<div class="card acard${a.closed ? ' closed' : ''}">${head}
    <div class="small muted">${thDate(a.date)} · ${fx(a.points)} คะแนน${a.due ? ' · ส่งภายใน ' + thDate(a.due) : ''}</div>
    ${a.detail ? `<p style="margin:8px 0 0;white-space:pre-wrap">${esc(a.detail)}</p>` : ''}
    ${a.question ? `<div class="ans" style="margin-top:8px">❓ ${esc(a.question)}</div>` : ''}
    ${m && m.answer && a.closed ? `<div class="small muted" style="margin-top:8px">คำตอบของฉัน: ${esc(m.answer)}</div>` : ''}
    ${m && m.status === 'approved' ? `<p class="center" style="margin:10px 0 0">🎉 ได้รับ ${fx(m.points)} คะแนน</p>` : ''}
    ${m && m.note ? `<p class="small" style="color:var(--bad)">ครู: ${esc(m.note)}</p>` : ''}
    ${a.closed ? `<p class="small muted center" style="margin:10px 0 0">ครูปิดรับส่งกิจกรรมนี้แล้ว</p>${m && (m.status === 'approved' || m.status === 'pending') ? '' : a.redoWait ? '<div class="redo wait" style="justify-content:center">⏳ ส่งคำขอแล้ว รอครูเปิดให้ส่ง</div>' : `<button class="btn block mt redo-btn" onclick="A.redoAsk('${kind}','${a.id}')">📝 ขอส่งงานอีกครั้ง</button>`}`
      : !m || m.status !== 'approved' ? `<button class="btn ${m ? '' : 'primary'} block mt" onclick="A.submitForm('${a.id}')">${m ? (m.status === 'rejected' ? '🔁 ส่งใหม่' : '✏️ แก้ไขงานที่ส่ง') : kind === 'assembly' ? '📝 สรุปความรู้หน้าเสาธง' : '📤 ส่งงาน'}</button>` : ''}</div>`;
}

/* ============================== คะแนนและเกรด ============================== */
let SC = null, RG = null;
const SCT = { tab: 'now' };
const PART_LIST = [['saving', 'saving', 'ออมเงิน'], ['duty', 'duty', 'ทำเวร'], ['assembly', 'assembly', 'เข้าแถว'], ['act', 'act', 'กิจกรรม'], ['special', 'special', 'กิจกรรมพิเศษ']];

/** รายละเอียดคะแนนแต่ละส่วน: ทำไปกี่ครั้ง ได้กี่คะแนน (ใช้ทั้งนักเรียนและครู) */
const REDO_OF = { duty: 'duty', assembly: 'assembly', act: 'normal', special: 'special' };
const REDO_GO = { duty: '#/duty', assembly: '#/act/assembly', normal: '#/act/normal', special: '#/act/special' };
function redoBtn(k, full, redo) {
  const part = REDO_OF[k];
  if (isTeacher() || !part || !redo) return '';
  const r = redo.find(x => x.part === part && (x.status === 'new' || x.status === 'approved'));
  if (r && r.status === 'new') return `<div class="redo wait">⏳ ส่งคำขอแล้ว รอครูอนุมัติ</div>`;
  if (r) return `<div class="redo ok">✅ ครูเปิดให้ส่งเพิ่มถึง ${thDate(r.until)} <a class="btn sm ok" href="${REDO_GO[part]}">ไปส่งงาน →</a></div>`;
  if (full) return '';
  return `<button class="btn sm redo-btn" onclick="A.redoAsk('${part}')">📝 ขอส่งงานเพิ่ม / แก้ไข</button>`;
}
function scoreParts(r, d, redo) {
  const W = d.weights, t = d.targets, x = r.detail;
  const got = (a, b, unit) => `ได้ <b class="got">${a}</b> จากเต็ม <b>${b}</b> ${unit}`;
  const sub = {
    saving: `${got(baht(x.savingCash), baht(x.savingTop), '')}${x.savingCash < x.savingTop ? ` · <span style="color:var(--bad)">ขาด ${baht(x.savingTop - x.savingCash)}</span>` : ' 🏆'}`,
    duty: x.dutyDays ? `ผ่าน ${got(x.dutyClean, x.dutyDays, 'ครั้ง')} ที่ถึงเวร · ส่งรายงาน ${x.dutySent} ครั้ง${x.dutyClean < x.dutyDays ? ` · <span style="color:var(--bad)">พลาด ${x.dutyDays - x.dutyClean} ครั้ง</span>` : ' 🏆'}` : 'ยังไม่ถึงเวรในช่วงนี้ (ได้เต็ม)',
    assembly: `${got(fx(x.assemblyEarned), fx(t.assembly), 'คะแนน')} · ส่งสรุป ${x.assemblySent}/${t.assemblyN} ครั้ง ผ่าน ${x.assemblyOk}`,
    act: `${got(fx(x.actEarned), fx(t.act), 'คะแนน')} · ส่ง ${x.actSent}/${t.actN} งาน ผ่าน ${x.actOk}`,
    special: `ร่วมแล้ว <b class="got">${x.specialOk}</b> กิจกรรม (ร่วม 1 กิจกรรมก็ได้เต็ม${x.specialOk ? ' 🏆' : ''}) · ร่วมมากสุดในห้อง ${t.specialTopN || 0} · มีทั้งหมด ${t.specialN} กิจกรรม${x.specialSent > x.specialOk ? ` · รอตรวจ ${x.specialSent - x.specialOk}` : ''}`
  };
  let weak = null;
  PART_LIST.forEach(([k]) => { if (d.active[k] && W[k] && (!weak || r[k] / W[k] < r[weak] / W[weak])) weak = k; });
  return `<div class="card pad bars">${PART_LIST.map(([k, icn, l]) => {
      const on = d.active[k], v = r[k], w = W[k];
      return `<div class="b${on ? '' : ' off'}"><div class="row">${icBadge(icn, 'sm')}<span>${l}</span><b class="right">${on ? fx(v) + '/' + fx(w) : '—'}</b></div>
        <div class="prog"><i style="width:${on && w ? Math.min(100, v / w * 100) : 0}%"></i></div><div class="small muted">${on ? sub[k] : 'ยังไม่มีข้อมูลส่วนนี้ (ไม่นำมาคิด)'}</div>${on ? redoBtn(k, w && v >= w, redo) : ''}</div>`;
    }).join('')}<p class="small muted" style="margin:4px 0 0">“เต็ม” = เพื่อนที่ทำได้มากที่สุดในห้อง · เวร = ผ่านทุกครั้งที่ถึงเวร · กิจกรรมพิเศษ = ร่วม 1 กิจกรรมก็ได้เต็ม</p></div>
    ${weak && r[weak] < W[weak] ? `<div class="card pad mt warn-box small">💡 ส่วนที่ควรเก็บคะแนนเพิ่ม: <b>${PART_LIST.find(p => p[0] === weak)[2]}</b> (${fx(r[weak])}/${fx(W[weak])})</div>` : ''}`;
}
function sinceNote(d) { return d.from ? `<div class="small muted center" style="margin-top:6px">🔒 นับเฉพาะข้อมูลหลังวันที่ ${thDate(d.from)}</div>` : ''; }

PAGES.score = (tab) => {
  if (!isTeacher()) return scoreStudent();
  SCT.tab = tab || SCT.tab;
  const head = `<div class="sec-title"><h2>${ic('score','hi')}คะแนนและเกรด</h2>${isAdmin() ? `<a class="btn sm ghost" href="#/settings">${ic('settings', 'in')} ตั้งค่า</a>` : ''}</div>`
    + seg([['overview', 'ภาพรวมห้อง'], ['now', 'คะแนนสะสม'], ['rounds', 'รอบคะแนน & เกรด']], SCT.tab, 'A.scTab');
  if (SCT.tab === 'rounds') return roundsTeacher(head);
  if (SCT.tab === 'overview') return overviewTeacher(head);
  view(head + `<div class="card pad"><p class="small muted" style="margin-top:0">รวมคะแนนจาก ออมเงิน · ทำเวร · เข้าแถว · กิจกรรม · กิจกรรมพิเศษ แต่ละส่วนเทียบกับคนที่ทำได้มากที่สุดในห้อง (ได้เต็มส่วนนั้น) ส่วนที่ยังไม่มีใครได้คะแนนจะไม่นำมาคิด</p>
    <button class="btn primary block big" onclick="A.computeGrades(this)">🧮 คำนวณคะแนนสะสม</button></div><div id="scoreOut" class="mt"></div>`);
  if (SC) renderScore();
};

function myHeat(g, d, r, gr) {
  const cols = PART_LIST.filter(([k]) => d.active[k] || g.rounds.some(c => gr && gr.rounds[c.key] && gr.rounds[c.key].parts && gr.rounds[c.key].parts[k] !== undefined));
  if (!cols.length) return '';
  const cell = (v, max) => max ? `<span class="c" style="background:${heatColor(Math.min(1, v / max))}">${fx(v)}<small>/${fx(max)}</small></span>` : `<span class="c na">–</span>`;
  const rowsH = [];
  g.rounds.forEach(c => {
    const x = gr && gr.rounds[c.key];
    if (!x || !x.parts) return;
    rowsH.push(`<div class="hrow"><span class="nm">${esc(c.name.replace('คะแนนเก็บ', 'เก็บ'))}</span>${cols.map(([k]) => x.parts[k] !== undefined ? cell(x.parts[k], x.pmax ? x.pmax[k] : 0) : '<span class="c na">–</span>').join('')}<span class="tot"><i style="width:${x.score / c.max * 100}%;background:${heatColor(x.score / c.max)}"></i><b>${fx(x.score)}/${c.max}</b></span></div>`);
  });
  rowsH.push(`<div class="hrow"><span class="nm">สะสมตอนนี้</span>${cols.map(([k]) => d.active[k] ? cell(r[k], d.weights[k]) : '<span class="c na">–</span>').join('')}<span class="tot"><i style="width:${r.pct}%;background:${heatColor(r.pct / 100)}"></i><b>${Math.round(r.pct)}%</b></span></div>`);
  return `<div class="card pad mb"><h3 class="mb">🟩 ตารางสีคะแนนของฉัน</h3>
    <div class="heat mine"><div class="hrow hh"><span class="nm"></span>${cols.map(([k]) => `<span class="c">${PART_NAME[k]}</span>`).join('')}<span class="tot">รวม</span></div>${rowsH.join('')}</div>
    <div class="small muted mt">เขียว = ได้เต็ม · เหลือง = ครึ่ง ๆ · แดง = ยังไม่ได้ · ส่วนไหนน้อย กด “ขอส่งงานเพิ่ม” ด้านล่างได้</div></div>`;
}

function scoreStudent() {
  return load('scoreCompute', {}, d => load('roundsGet', {}, g => load('redoMine', {}, redo => {
    const r = d.rows[0], gr = g.rows[0];
    if (!r) return view(empty('ยังไม่มีข้อมูลคะแนน'));
    const anyRound = g.rounds.some(c => gr && gr.rounds[c.key]);
    view(`<div class="sec-title"><h2>${ic('score','hi')}คะแนนของฉัน</h2></div>
      ${myHeat(g, d, r, gr)}
      ${anyRound ? `<div class="card pad"><h3 class="mb">📑 คะแนนแต่ละรอบ</h3>
        ${g.rounds.map(c => { const x = gr.rounds[c.key]; return `<div style="padding:6px 0;border-bottom:1px dashed var(--soft)"><div class="row"><span class="grow">${esc(c.name)}</span><b>${x ? fx(x.score) : '<span class="muted">รอครู</span>'}</b><span class="muted small">/${c.max}</span></div>${x && x.parts ? roundPartsHtml(x, (g.info || {})[c.key]) : ''}</div>`; }).join('')}
        <div class="row mt"><b class="grow">รวม</b><b style="font-size:1.3rem">${fx(gr.total)}</b><span class="muted small">/${g.maxSum}</span>${gr.complete ? `<span class="small" style="margin-left:10px">เกรด</span><span class="grade ${gradeCls(gr.grade)}" style="margin-left:4px">${esc(gr.grade)}</span>` : ''}</div></div>` : ''}
      <div class="sec-title"><h3>📈 คะแนนสะสม${g.since ? 'รอบปัจจุบัน' : ''}</h3></div>
      <div class="card pad center"><div class="small muted">คะแนนสะสมตอนนี้</div><div class="big-grade">${fx(r.total)}<span style="font-size:1.2rem" class="muted">/${fx(d.wsum)}</span></div><div class="small muted">คิดเป็น ${fx(r.pct)}%</div>${sinceNote(d)}</div>
      <div class="mt">${scoreParts(r, d, redo)}</div>
      ${redo.length ? `<div class="sec-title"><h3>📝 คำขอส่งงานเพิ่มของฉัน</h3></div><div class="list">${redo.map(x => `<div class="li"><div class="grow"><div class="t">${REDO_TH[x.part]}${x.title ? ' · ' + esc(x.title) : ''}</div><div class="s">${thDate(x.ts.slice(0, 10))}${x.message ? ' · ' + esc(x.message) : ''}${x.note ? ' · ครู: ' + esc(x.note) : ''}</div></div>${redoChip(x)}</div>`).join('')}</div>` : ''}`);
  })));
}
const REDO_TH = { duty: 'ทำเวร', assembly: 'เข้าแถว', normal: 'กิจกรรม', special: 'กิจกรรมพิเศษ' };
function redoChip(x) {
  return { new: '<span class="chip warn">รอครู</span>', approved: `<span class="chip ok">เปิดถึง ${thDate(x.until)}</span>`, rejected: '<span class="chip bad">ไม่อนุมัติ</span>', expired: '<span class="chip">หมดเวลา</span>' }[x.status] || '';
}

/* ---------- คำขอส่งงานเพิ่ม (ครู) ---------- */
PAGES.redo = () => {
  if (!isTeacher()) return location.hash = '#/score';
  load('redoList', {}, list => {
    const nw = list.filter(x => x.status === 'new'), old = list.filter(x => x.status !== 'new');
    const card = x => `<div class="card pad mb"><div class="row"><b class="grow">${stuLine(x.username)}</b>${redoChip(x)}</div>
      <div class="mt">ขอส่งเพิ่ม: <b>${REDO_TH[x.part]}</b>${x.title ? `<div>📌 ${esc(x.title)}</div>` : ''}</div>${x.message ? `<div class="small" style="margin-top:4px">💬 ${esc(x.message)}</div>` : ''}
      <div class="small muted">${thDate(x.ts.slice(0, 10))} ${timeOf(x.ts)} น.</div>
      ${x.status === 'new' ? `<div class="row wrap mt"><label class="small">เปิดให้ส่งได้ <select id="rd_${x.id}"><option value="1">1 วัน</option><option value="3" selected>3 วัน</option><option value="7">7 วัน</option><option value="14">14 วัน</option></select></label>
        <button class="btn sm bad right" onclick="A.redoDecide('${x.id}',false)">ไม่อนุมัติ</button><button class="btn sm ok" onclick="A.redoDecide('${x.id}',true)">✓ อนุมัติ</button></div>` : ''}</div>`;
    view(`<div class="sec-title"><h2>${ic('act','hi')}คำขอส่งงานเพิ่ม</h2></div>
      <p class="small muted" style="margin:0 4px 10px">อนุมัติแล้ว นักเรียนส่งงานที่ปิดไปแล้ว / เวรวันที่พลาด ได้จนถึงวันที่กำหนด จากนั้นครูตรวจตามปกติ</p>
      ${nw.length ? nw.map(card).join('') : empty('ไม่มีคำขอใหม่')}
      ${old.length ? `<div class="sec-title"><h3>ที่จัดการแล้ว</h3></div>${old.slice(0, 30).map(card).join('')}` : ''}`);
  });
};

/** รายละเอียดแต่ละส่วนในรอบ: ได้กี่คะแนนจากเต็ม + ทำได้เท่าไรเทียบคนที่ทำได้มากที่สุดในห้อง */
function roundPartsHtml(x, info) {
  const top = (info && info.top) || {}, d = x.detail || {};
  const what = {
    saving: [`ออมแล้ว ${baht(d.savingCash || 0)}`, `สูงสุดในห้อง ${baht(top.saving || 0)}`],
    duty: d.dutyDays !== undefined ? [`ถึงเวร ${d.dutyDays} ครั้ง`, `ผ่าน ${d.dutyClean || 0} ครั้ง`] : [`เวรสะอาด ${d.dutyClean || 0} ครั้ง`, `สูงสุดในห้อง ${top.duty || 0} ครั้ง`],
    assembly: [`ได้ ${fx(d.assemblyEarned || 0)} คะแนน`, `สูงสุดในห้อง ${fx(top.assembly || 0)}`],
    act: [`ได้ ${fx(d.actEarned || 0)} คะแนน`, `สูงสุดในห้อง ${fx(top.act || 0)}`],
    special: [`ร่วม ${d.specialOk || 0} กิจกรรม (1 กิจกรรม = เต็ม)`, `ร่วมมากสุดในห้อง ${top.specialN || 0}`]
  };
  return `<div class="rparts">${PART_LIST.filter(p => x.parts[p[0]] !== undefined).map(([k, , l]) => {
    const got = x.parts[k], max = x.pmax && x.pmax[k] !== undefined ? x.pmax[k] : null;
    return `<div class="rp"><span class="grow">${l}${x.detail ? `<div class="small muted">${what[k][0]} · ${what[k][1]}</div>` : ''}</span><b class="${max !== null && got >= max ? 'ok' : ''}">${fx(got)}</b>${max !== null ? `<span class="muted small">/${max}</span>` : ''}</div>`;
  }).join('')}<div class="small muted" style="margin-top:4px">เต็มของแต่ละส่วน = เพื่อนที่ทำได้มากที่สุดในห้อง · เวร = ผ่านกี่ครั้งจากที่ถึงเวร · กิจกรรมพิเศษ = ร่วม 1 กิจกรรมก็ได้เต็ม</div></div>`;
}

/* ---------- ภาพรวมห้อง (ครู) ---------- */
const OV = { all: false, sort: 'no' };
const PART_NAME = { saving: 'ออม', duty: 'เวร', assembly: 'เข้าแถว', act: 'กิจกรรม', special: 'พิเศษ' };
const PART_EMO = { saving: '🐷', duty: '🧹', assembly: '🚩', act: '📋', special: '⭐' };
function heatColor(p) { // p = 0..1 → แดง → เหลือง → เขียว
  if (p === null) return '#eef2f3';
  const h = Math.round(p * 130); return `hsl(${h} 70% ${p >= .999 ? 42 : 52}%)`;
}
function overviewTeacher(head) {
  load('classOverview', { all: OV.all }, d => { SC = d.calc; renderOverview(head, d); });
}
function renderOverview(head, d) {
  const c = d.calc, W = c.weights, rows = c.rows, act = PART_LIST.filter(([k]) => c.active[k]);
  if (!rows.length) return view(head + empty('ยังไม่มีนักเรียน'));
  const n = rows.length, avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;
  const pctOf = (r, k) => W[k] ? r[k] / W[k] : 0;
  const avgPct = avg(rows.map(r => r.pct));
  const cash = rows.reduce((t, r) => t + (r.detail.savingCash || 0), 0);
  const dDays = rows.reduce((t, r) => t + (r.detail.dutyDays || 0), 0), dOk = rows.reduce((t, r) => t + Math.min(r.detail.dutyClean || 0, r.detail.dutyDays || 0), 0);
  const jobs = rows.reduce((t, r) => t + r.detail.actSent + r.detail.specialSent + r.detail.assemblySent, 0);
  const jobsMax = n * ((c.targets.actN || 0) + (c.targets.specialN || 0) + (c.targets.assemblyN || 0));
  const kpi = (emo, big, label, sub, col) => `<div class="kpi" style="--k:${col}"><div class="emo">${emo}</div><div class="big">${big}</div><div class="lbl">${label}</div>${sub ? `<div class="sub">${sub}</div>` : ''}</div>`;
  const mood = avgPct >= 80 ? '🌟 ยอดเยี่ยม' : avgPct >= 65 ? '😊 ดี' : avgPct >= 50 ? '🙂 พอใช้' : '⚠️ ต้องเร่ง';
  // แถบรายส่วน
  const partBars = act.map(([k, , l]) => {
    const p = avg(rows.map(r => pctOf(r, k))), full = rows.filter(r => pctOf(r, k) >= .999).length, zero = rows.filter(r => r[k] <= 0).length;
    return `<div class="pbar"><div class="row"><span class="emo">${PART_EMO[k]}</span><b class="grow">${l}</b><b style="color:${heatColor(p)}">${Math.round(p * 100)}%</b></div>
      <div class="track"><i style="width:${Math.max(2, p * 100)}%;background:${heatColor(p)}"></i></div>
      <div class="small muted">ได้เต็ม ${full} คน · ยังไม่ได้คะแนน <span style="color:${zero ? 'var(--bad)' : 'inherit'}">${zero} คน</span></div></div>`;
  }).join('');
  // การกระจายคะแนน
  const bands = [[80, 101, '80+', '#10B981'], [70, 80, '70–79', '#84cc16'], [60, 70, '60–69', '#eab308'], [50, 60, '50–59', '#f97316'], [0, 50, '<50', '#E11D48']].reverse();
  const cnt = bands.map(b => rows.filter(r => r.pct >= b[0] && r.pct < b[1]).length), mx = Math.max(1, ...cnt);
  const dist = `<div class="dist">${bands.map((b, i) => `<div class="col"><div class="v">${cnt[i]}</div><div class="bar" style="height:${cnt[i] / mx * 100}%;background:${b[3]}"></div><div class="x">${b[2]}%</div></div>`).join('')}</div>`;
  // เส้นเวลา
  const tl = d.timeline, series = [['sent', 'ส่งงาน/รายงาน', '#0E7490'], ['dutyOk', 'เวรผ่าน', '#10B981'], ['savers', 'คนออมเงิน', '#F59E0B']];
  const Wd = 340, Hd = 150, pad = 22, ymax = Math.max(4, ...tl.flatMap(t => series.map(([k]) => t[k])));
  const X = i => pad + i * (Wd - pad - 6) / Math.max(1, tl.length - 1), Y = v => Hd - 18 - v / ymax * (Hd - 30);
  const grid = [0, .5, 1].map(f => { const v = Math.round(ymax * f); return `<line x1="${pad}" x2="${Wd - 4}" y1="${Y(v)}" y2="${Y(v)}" stroke="#d8e6e3" stroke-dasharray="3 3"/><text x="${pad - 4}" y="${Y(v) + 3}" text-anchor="end" font-size="9" fill="#4E6B78">${v}</text>`; }).join('');
  const lines = series.map(([k, , col]) => {
    const pts = tl.map((t, i) => `${X(i).toFixed(1)},${Y(t[k]).toFixed(1)}`).join(' ');
    return `<polygon points="${X(0)},${Y(0)} ${pts} ${X(tl.length - 1)},${Y(0)}" fill="${col}" opacity=".10"/><polyline points="${pts}" fill="none" stroke="${col}" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>`
      + tl.map((t, i) => t[k] ? `<circle cx="${X(i)}" cy="${Y(t[k])}" r="2.4" fill="${col}"><title>${thDate(t.date)} · ${t[k]}</title></circle>` : '').join('');
  }).join('');
  const ticks = tl.map((t, i) => ((i % 7 === 0 && i < tl.length - 4) || i === tl.length - 1) ? `<text x="${X(i)}" y="${Hd - 4}" text-anchor="${i === tl.length - 1 ? 'end' : i === 0 ? 'start' : 'middle'}" font-size="9" fill="#4E6B78">${+t.date.slice(8)}/${+t.date.slice(5, 7)}</text>` : '').join('');
  const life = `<svg viewBox="0 0 ${Wd} ${Hd}" class="life">${grid}${lines}${ticks}</svg>
    <div class="legend">${series.map(([k, l, col]) => `<span><i style="background:${col}"></i>${l} <b>${tl.reduce((t, x) => t + x[k], 0)}</b></span>`).join('')}</div>`;
  // ตารางสีรายคน
  let list = rows.map((r, i) => ({ r, i }));
  if (OV.sort === 'low') list.sort((a, b) => a.r.pct - b.r.pct); else if (OV.sort === 'high') list.sort((a, b) => b.r.pct - a.r.pct);
  const heat = `<div class="heat"><div class="hrow hh"><span class="nm">ชื่อ</span>${act.map(([k, , l]) => `<span class="c">${PART_NAME[k]}</span>`).join('')}<span class="tot">รวม</span></div>
    ${list.map(({ r, i }) => `<div class="hrow tap" onclick="A.scPerson(${i})"><span class="nm">${esc(r.no)}. ${esc(r.nickname || r.firstName)}</span>${act.map(([k]) => { const p = pctOf(r, k); return `<span class="c" style="background:${heatColor(p)}">${fx(r[k])}</span>`; }).join('')}<span class="tot"><i style="width:${r.pct}%;background:${heatColor(r.pct / 100)}"></i><b>${Math.round(r.pct)}%</b></span></div>`).join('')}</div>`;
  // ต้องดูแล
  const watch = rows.map((r, i) => ({ r, i })).filter(x => x.r.pct < 50).sort((a, b) => a.r.pct - b.r.pct).slice(0, 8);
  const weakOf = r => act.map(([k, , l]) => [l, pctOf(r, k)]).sort((a, b) => a[1] - b[1]).slice(0, 2).filter(x => x[1] < .999).map(x => x[0]).join(', ');
  view(head + `
    <div class="row wrap mb"><div class="seg sm">${[['0', 'รอบปัจจุบัน'], ['1', 'ทั้งเทอม']].map(([v, l]) => `<button class="${String(+OV.all) === v ? 'on' : ''}" onclick="A.ovAll(${v})">${l}</button>`).join('')}</div>
      <span class="small muted right">${OV.all || !d.since ? 'ข้อมูลทั้งหมด' : '🔒 หลัง ' + thDate(d.since)} · ${n} คน</span></div>
    <div class="card pad mb center ovhero"><div class="small muted">คะแนนเฉลี่ยของห้อง</div>
      <div class="ring" style="--p:${avgPct};--c:${heatColor(avgPct / 100)}"><b>${Math.round(avgPct)}<small>%</small></b></div><div class="h">${mood}</div></div>
    <div class="kpis mb">
      ${kpi('🐷', baht(cash), 'ออมรวมทั้งห้อง', `สูงสุด ${baht(c.targets.savingTop)}`, '#F59E0B')}
      ${kpi('🧹', dDays ? Math.round(dOk / dDays * 100) + '%' : '–', 'เวรผ่าน', `${dOk}/${dDays} ครั้งที่ถึงเวร`, '#10B981')}
      ${kpi('📋', jobsMax ? Math.round(jobs / jobsMax * 100) + '%' : '–', 'ส่งงานแล้ว', `${jobs}/${jobsMax} ชิ้น`, '#0E7490')}
      ${kpi('⚠️', watch.length, 'ต่ำกว่า 50%', watch.length ? 'ควรติดตาม' : 'ไม่มี 🎉', watch.length ? '#E11D48' : '#10B981')}
    </div>
    <div class="card pad mb"><h3 class="mb">📊 ห้องทำแต่ละส่วนได้กี่ %</h3>${partBars || '<p class="muted">ยังไม่มีข้อมูล</p>'}</div>
    <div class="card pad mb"><h3>📈 ชีวิตห้องเรียน ${tl.length} วันล่าสุด</h3><p class="small muted" style="margin:2px 0 6px">แต่ละวันมีกี่คนส่งงาน · เวรผ่าน · ออมเงิน</p>${life}</div>
    <div class="card pad mb"><h3 class="mb">👥 นักเรียนกระจายอยู่ช่วงไหน</h3>${dist}</div>
    ${watch.length ? `<div class="card pad mb warn-box"><h3 class="mb">🔔 ควรติดตาม</h3>${watch.map(({ r, i }) => `<div class="row tap" style="padding:5px 0" onclick="A.scPerson(${i})"><b class="grow">${esc(r.no)}. ${esc(r.nickname || r.firstName)}</b><span class="small">พลาด: ${esc(weakOf(r))}</span><b style="margin-left:8px;color:var(--bad)">${Math.round(r.pct)}%</b></div>`).join('')}</div>` : ''}
    <div class="card pad mb"><h3 class="mb">🟩 ตารางสีรายคน</h3><div class="row mb"><span class="small muted grow">เรียงตาม</span><div class="seg sm">${[['no', 'เลขที่'], ['low', 'น้อย→มาก'], ['high', 'มาก→น้อย']].map(([k, l]) => `<button class="${OV.sort === k ? 'on' : ''}" onclick="A.ovSort('${k}')">${l}</button>`).join('')}</div></div>
      <div class="small muted mb">เขียว = ได้เต็ม · เหลือง = ครึ่ง ๆ · แดง = ยังไม่ได้ · แตะชื่อดูรายละเอียด<br>คะแนนเต็ม: ${act.map(([k, , l]) => `${l} ${fx(W[k])}`).join(' · ')}</div>${heat}</div>`);
  window._OVD = { head, d };
}

function gradeCls(g) { return +g === 0 ? 'g0' : +g < 2 ? 'g1' : ''; }
function renderScore() {
  const d = SC, W = d.weights, out = $('#scoreOut');
  if (!out) return;
  const col = k => d.active[k] ? fx(W[k]) : '–';
  out.innerHTML = `${d.from ? `<div class="card pad mb warn-box small row">🔒 นับเฉพาะข้อมูลหลังวันที่ <b>${thDate(d.from)}</b> (ข้อมูลก่อนหน้าคิดในรอบที่แล้ว)<button class="btn sm right" onclick="A.scUnlock()">ปลดล็อก</button></div>` : ''}
    <div class="row wrap mb"><button class="btn sm ok" onclick="A.exportXlsx()">📊 Excel</button><button class="btn sm bad" onclick="A.exportPdf(this)">📄 PDF</button><button class="btn sm line" onclick="A.scAnnounce('current',this)">📣 ประกาศใน LINE</button><span class="small muted right">คำนวณ ${timeOf(d.at)} น.</span></div>
    <p class="small muted" style="margin:0 4px 8px">แตะชื่อเพื่อดูว่าแต่ละคนพลาดส่วนไหน</p>
    <div class="tbl-wrap"><table><thead><tr><th>เลขที่</th><th class="l">ชื่อ</th><th>ออม<br>${col('saving')}</th><th>เวร<br>${col('duty')}</th><th>เข้าแถว<br>${col('assembly')}</th><th>กิจกรรม<br>${col('act')}</th><th>พิเศษ<br>${col('special')}</th><th>รวม<br>${fx(d.wsum)}</th><th>%</th></tr></thead>
    <tbody>${d.rows.map((r, i) => `<tr class="tap" onclick="A.scPerson(${i})"><td>${esc(r.no)}</td><td class="l">${esc(r.firstName)}</td>${PART_LIST.map(([k]) => `<td>${d.active[k] ? fx(r[k]) : '–'}</td>`).join('')}<td><b>${fx(r.total)}</b></td><td>${fx(r.pct)}</td></tr>`).join('')}</tbody></table></div>`;
}

/* ----- รอบคะแนน (ครู) ----- */
function roundsTeacher(head) {
  return load('roundsGet', {}, g => { RG = g; renderRounds(head); });
}
function renderRounds(head) {
  const g = RG, calcs = g.rounds.filter(c => c.type === 'calc');
  const card = c => {
    const m = g.meta[c.key], n = g.rows.filter(r => r.rounds[c.key]).length;
    const status = m ? `<span class="chip ok">บันทึกแล้ว ${n} คน</span> <span class="small muted">${thDate(m.at.slice(0, 10))} ${timeOf(m.at)} น.${m.to ? ' · ข้อมูล' + (m.from ? 'หลัง ' + thDate(m.from) + ' ' : '') + 'ถึง ' + thDate(m.to) : ''}</span>` : '<span class="chip warn">ยังไม่ได้บันทึก</span>';
    const tools = m ? `<button class="btn sm line" onclick="A.scAnnounce('${c.key}',this)">📣 ประกาศ</button><button class="btn sm ghost" onclick="A.rdClear('${c.key}')">🗑️ ล้าง</button>` : '';
    if (c.type === 'manual') return `<div class="card pad mb"><div class="row"><h3 class="grow">✏️ ${esc(c.name)}</h3><span class="chip">เต็ม ${c.max}</span></div><div class="mt">${status}</div>
      <p class="small muted">ครูกรอกคะแนนเอง</p><div class="row wrap"><button class="btn sm primary" onclick="A.rdManual('${c.key}')">✏️ กรอกคะแนน</button>${tools}</div></div>`;
    const first = calcs[0] === c, defFrom = m ? (m.from || '') : (first ? '' : g.since), defTo = m && m.to ? m.to : S.today;
    return `<div class="card pad mb"><div class="row"><h3 class="grow">🧮 ${esc(c.name)}</h3><span class="chip">เต็ม ${c.max}</span></div><div class="mt">${status}</div>
      <p class="small muted">นำคะแนนสะสมทุกส่วนในช่วงวันที่ มาเฉลี่ยให้เต็ม ${c.max} คะแนน</p>
      <div class="grid2"><label>นับหลังวันที่ <span class="small">(ว่าง = ตั้งแต่แรก)</span><input type="date" id="rf_${c.key}" value="${defFrom}"></label><label>ถึงวันที่<input type="date" id="rt_${c.key}" value="${defTo}"></label></div>
      <label class="row" style="color:var(--text);margin:4px 0 10px"><input type="checkbox" id="rl_${c.key}" ${m ? (m.lock ? 'checked' : '') : (first ? 'checked' : '')}> 🔒 ต่อไปไม่นำข้อมูลที่คิดในรอบนี้มาคิดอีก</label>
      <div class="row wrap"><button class="btn sm primary" onclick="A.rdCalc('${c.key}',this)">🧮 ${m ? 'คำนวณใหม่' : 'คำนวณและบันทึก'} (เต็ม ${c.max})</button>${tools}</div></div>`;
  };
  const dist = {};
  g.rows.forEach(r => { if (r.complete) dist[r.grade] = (dist[r.grade] || 0) + 1; });
  view(head + `${g.since ? `<div class="card pad mb warn-box small row">🔒 ตอนนี้คะแนนสะสมนับเฉพาะข้อมูลหลังวันที่ <b>${thDate(g.since)}</b><button class="btn sm right" onclick="A.scUnlock()">ปลดล็อก</button></div>` : ''}
    ${g.rounds.map(card).join('')}
    <div class="sec-title"><h3>📋 สรุปคะแนนรวม (${g.maxSum}) และเกรด</h3></div>
    <div class="row wrap mb"><button class="btn sm ok" onclick="A.exportRounds()">📊 ส่งออก Excel</button><button class="btn sm line" onclick="A.scAnnounce('total',this)">📣 ประกาศคะแนนรวม</button></div>
    ${Object.keys(dist).length ? `<div class="row wrap mb">${g.scale.map(([, gd]) => `<span class="chip">${gd}: ${dist[gd] || 0} คน</span>`).join('')}</div>` : ''}
    <div class="tbl-wrap"><table><thead><tr><th>เลขที่</th><th class="l">ชื่อ</th>${g.rounds.map(c => `<th>${esc(c.name.replace('คะแนนเก็บ', 'เก็บ'))}<br>${c.max}</th>`).join('')}<th>รวม<br>${g.maxSum}</th><th>เกรด</th></tr></thead>
    <tbody>${g.rows.map(r => `<tr><td>${esc(r.no)}</td><td class="l">${esc(r.firstName)}</td>${g.rounds.map(c => `<td>${r.rounds[c.key] ? fx(r.rounds[c.key].score) : '–'}</td>`).join('')}<td><b>${fx(r.total)}</b></td><td>${r.complete ? `<span class="grade ${gradeCls(r.grade)}">${esc(r.grade)}</span>` : '<span class="small muted">รอ</span>'}</td></tr>`).join('')}</tbody></table></div>`);
}

/* ============================== นักเรียน & ครู ============================== */
const ST = { tab: 'stu', list: [] };
PAGES.students = (tab) => {
  if (!isTeacher()) return PAGES.home();
  ST.tab = tab || ST.tab;
  if (ST.tab === 'bulk') return renderBulk();
  return load('usersList', {}, list => { ST.list = list; renderUsers(); });
};
function renderUsers() {
  const tabs = [['stu', 'นักเรียน'], ['tea', 'ครู']]; if (isAdmin()) tabs.push(['bulk', '+ เพิ่มหลายคน']);
  const stus = ST.list.filter(u => u.role === 'student'), teas = ST.list.filter(u => u.role !== 'student');
  const rows = ST.tab === 'tea' ? teas : stus;
  view(`<div class="sec-title"><h2>${ic('students','hi')}จัดการผู้ใช้</h2>${isAdmin() ? `<button class="btn sm primary" onclick="A.userForm(null,'${ST.tab === 'tea' ? 'teacher' : 'student'}')">+ เพิ่ม</button>` : ''}</div>
    ${seg(tabs, ST.tab, 'A.stTab')}
    ${ST.tab === 'stu' ? `<div class="row mb" style="margin-top:-4px"><p class="small muted grow" style="margin:0 4px">${stus.length} คน · แตะชื่อเพื่อแก้ไข/ตั้งหัวหน้าห้อง</p>${isAdmin() ? `<a class="btn sm sea" href="#/roster">${ic('roster', 'in')} จัดเวรแบบลากวาง</a>` : ''}</div>` : ''}
    <div class="list">${rows.map(u => `<div class="li${isAdmin() ? ' tap' : ''}" ${isAdmin() ? `onclick="A.userForm('${esc(u.username)}')"` : ''}>
      <span class="no">${u.role === 'student' ? esc(u.no) : u.role === 'admin' ? '⭐' : '👩‍🏫'}</span>
      <div class="grow"><div class="t">${esc(u.firstName)} ${u.nickname ? `<span class="muted small">(${esc(u.nickname)})</span>` : ''} ${u.active ? '' : '<span class="chip bad">ปิดใช้งาน</span>'}</div>
      <div class="s">${esc(u.username)}${u.classRole ? ` · <span class="chip info">${CLASSROLE_TH[u.classRole]}</span>` : ''}${u.role !== 'student' ? ' · ' + ROLE_TH[u.role] : ''}${u.dutyDay ? ' · เวร ' + String(u.dutyDay).split(',').map(x => DAYS[+x]).join(',') : ''}</div></div>
      ${isAdmin() ? '<span class="muted">›</span>' : ''}</div>`).join('') || empty('ยังไม่มีรายชื่อ')}</div>`);
}
function renderBulk() {
  view(`<div class="sec-title"><h2>${ic('students','hi')}เพิ่มนักเรียนทีละหลายคน</h2></div>${seg([['stu', 'นักเรียน'], ['tea', 'ครู'], ['bulk', '+ เพิ่มหลายคน']], 'bulk', 'A.stTab')}
    <div class="card pad"><p class="small" style="margin-top:0">คัดลอกจาก Excel/Google Sheets วางได้เลย <b>1 บรรทัด = 1 คน</b> เรียงคอลัมน์:<br>
    <code>เลขที่ | ชื่อจริง-นามสกุล | ชื่อเล่น | ชื่อผู้ใช้ (เช่น รหัสนักเรียน)</code><br>
    <span class="muted">ระบบตั้ง <b>รหัสผ่าน = ชื่อผู้ใช้</b> ให้อัตโนมัติ · คั่นด้วยแท็บหรือจุลภาค</span></p>
    <textarea id="bulkText" rows="8" placeholder="1&#9;ด.ช.สมชาย ใจดี&#9;ชาย&#9;65001&#10;2&#9;ด.ญ.สมหญิง รักเรียน&#9;หญิง&#9;65002" oninput="A.bulkPreview()"></textarea>
    <div id="bulkPrev" class="mt"></div></div>`);
}
function parseBulk(text) {
  return text.split(/\r?\n/).map(l => l.trim()).filter(Boolean).map(l => {
    const p = (l.includes('\t') ? l.split('\t') : l.split(',')).map(x => x.trim());
    return { no: p[0] || '', firstName: p[1] || '', nickname: p[2] || '', username: p[3] || '' };
  }).filter(r => r.firstName && r.username && !/^เลขที่$/.test(r.no));
}

/* ============================== ตั้งค่า ============================== */
/* ============================== จัดเวร (ลากวาง) — เฉพาะครูแอดมิน ============================== */
const RS = { map: {}, list: [], sel: null, dirty: false, drag: null };
const RS_DAYS = [1, 2, 3, 4, 5];
const RS_COLOR = { 1: '#FDE68A', 2: '#FBCFE8', 3: '#BBF7D0', 4: '#FED7AA', 5: '#BFDBFE' };

PAGES.roster = async () => {
  if (!isAdmin()) { UI.toast('เฉพาะครูแอดมินเท่านั้นที่จัดเวรได้', 'err'); return PAGES.duty(); }
  if (RS.dirty && RS.list.length) return renderRoster();
  const nav = S.nav; skeleton();
  try {
    const list = await api('usersList');
    if (nav !== S.nav) return;
    RS.list = list.filter(u => u.role === 'student' && u.active).sort((a, b) => num(a.no) - num(b.no));
    RS.map = {};
    RS.list.forEach(u => { RS.map[u.username] = new Set(String(u.dutyDay || '').split(',').filter(d => /^[1-5]$/.test(d))); });
    RS.sel = null; RS.dirty = false;
    renderRoster();
  } catch (e) { view(`<div class="card pad">⚠️ ${esc(e.message)}</div>`); }
};

const RS_DNAME = ['ไม่มีเวร', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์'];
const rsName = u => String(u.firstName || '').replace(/^(เด็กชาย|เด็กหญิง|ด\.ช\.|ด\.ญ\.|นางสาว|น\.ส\.|นาย|นาง)\s*/, '');
function rsChip(u, from) {
  const sel = RS.sel && RS.sel.u === u.username && String(RS.sel.from) === String(from);
  return `<span class="dchip${sel ? ' sel' : ''}" data-u="${esc(u.username)}" data-from="${from}"><b>${esc(u.no)}</b><span class="nm">${esc(rsName(u))}</span></span>`;
}
function renderRoster() {
  rsCleanup(); document.body.classList.add('roster-mode');
  const pool = RS.list.filter(u => !RS.map[u.username].size);
  const per = RS_DAYS.map(d => RS.list.filter(u => RS.map[u.username].has(String(d))));
  const avg = RS.list.length / 5;
  const selU = RS.sel ? RS.list.find(u => u.username === RS.sel.u) : null;
  view(`<div class="sec-title"><a class="btn ghost sm" href="#/duty">‹ กลับ</a><h2>${ic('roster', 'hi')}จัดเวร</h2></div>
    <p class="small muted" style="margin:-4px 4px 12px"><b>กดค้างที่ชื่อแล้วลาก</b>ไปวางที่วัน (ลากลงแถบวันด้านล่างจอก็ได้) หรือ<b>แตะชื่อ แล้วแตะวัน</b></p>
    <div class="row wrap mb"><button class="btn sm" onclick="A.rsAuto()">✨ จัดอัตโนมัติ (เฉลี่ยเท่ากัน)</button><button class="btn sm bad" onclick="A.rsClear()">ล้างทั้งหมด</button></div>
    <div class="card dz pool" data-day="0">
      <div class="dz-head"><b>ยังไม่มีเวร</b><span class="chip ${pool.length ? 'warn' : 'ok'}">${pool.length ? pool.length + ' คน' : 'จัดครบแล้ว ✓'}</span></div>
      <div class="dz-body">${pool.map(u => rsChip(u, 0)).join('') || '<span class="small muted">ลากชื่อมาวางที่นี่เพื่อเอาออกจากเวร</span>'}</div>
    </div>
    <div class="days-grid">${RS_DAYS.map((d, i) => `
      <div class="card dz" data-day="${d}" style="--dc:${RS_COLOR[d]}">
        <div class="dz-head"><span class="dz-day">${DAYS[d]}</span><b>วัน${RS_DNAME[d]}</b>
          <span class="chip ${per[i].length < Math.floor(avg) ? 'warn' : 'info'} right">${per[i].length} คน</span></div>
        <div class="dz-body">${per[i].map(u => rsChip(u, d)).join('') || '<span class="small muted">ยังไม่มีคน</span>'}</div>
      </div>`).join('')}</div>
    <div style="height:150px"></div>
    <div id="rsDock" class="rs-dock${selU ? ' picking' : ''}">
      <div class="rs-dock-title">${selU ? `<span class="grow">ย้าย <b>${esc(selU.no)} ${esc(rsName(selU))}</b> ไปที่…</span><button class="btn sm" onclick="A.rsUnsel()">ยกเลิก</button>`
        : `<span class="grow">${RS.dirty ? '<b style="color:var(--warn)">ยังไม่ได้บันทึก</b>' : 'บันทึกแล้ว ✓'} · มีเวร ${RS.list.length - pool.length}/${RS.list.length} คน</span><button class="btn primary sm" onclick="A.rsSave(this)" ${RS.dirty ? '' : 'disabled'}>💾 บันทึก</button>`}</div>
      <div class="rs-dock-row">${[0, 1, 2, 3, 4, 5].map(d => `<button class="dock-t" data-day="${d}" style="--dc:${RS_COLOR[d] || '#FEF3C7'}"><span>${d ? DAYS[d] : '✕'}</span><small>${d ? per[d - 1].length + ' คน' : 'เอาออก'}</small></button>`).join('')}</div>
    </div>`);
  rsBind();
}
function rsMove(u, from, to) {
  const set = RS.map[u]; if (!set) return;
  from = String(from); to = String(to);
  if (from === to) return;
  if (to === '0') { if (from === '0') return; set.delete(from); }
  else { if (from !== '0') set.delete(from); set.add(to); }
  RS.dirty = true;
}
function rsBind() {
  const root = $('#view');
  root.querySelectorAll('.dchip').forEach(ch => ch.addEventListener('pointerdown', rsDown));
  root.querySelectorAll('.dz, .dock-t').forEach(z => z.addEventListener('click', e => {
    if (!RS.sel || e.target.closest('.dchip') || Date.now() - RS.selAt < 120) return;
    rsMove(RS.sel.u, RS.sel.from, z.dataset.day); RS.sel = null; renderRoster();
  }));
}
/** ลากด้วย Pointer Events: ฟังที่ window, ไม่เลื่อนจออัตโนมัติ (เดิมทำให้มือถือยกเลิกการลากแล้วชื่อไปตกที่วันอังคาร) */
function rsDown(e) {
  if (e.button > 0 || RS.drag) return;
  const ch = e.currentTarget;
  RS.drag = { el: ch, id: e.pointerId, u: ch.dataset.u, from: ch.dataset.from, x: e.clientX, y: e.clientY, on: false, ghost: null, zone: null };
  window.addEventListener('pointermove', rsMoveEv, { passive: false });
  window.addEventListener('pointerup', rsUp);
  window.addEventListener('pointercancel', rsCancel);
}
function rsHit(x, y) {
  const el = document.elementFromPoint(x, y);
  return el ? el.closest('.dock-t, .dz') : null;
}
function rsMoveEv(e) {
  const d = RS.drag; if (!d || e.pointerId !== d.id) return;
  if (!d.on) {
    if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 8) return;
    d.on = true;
    d.ghost = d.el.cloneNode(true); d.ghost.classList.remove('sel'); d.ghost.classList.add('ghost');
    document.body.appendChild(d.ghost);
    d.el.classList.add('lifted'); document.body.classList.add('dragging');
    const dock = $('#rsDock'); if (dock) dock.classList.add('dragmode');
  }
  e.preventDefault();
  d.ghost.style.transform = `translate(${e.clientX - 24}px, ${e.clientY - 46}px) rotate(-3deg)`;
  const z = rsHit(e.clientX, e.clientY);
  if (z !== d.zone) { if (d.zone) d.zone.classList.remove('over'); if (z) z.classList.add('over'); d.zone = z; }
}
function rsEnd() {
  window.removeEventListener('pointermove', rsMoveEv);
  window.removeEventListener('pointerup', rsUp);
  window.removeEventListener('pointercancel', rsCancel);
  const d = RS.drag; RS.drag = null;
  document.body.classList.remove('dragging');
  if (d && d.ghost) d.ghost.remove();
  return d;
}
function rsUp(e) {
  if (RS.drag && e.pointerId !== RS.drag.id) return;
  const d = rsEnd(); if (!d) return;
  if (!d.on) { // แตะ = เลือก/ยกเลิกเลือก
    RS.sel = RS.sel && RS.sel.u === d.u && RS.sel.from === d.from ? null : { u: d.u, from: d.from };
    RS.selAt = Date.now();
    return renderRoster();
  }
  const z = rsHit(e.clientX, e.clientY) || d.zone;
  if (z) rsMove(d.u, d.from, z.dataset.day);
  RS.sel = null; renderRoster();
}
function rsCancel() { const d = rsEnd(); if (d && d.on) renderRoster(); } // ถูกยกเลิก = ไม่ย้าย
function rsCleanup() { document.querySelectorAll('.dchip.ghost').forEach(g => g.remove()); document.body.classList.remove('dragging'); }
window.addEventListener('blur', () => { if (RS.drag) rsCancel(); });
window.addEventListener('hashchange', () => { if (RS.drag) rsEnd(); rsCleanup(); document.body.classList.remove('roster-mode'); });

PAGES.settings = () => {
  if (!isAdmin()) return PAGES.home();
  return load('settingsGet', {}, s => {
    let scale = []; try { scale = JSON.parse(s.gradeScale); } catch (e) {}
    let rounds = []; try { rounds = JSON.parse(s.rounds) || []; } catch (e) {}
    S.roundsCfg = rounds;
    const groups = String(s.detectedGroups || '').split(',').filter(Boolean);
    view(`<div class="sec-title"><h2>${ic('settings','hi')}ตั้งค่าระบบ</h2></div>
    <form id="setForm" onsubmit="A.saveSettings(event)">
      <div class="card pad"><h3 class="mb">🏫 ข้อมูลห้องเรียน</h3>
        <label>ชื่อโรงเรียน<input name="schoolName" value="${esc(s.schoolName)}"></label>
        <div class="grid2"><label>ห้อง<input name="roomName" value="${esc(s.roomName)}" placeholder="ม.4/1"></label><label>ภาคเรียน<input name="term" value="${esc(s.term)}" placeholder="2/2569"></label></div>
        <label style="margin:0">ลิงก์เว็บแอป (ใช้เป็นปุ่มในการ์ด LINE)<input name="appUrl" value="${esc(s.appUrl)}" placeholder="https://xxx.github.io/nong-polamuang/"></label>
      </div>
      <div class="card pad"><h3 class="mb">🏆 สัดส่วนคะแนน</h3>
        <div class="grid2"><label>🐷 ออมเงิน<input name="w_saving" type="number" inputmode="decimal" value="${esc(s.w_saving)}"></label><label>🧹 ทำเวร<input name="w_duty" type="number" inputmode="decimal" value="${esc(s.w_duty)}"></label>
        <label>🚩 เข้าแถว<input name="w_assembly" type="number" inputmode="decimal" value="${esc(s.w_assembly)}"></label><label>📌 กิจกรรม<input name="w_act" type="number" inputmode="decimal" value="${esc(s.w_act)}"></label>
        <label>⭐ กิจกรรมพิเศษ<input name="w_special" type="number" inputmode="decimal" value="${esc(s.w_special)}"></label><div id="wSum" class="wsum"></div></div>
        <p class="small muted" style="margin:0">ทุกส่วนเทียบกับ <b>คนที่ทำได้มากที่สุดในห้อง</b> (คนนั้นได้เต็มส่วนนั้น) ยกเว้นเวร = ผ่านกี่ครั้งจากจำนวนครั้งที่ถึงเวรของตัวเอง และกิจกรรมพิเศษ = ร่วมอย่างน้อย 1 กิจกรรมได้เต็ม · ส่วนที่ยังไม่มีใครได้คะแนนจะไม่นำมาคิด</p>
        <h3 class="mt mb">📊 เกณฑ์ตัดเกรด (ร้อยละขั้นต่ำ)</h3>
        <div class="grid2" style="grid-template-columns:repeat(4,1fr)">${scale.map(([m, g], i) => `<label>เกรด ${esc(g)}<input data-g="${esc(g)}" name="gs${i}" type="number" inputmode="decimal" value="${m}"></label>`).join('')}</div>
        <h3 class="mt mb">📑 รอบคะแนน (รวมกันเป็นคะแนนเต็มที่ใช้ตัดเกรด)</h3>
        ${rounds.map((c, i) => `<div class="grid2" style="grid-template-columns:1fr 90px"><label>${c.type === 'manual' ? '✏️ ครูกรอกเอง' : '🧮 ระบบคำนวณ'}<input data-rk="${i}" value="${esc(c.name)}"></label><label>คะแนนเต็ม<input data-rm="${i}" type="number" inputmode="decimal" value="${c.max}"></label></div>`).join('')}
        <p class="small muted" style="margin:0">รวม ${rounds.reduce((a, c) => a + num(c.max), 0)} คะแนน · เกรดคิดจากร้อยละของคะแนนรวมทุกรอบ</p>
      </div>
      <div class="card pad"><h3 class="mb">💬 LINE OA</h3>
        <label>Channel Access Token ${s.lineTokenSet ? '<span class="chip ok">ตั้งค่าแล้ว</span>' : '<span class="chip warn">ยังไม่ตั้ง</span>'}<input name="lineToken" placeholder="${s.lineTokenSet ? esc(s.lineToken) + ' (เว้นว่าง=ใช้ค่าเดิม)' : 'วาง Channel access token (long-lived)'}" autocomplete="off"></label>
        <div class="mb"><div class="small muted">กลุ่ม LINE ที่ OA อยู่ (ระบบจำให้อัตโนมัติเมื่อเชิญ OA เข้ากลุ่ม หรือมีคนพิมพ์ในกลุ่ม)</div>
          ${groups.length ? `<div class="row wrap" style="margin-top:6px">${groups.map((g, i) => `<span class="chip ok">👥 กลุ่ม ${i + 1} · ${esc(g.slice(0, 8))}… <button type="button" class="btn ghost sm" style="min-height:0;padding:0 2px" onclick="A.lineGroupDel('${esc(g)}')">✕</button></span>`).join('')}</div>`
            : '<div class="chip warn" style="margin-top:6px">ยังไม่พบกลุ่ม — เชิญ OA เข้ากลุ่ม แล้วพิมพ์ข้อความ 1 ครั้ง</div>'}</div>
        <p class="small" style="margin:0 0 10px;padding:10px 12px;border-radius:12px;background:var(--info-bg)">📣 <b>การแจ้งเตือนทั้งหมดจะส่งเข้าทุกกลุ่มด้านบน</b> (ภารกิจใหม่ · ทวงงาน · รายงานเวร)<br><span class="muted">ถ้ายังไม่มีกลุ่ม ระบบจะส่งหาเพื่อน OA ทุกคนแทน</span></p>
        <details class="mb"><summary class="small muted">ตั้งค่าขั้นสูง: กำหนดปลายทางเอง</summary>
          <label class="mt">ส่งถึง ID เฉพาะ <span class="small">(เว้นว่าง = ส่งเข้าทุกกลุ่มที่ OA อยู่ · แนะนำให้เว้นว่าง)</span><input name="lineTo" value="${esc(s.lineTo)}" placeholder="Cxxxxxxxx..."></label></details>
        <div class="row wrap"><button type="button" class="btn line sm" onclick="A.lineTest(this)">ส่งการ์ดทดสอบ</button>
        <button type="button" class="btn sm sea" onclick="A.lineMenu(this)">ส่งการ์ดเมนู</button></div>
        ${lineStatus(s)}
        <p class="small muted" style="margin:10px 0 0">💡 พิมพ์ <b>พด</b> ในแชท LINE (กลุ่มหรือแชทส่วนตัวกับ OA) บอทจะตอบการ์ดเมนูให้อัตโนมัติ</p>
      </div>
      <div class="card pad"><h3 class="mb">🙋 แจ้งเตือนครู “ต้องการครู” (ส่วนตัว)</h3>
        <p class="small" style="margin:0 0 10px">เพื่อความเป็นส่วนตัวของนักเรียน ระบบ<b>ไม่ส่งเข้ากลุ่มห้อง</b> แต่ส่งเข้าแชทส่วนตัวของครูที่ลงทะเบียน</p>
        <div id="taBox" class="small muted">กำลังโหลด…</div>
      </div>
      <button class="btn primary block big mt" type="submit">💾 บันทึกการตั้งค่า</button>
    </form>`);
    const f = $('#setForm'), upd = () => {
      const t = ['w_saving', 'w_duty', 'w_assembly', 'w_act', 'w_special'].reduce((a, k) => a + num(f[k].value), 0);
      $('#wSum').innerHTML = `รวม <b>${fx(t)}</b>/100 ${t === 100 ? '<span class="chip ok">ครบ 100 ✓</span>' : `<span class="chip warn">${t > 100 ? 'เกิน ' + fx(t - 100) : 'ขาด ' + fx(100 - t)}</span>`}`;
    };
    f.addEventListener('input', upd); upd();
    taLoad();
  });
};
async function taLoad() {
  try {
    const t = await api('teacherAlertInfo'), el = $('#taBox'); if (!el) return;
    el.innerHTML = `<ol style="margin:0 0 10px;padding-left:20px;color:var(--text)"><li>ครูแอดเพื่อน LINE OA น้องพลเมืองดี</li><li>พิมพ์ในแชทส่วนตัวกับ OA ว่า <b style="font-size:1.05rem;color:var(--sea)">ลงทะเบียนครู ${esc(t.code)}</b></li><li>OA ตอบว่า “ลงทะเบียนเรียบร้อย” = ใช้ได้</li></ol>
      <div class="row wrap">${t.count ? `<span class="chip ok">ครูที่รับแจ้งเตือน ${t.count} คน</span>` : '<span class="chip warn">ยังไม่มีครูลงทะเบียน</span>'}<button type="button" class="btn ghost sm right" onclick="A.taReset()">ล้าง/เปลี่ยนรหัส</button></div>`;
  } catch (e) {}
}

/** สถานะการ์ดค้างส่ง (โควตาหมด) + ผล webhook ล่าสุด */
function lineStatus(s) {
  let L = null; try { L = s.lineLast ? JSON.parse(s.lineLast) : null; } catch (e) {}
  const last = !L ? 'ยังไม่เคยได้รับข้อความจาก LINE (ถ้าพิมพ์ในกลุ่มแล้วยังขึ้นแบบนี้ = Webhook ยังไม่ได้ใช้ Deploy เวอร์ชันใหม่)'
    : L.error ? `${esc(L.ts)} · ❌ ${esc(L.error)}`
    : `${esc(L.ts)} · พิมพ์ใน${esc(L.where)} · การ์ดค้าง ${L.waiting} ใบ · ส่งออก ${L.sent} ใบ · LINE ตอบ ${L.reply === '200' ? 'สำเร็จ ✓' : L.reply === '-' ? '(ไม่มีอะไรต้องส่ง)' : '❌ ' + esc(L.reply)}`;
  return `<div class="small mt" style="padding:10px 12px;border-radius:12px;background:var(--info-bg)">
    <div class="row"><span class="grow">⏳ การ์ดค้างส่ง (โควตาหมด): <b>${s.lineQueue || 0} ใบ</b></span>${s.lineQueue ? '<button type="button" class="btn sm" onclick="A.lineQueueClear()">ล้าง</button>' : ''}</div>
    <div class="muted" style="margin-top:4px">ข้อความล่าสุดที่ OA ได้รับ: ${last}</div></div>`;
}

/* ============================== โน้ตครู (เก็บเอกสาร / เก็บค่า) ============================== */
const NT = { list: [], open: new Set(), tick: null };
PAGES.notes = (id) => {
  if (isTeacher()) return id ? noteTickPage(id) : notesTeacher();
  return notesStudent();
};
function notesTeacher() { return load('notesList', {}, list => { NT.list = list; renderNotesTeacher(); }); }
function renderNotesTeacher() {
  const open = NT.list.filter(n => !n.closed), done = NT.list.filter(n => n.closed);
  view(`<div class="sec-title"><h2>${ic('note', 'hi')}โน้ตครู</h2><button class="btn primary sm" onclick="A.noteForm()">+ โน้ตใหม่</button></div>
    <p class="small muted" style="margin:-4px 4px 12px">จดเรื่องที่ต้องเก็บ เช่น เอกสาร ใบขออนุญาต ค่าทัศนศึกษา · ประกาศ/ทวงในกลุ่ม LINE ได้ · เปิดติ๊กชื่อนักเรียนได้</p>
    ${open.map(noteCard).join('') || (done.length ? '' : empty('ยังไม่มีโน้ต<br>กด “+ โน้ตใหม่” เพื่อเริ่ม'))}
    ${done.length ? `<div class="sec-title"><h3>✓ เสร็จสิ้นแล้ว (${done.length})</h3></div>${done.map(noteCard).join('')}` : ''}`);
}
function noteCard(n) {
  const exp = !n.closed || NT.open.has(n.id);
  const head = `<div class="row acard-head" ${n.closed ? `onclick="A.noteExp('${n.id}')"` : ''}>${n.closed ? '<span class="chip ok">✓ เสร็จสิ้น</span>' : ''}<h3 class="grow">${esc(n.title)}</h3>
    ${n.tick ? `<span class="chip ${n.done >= n.students ? 'ok' : 'info'}">${n.done}/${n.students}</span>` : ''}${n.closed ? `<span class="caret">${exp ? '▴' : '▾'}</span>` : `<button class="btn ghost sm icon-btn" onclick="A.noteForm('${n.id}')" aria-label="แก้ไข">✏️</button><button class="btn ghost sm icon-btn" onclick="A.noteDel('${n.id}')" aria-label="ลบ">🗑️</button>`}</div>`;
  if (!exp) return `<div class="card acard closed">${head}<div class="row mt"><span class="grow"></span><button class="btn sm" onclick="A.noteClose('${n.id}',false)">↩ เปิดอีกครั้ง</button></div></div>`;
  return `<div class="card acard${n.closed ? ' closed' : ''}">${head}
    ${n.detail ? `<p style="margin:6px 0 0;white-space:pre-wrap">${esc(n.detail)}</p>` : ''}
    ${n.tick ? `<div class="prog"><i style="width:${n.students ? Math.round(n.done / n.students * 100) : 0}%"></i></div><div class="small muted">ติ๊กแล้ว ${n.done}/${n.students} คน${n.fieldLabel ? ' · เก็บข้อมูล: ' + esc(n.fieldLabel) : ''}</div>` : '<div class="small muted" style="margin-top:4px">โน้ตแบบไม่ติ๊กชื่อ</div>'}
    <div class="small muted" style="margin-top:4px">📣 ${esc(n.notifyMsg || '-')}<br>🔔 ${esc(n.remindMsg || '-')}</div>
    <div class="row wrap mt">${n.tick ? `<a class="btn sm sea" href="#/notes/${n.id}">☑ ติ๊กชื่อ</a>` : ''}
      ${n.closed ? `<button class="btn sm" onclick="A.noteClose('${n.id}',false)">↩ เปิดอีกครั้ง</button>`
        : `<button class="btn sm line" onclick="A.noteNotify('${n.id}',this)">📣 ประกาศ</button><button class="btn sm warn" onclick="A.noteRemind('${n.id}',this)">🔔 ทวง</button><button class="btn sm ok" onclick="A.noteClose('${n.id}',true)">✓ เสร็จสิ้น</button>`}</div></div>`;
}
async function noteTickPage(id) {
  const nav = S.nav; skeleton();
  try {
    const d = await api('noteTicks', { id });
    if (nav !== S.nav) return;
    NT.tick = { note: d.note, rows: d.rows.map(r => Object.assign({}, r)), dirty: false };
    renderNoteTick();
  } catch (e) { view(`<div class="card pad">⚠️ ${esc(e.message)}</div>`); }
}
function renderNoteTick() {
  const t = NT.tick, n = t.note, f = n.fieldLabel;
  view(`<div class="sec-title"><a class="btn ghost sm" href="#/notes">‹ กลับ</a><h2>${esc(n.title)}</h2></div>
    <div class="row mb"><span class="small muted grow">แตะชื่อเพื่อติ๊กว่า “ส่งแล้ว”${f ? ` · ช่องขวา: ${esc(f)}` : ''}</span><button class="btn sm" onclick="A.ntAll(true)">✓ ทุกคน</button><button class="btn sm" onclick="A.ntAll(false)">ล้าง</button></div>
    <div class="list" id="ntList">${t.rows.map(ntRow).join('') || empty('ยังไม่มีรายชื่อนักเรียน')}</div>
    <div class="sticky-foot"><div class="sum" id="ntSum"></div><button class="btn primary" onclick="A.ntSave(this)">💾 บันทึก</button></div>`);
  ntSum();
}
function ntRow(r, i) {
  const s = stu(r.username), f = NT.tick.note.fieldLabel;
  return `<div class="srow${r.done ? ' on' : ''}" id="nt${i}"><button class="chk" onclick="A.ntToggle(${i})" aria-label="ติ๊ก">✓</button>
    <div class="who" onclick="A.ntToggle(${i})"><div class="t"><b>${esc(s.no)}</b> ${esc(s.firstName)} <span class="muted small">${esc(s.nickname)}</span></div><div class="s">${r.done ? 'ส่งแล้ว' : 'ยังไม่ส่ง'}</div></div>
    ${f ? `<input class="extra" style="width:110px;text-align:left" placeholder="${esc(f)}" value="${esc(r.value)}" oninput="A.ntVal(${i},this.value)">` : ''}</div>`;
}
function ntSum() { const t = NT.tick, d = t.rows.filter(r => r.done).length, el = $('#ntSum'); if (el) el.innerHTML = `${t.dirty ? '<b style="font-size:1rem;color:var(--warn)">ยังไม่ได้บันทึก</b>' : 'บันทึกแล้ว ✓'}<br>ติ๊กแล้ว ${d}/${t.rows.length} คน`; }
function notesStudent() {
  return load('notesList', {}, list => {
    const open = list.filter(n => !n.closed);
    view(`<div class="sec-title"><h2>${ic('note', 'hi')}ประกาศจากครู</h2></div>
      ${open.map(n => `<div class="card acard"><div class="row"><h3 class="grow">${esc(n.title)}</h3>${n.tick ? (n.myDone ? '<span class="chip ok">ส่งแล้ว ✓</span>' : '<span class="chip warn">ยังไม่ส่ง</span>') : ''}</div>
        ${n.notifyMsg ? `<div class="ans" style="margin-top:6px">📣 ${esc(n.notifyMsg)}</div>` : ''}
        ${n.detail ? `<p style="margin:8px 0 0;white-space:pre-wrap">${esc(n.detail)}</p>` : ''}
        ${n.myValue ? `<div class="small muted" style="margin-top:6px">${esc(n.fieldLabel || 'ข้อมูล')}: ${esc(n.myValue)}</div>` : ''}</div>`).join('') || empty('ตอนนี้ยังไม่มีประกาศ')}`);
  });
}

/* ============================== ต้องการครู + สภาพอากาศใจ ============================== */
const MOOD_LIST = [['sunny', '☀️', 'แจ่มใส'], ['fair', '🌤️', 'สดใส'], ['cloudy', '⛅', 'เฉย ๆ'], ['gloomy', '🌥️', 'หม่น ๆ'], ['rain', '🌧️', 'มืดมน'], ['storm', '⛈️', 'พายุเข้า']];
const moodOf = k => MOOD_LIST.find(m => m[0] === k) || ['', '❔', '-'];
const HP = { mood: '', want: true, filter: 'new', list: [] };
PAGES.help = () => isTeacher() ? helpTeacher() : helpStudent();
function helpStudent() {
  HP.mood = ''; HP.want = true;
  return load('helpMine', {}, mine => {
    view(`<div class="sec-title"><h2>${ic('help', 'hi')}ต้องการครู</h2></div>
      <div class="card pad">
        <h3>วันนี้ใจเธอเป็นสภาพอากาศแบบไหน?</h3>
        <div class="moods" id="moods">${MOOD_LIST.map(m => `<button type="button" class="mood${HP.mood === m[0] ? ' on' : ''}" data-m="${m[0]}" onclick="A.hpMood('${m[0]}')"><span>${m[1]}</span><small>${m[2]}</small></button>`).join('')}</div>
        <label>อยากเล่าหรือปรึกษาเรื่องอะไร (ไม่บังคับ)<textarea id="hpMsg" rows="4" maxlength="500" placeholder="พิมพ์สั้น ๆ ได้เลย ครูจะติดต่อไปคุยเอง"></textarea></label>
        <label class="row" style="color:var(--text);margin:0 0 12px"><input type="checkbox" id="hpWant" checked> 🙋 อยากให้ครูมาคุยด้วย</label>
        <button class="btn primary block big" onclick="A.hpSend(this)">ส่งถึงครู</button>
        <p class="small muted center" style="margin:10px 0 0">ข้อความนี้ครูเห็นคนเดียว ไม่ได้ส่งเข้ากลุ่มห้อง 🔒</p>
      </div>
      ${mine.length ? `<div class="sec-title"><h3>ที่เคยส่ง</h3></div><div class="list">${mine.map(h => `<div class="li"><span class="no" style="font-size:1.2rem">${moodOf(h.mood)[1]}</span><div class="grow"><div class="t">${moodOf(h.mood)[2]}${h.want ? ' · อยากคุยกับครู' : ''}</div><div class="s">${thDate(h.ts)} ${timeOf(h.ts)} น.${h.message ? ' · ' + esc(h.message.slice(0, 40)) : ''}</div></div>${h.status === 'done' ? '<span class="chip ok">ครูคุยแล้ว</span>' : h.status === 'seen' ? '<span class="chip info">ครูรับทราบ</span>' : '<span class="chip warn">ส่งแล้ว</span>'}</div>`).join('')}</div>` : ''}`);
  });
}
function helpTeacher() {
  return load('helpList', {}, list => { HP.list = list; renderHelpTeacher(); });
}
function renderHelpTeacher() {
  const rows = HP.filter === 'new' ? HP.list.filter(h => h.status === 'new') : HP.list;
  const newN = HP.list.filter(h => h.status === 'new').length;
  view(`<div class="sec-title"><h2>${ic('help', 'hi')}ให้คำปรึกษานักเรียน</h2></div>
    ${seg([['new', `รอครูติดต่อ ${newN}`], ['all', 'ทั้งหมด']], HP.filter, 'A.hpFilter')}
    ${rows.map(h => { const m = moodOf(h.mood), bad = ['gloomy', 'rain', 'storm'].includes(h.mood);
      return `<div class="card acard help-card${bad ? ' bad' : ''}"><div class="row"><span class="mood-big">${m[1]}</span><div class="grow">${stuLine(h.username)}<div class="small muted">${m[2]} · ${thDate(h.ts)} ${timeOf(h.ts)} น.</div></div>
        ${h.want ? '<span class="chip bad">🙋 อยากคุย</span>' : ''}</div>
        ${h.message ? `<div class="ans" style="margin-top:8px;-webkit-line-clamp:unset">${esc(h.message)}</div>` : ''}
        ${h.note ? `<div class="small muted" style="margin-top:6px">บันทึกครู: ${esc(h.note)}</div>` : ''}
        <div class="row wrap mt">${h.status === 'new' ? `<button class="btn sm" onclick="A.hpSet('${h.id}','seen')">👀 รับทราบ</button>` : ''}
          ${h.status !== 'done' ? `<button class="btn sm ok" onclick="A.hpSet('${h.id}','done')">✓ คุยแล้ว</button>` : '<span class="chip ok">✓ คุยแล้ว</span>'}
          <button class="btn sm ghost right" onclick="A.hpNote('${h.id}')">📝 บันทึก</button></div></div>`; }).join('') || empty(HP.filter === 'new' ? 'ไม่มีนักเรียนรอครูติดต่อ 💚' : 'ยังไม่มีข้อมูล')}`);
}

/* ============================== บัญชี / เมนู ============================== */
PAGES.me = () => {
  const u = S.user;
  const link = (h, icon, t) => `<a class="li tap" href="${h}" style="text-decoration:none;color:inherit">${icBadge(icon, 'sm')}<div class="grow t">${t}</div><span class="muted">›</span></a>`;
  view(`<div class="card pad row"><div class="avatar" style="margin:0;width:56px;height:56px;font-size:1.4rem">${esc(((u.nickname || u.firstName).match(/^[เแโใไ]?./) || ['?'])[0])}</div>
    <div class="grow"><h3>${esc(u.firstName)}</h3><div class="small muted">${esc(u.username)} · ${ROLE_TH[u.role]}${u.classRole ? ' · ' + CLASSROLE_TH[u.classRole] : ''}</div></div></div>
    <div class="sec-title"><h3>เมนู</h3></div>
    <div class="list">
      ${isTeacher() ? link('#/notes', 'note', 'โน้ตครู') + link('#/help', 'help', 'ให้คำปรึกษานักเรียน') + link('#/redo', 'act', 'คำขอส่งงานเพิ่ม') : link('#/help', 'help', 'ต้องการครู') + link('#/notes', 'note', 'ประกาศจากครู')}
      ${link('#/act/special', 'special', 'กิจกรรมพิเศษ')}
      ${link('#/score', 'score', isTeacher() ? 'คะแนนและเกรด' : 'คะแนนของฉัน')}
      ${isTeacher() ? link('#/ledger', 'ledger', 'รายรับ-รายจ่าย') + link('#/students', 'students', 'นักเรียนและครู') : ''}
      ${isAdmin() ? link('#/roster', 'roster', 'จัดเวร (ลากวาง)') + link('#/settings', 'settings', 'ตั้งค่าระบบ') : ''}
    </div>
    <div class="sec-title"><h3>เปลี่ยนรหัสผ่าน</h3></div>
    <form class="card pad" onsubmit="A.changePw(event)"><label>รหัสผ่านเดิม<input name="o" type="password" required></label><label>รหัสผ่านใหม่<input name="n" type="password" required></label><button class="btn primary block">บันทึกรหัสใหม่</button></form>
    <button class="btn bad block mt" onclick="A.logout()">${ic('logout', 'in')} ออกจากระบบ</button>
    <div class="card pad mt center"><img src="assets/logo-512.png" alt="" style="width:72px"><h3>น้องพลเมืองดี</h3>
      <p class="small muted" style="margin:4px 0 0">ระบบบันทึกคะแนนรายวิชาหน้าที่พลเมือง<br>${esc(S.settings.schoolName || '')}</p>
      <p class="small" style="margin:10px 0 0">พัฒนาโดย <b>${esc(DEV_NAME)}</b><br>${esc(DEV_ORG)}</p></div>`);
};

/* ============================== actions ============================== */
const A = {
  _photo: null, _acts: [],
  logout() { if (UI.confirm('ออกจากระบบ?')) logout(); },
  demoLogin(u, p) { const f = $('#loginForm'); f.username.value = u; f.password.value = p; f.requestSubmit(); },

  async changePw(e) {
    e.preventDefault();
    try { const d = await api('changePassword', { oldPassword: e.target.o.value, newPassword: e.target.n.value }); S.token = d.token; store('npd_token', d.token); e.target.reset(); UI.toast('เปลี่ยนรหัสผ่านแล้ว', 'ok'); }
    catch (err) { UI.toast(err.message, 'err'); }
  },

  /* ----- saving ----- */
  svTab(t) { SV.tab = t; PAGES.saving(t); },
  svDate(v) { if (v) savingRecord(v); },
  svOpenDay(date) { SV.tab = 'record'; savingRecord(date); },
  svCash(i, v) { SV.rows[i].cash = v === '' ? '' : Math.max(0, num(v)); svRefresh(); },
  svFill(clear) {
    if (!clear && !(num(SV.amount) > 0)) return UI.toast('กรอกยอดที่จะใส่ให้ทุกคนก่อน', 'err');
    SV.rows.forEach(r => { if (clear) r.cash = ''; else if (r.cash === '' || !num(r.cash)) r.cash = num(SV.amount); });
    $('#svList').innerHTML = SV.rows.map((r, i) => svRow(r, i)).join(''); svRefresh();
  },
  async svSave(btn) {
    btn.disabled = true;
    try {
      const d = await api('savingSave', { date: SV.date, amount: num(SV.amount), note: SV.note, records: SV.rows.map(r => ({ username: r.username, cash: num(r.cash) })) });
      bust('savingDays', 'savingSummary', 'savingMy', 'ledgerList', 'dashboard', 'scoreCompute');
      UI.toast(`บันทึกการออม ${thDate(SV.date)} แล้ว ✓`, 'ok');
      SV.day = SV.day || { id: d.dayId };
      savingRecord(SV.date);
    } catch (e) { UI.toast(e.message, 'err'); btn.disabled = false; }
  },
  async svDelDay(id, date) {
    if (!UI.confirm('ลบการเก็บออมวันที่ ' + thDate(date) + ' ทั้งหมด?')) return;
    try { await api('savingDeleteDay', { dayId: id }); bust('saving', 'ledgerList', 'dashboard'); UI.toast('ลบแล้ว'); savingHistory(); } catch (e) { UI.toast(e.message, 'err'); }
  },
  async svPerson(u) {
    UI.open(`<div class="sheet-head"><h3>${stuLine(u)}</h3><button class="btn ghost" onclick="UI.close()">✕</button></div><div class="skel"></div>`);
    try { const d = await api('savingMy', { username: u }); $('#sheetBody').innerHTML = `<div class="sheet-head"><h3>${stuLine(u)}</h3><button class="btn ghost" onclick="UI.close()">✕</button></div>` + savingHistHtml(d); }
    catch (e) { UI.toast(e.message, 'err'); }
  },

  /* ----- ledger ----- */
  ledgerForm() {
    UI.open(`<div class="sheet-head"><h3>เพิ่มรายรับ/รายจ่าย</h3><button class="btn ghost" onclick="UI.close()">✕</button></div>
      <form onsubmit="A.ledgerAdd(event)"><div class="seg" id="lgType"><button type="button" class="on" data-v="expense" onclick="A.lgType(this)">📤 รายจ่าย</button><button type="button" data-v="income" onclick="A.lgType(this)">📥 รายรับ</button></div>
      <label>จำนวนเงิน (บาท)<input name="amount" type="number" inputmode="decimal" min="0" step="any" required autofocus></label>
      <label>รายการ<input name="desc" placeholder="เช่น ซื้ออุปกรณ์ทำความสะอาด" required></label>
      <label>วันที่<input name="date" type="date" value="${S.today}"></label>
      <button class="btn primary block big">บันทึก</button></form>`);
  },
  lgType(b) { b.parentNode.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); },
  async ledgerAdd(e) {
    e.preventDefault(); const f = e.target;
    const type = $('#lgType .on').dataset.v;
    try { await api('ledgerAdd', { entry: { type, amount: f.amount.value, desc: f.desc.value, date: f.date.value } }); UI.close(); bust('ledgerList'); UI.toast('บันทึกแล้ว ✓', 'ok'); PAGES.ledger(); }
    catch (err) { UI.toast(err.message, 'err'); }
  },
  async ledgerDel(id) {
    if (!UI.confirm('ลบรายการนี้?')) return;
    try { await api('ledgerDelete', { id }); bust('ledgerList'); PAGES.ledger(); } catch (e) { UI.toast(e.message, 'err'); }
  },

  /* ----- duty ----- */
  dutyDate(v) { if (v) dutyTeacher(v); },
  dutySet(u, status) {
    const r = DT.rows.find(x => x.username === u); if (!r) return;
    const prev = r.status;
    r.status = r.status === status ? (r.fileId ? 'pending' : 'none') : status;
    renderDuty();
    A._dutySend([{ username: u, status: r.status === 'none' ? 'pending' : r.status }], () => { r.status = prev; renderDuty(); });
  },
  dutyAllClean() {
    const items = DT.rows.filter(r => r.fileId && r.status === 'pending');
    items.forEach(r => { r.status = 'clean'; });
    renderDuty();
    A._dutySend(items.map(r => ({ username: r.username, status: 'clean' })), () => dutyTeacher(DT.date));
  },
  async _dutySend(items, undo) {
    try { await api('dutyCheck', { date: DT.date, items }); bust('dashboard', 'scoreCompute'); S.cache.set('dutyList' + JSON.stringify({ date: DT.date }), { date: DT.date, rows: DT.rows }); }
    catch (e) { UI.toast(e.message, 'err'); undo(); }
  },
  async dutyRemind(btn) {
    if (!UI.confirm('ส่งการ์ด “อย่าลืมรายงานเวรนะ” พร้อมรายชื่อคนที่ยังไม่ส่งเข้ากลุ่ม LINE?')) return;
    btn.disabled = true;
    try { const d = await api('dutyRemind'); UI.toast(`ส่งการ์ดทวงเวรแล้ว (${d.count} คน) 🔔`, 'ok'); }
    catch (e) { UI.toast(e.message, 'err'); }
    btn.disabled = false;
  },
  async dutyNotify(btn) {
    if (!UI.confirm('ส่งการ์ด “รายงานเวรประจำวัน” พร้อมรายชื่อและสถานะไปที่ LINE OA?')) return;
    btn.disabled = true;
    try { const d = await api('dutyNotify', { date: DT.date }); UI.toast(`ส่งรายงานเวรแล้ว (${d.count} คน) 📣`, 'ok'); }
    catch (e) { UI.toast(e.message, 'err'); }
    btn.disabled = false;
  },
  async pickPhoto(input, prevId) {
    const f = input.files && input.files[0]; if (!f) return;
    try {
      A._photo = await compressImage(f);
      const p = $('#' + prevId); p.src = A._photo; p.classList.remove('hidden');
      const send = $('#dutySend') || $('#subSend'); if (send) send.classList.remove('hidden');
    } catch (e) { UI.toast(e.message, 'err'); }
  },
  async dutySend(btn) {
    if (!A._photo) return UI.toast('กรุณาเลือกภาพ', 'err');
    btn.disabled = true; btn.textContent = 'กำลังส่ง...';
    try { await api('dutyReport', { image: A._photo, date: ($('#dutyDate') || {}).value || '' }); A._photo = null; bust('dutyMy', 'dashboard'); UI.toast('ส่งรายงานเวรแล้ว รอครูตรวจนะ ✓', 'ok'); dutyStudent(); }
    catch (e) { UI.toast(e.message, 'err'); btn.disabled = false; btn.textContent = 'ส่งรายงานเวร'; }
  },

  /* ----- activities ----- */
  actForm(kind, id) {
    let a = id ? A._acts.find(x => x.id === id) || {} : {};
    const isAs = kind === 'assembly';
    if (isAs && !id) a = { date: S.today, title: 'เข้าแถว ' + thDate(S.today, true), question: 'สรุปความรู้ที่ได้จากกิจกรรมหน้าเสาธงวันนี้', points: 1 };
    if (isAs) {
      return UI.open(`<div class="sheet-head"><h3>${id ? 'แก้ไข' : 'เปิด'}รายงานการเข้าแถว</h3><button class="btn ghost" onclick="UI.close()">✕</button></div>
      <form onsubmit="A.actSave(event,'${kind}','${id || ''}')">
      <label>วันที่เข้าแถว<input name="date" type="date" value="${esc(a.date || S.today)}" required></label>
      <label>หัวข้อ / เรื่องหน้าเสาธง<input name="title" value="${esc(a.title)}" required></label>
      <label>สิ่งที่ให้นักเรียนสรุป<input name="question" value="${esc(a.question)}"></label>
      <input type="hidden" name="detail" value="${esc(a.detail || '')}">
      <div class="grid2"><label>คะแนน<input name="points" type="number" inputmode="decimal" min="0" step="any" value="${a.points ?? 1}" required></label>
      <label>ส่งภายใน<input name="due" type="date" value="${esc(a.due || '')}"></label></div>
      ${id ? '' : '<label class="row" style="color:var(--text)"><input type="checkbox" name="notify"> แจ้งเตือนในกลุ่ม LINE</label>'}
      <button class="btn primary block big">${id ? 'บันทึก' : 'เปิดให้นักเรียนส่ง'}</button></form>`);
    }
    UI.open(`<div class="sheet-head"><h3>${id ? 'แก้ไข' : 'เพิ่ม'}${KIND_TH[kind]}</h3><button class="btn ghost" onclick="UI.close()">✕</button></div>
      <form onsubmit="A.actSave(event,'${kind}','${id || ''}')">
      <label>ชื่อกิจกรรม<input name="title" value="${esc(a.title)}" required placeholder="เช่น ร่วมกิจกรรมหน้าเสาธง"></label>
      <label>รายละเอียด<textarea name="detail" rows="3" placeholder="อธิบายสิ่งที่ต้องทำ (ไม่บังคับ)">${esc(a.detail)}</textarea></label>
      <label>คำถามให้นักเรียนตอบ<input name="question" value="${esc(a.question)}" placeholder="เช่น ได้เรียนรู้อะไรจากกิจกรรมนี้"></label>
      <div class="grid2"><label>คะแนน<input name="points" type="number" inputmode="decimal" min="0" step="any" value="${a.points ?? 1}" required></label>
      <label>ส่งภายใน<input name="due" type="date" value="${esc(a.due || '')}"></label></div>
      ${id ? '' : '<label class="row" style="color:var(--text)"><input type="checkbox" name="notify" checked> แจ้งเตือนผ่าน LINE OA “อย่าลืมส่งงานกิจกรรมนะ”</label>'}
      <button class="btn primary block big">${id ? 'บันทึก' : 'สร้างกิจกรรม'}</button></form>`);
  },
  async actSave(e, kind, id) {
    e.preventDefault(); const f = e.target, b = $('button.primary', f); b.disabled = true;
    try {
      const d = await api('actSave', { activity: { id: id || undefined, kind, title: f.title.value, detail: f.detail.value, question: f.question.value, points: f.points.value, due: f.due.value, date: f.date ? f.date.value : undefined, notify: f.notify ? f.notify.checked : false } });
      UI.close(); bust('actList', 'dashboard', 'scoreCompute');
      UI.toast(d.line === 'sent' ? 'สร้างแล้ว และแจ้งเตือน LINE แล้ว ✓' : d.line ? 'สร้างแล้ว แต่ ' + d.line : 'บันทึกแล้ว ✓', d.line && d.line !== 'sent' ? 'err' : 'ok');
      actTeacher(kind);
    } catch (err) { UI.toast(err.message, 'err'); b.disabled = false; }
  },
  actExp(id) {
    ACT_OPEN.has(id) ? ACT_OPEN.delete(id) : ACT_OPEN.add(id);
    const a = A._acts.find(x => x.id === id); if (!a) return;
    if (isTeacher()) actTeacherRender(kindOf(a.kind)); else route();
  },
  async actClose(id, closed, kind) {
    const a = A._acts.find(x => x.id === id);
    if (a) { a.closed = closed; ACT_OPEN.delete(id); actTeacherRender(kind); }
    try { await api('actClose', { id, closed }); bust('actList', 'dashboard'); UI.toast(closed ? 'เสร็จสิ้นกิจกรรมแล้ว ✓ (ปิดรับส่ง)' : 'เปิดรับส่งอีกครั้งแล้ว ✓', 'ok'); }
    catch (e) { UI.toast(e.message, 'err'); actTeacher(kind); }
  },
  async actDel(id, kind) {
    if (!UI.confirm('ลบกิจกรรมนี้? (งานที่ส่งแล้วจะไม่นำมาคิดคะแนน)')) return;
    try { await api('actDelete', { id }); bust('actList', 'actSubs', 'dashboard', 'scoreCompute'); actTeacher(kind); } catch (e) { UI.toast(e.message, 'err'); }
  },
  async remind(id, btn) {
    if (!UI.confirm('ส่งการ์ดทวงงานพร้อมรายชื่อคนที่ยังไม่ส่งไปที่ LINE OA?')) return;
    btn.disabled = true;
    try { const d = await api('actRemind', { activityId: id }); UI.toast(`ส่งการ์ดทวงงานแล้ว (${d.count} คน) 🔔`, 'ok'); }
    catch (e) { UI.toast(e.message, 'err'); }
    btn.disabled = false;
  },
  submitForm(id) {
    const a = A._acts.find(x => x.id === id); if (!a) return;
    A._photo = null;
    const isAs = a.kind === 'assembly';
    UI.open(`<div class="sheet-head"><h3>${esc(a.title)}</h3><button class="btn ghost" onclick="UI.close()">✕</button></div>
      ${a.question ? `<div class="ans mb">❓ ${esc(a.question)}</div>` : ''}
      <label>${isAs ? 'สรุปความรู้ที่ได้จากหน้าเสาธง' : 'คำตอบของฉัน'}<textarea id="subAns" rows="${isAs ? 6 : 4}" placeholder="${isAs ? 'วันนี้ได้เรียนรู้เรื่อง... / สิ่งที่นำไปใช้ได้คือ...' : 'พิมพ์คำตอบ...'}">${esc(a.my ? a.my.answer : '')}</textarea></label>
      <label class="photo-pick">📷 ${isAs ? 'แนบภาพ (ถ้ามี)' : 'แนบภาพร่วมกิจกรรม'}<input type="file" accept="image/*" onchange="A.pickPhoto(this,'subPrev')"></label>
      <img id="subPrev" class="preview ${a.my && a.my.fileId ? '' : 'hidden'}" src="${a.my && a.my.fileId ? esc(imgUrl(a.my.fileId)) : ''}" alt="">
      <button class="btn primary block big mt" id="subSend" onclick="A.submit('${a.id}',this)">📤 ส่งงาน</button>`);
  },
  async submit(id, btn) {
    const ans = $('#subAns').value.trim(), act = A._acts.find(x => x.id === id);
    if (act && act.kind === 'assembly' && ans.length < 10) return UI.toast('สรุปความรู้หน้าเสาธงอย่างน้อย 10 ตัวอักษรนะ', 'err');
    if (!ans && !A._photo) return UI.toast('กรุณาตอบคำถามหรือแนบภาพ', 'err');
    btn.disabled = true; btn.textContent = 'กำลังส่ง...';
    try {
      await api('actSubmit', { activityId: id, answer: ans, image: A._photo || undefined });
      A._photo = null; UI.close(); bust('actList', 'dashboard'); UI.toast('ส่งงานแล้ว รอครูอนุมัตินะ ✓', 'ok'); route();
    } catch (e) { UI.toast(e.message, 'err'); btn.disabled = false; btn.textContent = '📤 ส่งงาน'; }
  },

  /* ----- review (อนุมัติแบบเร็ว: กดแล้วเปลี่ยนทันที ส่งเป็นชุด) ----- */
  rvTab(t) { RV.tab = t; renderReview(); },
  rv(id, status) {
    const s = RV.subs.find(x => x.id === id); if (!s) return;
    s.status = s.status === status ? 'pending' : status;
    A._rvQueue({ id, status: s.status });
    const el = $('#rv_' + id);
    if (el) { const t = document.createElement('div'); t.innerHTML = rvCard(s); el.replaceWith(t.firstElementChild); }
    if (RV.id) return renderReview(); // อัปเดตตัวเลขในแท็บ
    const n = RV.subs.filter(x => x.status === 'pending').length, b = $('#rvAllBtn');
    if (b) { b.textContent = `✓ อนุมัติทั้งหมด ${n} รายการ`; b.classList.toggle('hidden', n < 2); }
  },
  rvAll() {
    const pend = RV.subs.filter(s => s.status === 'pending');
    if (!UI.confirm(`อนุมัติทั้งหมด ${pend.length} รายการ?`)) return;
    pend.forEach(s => { s.status = 'approved'; A._rvQueue({ id: s.id, status: 'approved' }); });
    renderReview();
  },
  _rvQueue(item) {
    RV.queue = RV.queue.filter(x => x.id !== item.id); RV.queue.push(item);
    clearTimeout(RV.timer);
    RV.timer = setTimeout(async () => {
      const items = RV.queue.splice(0);
      try { await api('actReview', { items }); bust('actList', 'actSubs', 'dashboard', 'scoreCompute'); UI.toast(`บันทึกผลตรวจ ${items.length} รายการ ✓`, 'ok'); }
      catch (e) { UI.toast(e.message, 'err'); route(); }
    }, 700);
  },

  /* ----- score ----- */
  scTab(t) { SCT.tab = t; PAGES.score(t); },
  redoAsk(part, actId) {
    const a = actId && (A._acts || []).find(x => x.id === actId);
    UI.open(`<div class="sheet-head"><h3>📝 ขอส่งงาน${actId ? 'อีกครั้ง' : 'เพิ่ม: ' + REDO_TH[part]}</h3><button class="btn ghost" onclick="UI.close()">✕</button></div>
      <p class="small muted">ระบบจะส่งการ์ดแจ้งครูทาง LINE (แชทส่วนตัวของครู ไม่เข้ากลุ่ม) เมื่อครูอนุมัติ เธอจะส่งงาน${part === 'duty' ? 'เวรวันที่พลาด' : actId ? 'นี้' : 'ที่ปิดไปแล้ว'}ได้</p>
      <label>บอกครูหน่อย (ไม่บังคับ)<textarea id="redoMsg" rows="3" maxlength="300" placeholder="เช่น วันนั้นป่วย / ลืมส่ง / อยากแก้งานให้ดีขึ้น"></textarea></label>
      <button class="btn primary block big mt" onclick="A.redoSend('${part}',this,'${actId || ''}')">ส่งคำขอถึงครู</button>`);
    if (a) $('.sheet-head').insertAdjacentHTML('afterend', `<div class="card pad mb small"><b>${esc(a.title)}</b><div class="muted">${thDate(a.date)} · ${fx(a.points)} คะแนน</div></div>`);
  },
  async redoSend(part, btn, actId) {
    btn.disabled = true;
    try { const d = await api('redoSend', { part, activityId: actId || '', message: $('#redoMsg').value }); UI.close(); bust('redoMine', 'actList'); UI.toast(d.alerted ? 'ส่งคำขอแล้ว แจ้งครูทาง LINE แล้ว ✓' : 'ส่งคำขอแล้ว รอครูอนุมัติ ✓', 'ok'); route(); }
    catch (e) { UI.toast(e.message, 'err'); btn.disabled = false; }
  },
  async redoDecide(id, ok) {
    const days = ok ? ($('#rd_' + id) || {}).value || 3 : 0;
    const note = ok ? '' : (prompt('เหตุผล (ไม่บังคับ)') || '');
    try { await api('redoDecide', { id, approve: ok, days, note }); bust('redoList', 'dashboard'); UI.toast(ok ? `อนุมัติแล้ว เปิดให้ส่ง ${days} วัน ✓` : 'ไม่อนุมัติแล้ว', 'ok'); PAGES.redo(); }
    catch (e) { UI.toast(e.message, 'err'); }
  },
  ovAll(v) { OV.all = !!v; PAGES.score('overview'); },
  ovSort(k) { OV.sort = k; if (window._OVD) renderOverview(window._OVD.head, window._OVD.d); },
  async computeGrades(btn) {
    btn.disabled = true;
    try { SC = await api('scoreCompute'); renderScore(); UI.toast('คำนวณคะแนนสะสมแล้ว ✓', 'ok'); } catch (e) { UI.toast(e.message, 'err'); }
    btn.disabled = false;
  },
  scPerson(i) {
    const r = SC.rows[i];
    UI.open(`<div class="sheet-head"><h3>${stuLine(r.username)}</h3><button class="btn ghost" onclick="UI.close()">✕</button></div>
      <div class="card pad center mb"><div class="big-grade">${fx(r.total)}<span style="font-size:1.1rem" class="muted">/${fx(SC.wsum)}</span></div><div class="small muted">คิดเป็น ${fx(r.pct)}%</div>${sinceNote(SC)}</div>${scoreParts(r, SC)}`);
  },
  async scUnlock() {
    if (!UI.confirm('ปลดล็อก แล้วกลับไปนับคะแนนสะสมจากข้อมูลทั้งหมด?')) return;
    try { await api('scoreLock', { since: '' }); bust('scoreCompute', 'roundsGet'); SC = null; UI.toast('ปลดล็อกแล้ว'); PAGES.score(); } catch (e) { UI.toast(e.message, 'err'); }
  },
  async scAnnounce(mode, btn) {
    const name = mode === 'current' ? 'คะแนนสะสมตอนนี้' : mode === 'total' ? 'คะแนนรวมและเกรด' : (RG.rounds.find(c => c.key === mode) || {}).name;
    if (!UI.confirm(`ส่งการ์ด “${name}” ของนักเรียนทุกคนเข้ากลุ่ม LINE?\n(แสดง เลขที่ ชื่อเล่น คะแนน และคะแนนแต่ละส่วน)`)) return;
    btn.disabled = true;
    try { const d = await api('scoreAnnounce', { mode }); UI.toast(`ส่งคะแนน ${d.sent} คนเข้า LINE แล้ว ✓`, 'ok'); } catch (e) { UI.toast(e.message, 'err'); }
    btn.disabled = false;
  },
  async rdCalc(key, btn) {
    const c = RG.rounds.find(x => x.key === key), from = $('#rf_' + key).value, to = $('#rt_' + key).value, lock = $('#rl_' + key).checked;
    if (!to) return UI.toast('เลือกวันที่สิ้นสุด', 'err');
    if (!UI.confirm(`คำนวณ “${c.name}” เต็ม ${c.max} คะแนน\nข้อมูล${from ? 'หลัง ' + thDate(from) + ' ' : 'ตั้งแต่แรก '}ถึง ${thDate(to)}${lock ? '\n🔒 และล็อก: ต่อไปไม่นำข้อมูลถึง ' + thDate(to) + ' มาคิดอีก' : ''}`)) return;
    btn.disabled = true;
    try { const d = await api('roundCalc', { round: key, from, to, lock }); bust('roundsGet', 'scoreCompute'); SC = null; UI.toast(`บันทึก${c.name} ${d.saved} คนแล้ว ✓`, 'ok'); PAGES.score('rounds'); }
    catch (e) { UI.toast(e.message, 'err'); btn.disabled = false; }
  },
  rdManual(key) {
    const c = RG.rounds.find(x => x.key === key);
    UI.open(`<div class="sheet-head"><h3>✏️ ${esc(c.name)} (เต็ม ${c.max})</h3><button class="btn ghost" onclick="UI.close()">✕</button></div>
      <form onsubmit="A.rdManualSave(event,'${key}')"><div class="list">${RG.rows.map(r => `<div class="srow"><div class="who"><div class="t"><b>${esc(r.no)}</b> ${esc(r.firstName)} <span class="muted small">${esc(r.nickname)}</span></div></div>
        <input class="amt" type="number" inputmode="decimal" min="0" max="${c.max}" step="any" name="${esc(r.username)}" value="${r.rounds[key] ? r.rounds[key].score : ''}" placeholder="/${c.max}"></div>`).join('')}</div>
      <button class="btn primary block big mt">💾 บันทึกคะแนน</button></form>`);
  },
  async rdManualSave(e, key) {
    e.preventDefault();
    const scores = [...e.target.querySelectorAll('input')].map(i => ({ username: i.name, score: i.value.trim() }));
    try { const d = await api('roundManual', { round: key, scores }); UI.close(); bust('roundsGet'); UI.toast(`บันทึกคะแนน ${d.saved} คนแล้ว ✓`, 'ok'); PAGES.score('rounds'); } catch (err) { UI.toast(err.message, 'err'); }
  },
  async rdClear(key) {
    const c = RG.rounds.find(x => x.key === key);
    if (!UI.confirm(`ล้างคะแนน “${c.name}” ของทุกคน?`)) return;
    try { await api('roundClear', { round: key }); bust('roundsGet'); UI.toast('ล้างแล้ว'); PAGES.score('rounds'); } catch (e) { UI.toast(e.message, 'err'); }
  },
  async _xlsx() { await loadScript('https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js'); },
  _detailSheet(d) {
    const W = d.weights, t = d.targets;
    const aoa = [[`คะแนนสะสม${d.from ? ' (ข้อมูลหลังวันที่ ' + thDate(d.from) + ')' : ''}`], [],
      ['เลขที่', 'ชื่อ-นามสกุล', 'ชื่อเล่น', `ออมเงิน (${d.active.saving ? W.saving : '-'})`, 'ยอดออม (บาท)', 'ยอดสูงสุดห้อง', `ทำเวร (${d.active.duty ? W.duty : '-'})`, 'ส่งรายงานเวร (ครั้ง)', 'ถึงเวร (ครั้ง)', 'เวรผ่าน (ครั้ง)',
        `เข้าแถว (${d.active.assembly ? W.assembly : '-'})`, `ส่งสรุปเข้าแถว (จาก ${t.assemblyN} ครั้ง)`, `กิจกรรม (${d.active.act ? W.act : '-'})`, `ส่งกิจกรรม (จาก ${t.actN})`,
        `กิจกรรมพิเศษ (${d.active.special ? W.special : '-'})`, `ส่งกิจกรรมพิเศษ (จาก ${t.specialN})`, `รวม (${d.wsum})`, 'ร้อยละ']];
    d.rows.forEach(r => { const x = r.detail; aoa.push([num(r.no) || r.no, r.firstName, r.nickname, r.saving, x.savingCash, x.savingTop, r.duty, x.dutySent, x.dutyDays || 0, x.dutyClean, r.assembly, x.assemblySent, r.act, x.actSent, r.special, x.specialSent, r.total, r.pct]); });
    const ws = XLSX.utils.aoa_to_sheet(aoa); ws['!cols'] = [{ wch: 7 }, { wch: 26 }, { wch: 9 }].concat(Array(14).fill({ wch: 13 })); return ws;
  },
  async exportXlsx() {
    try {
      await A._xlsx();
      const st = S.settings, wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, A._detailSheet(SC), 'คะแนนสะสม');
      XLSX.writeFile(wb, `คะแนนสะสม_${safeName(st.roomName)}.xlsx`);
    } catch (e) { UI.toast(e.message, 'err'); }
  },
  async exportRounds() {
    try {
      await A._xlsx();
      const g = RG, st = S.settings, cur = await api('scoreCompute');
      const head = ['เลขที่', 'ชื่อ-นามสกุล', 'ชื่อเล่น'];
      g.rounds.forEach(c => {
        if (c.type === 'calc') PART_LIST.forEach(([k, , l]) => { if (g.rows.some(r => r.rounds[c.key] && r.rounds[c.key].parts && r.rounds[c.key].parts[k] !== undefined)) head.push(`${c.name}: ${l}`); });
        head.push(`${c.name} (${c.max})`);
      });
      head.push(`รวม (${g.maxSum})`, 'เกรด');
      const aoa = [['สรุปคะแนนรายวิชาหน้าที่พลเมือง'], [`${st.schoolName || ''} ${st.roomName || ''} ${st.term ? 'ภาคเรียน ' + st.term : ''}`], [], head];
      g.rows.forEach(r => {
        const row = [num(r.no) || r.no, r.firstName, r.nickname];
        g.rounds.forEach(c => {
          const x = r.rounds[c.key];
          if (c.type === 'calc') PART_LIST.forEach(([k]) => { if (g.rows.some(y => y.rounds[c.key] && y.rounds[c.key].parts && y.rounds[c.key].parts[k] !== undefined)) row.push(x && x.parts && x.parts[k] !== undefined ? x.parts[k] : ''); });
          row.push(x ? x.score : '');
        });
        row.push(r.total, r.complete ? r.grade : '');
        aoa.push(row);
      });
      const ws = XLSX.utils.aoa_to_sheet(aoa); ws['!cols'] = [{ wch: 7 }, { wch: 26 }, { wch: 9 }].concat(Array(head.length - 3).fill({ wch: 14 }));
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'คะแนนรวมและเกรด');
      XLSX.utils.book_append_sheet(wb, A._detailSheet(cur), 'คะแนนสะสมละเอียด');
      XLSX.writeFile(wb, `คะแนนและเกรด_${safeName(st.roomName)}.xlsx`);
    } catch (e) { UI.toast(e.message, 'err'); }
  },
  async exportPdf(btn) {
    btn.disabled = true;
    try {
      await loadScript('https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js');
      const d = SC, W = d.weights, st = S.settings;
      const td = 'border:1px solid #9bb;padding:5px 6px;text-align:center';
      const html = `<div style="font-family:Sarabun,sans-serif;color:#10283A;padding:6px 4px;font-size:12px">
        <div style="text-align:center;margin-bottom:10px"><img src="assets/logo-512.png" style="width:56px"><div style="font:600 18px Mitr,Sarabun">สรุปคะแนนสะสมรายวิชาหน้าที่พลเมือง${d.from ? ' (หลัง ' + thDate(d.from) + ')' : ''}</div>
        <div>${esc(st.schoolName || '')} ${esc(st.roomName || '')} ${st.term ? 'ภาคเรียน ' + esc(st.term) : ''}</div></div>
        <table style="border-collapse:collapse;width:100%"><thead><tr style="background:#D7F5EA">
        <th style="${td}">เลขที่</th><th style="${td};text-align:left">ชื่อ-นามสกุล</th><th style="${td}">ออมเงิน<br>(${fx(W.saving)})</th><th style="${td}">ทำเวร<br>(${fx(W.duty)})</th><th style="${td}">เข้าแถว<br>(${fx(W.assembly)})</th><th style="${td}">กิจกรรม<br>(${fx(W.act)})</th><th style="${td}">พิเศษ<br>(${fx(W.special)})</th><th style="${td}">รวม<br>(${fx(d.wsum)})</th><th style="${td}">ร้อยละ</th></tr></thead>
        <tbody>${d.rows.map(r => `<tr><td style="${td}">${esc(r.no)}</td><td style="${td};text-align:left">${esc(r.firstName)}</td><td style="${td}">${fx(r.saving)}</td><td style="${td}">${fx(r.duty)}</td><td style="${td}">${fx(r.assembly)}</td><td style="${td}">${fx(r.act)}</td><td style="${td}">${fx(r.special)}</td><td style="${td}"><b>${fx(r.total)}</b></td><td style="${td}">${fx(r.pct)}</td></tr>`).join('')}</tbody></table>
        <div style="margin-top:28px;display:flex;justify-content:flex-end"><div style="text-align:center">ลงชื่อ ...................................... ครูประจำวิชา<br>(......................................)</div></div>
        <div style="margin-top:16px;font-size:10px;color:#557">พิมพ์จากระบบน้องพลเมืองดี ${thDate(S.today)} · ${esc(DEV)}</div></div>`;
      await html2pdf().set({ margin: 10, filename: `คะแนนหน้าที่พลเมือง_${safeName(st.roomName)}.pdf`, image: { type: 'jpeg', quality: 0.95 }, html2canvas: { scale: 2, useCORS: true }, jsPDF: { format: 'a4', orientation: 'portrait' }, pagebreak: { mode: ['css', 'legacy'] } }).from(html).save();
    } catch (e) { UI.toast(e.message, 'err'); }
    btn.disabled = false;
  },

  /* ----- notes ----- */
  noteExp(id) { NT.open.has(id) ? NT.open.delete(id) : NT.open.add(id); renderNotesTeacher(); },
  noteForm(id) {
    const n = id ? NT.list.find(x => x.id === id) || {} : { tick: true };
    UI.open(`<div class="sheet-head"><h3>${id ? 'แก้ไขโน้ต' : 'โน้ตใหม่'}</h3><button class="btn ghost" onclick="UI.close()">✕</button></div>
      <form onsubmit="A.noteSave(event,'${id || ''}')">
      <label>หัวข้อ (ต้องเก็บอะไร)<input name="title" value="${esc(n.title)}" required placeholder="เช่น ใบขออนุญาตผู้ปกครอง / ค่าทัศนศึกษา 150 บาท" oninput="A.noteAuto(this.form)"></label>
      <label>รายละเอียด<textarea name="detail" rows="2" placeholder="เช่น ส่งภายในวันศุกร์ที่ 5 ธ.ค. ที่ครูประจำชั้น">${esc(n.detail)}</textarea></label>
      <label>📣 ข้อความประกาศ (การ์ดกิจกรรมใน LINE)<input name="notifyMsg" value="${esc(n.notifyMsg)}" placeholder="เช่น ครูขอใบขออนุญาตผู้ปกครองนะ"></label>
      <label>🔔 ข้อความทวง (ทวงเรื่องอะไร)<input name="remindMsg" value="${esc(n.remindMsg)}" placeholder="เช่น อย่าลืมส่งใบขออนุญาตผู้ปกครองนะ"></label>
      <label class="row" style="color:var(--text)"><input type="checkbox" name="tick" ${n.tick ? 'checked' : ''} onchange="this.form.querySelector('.tick-only').classList.toggle('hidden',!this.checked)"> ☑ ติ๊กชื่อนักเรียนว่าใครส่งแล้ว</label>
      <div class="tick-only${n.tick ? '' : ' hidden'}"><label>เก็บข้อมูลเพิ่มต่อคน (ไม่บังคับ)<input name="fieldLabel" value="${esc(n.fieldLabel)}" placeholder="เช่น จำนวนเงิน / เลขที่ใบเสร็จ — เว้นว่าง = ติ๊กอย่างเดียว"></label></div>
      ${id ? '' : '<label class="row" style="color:var(--text)"><input type="checkbox" name="notify" checked> 📣 ประกาศในกลุ่ม LINE ทันที</label>'}
      <button class="btn primary block big">${id ? 'บันทึก' : 'สร้างโน้ต'}</button></form>`);
  },
  noteAuto(f) {
    const t = f.title.value.trim();
    if (!f.notifyMsg.dataset.touched) f.notifyMsg.placeholder = t ? 'ครูขอ' + t + 'นะ' : '';
    if (!f.remindMsg.dataset.touched) f.remindMsg.placeholder = t ? 'อย่าลืมส่ง' + t + 'นะ' : '';
  },
  async noteSave(e, id) {
    e.preventDefault(); const f = e.target, b = $('button.primary', f); b.disabled = true;
    const t = f.title.value.trim();
    const note = { id: id || undefined, title: t, detail: f.detail.value, notifyMsg: f.notifyMsg.value.trim() || 'ครูขอ' + t + 'นะ', remindMsg: f.remindMsg.value.trim() || 'อย่าลืมส่ง' + t + 'นะ',
      tick: f.tick.checked, fieldLabel: f.fieldLabel.value.trim(), notify: f.notify ? f.notify.checked : false };
    try {
      const d = await api('noteSave', { note });
      UI.close(); bust('notesList', 'dashboard');
      UI.toast(d.line === 'sent' ? 'สร้างโน้ตและประกาศใน LINE แล้ว ✓' : d.line ? 'บันทึกแล้ว แต่ ' + d.line : 'บันทึกแล้ว ✓', d.line && d.line !== 'sent' ? 'err' : 'ok');
      notesTeacher();
    } catch (err) { UI.toast(err.message, 'err'); b.disabled = false; }
  },
  async noteClose(id, closed) {
    const n = NT.list.find(x => x.id === id); if (n) { n.closed = closed; NT.open.delete(id); renderNotesTeacher(); }
    try { await api('noteClose', { id, closed }); bust('notesList', 'dashboard'); UI.toast(closed ? 'เสร็จสิ้นแล้ว ✓' : 'เปิดอีกครั้งแล้ว ✓', 'ok'); } catch (e) { UI.toast(e.message, 'err'); notesTeacher(); }
  },
  async noteDel(id) {
    if (!UI.confirm('ลบโน้ตนี้?')) return;
    try { await api('noteDelete', { id }); bust('notesList', 'dashboard'); notesTeacher(); } catch (e) { UI.toast(e.message, 'err'); }
  },
  async noteNotify(id, btn) {
    if (!UI.confirm('ส่งการ์ดประกาศโน้ตนี้เข้ากลุ่ม LINE?')) return;
    btn.disabled = true;
    try { await api('noteNotify', { id }); UI.toast('ประกาศในกลุ่มแล้ว 📣', 'ok'); } catch (e) { UI.toast(e.message, 'err'); }
    btn.disabled = false;
  },
  async noteRemind(id, btn) {
    const n = NT.list.find(x => x.id === id);
    if (!UI.confirm(`ส่งการ์ดทวง “${n ? n.remindMsg : ''}”${n && n.tick ? ' พร้อมรายชื่อคนที่ยังไม่ถูกติ๊ก' : ''} เข้ากลุ่ม LINE?`)) return;
    btn.disabled = true;
    try { const d = await api('noteRemind', { id }); UI.toast(d.count ? `ส่งการ์ดทวงแล้ว (${d.count} คน) 🔔` : 'ส่งการ์ดทวงแล้ว 🔔', 'ok'); } catch (e) { UI.toast(e.message, 'err'); }
    btn.disabled = false;
  },
  ntToggle(i) { const r = NT.tick.rows[i]; r.done = !r.done; NT.tick.dirty = true; $('#nt' + i).outerHTML = ntRow(r, i); ntSum(); },
  ntVal(i, v) { const r = NT.tick.rows[i]; r.value = v; if (v && !r.done) { r.done = true; $('#nt' + i).classList.add('on'); $('#nt' + i + ' .s').textContent = 'ส่งแล้ว'; } NT.tick.dirty = true; ntSum(); },
  ntAll(on) { NT.tick.rows.forEach(r => { r.done = on; }); NT.tick.dirty = true; $('#ntList').innerHTML = NT.tick.rows.map(ntRow).join(''); ntSum(); },
  async ntSave(btn) {
    btn.disabled = true;
    try {
      const d = await api('noteTickSave', { id: NT.tick.note.id, items: NT.tick.rows.map(r => ({ username: r.username, done: r.done, value: r.value })) });
      NT.tick.dirty = false; ntSum(); bust('notesList', 'dashboard'); UI.toast(`บันทึกแล้ว ✓ (${d.saved} รายการ)`, 'ok');
    } catch (e) { UI.toast(e.message, 'err'); }
    btn.disabled = false;
  },

  /* ----- help ----- */
  hpMood(m) { HP.mood = m; document.querySelectorAll('#moods .mood').forEach(b => b.classList.toggle('on', b.dataset.m === m)); },
  async hpSend(btn) {
    if (!HP.mood) return UI.toast('เลือกสภาพอากาศของใจวันนี้ก่อนนะ', 'err');
    btn.disabled = true;
    try {
      const d = await api('helpSend', { mood: HP.mood, message: $('#hpMsg').value, want: $('#hpWant').checked });
      bust('helpMine'); UI.toast(d.status === 'new' ? 'ส่งถึงครูแล้ว ครูจะติดต่อไปนะ 💚' : 'บันทึกแล้ว ขอให้เป็นวันที่ดีนะ ☀️', 'ok'); helpStudent();
    } catch (e) { UI.toast(e.message, 'err'); btn.disabled = false; }
  },
  hpFilter(f) { HP.filter = f; renderHelpTeacher(); },
  async hpSet(id, status) {
    const h = HP.list.find(x => x.id === id); if (h) { h.status = status; renderHelpTeacher(); }
    try { await api('helpUpdate', { id, status }); bust('helpList', 'dashboard'); } catch (e) { UI.toast(e.message, 'err'); helpTeacher(); }
  },
  async hpNote(id) {
    const h = HP.list.find(x => x.id === id); const note = window.prompt('บันทึกการพูดคุย (ครูเห็นเท่านั้น)', h ? h.note : '');
    if (note === null) return;
    if (h) { h.note = note; renderHelpTeacher(); }
    try { await api('helpUpdate', { id, note }); bust('helpList'); } catch (e) { UI.toast(e.message, 'err'); }
  },
  async taReset() {
    if (!UI.confirm('ล้างครูที่ลงทะเบียนทั้งหมด และสร้างรหัสใหม่?')) return;
    try { await api('teacherAlertReset'); taLoad(); } catch (e) { UI.toast(e.message, 'err'); }
  },

  /* ----- roster ----- */
  rsAuto() {
    if (!UI.confirm('จัดเวรใหม่ทั้งห้องอัตโนมัติ (เรียงตามเลขที่ วนจันทร์–ศุกร์ คนละ 1 วัน)?')) return;
    RS.list.forEach((u, i) => { RS.map[u.username] = new Set([String(i % 5 + 1)]); });
    RS.dirty = true; RS.sel = null; renderRoster();
  },
  rsUnsel() { RS.sel = null; renderRoster(); },
  rsClear() {
    if (!UI.confirm('เอาทุกคนออกจากเวร?')) return;
    RS.list.forEach(u => { RS.map[u.username] = new Set(); });
    RS.dirty = true; RS.sel = null; renderRoster();
  },
  async rsSave(btn) {
    btn.disabled = true;
    const map = {}; RS.list.forEach(u => { map[u.username] = [...RS.map[u.username]].sort().join(','); });
    try {
      const d = await api('dutyRosterSave', { map });
      RS.dirty = false; bust('usersList', 'dutyList', 'dutyMy', 'dashboard');
      await refreshBoot(); UI.toast(`บันทึกการจัดเวรแล้ว ✓ (เปลี่ยน ${d.changed} คน)`, 'ok'); renderRoster();
    } catch (e) { UI.toast(e.message, 'err'); btn.disabled = false; }
  },

  /* ----- users ----- */
  stTab(t) { location.hash = '#/students/' + t; },
  bulkPreview() {
    const rows = parseBulk($('#bulkText').value);
    $('#bulkPrev').innerHTML = rows.length ? `<div class="tbl-wrap"><table><thead><tr><th>เลขที่</th><th class="l">ชื่อจริง</th><th>ชื่อเล่น</th><th>ชื่อผู้ใช้ = รหัสผ่าน</th></tr></thead><tbody>${rows.map(r => `<tr><td>${esc(r.no)}</td><td class="l">${esc(r.firstName)}</td><td>${esc(r.nickname)}</td><td>${esc(r.username)}</td></tr>`).join('')}</tbody></table></div>
      <button class="btn primary block big mt" onclick="A.bulkAdd(this)">➕ เพิ่ม ${rows.length} คน</button>` : '';
  },
  async bulkAdd(btn) {
    const rows = parseBulk($('#bulkText').value); btn.disabled = true;
    try {
      const d = await api('usersBulkAdd', { rows });
      bust('usersList', 'dashboard'); UI.toast(`เพิ่ม ${d.added} คน · อัปเดต ${d.updated} คน${d.skipped.length ? ' · ข้าม ' + d.skipped.join(',') : ''}`, 'ok');
      await refreshBoot(); location.hash = '#/students/stu';
    } catch (e) { UI.toast(e.message, 'err'); btn.disabled = false; }
  },
  userForm(username, role) {
    const u = username ? ST.list.find(x => x.username === username) : { role: role || 'student', active: true };
    const isStu = u.role === 'student', days = String(u.dutyDay || '').split(',').filter(Boolean);
    UI.open(`<div class="sheet-head"><h3>${username ? 'แก้ไขข้อมูล' : 'เพิ่ม' + ROLE_TH[u.role]}</h3><button class="btn ghost" onclick="UI.close()">✕</button></div>
      <form onsubmit="A.userSave(event,'${esc(username || '')}')">
      ${username ? `<p class="small muted" style="margin-top:0">ชื่อผู้ใช้: <b>${esc(u.username)}</b> · รหัสผ่าน: <b>${esc(u.password || '')}</b></p>` : `<label>ชื่อผู้ใช้<input name="username" required autocapitalize="off"></label><label>รหัสผ่าน <span class="small">(เว้นว่าง = เหมือนชื่อผู้ใช้)</span><input name="password"></label>`}
      <div class="grid2">${isStu ? `<label>เลขที่<input name="no" type="number" inputmode="numeric" value="${esc(u.no)}"></label>` : `<label>สิทธิ์<select name="role"><option value="teacher" ${u.role === 'teacher' ? 'selected' : ''}>ครู</option><option value="admin" ${u.role === 'admin' ? 'selected' : ''}>ครูแอดมิน</option></select></label>`}
      <label>ชื่อเล่น<input name="nickname" value="${esc(u.nickname)}"></label></div>
      <label>ชื่อ-นามสกุล<input name="firstName" value="${esc(u.firstName)}" required></label>
      ${isStu ? `<label>ตำแหน่งในห้อง<select name="classRole"><option value="">นักเรียน</option><option value="head" ${u.classRole === 'head' ? 'selected' : ''}>หัวหน้าห้อง</option><option value="deputy" ${u.classRole === 'deputy' ? 'selected' : ''}>รองหัวหน้าห้อง</option></select></label>
      <label>วันเวร<div class="days" id="dutyDays">${[1, 2, 3, 4, 5].map(i => `<button type="button" data-d="${i}" class="${days.includes(String(i)) ? 'on' : ''}" onclick="this.classList.toggle('on')">${DAYS[i]}</button>`).join('')}</div></label>` : ''}
      <button class="btn primary block big">บันทึก</button>
      ${username ? `<div class="row wrap mt"><button type="button" class="btn sm" onclick="A.userReset('${esc(username)}')">🔑 รีเซ็ตรหัส = ชื่อผู้ใช้</button>
        <button type="button" class="btn sm" onclick="A.userActive('${esc(username)}',${!u.active})">${u.active ? '⏸ ปิดใช้งาน' : '▶️ เปิดใช้งาน'}</button>
        <button type="button" class="btn sm bad right" onclick="A.userDel('${esc(username)}')">🗑️ ลบ</button></div>` : ''}
      </form>`);
  },
  async userSave(e, username) {
    e.preventDefault(); const f = e.target;
    const d = { username: username || f.username.value.trim(), firstName: f.firstName.value.trim(), nickname: f.nickname.value.trim() };
    if (!username) { d.password = f.password.value.trim() || d.username; d.role = f.role ? f.role.value : 'student'; }
    else if (f.role) d.role = f.role.value;
    if (f.no) d.no = f.no.value;
    if (f.classRole) { d.classRole = f.classRole.value; d.dutyDay = [...document.querySelectorAll('#dutyDays .on')].map(b => b.dataset.d).join(','); }
    await A._userCall('userSave', { user: d }, 'บันทึกแล้ว ✓');
  },
  userReset(u) { if (UI.confirm('รีเซ็ตรหัสผ่านให้เหมือนชื่อผู้ใช้?')) A._userCall('userSave', { user: { username: u, resetPassword: true } }, 'รีเซ็ตรหัสแล้ว'); },
  userActive(u, on) { A._userCall('userSave', { user: { username: u, active: on } }, on ? 'เปิดใช้งานแล้ว' : 'ปิดใช้งานแล้ว'); },
  userDel(u) { if (UI.confirm('ลบผู้ใช้นี้ถาวร? (ข้อมูลคะแนนเดิมจะไม่แสดงชื่อ)')) A._userCall('userDelete', { username: u }, 'ลบแล้ว'); },
  async _userCall(action, data, msg) {
    try { await api(action, data); UI.close(); bust('usersList', 'dashboard', 'savingSummary', 'scoreCompute'); UI.toast(msg, 'ok'); await refreshBoot(); PAGES.students(); }
    catch (e) { UI.toast(e.message, 'err'); }
  },

  /* ----- settings ----- */
  async saveSettings(e) {
    e.preventDefault(); const f = e.target, s = {};
    ['schoolName', 'roomName', 'term', 'appUrl', 'w_saving', 'w_duty', 'w_assembly', 'w_act', 'w_special', 'lineTo'].forEach(k => { s[k] = f[k].value.trim(); });
    if (f.lineToken.value.trim()) s.lineToken = f.lineToken.value.trim();
    s.gradeScale = JSON.stringify([...f.querySelectorAll('[data-g]')].map(i => [num(i.value), i.dataset.g]));
    if (S.roundsCfg && S.roundsCfg.length) s.rounds = JSON.stringify(S.roundsCfg.map((c, i) => Object.assign({}, c, { name: (f.querySelector(`[data-rk="${i}"]`).value.trim() || c.name), max: num(f.querySelector(`[data-rm="${i}"]`).value) || c.max })));
    try { await api('settingsSave', { settings: s }); bust('settingsGet', 'scoreCompute', 'roundsGet'); SC = null; RG = null; UI.toast('บันทึกการตั้งค่าแล้ว ✓', 'ok'); await refreshBoot(); }
    catch (err) { UI.toast(err.message, 'err'); }
  },
  async lineGroupDel(id) {
    if (!UI.confirm('ลบกลุ่มนี้ออกจากรายการส่งแจ้งเตือน?')) return;
    try { await api('lineGroupRemove', { id }); bust('settingsGet'); PAGES.settings(); } catch (e) { UI.toast(e.message, 'err'); }
  },
  async lineQueueClear() {
    if (!UI.confirm('ล้างการ์ดที่ค้างส่งทั้งหมด?')) return;
    try { await api('lineQueueClear'); UI.toast('ล้างแล้ว'); bust('settingsGet'); PAGES.settings(); } catch (e) { UI.toast(e.message, 'err'); }
  },
  async lineMenu(btn) {
    btn.disabled = true;
    try { await api('lineMenuSend'); UI.toast('ส่งการ์ดเมนูแล้ว ✓', 'ok'); } catch (e) { UI.toast(e.message, 'err'); }
    btn.disabled = false;
  },
  async lineTest(btn) {
    btn.disabled = true;
    try { const r = await api('lineTest'); UI.toast(r && r.mode === 'group' ? `ส่งการ์ดทดสอบเข้า ${r.sent} กลุ่มแล้ว ✓` : 'ส่งการ์ดทดสอบหาเพื่อน OA ทุกคนแล้ว (ยังไม่พบกลุ่ม)', 'ok'); } catch (e) { UI.toast(e.message, 'err'); }
    btn.disabled = false;
  }
};

async function refreshBoot() {
  try {
    const d = await api('boot'); store('npd_boot', JSON.stringify(d));
    S.settings = d.settings; S.students = d.students || []; S.smap = {};
    S.students.forEach(s => { S.smap[s.username] = s; });
    $('#roomName').textContent = [S.settings.roomName, S.settings.term].filter(Boolean).join(' · ');
  } catch (e) {}
}

/* ============================== start ============================== */
document.querySelectorAll('[data-ic]').forEach(el => { el.innerHTML = ic(el.dataset.ic); });
/* ลิงก์จากการ์ด LINE: ?go=act/normal/ID → #/act/normal/ID */
(function () {
  const q = new URLSearchParams(location.search), go = q.get('go');
  if (!go) return;
  q.delete('go');
  const qs = q.toString();
  history.replaceState(null, '', location.pathname + (qs ? '?' + qs : '') + '#/' + go.replace(/^#?\/?/, ''));
})();
const DEMO_READY = DEMO ? new Promise((ok, no) => {
  const s = document.createElement('script'); s.src = 'js/demo.js?v=20261216';
  s.onload = () => window.NPD_DEMO_READY.then(ok, no); s.onerror = no;
  document.head.appendChild(s);
}) : null;
boot();

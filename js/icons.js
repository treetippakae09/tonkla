/* ไอคอนน้องพลเมืองดี — วาดเป็น SVG สไตล์การ์ตูนเส้นหนา เข้ากับโลโก้ (ไม่ใช้อิโมจิ) */
(function () {
  const Y = '#FCD34D', M = '#3DDBB5', L = '#9BE65A', T = '#14B8A6', S = '#0891B2', P = '#F9A8A0', W = '#FFFFFF', C = '#CFFAFE';
  const ICONS = {
    home: { tint: L, d: `<path d="M7 14.5V26a1.5 1.5 0 0 0 1.5 1.5h15A1.5 1.5 0 0 0 25 26V14.5L16 7z" fill="${L}"/><path d="M13 27.5V20a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v7.5" fill="${W}"/><path d="M4 16 16 5.5 28 16" fill="none"/><circle cx="22" cy="8.5" r="0" />` },
    saving: { tint: P, d: `<circle cx="19" cy="5.6" r="3.6" fill="${Y}"/><path d="M18 5.6h2" /><path d="M10.5 12.5 9 7.8l4.6 2.4" fill="${M}"/><path d="M5.5 18.5c0-5 4.6-8.2 10.5-8.2s10.5 3.2 10.5 8.2c0 3.4-2.2 6-5.3 7.3V28h-3v-1.4h-4.4V28h-3v-2.2c-3.1-1.3-5.3-3.9-5.3-7.3z" fill="${M}"/><ellipse cx="26.6" cy="18.5" rx="2.4" ry="2.9" fill="${P}"/><circle cx="20.5" cy="15.5" r="1.1" fill="var(--icl)" stroke="none"/><path d="M16.5 11.4h5" /><circle cx="11" cy="19.5" r="1.6" fill="${P}" stroke="none"/>` },
    duty: { tint: Y, d: `<path d="M25.5 4.5 16.5 17" fill="none"/><path d="M14.2 14.8l5.3 4.4-3.6 7.4c-3.4 1.4-8.2-.9-10.6-4.6z" fill="${Y}"/><path d="M13.6 16.3l5.6 4.6" fill="none"/><path d="M10.2 21.6l-2.6 2.2M13 23.6l-2 2.7" fill="none"/><circle cx="25.5" cy="4.5" r="1.6" fill="${T}"/>` },
    act: { tint: C, d: `<rect x="6.5" y="6.5" width="19" height="21.5" rx="3.5" fill="${W}"/><rect x="11.5" y="4" width="9" height="5.5" rx="2" fill="${T}"/><path d="M10.8 16l2.4 2.4 4.4-4.6" fill="none" stroke="${T}" stroke-width="2.6"/><path d="M10.8 23h10.4" fill="none"/>` },
    special: { tint: Y, d: `<path d="M16 3.8l3.7 7.5 8.2 1.2-5.9 5.8 1.4 8.2L16 22.6l-7.4 3.9 1.4-8.2-5.9-5.8 8.2-1.2z" fill="${Y}"/><circle cx="13" cy="15.5" r="1" fill="var(--icl)" stroke="none"/><circle cx="19" cy="15.5" r="1" fill="var(--icl)" stroke="none"/><path d="M14.3 18.3c1 .9 2.4.9 3.4 0" fill="none"/>` },
    ledger: { tint: C, d: `<circle cx="22.5" cy="7.5" r="3.6" fill="${Y}"/><path d="M5 12.5a3 3 0 0 1 3-3h16a3 3 0 0 1 3 3V25a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3z" fill="${T}"/><rect x="18.5" y="15" width="9.5" height="7" rx="2.5" fill="${W}"/><circle cx="22.2" cy="18.5" r="1.2" fill="var(--icl)" stroke="none"/>` },
    score: { tint: Y, d: `<path d="M10 5.5h12V12a6 6 0 0 1-12 0z" fill="${Y}"/><path d="M10 7.5H6.5a4 4 0 0 0 4.2 5.5M22 7.5h3.5a4 4 0 0 1-4.2 5.5" fill="none"/><path d="M16 18v4" fill="none"/><rect x="10.5" y="22" width="11" height="5.5" rx="1.8" fill="${T}"/><path d="M16 8.5v4" fill="none" stroke="${W}" stroke-width="2.4"/>` },
    students: { tint: L, d: `<circle cx="22" cy="10" r="3.6" fill="${L}"/><path d="M18 17.5c1.2-.6 2.5-.9 4-.9 4 0 6.5 3 6.5 8H21" fill="${L}"/><circle cx="12.5" cy="11" r="4.6" fill="${M}"/><path d="M4 27c0-5.2 3.6-8.4 8.5-8.4S21 21.8 21 27z" fill="${M}"/>` },
    settings: { tint: C, d: `<path d="M16 4.5v3.5M16 24v3.5M4.5 16H8M24 16h3.5M7.9 7.9l2.5 2.5M21.6 21.6l2.5 2.5M7.9 24.1l2.5-2.5M21.6 10.4l2.5-2.5" fill="none" stroke-width="4.2"/><circle cx="16" cy="16" r="8.2" fill="${T}"/><circle cx="16" cy="16" r="3.2" fill="${W}"/>` },
    user: { tint: M, d: `<circle cx="16" cy="11" r="5.6" fill="${M}"/><path d="M5.5 27.5c0-6 4.6-9.5 10.5-9.5s10.5 3.5 10.5 9.5z" fill="${S}"/>` },
    record: { tint: L, d: `<rect x="6" y="5" width="17" height="22.5" rx="3" fill="${L}"/><path d="M10.5 11h8M10.5 16h5" fill="none"/><path d="M19.5 25.5l-.6-3.6 8-8 3 3-8 8z" fill="${Y}"/><path d="M24.6 16.3l3 3" fill="none"/>` },
    roster: { tint: '#FBCFE8', d: `<rect x="4.5" y="7" width="23" height="20.5" rx="3.5" fill="${W}"/><path d="M4.5 10.5A3.5 3.5 0 0 1 8 7h16a3.5 3.5 0 0 1 3.5 3.5V13h-23z" fill="${T}"/><path d="M10.5 4.5v5M21.5 4.5v5" fill="none"/><rect x="8.5" y="16.5" width="5" height="4" rx="1.2" fill="${Y}"/><rect x="18.5" y="16.5" width="5" height="4" rx="1.2" fill="${P}"/><rect x="8.5" y="22" width="5" height="3" rx="1" fill="${L}" stroke-width="1.6"/>` },
    assembly: { tint: '#FECACA', d: `<path d="M8.5 4.5v23" fill="none"/><path d="M8.5 6.5h15.5a1 1 0 0 1 .8 1.6L22.5 11l2.3 2.9a1 1 0 0 1-.8 1.6H8.5z" fill="${W}"/><path d="M9.6 7.6h13.2l-1 1.4H9.6zM9.6 13h12.2l1 1.4H9.6z" fill="#EF4444" stroke="none"/><path d="M9.6 10h12.6l-.5.7.5.7H9.6z" fill="#2563EB" stroke="none"/><path d="M8.5 6.5h15.5a1 1 0 0 1 .8 1.6L22.5 11l2.3 2.9a1 1 0 0 1-.8 1.6H8.5" fill="none"/><rect x="4.5" y="26" width="9" height="3" rx="1.2" fill="${T}"/><circle cx="8.5" cy="4" r="1.6" fill="${Y}"/>` },
    note: { tint: '#FDE68A', d: `<path d="M7 6.5h18a1.5 1.5 0 0 1 1.5 1.5v12.5L19.5 27.5H8.5A1.5 1.5 0 0 1 7 26z" fill="${Y}"/><path d="M26.5 20.5h-5.5a1.5 1.5 0 0 0-1.5 1.5v5.5" fill="#F59E0B"/><path d="M11 13h10M11 17.5h7" fill="none"/><circle cx="16" cy="6.5" r="2.4" fill="#EF4444"/>` },
    help: { tint: '#FBCFE8', d: `<path d="M16 27.5s-10-6-10-13.2A5.6 5.6 0 0 1 16 11a5.6 5.6 0 0 1 10 3.3c0 7.2-10 13.2-10 13.2z" fill="#FB7185"/><path d="M12 15.5a2.6 2.6 0 0 1 2.4-1.8" fill="none" stroke="${W}" stroke-width="2.2"/><circle cx="24.5" cy="6.5" r="3.4" fill="${Y}"/><path d="M24.5 4.8v1.9M24.5 8.4v.1" fill="none" stroke-width="1.8"/>` },
    logout: { tint: P, d: `<path d="M14 6H8.5A2.5 2.5 0 0 0 6 8.5v15A2.5 2.5 0 0 0 8.5 26H14" fill="${P}"/><path d="M13 16h14M22 10.5l5.5 5.5-5.5 5.5" fill="none"/>` }
  };
  window.ICONS = ICONS;
  /** ic('home') -> SVG string */
  window.ic = (name, cls = '') => {
    const i = ICONS[name]; if (!i) return '';
    return `<svg class="ico ${cls}" viewBox="0 0 32 32" aria-hidden="true" stroke="var(--icl)" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${i.d}</svg>`;
  };
  /** ไอคอนในกรอบสีพาสเทล */
  window.icBadge = (name, cls = '') => {
    const i = ICONS[name]; if (!i) return '';
    return `<span class="icb ${cls}" style="--tint:${i.tint}">${ic(name)}</span>`;
  };
})();

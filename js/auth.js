/* ===== auth.js =====
   Đăng nhập, phân quyền theo vai trò, thông báo nhỏ (toast), hộp xác nhận, logo, biểu tượng và thanh điều hướng dùng chung.

   Phiên đăng nhập lưu trong sessionStorage nên MỖI TAB là một phiên riêng: một trình duyệt có thể mở nhiều tab, mỗi tab đăng nhập một tài khoản.
   Nếu tick "Ghi nhớ đăng nhập", id người dùng còn được lưu 30 ngày để tab mới tự đăng nhập lại.

   LƯU Ý QUAN TRỌNG: phân quyền ở đây chỉ chạy bằng JavaScript trong trình duyệt nên chỉ ngăn người dùng bình thường bấm nhầm trang,
   KHÔNG chặn được người biết mở DevTools. Web thật phải kiểm tra quyền và mật khẩu ở máy chủ (xem mục "Hạn chế cần máy chủ" trong README). */

const Auth = {
  SESSION_KEY: 'pt_session',
  REMEMBER_DAYS: 30,
  MAX_FAILS: 5,
  LOCK_SECONDS: 60,

  /* Đường dẫn về thư mục gốc, khai báo ở thẻ <html data-root="../"> của từng trang */
  root() { return document.documentElement.dataset.root || ''; },

  _sid() {
    try {
      const s = sessionStorage.getItem(this.SESSION_KEY);
      if (s) return JSON.parse(s);
    } catch (e) { /* bỏ qua */ }
    const r = DB.get('remember', null);
    if (r && r.id && r.het > Date.now()) {
      this._setSid(r.id);
      return r.id;
    }
    return null;
  },
  _setSid(id) {
    try { sessionStorage.setItem(this.SESSION_KEY, JSON.stringify(id)); } catch (e) { /* bỏ qua */ }
  },
  _clearSid(alsoRemember) {
    let id = null;
    try {
      const s = sessionStorage.getItem(this.SESSION_KEY);
      id = s ? JSON.parse(s) : null;
      sessionStorage.removeItem(this.SESSION_KEY);
    } catch (e) { /* bỏ qua */ }
    const r = DB.get('remember', null);
    if (r && (alsoRemember || r.id === id)) DB.remove('remember');
  },

  current() {
    const id = this._sid();
    if (!id) return null;
    const u = DB.get('users', []).find((x) => x.id === id) || null;
    if (!u || u.khoa) {                // tài khoản bị khóa hoặc đã bị xóa: đăng xuất ngay
      this._clearSid(true);
      return null;
    }
    return u;
  },

  /* Trả về người dùng, hoặc null nếu sai thông tin / tài khoản bị khóa / bị tạm chặn.
     Xem Auth.lastError: 'sai' | 'khoa' | 'tam' (nhập sai quá nhiều lần, Auth.waitSeconds = số giây phải chờ). */
  login(sdt, matKhau, remember) {
    this.lastError = 'sai';
    this.waitSeconds = 0;
    const fails = DB.get('fail', {});
    const f = fails[sdt];
    if (f && f.until && f.until > Date.now()) {
      this.lastError = 'tam';
      this.waitSeconds = Math.ceil((f.until - Date.now()) / 1000);
      return null;
    }
    const user = DB.get('users', []).find((u) => u.sdt === sdt);
    if (!user || !Pw.check(user, matKhau)) {
      const n = ((f && f.until && f.until <= Date.now()) ? 0 : (f ? f.n : 0)) + 1;
      fails[sdt] = n >= this.MAX_FAILS ? { n: 0, until: Date.now() + this.LOCK_SECONDS * 1000 } : { n: n, until: 0 };
      DB.set('fail', fails);
      if (n >= this.MAX_FAILS) { this.lastError = 'tam'; this.waitSeconds = this.LOCK_SECONDS; }
      return null;
    }
    if (fails[sdt]) { delete fails[sdt]; DB.set('fail', fails); }
    if (user.khoa) { this.lastError = 'khoa'; return null; }
    this._setSid(user.id);
    if (remember) DB.set('remember', { id: user.id, het: Date.now() + this.REMEMBER_DAYS * 86400000 });
    else if ((DB.get('remember', null) || {}).id === user.id) DB.remove('remember');
    return user;
  },

  logout() {
    this._clearSid(false);
    location.href = this.root() + 'dang-nhap.html';
  },

  homeOf(user) {
    const pages = { khach: 'khach/phong.html', sale: 'sale/tong-quan.html', chu: 'chu/tong-quan.html', ctv: 'ctv/tong-quan.html' };
    return this.root() + (pages[user.vaiTro] || 'index.html');
  },

  /* Đường dẫn của trang hiện tại tính từ thư mục gốc, ví dụ "khach/chi-tiet.html?id=P101" */
  _here() {
    const parts = location.pathname.split('/');
    const file = parts.pop() || 'index.html';
    const dir = this.root() ? parts.pop() + '/' : '';
    return dir + file + location.search;
  },

  /* Chỉ cho quay lại các đường dẫn tương đối an toàn (tránh bị chuyển tới trang lạ) */
  safeNext(next, user) {
    if (!/^[a-z0-9-]+\/[a-z0-9-]+\.html(\?[A-Za-z0-9=&%_.-]*)?$/.test(next || '') && !/^[a-z0-9-]+\.html(\?[A-Za-z0-9=&%_.-]*)?$/.test(next || '')) return '';
    const dir = next.indexOf('/') > 0 ? next.split('/')[0] : '';
    if (dir && dir !== 'khach' && dir !== 'sale' && dir !== 'chu' && dir !== 'ctv') return '';
    if (dir && user && dir !== user.vaiTro) return '';
    return next;
  },

  /* Gọi ở đầu mỗi trang quản lý/khách: chưa đăng nhập thì về trang đăng nhập (nhớ trang đang xem), sai vai trò thì về trang của vai trò đó.
     Trả về người dùng, hoặc null nếu đã chuyển trang. */
  require(role) {
    const user = this.current();
    if (!user) {
      location.replace(this.root() + 'dang-nhap.html?next=' + encodeURIComponent(this._here()));
      return null;
    }
    const roles = [].concat(role || []);
    if (roles.length && roles.indexOf(user.vaiTro) < 0) {
      location.replace(this.homeOf(user));
      return null;
    }
    return user;
  },

  /* Dùng cho các trang xem phòng (danh sách, chi tiết). Trả về:
     - tài khoản đang đăng nhập (khách thuê, hoặc nhân viên xem thử trang khách);
     - null nếu là khách vãng lai và CONFIG.guestView đang bật;
     - false nếu đã chuyển trang (khách vãng lai khi guestView tắt: về trang đăng nhập). */
  viewer() {
    const user = this.current();
    if (user) return user;
    if (!CONFIG.guestView) {
      location.replace(this.root() + 'dang-nhap.html?next=' + encodeURIComponent(this._here()));
      return false;
    }
    return null;
  },

  /* Đổi mật khẩu. Trả về { ok, msg } */
  changePassword(uid, oldPw, newPw) {
    const users = DB.get('users', []);
    const u = users.find((x) => x.id === uid);
    if (!u) return { ok: false, msg: 'Không tìm thấy tài khoản.' };
    if (!Pw.check(u, oldPw)) return { ok: false, msg: 'Mật khẩu hiện tại chưa đúng.' };
    if (String(newPw).length < 6) return { ok: false, msg: 'Mật khẩu mới cần ít nhất 6 ký tự.' };
    if (newPw === oldPw) return { ok: false, msg: 'Mật khẩu mới phải khác mật khẩu hiện tại.' };
    Pw.set(u, newPw);
    if (!DB.set('users', users)) return { ok: false, msg: 'Không lưu được dữ liệu.' };
    if (u.vaiTro !== 'khach') Audit.log('taikhoan', 'Đổi mật khẩu', u.hoTen, '');
    return { ok: true };
  },

  /* Tài khoản nhân viên còn dùng mật khẩu mặc định 123456 (chỉ kiểm tra khi đã chuyển sang dữ liệu thật) */
  usesDefaultPw(user) {
    return DB.get('mode', '') === 'real' && user.vaiTro !== 'khach' && Pw.check(user, '123456');
  }
};

/* Biểu tượng nét mảnh dùng chung (viewBox 24x24), tô màu theo chữ xung quanh */
const ICONS = {
  dash: '<rect x="3" y="3" width="7" height="9" rx="1.6"/><rect x="14" y="3" width="7" height="5" rx="1.6"/><rect x="14" y="12" width="7" height="9" rx="1.6"/><rect x="3" y="16" width="7" height="5" rx="1.6"/>',
  rooms: '<path d="M4 21V5a1 1 0 0 1 1-1h9a1 1 0 0 1 1 1v16"/><path d="M15 9h4a1 1 0 0 1 1 1v11"/><path d="M8 8h3M8 12h3M8 16h3M3 21h18"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  inbox: '<path d="M3 13l3-8h12l3 8v6a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/><path d="M3 13h5l1 3h6l1-3h5"/>',
  calcheck: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4M9 15.5l2 2 4-4"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.6a6.5 6.5 0 0 1 3.5 5.4"/>',
  home: '<path d="M3 11.5 12 4l9 7.5V20a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/><path d="M9.5 21v-6h5v6"/>',
  logout: '<path d="M9 21H5a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h4"/><path d="M16 17l5-5-5-5M21 12H9"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  contract: '<path d="M6 3h8l4 4v13a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z"/><path d="M14 3v4h4M8.5 12h7M8.5 15.5h7M8.5 19h4"/>',
  receipt: '<path d="M6 3h12a1 1 0 0 1 1 1v17l-3-2-2 2-2-2-2 2-2-2-3 2V4a1 1 0 0 1 1-1z"/><path d="M9 8h6M9 12h6"/>',
  wallet: '<path d="M4 7a2 2 0 0 1 2-2h11v4"/><path d="M4 7v11a2 2 0 0 0 2 2h13a1 1 0 0 0 1-1V10a1 1 0 0 0-1-1H6a2 2 0 0 1-2-2z"/><circle cx="16.5" cy="14.5" r="1.2"/>',
  bell: '<path d="M6 9a6 6 0 0 1 12 0c0 6 2.5 7.5 2.5 7.5h-17S6 15 6 9z"/><path d="M10 20a2 2 0 0 0 4 0"/>',
  chart: '<path d="M4 4v16h16"/><rect x="7.5" y="11" width="3" height="6" rx=".6"/><rect x="12.5" y="7" width="3" height="10" rx=".6"/><rect x="17" y="13" width="2.6" height="4" rx=".6"/>',
  coin: '<circle cx="12" cy="12" r="8.5"/><path d="M14.6 9.6c-.4-.9-1.4-1.4-2.6-1.4-1.5 0-2.6.7-2.6 1.9 0 2.6 5.4 1.2 5.4 3.9 0 1.2-1.2 1.9-2.8 1.9-1.3 0-2.4-.5-2.8-1.5M12 6.4v1.8M12 15.8v1.8"/>',
  shield: '<path d="M12 3l7.5 3v5.5c0 4.6-3.1 8-7.5 9.5-4.4-1.5-7.5-4.9-7.5-9.5V6z"/><path d="M9 12l2.2 2.2L15.5 10"/>',
  settings: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
  key: '<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M16 7l3 3"/>',
  pin: '<path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
  phone: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a1 1 0 0 1-1 1C10.7 20 4 13.3 4 5a1 1 0 0 1 1-1z"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3.5 6.5 12 13l8.5-6.5"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/>',
  filter: '<path d="M4 6h16M7 12h10M10 18h4"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4.5 21a7.5 7.5 0 0 1 15 0"/>',
  lead: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r=".8"/>'
};

const ROLE_LABEL = { chu: 'Chủ trọ', sale: 'Nhân viên sale', ctv: 'Cộng tác viên', khach: 'Khách thuê' };

const UI = {
  icon(name, size) {
    const s = size || 22;
    return '<svg viewBox="0 0 24 24" width="' + s + '" height="' + s + '" fill="none" stroke="currentColor" stroke-width="1.8" ' +
      'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONS[name] || '') + '</svg>';
  },

  /* Logo: ngôi nhà có ô cửa sáng đèn */
  logoMark(size) {
    const s = size || 36;
    return '<svg viewBox="0 0 40 40" width="' + s + '" height="' + s + '" aria-hidden="true">' +
      '<rect width="40" height="40" rx="11" fill="#0F5C54"/>' +
      '<path d="M8.5 19.5 20 9.5l11.5 10V30a1.5 1.5 0 0 1-1.5 1.5H10A1.5 1.5 0 0 1 8.5 30z" fill="#F7F4EE"/>' +
      '<rect x="16.2" y="19.6" width="7.6" height="11.9" rx="1.6" fill="#F2A33A"/></svg>';
  },

  /* Điền logo vào mọi phần tử có thuộc tính data-logo (dùng ở trang đăng nhập, đăng ký) */
  fillLogos() {
    document.querySelectorAll('[data-logo]').forEach((el) => { el.innerHTML = UI.logoMark(40); });
  },

  /* ----- Thông báo nhỏ (toast): thay cho alert, tự tắt sau vài giây ----- */
  toast(text, type, ms) {
    let box = document.getElementById('toasts');
    if (!box) {
      box = document.createElement('div');
      box.id = 'toasts';
      box.className = 'toasts';
      box.setAttribute('role', 'status');
      box.setAttribute('aria-live', 'polite');
      document.body.appendChild(box);
    }
    const t = document.createElement('div');
    t.className = 'toast ' + (type === 'error' ? 'error' : type === 'info' ? 'info' : 'ok');
    t.textContent = text;
    box.appendChild(t);
    const life = ms || (type === 'error' ? 6000 : 3500);
    setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 250); }, life);
    return t;
  },

  /* ----- Hộp xác nhận: thay cho confirm() của trình duyệt. Trả về Promise<boolean> ----- */
  confirm(message, opts) {
    opts = opts || {};
    return new Promise((resolve) => {
      let dlg = document.getElementById('confirm-dlg');
      if (dlg) dlg.remove();
      dlg = document.createElement('dialog');
      dlg.id = 'confirm-dlg';
      dlg.className = 'confirm-dlg';
      dlg.setAttribute('aria-labelledby', 'confirm-title');
      dlg.innerHTML =
        '<div class="dlg-body">' +
          '<h2 id="confirm-title">' + Util.esc(opts.title || 'Xác nhận') + '</h2>' +
          '<p id="confirm-text"></p>' +
          '<div class="dlg-actions">' +
            '<button type="button" class="btn btn-ghost btn-lg" id="confirm-cancel">' + Util.esc(opts.cancel || 'Hủy') + '</button>' +
            '<button type="button" class="btn btn-lg ' + (opts.danger ? 'btn-danger-solid' : 'btn-primary') + '" id="confirm-ok">' + Util.esc(opts.ok || 'Đồng ý') + '</button>' +
          '</div>' +
        '</div>';
      document.body.appendChild(dlg);
      dlg.querySelector('#confirm-text').textContent = message;
      let done = false;
      const finish = (v) => {
        if (done) return;
        done = true;
        try { dlg.close(); } catch (e) { dlg.removeAttribute('open'); }
        dlg.remove();
        resolve(v);
      };
      dlg.querySelector('#confirm-ok').addEventListener('click', () => finish(true));
      dlg.querySelector('#confirm-cancel').addEventListener('click', () => finish(false));
      dlg.addEventListener('cancel', (e) => { e.preventDefault(); finish(false); });
      if (typeof dlg.showModal === 'function') dlg.showModal(); else dlg.setAttribute('open', '');
      dlg.querySelector(opts.danger ? '#confirm-cancel' : '#confirm-ok').focus();
    });
  },

  /* ----- Hộp đổi mật khẩu (dùng cho mọi vai trò) ----- */
  passwordDialog(user) {
    let dlg = document.getElementById('pw-dlg');
    if (dlg) dlg.remove();
    dlg = document.createElement('dialog');
    dlg.id = 'pw-dlg';
    dlg.setAttribute('aria-labelledby', 'pw-title');
    dlg.innerHTML =
      '<form class="dlg-body" id="pw-form" novalidate>' +
        '<div class="dlg-head"><h2 id="pw-title">Đổi mật khẩu</h2>' +
          '<button type="button" class="btn btn-ghost icon-btn" id="pw-close" aria-label="Đóng">✕</button></div>' +
        '<div class="field"><label for="pw-old">Mật khẩu hiện tại</label><input class="input" id="pw-old" type="password" autocomplete="current-password"></div>' +
        '<div class="field"><label for="pw-new">Mật khẩu mới</label><input class="input" id="pw-new" type="password" autocomplete="new-password" placeholder="Ít nhất 6 ký tự"></div>' +
        '<div class="field"><label for="pw-new2">Nhập lại mật khẩu mới</label><input class="input" id="pw-new2" type="password" autocomplete="new-password"></div>' +
        '<div class="error-text" id="pw-error" role="alert"></div>' +
        '<div class="dlg-actions"><button type="button" class="btn btn-ghost btn-lg" id="pw-cancel">Hủy</button>' +
          '<button type="submit" class="btn btn-primary btn-lg">Đổi mật khẩu</button></div>' +
      '</form>';
    document.body.appendChild(dlg);
    const close = () => { try { dlg.close(); } catch (e) { dlg.removeAttribute('open'); } dlg.remove(); };
    dlg.querySelector('#pw-close').addEventListener('click', close);
    dlg.querySelector('#pw-cancel').addEventListener('click', close);
    dlg.querySelector('#pw-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const err = dlg.querySelector('#pw-error');
      const o = dlg.querySelector('#pw-old').value, n = dlg.querySelector('#pw-new').value, n2 = dlg.querySelector('#pw-new2').value;
      if (n !== n2) { err.textContent = 'Hai lần nhập mật khẩu mới chưa khớp.'; return; }
      const r = Auth.changePassword(user.id, o, n);
      if (!r.ok) { err.textContent = r.msg; return; }
      close();
      const warn = document.getElementById('pw-warn');
      if (warn) warn.remove();
      UI.toast('Đã đổi mật khẩu.');
    });
    if (typeof dlg.showModal === 'function') dlg.showModal(); else dlg.setAttribute('open', '');
    dlg.querySelector('#pw-old').focus();
  },

  /* ----- Thanh điều hướng công khai và của khách -----
     active: 'home' | 'phong' | 'gioithieu' | 'lienhe' | 'yeuthich' | 'lichhen'. user = null nếu là khách vãng lai. */
  header(active, user) {
    const el = document.getElementById('topbar');
    if (!el) return;
    const R = Auth.root();
    const link = (key, href, text, extra) =>
      '<a href="' + R + href + '"' + (active === key ? ' class="active" aria-current="page"' : '') + '>' + text + (extra || '') + '</a>';
    const staff = user && user.vaiTro !== 'khach';
    const customer = user && user.vaiTro === 'khach';
    el.innerHTML =
      '<div class="topbar-left">' +
        '<a class="logo" href="' + R + 'index.html">' + UI.logoMark(36) + '<span class="logo-text">' + Util.esc(BRAND) + '</span></a>' +
        '<nav class="nav" aria-label="Điều hướng chính">' +
          link('home', 'index.html', 'Trang chủ') +
          link('phong', 'khach/phong.html', 'Phòng trọ') +
          link('gioithieu', 'gioi-thieu.html', 'Giới thiệu') +
          link('lienhe', 'lien-he.html', 'Liên hệ') +
          (customer ? link('yeuthich', 'khach/yeu-thich.html', 'Yêu thích', ' <span class="badge" id="fav-badge">' + Fav.count(user.id) + '</span>') +
                      link('lichhen', 'khach/lich-hen.html', 'Lịch hẹn của tôi') : '') +
        '</nav>' +
      '</div>' +
      '<div class="userbox">' +
        (customer
          ? '<span class="userbox-name">Xin chào, <strong>' + Util.esc(user.hoTen) + '</strong></span>' +
            '<button type="button" class="btn btn-ghost" id="btn-pw">Đổi mật khẩu</button>' +
            '<button type="button" class="btn btn-ghost" id="btn-logout">Đăng xuất</button>'
          : staff
            ? '<a class="btn btn-primary" href="' + Auth.homeOf(user) + '">Vào trang quản lý</a>'
            : '<a class="btn btn-ghost" href="' + R + 'dang-nhap.html?next=' + encodeURIComponent(Auth._here()) + '" id="btn-login">Đăng nhập</a>' +
              '<a class="btn btn-primary" href="' + R + 'dang-ky.html" id="btn-register">Đăng ký</a>') +
      '</div>';
    const out = document.getElementById('btn-logout');
    if (out) out.addEventListener('click', () => Auth.logout());
    const pw = document.getElementById('btn-pw');
    if (pw) pw.addEventListener('click', () => UI.passwordDialog(user));
  },

  /* Chân trang công khai */
  footer() {
    const el = document.getElementById('footer');
    if (!el) return;
    const R = Auth.root();
    el.className = 'site-footer';
    el.innerHTML =
      '<div class="container foot-grid">' +
        '<div><a class="logo" href="' + R + 'index.html">' + UI.logoMark(34) + '<span class="logo-text">' + Util.esc(BRAND) + '</span></a>' +
          '<p class="muted">Nhà trọ quản lý minh bạch: giá rõ ràng, địa chỉ chính xác, nhân viên dẫn xem tận nơi.</p></div>' +
        '<div><h3>Khám phá</h3><ul>' +
          '<li><a href="' + R + 'khach/phong.html">Danh sách phòng</a></li>' +
          '<li><a href="' + R + 'gioi-thieu.html">Giới thiệu</a></li>' +
          '<li><a href="' + R + 'lien-he.html">Liên hệ</a></li></ul></div>' +
        '<div><h3>Chính sách</h3><ul>' +
          '<li><a href="' + R + 'chinh-sach-bao-mat.html">Chính sách bảo mật</a></li>' +
          '<li><a href="' + R + 'dieu-khoan.html">Điều khoản sử dụng</a></li>' +
          '<li><a href="' + R + 'noi-quy-thue-phong.html">Nội quy thuê phòng</a></li></ul></div>' +
        '<div><h3>Liên hệ</h3><ul>' +
          '<li>Hotline: <a href="tel:' + Util.esc(CONFIG.zalo) + '">' + Util.esc(CONFIG.hotline) + '</a></li>' +
          '<li>' + Util.esc(CONFIG.email) + '</li>' +
          '<li>' + Util.esc(CONFIG.diaChi) + '</li></ul></div>' +
      '</div>' +
      '<div class="container foot-copy">© ' + new Date().getFullYear() + ' ' + Util.esc(BRAND) + '. Dự án học tập môn Lập trình Web.</div>';
  },

  updateFavBadge(uid) {
    const badge = document.getElementById('fav-badge');
    if (badge) badge.textContent = Fav.count(uid);
  },

  /* Thẻ meta cho SEO. opts: { title, description, canonical, image, jsonld (object hoặc mảng) } */
  seo(opts) {
    const head = document.head;
    const meta = (attr, name, content) => {
      let m = head.querySelector('meta[' + attr + '="' + name + '"]');
      if (!m) { m = document.createElement('meta'); m.setAttribute(attr, name); head.appendChild(m); }
      m.setAttribute('content', content);
    };
    if (opts.title) { document.title = opts.title; meta('property', 'og:title', opts.title); }
    if (opts.description) { meta('name', 'description', opts.description); meta('property', 'og:description', opts.description); }
    meta('property', 'og:type', 'website');
    meta('property', 'og:site_name', BRAND);
    if (opts.image) meta('property', 'og:image', opts.image);
    if (opts.canonical) {
      let l = head.querySelector('link[rel="canonical"]');
      if (!l) { l = document.createElement('link'); l.rel = 'canonical'; head.appendChild(l); }
      l.href = opts.canonical;
      meta('property', 'og:url', opts.canonical);
    }
    if (opts.jsonld) {
      let s = head.querySelector('script[type="application/ld+json"][data-dyn]');
      if (!s) { s = document.createElement('script'); s.type = 'application/ld+json'; s.setAttribute('data-dyn', '1'); head.appendChild(s); }
      s.textContent = JSON.stringify(opts.jsonld);
    }
  },

  /* Khung quản trị của sale, chủ trọ và cộng tác viên: menu bên trái + thanh trên cùng (các trang nằm trong sale/, chu/ hoặc ctv/).
     Trang cần có sẵn <aside id="sidebar"> và <header id="apptop">.
     active: tongquan | phong | hopdong | hoadon | lichhen | khach | sale | hoahong | baocao | nhatky | thongbao | hethong | thunhap */
  staffHeader(active, user) {
    const side = document.getElementById('sidebar');
    const top = document.getElementById('apptop');
    if (!side || !top) return;

    const role = user.vaiTro;
    const link = (key, href, icon, text, extra) =>
      '<a class="sb-link' + (active === key ? ' active' : '') + '" href="' + href + '"' + (active === key ? ' aria-current="page"' : '') + '>' +
      UI.icon(icon) + '<span>' + text + '</span>' + (extra || '') + '</a>';
    const pend = '<span class="badge" id="pending-badge" title="Số lịch đang chờ nhận">0</span>';
    const notif = '<span class="badge" id="notif-badge" title="Thông báo chưa đọc" hidden>0</span>';
    const initials = user.hoTen.trim().split(/\s+/).slice(-1)[0].charAt(0).toUpperCase();
    const dateText = new Date().toLocaleDateString('vi-VN', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' });

    let nav = '';
    if (role === 'chu') {
      nav =
        '<div class="sb-label">Quản lý</div>' +
        link('tongquan', 'tong-quan.html', 'dash', 'Tổng quan') +
        link('phong', 'phong.html', 'rooms', 'Quản lý phòng') +
        link('hopdong', 'hop-dong.html', 'contract', 'Hợp đồng') +
        link('hoadon', 'hoa-don.html', 'receipt', 'Hóa đơn') +
        link('lichhen', 'lich-hen.html', 'calendar', 'Lịch hẹn', pend) +
        '<div class="sb-label">Khách và nhân sự</div>' +
        link('khach', 'khach-tiem-nang.html', 'lead', 'Khách tiềm năng') +
        link('sale', 'sale.html', 'users', 'Sale và CTV') +
        link('hoahong', 'hoa-hong.html', 'coin', 'Hoa hồng') +
        '<div class="sb-label">Báo cáo và hệ thống</div>' +
        link('baocao', 'bao-cao.html', 'chart', 'Báo cáo') +
        link('nhatky', 'nhat-ky.html', 'shield', 'Nhật ký thao tác') +
        link('thongbao', 'thong-bao.html', 'bell', 'Thông báo', notif) +
        link('hethong', 'he-thong.html', 'settings', 'Hệ thống và sao lưu');
    } else if (role === 'sale') {
      nav =
        '<div class="sb-label">Làm việc</div>' +
        link('tongquan', 'tong-quan.html', 'dash', 'Tổng quan') +
        link('phong', 'phong.html', 'rooms', 'Quản lý phòng') +
        link('lichhen', 'lich-hen.html', 'calendar', 'Lịch hẹn', pend) +
        link('thunhap', 'thu-nhap.html', 'coin', 'Thu nhập của tôi') +
        link('thongbao', 'thong-bao.html', 'bell', 'Thông báo', notif);
    } else {
      nav =
        '<div class="sb-label">Cộng tác viên</div>' +
        link('tongquan', 'tong-quan.html', 'dash', 'Tổng quan và thu nhập') +
        link('khach', 'khach.html', 'lead', 'Khách của tôi') +
        link('thongbao', 'thong-bao.html', 'bell', 'Thông báo', notif);
    }

    side.innerHTML =
      '<a class="sb-brand" href="tong-quan.html">' + UI.logoMark(40) + '<span class="logo-text">' + Util.esc(BRAND) + '</span></a>' +
      '<nav class="sb-nav" aria-label="Điều hướng chính">' + nav + '</nav>' +
      '<div class="sb-user">' +
        '<div class="sb-user-row"><span class="avatar" aria-hidden="true">' + Util.esc(initials) + '</span>' +
          '<div><strong>' + Util.esc(user.hoTen) + '</strong><small>' + ROLE_LABEL[role] + '</small></div></div>' +
        '<div class="sb-actions"><button type="button" class="btn btn-sb btn-sm" id="btn-pw" title="Đổi mật khẩu">' + UI.icon('key', 18) + 'Mật khẩu</button>' +
        '<button type="button" class="btn btn-sb btn-sm" id="btn-logout">' + UI.icon('logout', 18) + 'Đăng xuất</button></div>' +
      '</div>';

    top.innerHTML =
      '<button type="button" class="menu-btn" id="menu-btn" aria-label="Mở menu" aria-expanded="false" aria-controls="sidebar">' + UI.icon('menu') + '</button>' +
      '<span class="top-date">' + Util.esc(dateText) + '</span><span class="top-spacer"></span>' +
      '<a class="bell" href="thong-bao.html" aria-label="Thông báo">' + UI.icon('bell', 22) + '<span class="badge" id="bell-badge" hidden>0</span></a>' +
      '<a class="btn btn-ghost btn-sm top-site" href="' + Auth.root() + 'index.html" target="_blank" rel="noopener">Xem trang khách</a>' +
      '<span class="role-chip">' + ROLE_LABEL[role] + '</span><span class="top-name">' + Util.esc(user.hoTen) + '</span>';

    document.getElementById('btn-logout').addEventListener('click', () => Auth.logout());
    document.getElementById('btn-pw').addEventListener('click', () => UI.passwordDialog(user));

    /* Cảnh báo mật khẩu mặc định sau khi đã chuyển sang dữ liệu thật */
    const content = document.querySelector('.app-content');
    if (content && Auth.usesDefaultPw(user)) {
      const w = document.createElement('div');
      w.className = 'notice error';
      w.id = 'pw-warn';
      w.setAttribute('role', 'alert');
      w.innerHTML = 'Tài khoản của bạn đang dùng mật khẩu mặc định 123456 nên rất dễ bị đoán. ';
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn btn-outline btn-sm';
      b.textContent = 'Đổi mật khẩu ngay';
      b.addEventListener('click', () => UI.passwordDialog(user));
      w.appendChild(b);
      content.insertBefore(w, content.firstChild);
    }

    /* Menu trượt ra trên điện thoại */
    let scrim = document.getElementById('scrim');
    if (!scrim) {
      scrim = document.createElement('div');
      scrim.id = 'scrim';
      scrim.className = 'scrim';
      document.body.appendChild(scrim);
    }
    const btn = document.getElementById('menu-btn');
    const setOpen = (open) => {
      side.classList.toggle('open', open);
      scrim.classList.toggle('show', open);
      btn.setAttribute('aria-expanded', String(open));
    };
    btn.addEventListener('click', () => setOpen(!side.classList.contains('open')));
    scrim.addEventListener('click', () => setOpen(false));
    side.addEventListener('click', (e) => { if (e.target.closest('a')) setOpen(false); });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && side.classList.contains('open')) { setOpen(false); btn.focus(); }
    });

    UI._user = user;
    UI.updatePending();
    UI.updateNotif();
  },

  /* Ô số liệu dùng chung cho các trang quản lý */
  statBox(label, num, note, icon, amber) {
    return '<div class="card stat"><div class="stat-body"><small>' + Util.esc(label) + '</small><strong>' + Util.esc(num) + '</strong><span>' + Util.esc(note || '') + '</span></div>' +
      '<span class="stat-icon' + (amber ? ' amber' : '') + '" aria-hidden="true">' + UI.icon(icon || 'chart') + '</span></div>';
  },

  /* Số lịch đang chờ sale nhận, hiện trên mục Lịch hẹn */
  updatePending() {
    const badge = document.getElementById('pending-badge');
    if (badge) badge.textContent = Appt.all().filter((a) => a.trangThai === 'choNhan').length;
  },

  /* Số thông báo chưa đọc, hiện trên chuông và trên mục Thông báo */
  updateNotif() {
    if (!UI._user) return;
    const n = Notify.unread(UI._user);
    ['notif-badge', 'bell-badge'].forEach((id) => {
      const b = document.getElementById(id);
      if (!b) return;
      b.textContent = n > 99 ? '99+' : n;
      b.hidden = n === 0;
    });
  }
};

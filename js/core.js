/* ===== core.js =====
   Các mô-đun dùng chung của bản 7: cấu hình, mã hóa mật khẩu, mã phòng và địa chỉ, nhật ký thao tác,
   thông báo nội bộ, thống kê truy cập và cài đặt hoa hồng.
   File này nạp sau data.js và trước auth.js ở mọi trang. */

/* Cấu hình chung của website. Đổi ở đây là đổi toàn bộ trang. */
const CONFIG = {
  /* true: khách chưa đăng nhập vẫn xem được danh sách phòng và trang chi tiết (địa chỉ chính xác và bảng phí đầy đủ thì phải đăng nhập mới thấy).
     false: quay về quy định ban đầu "phải đăng nhập mới được xem phòng". */
  guestView: true,
  siteUrl: 'https://phongtroyuno.example',            // đổi thành tên miền thật khi đưa web lên mạng (dùng cho SEO và sitemap.xml)
  hotline: '0900 000 003',                            // số mẫu, hãy thay bằng số thật
  zalo: '0900000003',
  email: 'lienhe@phongtroyuno.example',
  diaChi: 'Số 1 đường Mẫu, Quận Gò Vấp, TP. Hồ Chí Minh',
  gioLamViec: '8:00 – 20:00, tất cả các ngày'
};

/* Nguồn khách: khách biết tới nhà trọ qua kênh nào */
const LEAD_SOURCES = {
  website: 'Website',
  facebook: 'Facebook',
  zalo: 'Zalo',
  tiktok: 'TikTok',
  gioiThieu: 'Người quen giới thiệu',
  ctv: 'Cộng tác viên',
  tructiep: 'Đến trực tiếp',
  khac: 'Khác'
};

/* Trạng thái của khách tiềm năng (lead) */
const LEAD_STATUS = {
  moi:      { label: 'Mới',          chip: 'chip-wait' },
  daLienHe: { label: 'Đã liên hệ',   chip: 'chip-free' },
  daXem:    { label: 'Đã đi xem',    chip: 'chip-done' },
  daThue:   { label: 'Đã thuê',      chip: 'chip-done' },
  huy:      { label: 'Không thuê',   chip: 'chip-cancel' }
};

/* ----- Mã hóa mật khẩu -----
   SHA-256 có "muối" (salt) ngẫu nhiên cho mỗi tài khoản, băm lặp nhiều vòng. Viết bằng JS thuần để chạy được cả khi mở file trực tiếp.
   LƯU Ý: đây chỉ giúp không để lộ mật khẩu gốc trong localStorage. Mọi dữ liệu vẫn nằm trong trình duyệt nên KHÔNG phải bảo mật thật.
   Web thật phải kiểm tra mật khẩu ở máy chủ (bcrypt/argon2) và chặn quyền ở máy chủ. */
const Pw = (function () {
  const K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
    0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
    0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
    0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
  ];
  const ITER = 1000;
  const rotr = (x, n) => (x >>> n) | (x << (32 - n));

  function bytesOf(str) {
    if (typeof TextEncoder !== 'undefined') return Array.from(new TextEncoder().encode(str));
    const s = unescape(encodeURIComponent(str));
    const out = [];
    for (let i = 0; i < s.length; i++) out.push(s.charCodeAt(i));
    return out;
  }

  function sha256(str) {
    const msg = bytesOf(str);
    const bits = msg.length * 8;
    msg.push(0x80);
    while (msg.length % 64 !== 56) msg.push(0);
    msg.push(0, 0, 0, 0, (bits >>> 24) & 255, (bits >>> 16) & 255, (bits >>> 8) & 255, bits & 255);
    let h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a, h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;
    const w = new Array(64);
    for (let i = 0; i < msg.length; i += 64) {
      for (let t = 0; t < 16; t++) w[t] = (msg[i + 4 * t] << 24) | (msg[i + 4 * t + 1] << 16) | (msg[i + 4 * t + 2] << 8) | msg[i + 4 * t + 3];
      for (let t = 16; t < 64; t++) {
        const s0 = rotr(w[t - 15], 7) ^ rotr(w[t - 15], 18) ^ (w[t - 15] >>> 3);
        const s1 = rotr(w[t - 2], 17) ^ rotr(w[t - 2], 19) ^ (w[t - 2] >>> 10);
        w[t] = (w[t - 16] + s0 + w[t - 7] + s1) | 0;
      }
      let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
      for (let t = 0; t < 64; t++) {
        const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
        const ch = (e & f) ^ (~e & g);
        const t1 = (h + S1 + ch + K[t] + w[t]) | 0;
        const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const t2 = (S0 + maj) | 0;
        h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
      }
      h0 = (h0 + a) | 0; h1 = (h1 + b) | 0; h2 = (h2 + c) | 0; h3 = (h3 + d) | 0;
      h4 = (h4 + e) | 0; h5 = (h5 + f) | 0; h6 = (h6 + g) | 0; h7 = (h7 + h) | 0;
    }
    return [h0, h1, h2, h3, h4, h5, h6, h7].map((x) => (x >>> 0).toString(16).padStart(8, '0')).join('');
  }

  function newSalt() {
    const a = new Uint8Array(12);
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) crypto.getRandomValues(a);
    else for (let i = 0; i < a.length; i++) a[i] = Math.floor(Math.random() * 256);
    return Array.from(a).map((x) => x.toString(16).padStart(2, '0')).join('');
  }

  function hash(pw, salt) {
    let h = sha256(salt + ':' + pw);
    for (let i = 1; i < ITER; i++) h = sha256(h + salt);
    return h;
  }

  return {
    sha256: sha256,
    hash: hash,
    /* Gắn mật khẩu (đã băm) vào tài khoản, bỏ mật khẩu gốc nếu còn */
    set(user, pw) {
      user.salt = newSalt();
      user.mkHash = hash(pw, user.salt);
      delete user.matKhau;
      return user;
    },
    /* Mật khẩu có đúng không. Vẫn đọc được tài khoản cũ còn lưu mật khẩu gốc (sẽ được băm khi nâng cấp dữ liệu) */
    check(user, pw) {
      if (!user) return false;
      if (user.mkHash && user.salt) return hash(pw, user.salt) === user.mkHash;
      return typeof user.matKhau === 'string' && user.matKhau === pw;
    }
  };
})();

/* ----- Phòng: địa chỉ có cấu trúc, mã phòng thống nhất, loại phòng, nội thất, lịch sử giá ----- */
const Room = {
  TYPES: { phongTro: 'Phòng trọ', studio: 'Studio', canHoMini: 'Căn hộ mini', oGhep: 'Ở ghép' },
  FURNISH: { khong: 'Không nội thất', coBan: 'Nội thất cơ bản', dayDu: 'Đầy đủ nội thất' },
  AMENITY_FILTERS: ['Máy lạnh', 'Ban công', 'Gác lửng', 'WC riêng', 'Bếp riêng', 'Tủ quần áo'],
  CITY: 'TP. Hồ Chí Minh',
  KV_CODE: { 'Gò Vấp': 'GV', 'Bình Thạnh': 'BT', 'Thủ Đức': 'TD', 'Quận 7': 'Q7' },
  /* Tọa độ gần đúng của từng khu vực, dùng cho bản đồ sơ đồ và bản đồ nhúng */
  KV_GEO: {
    'Gò Vấp': { lat: 10.8386, lng: 106.6652 },
    'Bình Thạnh': { lat: 10.8106, lng: 106.7091 },
    'Thủ Đức': { lat: 10.8494, lng: 106.7537 },
    'Quận 7': { lat: 10.7340, lng: 106.7220 }
  },

  /* Ghép địa chỉ đầy đủ từ 4 ô: số nhà, đường, phường/xã, quận/huyện */
  compose(d) {
    d = d || {};
    const street = ((d.soNha ? d.soNha + ' ' : '') + (d.duong || '')).trim();
    return [street, d.phuong, d.quan, this.CITY].map((s) => String(s || '').trim()).filter(Boolean).join(', ');
  },

  /* Tách địa chỉ một dòng thành 4 ô (dùng khi nâng cấp dữ liệu cũ) */
  parse(addr) {
    const parts = String(addr || '').split(',').map((s) => s.trim()).filter(Boolean);
    const out = { soNha: '', duong: '', phuong: '', quan: '' };
    if (!parts.length) return out;
    const m = parts[0].match(/^(\S*\d\S*)\s+(.+)$/);
    if (m) { out.soNha = m[1]; out.duong = m[2]; } else { out.duong = parts[0]; }
    const rest = parts.slice(1).filter((p) => !/^(tp\.?|thành phố)?\s*hồ chí minh$/i.test(p) && !/^tp\.?\s*hcm$/i.test(p));
    out.phuong = rest[0] || '';
    out.quan = rest[1] || '';
    return out;
  },

  /* Kiểm tra 4 ô địa chỉ. Trả về câu báo lỗi, hoặc '' nếu hợp lệ */
  validate(d) {
    d = d || {};
    const t = (s) => String(s || '').trim();
    if (!/\d/.test(t(d.soNha)) || t(d.soNha).length > 15) return 'Vui lòng nhập số nhà (ví dụ 45 hoặc 12/3A).';
    if (t(d.duong).length < 2) return 'Vui lòng nhập tên đường.';
    if (t(d.phuong).length < 2) return 'Vui lòng nhập phường / xã.';
    if (t(d.quan).length < 2) return 'Vui lòng nhập quận / huyện / TP. Thủ Đức.';
    return '';
  },

  /* Địa chỉ che bớt (cho khách chưa đăng nhập): chỉ hiện phường, quận */
  publicAddr(r) {
    const d = r.diaChiChiTiet || this.parse(r.diaChi);
    return [d.phuong, d.quan, this.CITY].filter(Boolean).join(', ');
  },

  kvCode(kv) {
    if (this.KV_CODE[kv]) return this.KV_CODE[kv];
    const w = Util.norm(kv).split(/\s+/).filter(Boolean);
    const code = w.length > 1 ? w.map((x) => x.charAt(0)).join('') : (w[0] || 'XX').slice(0, 2);
    return code.toUpperCase().slice(0, 3);
  },

  /* Khóa để nhận ra cùng một tòa nhà: cùng số nhà, đường, phường, quận */
  buildingKey(r) {
    const d = r.diaChiChiTiet || this.parse(r.diaChi);
    return Util.norm([d.soNha, d.duong, d.phuong, d.quan].join('|'));
  },

  /* Mã phòng dạng GV-01-101: GV = khu vực, 01 = số thứ tự tòa nhà trong khu vực, 101 = số phòng */
  genCode(rooms, r) {
    const kv = this.kvCode(r.khuVuc);
    const key = this.buildingKey(r);
    const mine = rooms.filter((x) => x !== r && x.id !== r.id && x.ma && x.ma.indexOf(kv + '-') === 0);
    const sib = mine.find((x) => this.buildingKey(x) === key);
    let tower;
    if (sib) {
      tower = sib.ma.split('-')[1];
    } else {
      const max = mine.reduce((m, x) => Math.max(m, parseInt(x.ma.split('-')[1], 10) || 0), 0);
      tower = String(max + 1).padStart(2, '0');
    }
    const digits = String(r.ten || '').replace(/\D/g, '') || String(r.id || '').replace(/\D/g, '') || '0';
    const base = kv + '-' + tower + '-' + digits;
    let code = base, n = 2;
    while (rooms.some((x) => x !== r && x.id !== r.id && x.ma === code)) code = base + '-' + (n++);
    return code;
  },

  guessType(r) {
    const t = r.tienNghi || [];
    if (r.dienTich >= 28 && t.indexOf('Bếp riêng') >= 0) return 'canHoMini';
    if (r.dienTich >= 25 && t.indexOf('WC riêng') >= 0 && t.indexOf('Ban công') >= 0) return 'studio';
    return 'phongTro';
  },
  guessFurnish(r) {
    const n = (r.tienNghi || []).length;
    return n >= 4 ? 'dayDu' : n >= 2 ? 'coBan' : 'khong';
  },

  /* Bổ sung các trường mới cho một phòng (dùng khi nâng cấp dữ liệu và khi tạo phòng) */
  fill(r) {
    if (!r.diaChiChiTiet || typeof r.diaChiChiTiet !== 'object') r.diaChiChiTiet = this.parse(r.diaChi);
    if (!this.TYPES[r.loaiPhong]) r.loaiPhong = this.guessType(r);
    if (!this.FURNISH[r.noiThat]) r.noiThat = this.guessFurnish(r);
    if (!Array.isArray(r.lichSuGia)) r.lichSuGia = [];
    return r;
  },

  /* Ghi một dòng vào lịch sử giá khi giá thuê đổi */
  recordPrice(r, cu, moi, boi) {
    if (!Array.isArray(r.lichSuGia)) r.lichSuGia = [];
    r.lichSuGia.push({ luc: new Date().toISOString(), cu: cu, moi: moi, boi: boi || '' });
    if (r.lichSuGia.length > 30) r.lichSuGia = r.lichSuGia.slice(-30);
  }
};

/* ----- Nhật ký thao tác của nhân viên (pt_audit) ----- */
/* ----- Xuất CSV mở được bằng Excel: có BOM cho tiếng Việt, bọc dấu nháy kép, chặn ô bắt đầu bằng = + - @ bị hiểu thành công thức ----- */
const CSV = {
  cell(v) {
    let s = String(v == null ? '' : v);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
    return '"' + s.replace(/"/g, '""') + '"';
  },
  text(rows) { return '\uFEFF' + rows.map((r) => r.map((c) => CSV.cell(c)).join(',')).join('\r\n'); },
  /* Tải file về máy. Trả về tên file đã dùng. */
  download(baseName, rows) {
    const d = new Date();
    const p = (n) => String(n).padStart(2, '0');
    const name = baseName + '-' + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '.csv';
    const url = URL.createObjectURL(new Blob([CSV.text(rows)], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    return name;
  }
};

const AUDIT_GROUPS = {
  phong: 'Phòng', hopdong: 'Hợp đồng', hoadon: 'Hóa đơn', lichhen: 'Lịch hẹn', taikhoan: 'Tài khoản',
  khach: 'Khách tiềm năng', hoahong: 'Hoa hồng', hethong: 'Hệ thống'
};

const Audit = {
  MAX: 600,
  all() { return DB.get('audit', []); },
  /* Ghi một dòng. Không bao giờ làm hỏng thao tác chính: lỗi ghi nhật ký chỉ bị bỏ qua. */
  log(nhom, hanhDong, doiTuong, chiTiet) {
    try {
      const list = this.all();
      const u = (typeof Auth !== 'undefined' && Auth.current) ? Auth.current() : null;
      const max = list.reduce((m, x) => Math.max(m, parseInt(String(x.id).replace(/\D/g, ''), 10) || 0), 0);
      list.push({
        id: 'NK-' + String(max + 1).padStart(5, '0'),
        luc: new Date().toISOString(),
        maNguoi: u ? u.id : '', ten: u ? u.hoTen : 'Hệ thống', vaiTro: u ? u.vaiTro : '',
        nhom: nhom, hanhDong: hanhDong, doiTuong: doiTuong || '', chiTiet: chiTiet || ''
      });
      if (list.length > this.MAX) list.splice(0, list.length - this.MAX);
      return DB.set('audit', list);
    } catch (e) {
      return false;
    }
  }
};

/* ----- Thông báo nội bộ (pt_notifications) -----
   den: danh sách người nhận, mỗi phần tử là một vai trò ('chu', 'sale', 'ctv') hoặc một mã người dùng. */
const Notify = {
  MAX: 300,
  all() { return DB.get('notifications', []); },
  push(list, n) {
    const max = list.reduce((m, x) => Math.max(m, parseInt(String(x.id).replace(/\D/g, ''), 10) || 0), 0);
    list.unshift({
      id: 'TB-' + String(max + 1).padStart(5, '0'),
      luc: new Date().toISOString(),
      den: [].concat(n.den || []),
      loai: n.loai || 'khac',
      tieuDe: String(n.tieuDe || ''),
      noiDung: String(n.noiDung || ''),
      link: n.link || '',
      docBoi: []
    });
    if (list.length > this.MAX) list.length = this.MAX;
    return list;
  },
  add(n) {
    try {
      return DB.set('notifications', this.push(this.all(), n));
    } catch (e) {
      return false;
    }
  },
  forUser(u) {
    if (!u) return [];
    return this.all().filter((x) => x.den.indexOf(u.vaiTro) >= 0 || x.den.indexOf(u.id) >= 0);
  },
  unread(u) { return this.forUser(u).filter((x) => (x.docBoi || []).indexOf(u.id) < 0).length; },
  /* id rỗng: đánh dấu đã đọc tất cả thông báo của người này */
  markRead(u, id) {
    const list = this.all();
    list.forEach((x) => {
      const mine = x.den.indexOf(u.vaiTro) >= 0 || x.den.indexOf(u.id) >= 0;
      if (mine && (!id || x.id === id)) {
        x.docBoi = x.docBoi || [];
        if (x.docBoi.indexOf(u.id) < 0) x.docBoi.push(u.id);
      }
    });
    return DB.set('notifications', list);
  }
};

/* ----- Thống kê truy cập (pt_stats): chỉ đếm lượt xem của khách, không đếm nhân viên -----
   Dữ liệu nằm trong trình duyệt nên chỉ phản ánh máy đang dùng. Web thật nên dùng Google Analytics hoặc máy chủ. */
const Stats = {
  all() { return DB.get('stats', { days: {}, rooms: {} }); },
  /* kind: 'view' (xem trang), 'visit' (mỗi tab một lượt mỗi ngày), 'roomView' (xem chi tiết một phòng) */
  hit(kind, roomId) {
    try {
      if (typeof Auth !== 'undefined') {
        const u = Auth.current();
        if (u && u.vaiTro !== 'khach') return;
      }
      const s = this.all();
      const day = Util.todayISO();
      s.days = s.days || {}; s.rooms = s.rooms || {};
      const d = s.days[day] = s.days[day] || { visit: 0, view: 0, roomView: 0 };
      d[kind] = (d[kind] || 0) + 1;
      if (kind === 'roomView' && roomId) s.rooms[roomId] = (s.rooms[roomId] || 0) + 1;
      const keys = Object.keys(s.days).sort();
      while (keys.length > 120) delete s.days[keys.shift()];
      DB.set('stats', s);
    } catch (e) { /* bỏ qua */ }
  },
  /* Gọi ở mọi trang công khai: đếm một lượt xem, và một lượt truy cập nếu tab này hôm nay chưa được đếm */
  pageview() {
    this.hit('view');
    try {
      const k = 'pt_visit_day';
      if (sessionStorage.getItem(k) !== Util.todayISO()) {
        sessionStorage.setItem(k, Util.todayISO());
        this.hit('visit');
      }
    } catch (e) { /* bỏ qua */ }
  },
  /* Tổng các ngày từ from đến to (YYYY-MM-DD, gồm cả hai đầu) */
  sum(from, to) {
    const t = { visit: 0, view: 0, roomView: 0 };
    const days = this.all().days || {};
    Object.keys(days).forEach((k) => {
      if (k >= from && k <= to) Object.keys(t).forEach((f) => { t[f] += days[k][f] || 0; });
    });
    return t;
  }
};

/* ----- Hoa hồng của sale và cộng tác viên (pt_commissions) -----
   Mỗi hợp đồng có người dẫn khách thì sinh một khoản hoa hồng = tỷ lệ % x tiền thuê một tháng.
   Tỷ lệ được chép vào khoản hoa hồng lúc lập hợp đồng, nên đổi cài đặt sau này không làm đổi khoản cũ. */
const DEFAULT_SETTINGS = { hoaHong: { sale: { phanTram: 30 }, ctv: { phanTram: 50 } } };

const Commission = {
  all() { return DB.get('commissions', []); },
  settings() {
    const s = DB.get('settings', {});
    const h = s.hoaHong || {};
    const pick = (k) => {
      const v = Number(h[k] && h[k].phanTram);
      return { phanTram: Number.isFinite(v) && v >= 0 && v <= 100 ? v : DEFAULT_SETTINGS.hoaHong[k].phanTram };
    };
    return { hoaHong: { sale: pick('sale'), ctv: pick('ctv') } };
  },
  saveSettings(sale, ctv) {
    const ok = (v) => Number.isFinite(v) && v >= 0 && v <= 100;
    if (!ok(sale) || !ok(ctv)) return { ok: false, msg: 'Tỷ lệ hoa hồng phải từ 0 đến 100 phần trăm.' };
    const s = DB.get('settings', {});
    s.hoaHong = { sale: { phanTram: sale }, ctv: { phanTram: ctv } };
    if (!DB.set('settings', s)) return { ok: false, msg: 'Không lưu được dữ liệu.' };
    Audit.log('hoahong', 'Đổi tỷ lệ hoa hồng', '', 'Sale ' + sale + '%, CTV ' + ctv + '%');
    return { ok: true };
  },
  nextId(list) {
    const max = list.reduce((m, x) => Math.max(m, parseInt(String(x.id).replace(/\D/g, ''), 10) || 0), 0);
    return 'HH-' + String(max + 1).padStart(4, '0');
  },
  /* Dựng khoản hoa hồng cho hợp đồng c với người dẫn khách là user (sale hoặc ctv). Trả về null nếu không có */
  build(c, user, list) {
    if (!user || (user.vaiTro !== 'sale' && user.vaiTro !== 'ctv')) return null;
    const pct = this.settings().hoaHong[user.vaiTro].phanTram;
    return {
      id: this.nextId(list), maHopDong: c.id, maPhong: c.maPhong, maNguoi: user.id, vaiTro: user.vaiTro,
      phanTram: pct, tienThue: c.giaThue, soTien: Math.round(c.giaThue * pct / 100),
      trangThai: 'chuaTra', ngayTra: null, taoLuc: new Date().toISOString()
    };
  },
  forUser(uid) { return this.all().filter((x) => x.maNguoi === uid); },
  totals(list) {
    const paid = list.filter((x) => x.trangThai === 'daTra');
    const unpaid = list.filter((x) => x.trangThai !== 'daTra');
    const sum = (a) => a.reduce((t, x) => t + (Number(x.soTien) || 0), 0);
    return { count: list.length, paid: sum(paid), unpaid: sum(unpaid), total: sum(list), paidCount: paid.length, unpaidCount: unpaid.length };
  },
  pay(id) {
    const list = this.all();
    const x = list.find((i) => i.id === id);
    if (!x) return { ok: false, msg: 'Không tìm thấy khoản hoa hồng này.' };
    if (x.trangThai === 'daTra') return { ok: false, msg: 'Khoản này đã được trả rồi.' };
    x.trangThai = 'daTra';
    x.ngayTra = Util.todayISO();
    if (!DB.set('commissions', list)) return { ok: false, msg: 'Không lưu được dữ liệu.' };
    Audit.log('hoahong', 'Trả hoa hồng', x.id, Util.money(x.soTien) + ' cho ' + x.maNguoi + ' (hợp đồng ' + x.maHopDong + ')');
    Notify.add({ den: [x.maNguoi], loai: 'hoahong', tieuDe: 'Bạn đã nhận hoa hồng ' + Util.money(x.soTien), noiDung: 'Hợp đồng ' + x.maHopDong + ' (' + Util.roomName(x.maPhong) + '), tỷ lệ ' + x.phanTram + '%.', link: x.vaiTro === 'ctv' ? 'tong-quan.html' : 'thu-nhap.html' });
    return { ok: true, item: x };
  },
  /* Trả nhiều khoản cùng lúc (một lần ghi duy nhất: hoặc tất cả cùng được đánh dấu, hoặc không khoản nào) */
  payMany(ids) {
    const list = this.all();
    const todo = list.filter((x) => ids.indexOf(x.id) >= 0 && x.trangThai !== 'daTra');
    if (!todo.length) return { ok: false, msg: 'Không có khoản hoa hồng nào cần trả.' };
    const day = Util.todayISO();
    todo.forEach((x) => { x.trangThai = 'daTra'; x.ngayTra = day; });
    if (!DB.set('commissions', list)) return { ok: false, msg: 'Không lưu được dữ liệu. Chưa khoản nào được đánh dấu đã trả.' };
    const sum = todo.reduce((t, x) => t + (Number(x.soTien) || 0), 0);
    Audit.log('hoahong', todo.length > 1 ? 'Trả hoa hồng hàng loạt' : 'Trả hoa hồng', todo.length > 1 ? todo.length + ' khoản' : todo[0].id, Util.money(sum));
    const by = {};
    todo.forEach((x) => { (by[x.maNguoi] = by[x.maNguoi] || []).push(x); });
    Object.keys(by).forEach((uid) => {
      const g = by[uid];
      const total = g.reduce((t, x) => t + (Number(x.soTien) || 0), 0);
      Notify.add({ den: [uid], loai: 'hoahong', tieuDe: 'Bạn đã nhận hoa hồng ' + Util.money(total), noiDung: g.length + ' khoản (' + g.map((x) => x.maHopDong).join(', ') + ') đã được chủ trọ thanh toán.', link: g[0].vaiTro === 'ctv' ? 'tong-quan.html' : 'thu-nhap.html' });
    });
    return { ok: true, count: todo.length, sum: sum };
  },
  unpay(id) {
    const list = this.all();
    const x = list.find((i) => i.id === id);
    if (!x) return { ok: false, msg: 'Không tìm thấy khoản hoa hồng này.' };
    if (x.trangThai !== 'daTra') return { ok: false, msg: 'Khoản này chưa được trả.' };
    x.trangThai = 'chuaTra';
    x.ngayTra = null;
    if (!DB.set('commissions', list)) return { ok: false, msg: 'Không lưu được dữ liệu.' };
    Audit.log('hoahong', 'Hủy ghi nhận đã trả hoa hồng', x.id, Util.money(x.soTien));
    return { ok: true, item: x };
  }
};

/* ----- Khách tiềm năng (lead) -----
   Mỗi người liên hệ là một lead, tìm theo số điện thoại: đăng ký tài khoản, đặt lịch xem phòng, gửi form liên hệ, hoặc do CTV/chủ trọ nhập tay.
   maCtv = cộng tác viên giới thiệu (người hưởng hoa hồng, ai đưa khách vào trước thì được); maPhuTrach = người đang theo dõi khách. */
const LEAD_ORDER = ['moi', 'daLienHe', 'daXem'];
const LEAD_MANUAL = ['moi', 'daLienHe', 'daXem', 'huy'];       // trạng thái chọn tay được; "Đã thuê" chỉ đến từ hợp đồng

const Lead = {
  all() { return DB.get('leads', []); },
  find(id) { return this.all().find((x) => x.id === id) || null; },
  nextId(list) {
    const max = (list || this.all()).reduce((m, x) => Math.max(m, parseInt(String(x.id).replace(/\D/g, ''), 10) || 0), 0);
    return 'KH-' + String(max + 1).padStart(4, '0');
  },
  /* Khách còn "mở" (chưa thuê, chưa hủy) có số điện thoại này */
  openByPhone(sdt, list) {
    const p = String(sdt || '').replace(/\s/g, '');
    return (list || this.all()).find((l) => l.sdt === p && l.trangThai !== 'huy' && l.trangThai !== 'daThue') || null;
  },
  /* Kiểm tra và làm sạch. d: { ten, sdt, nhuCau, nguon, ghiChu } */
  clean(d) {
    const ten = String(d.ten || '').trim().replace(/\s+/g, ' ');
    if (ten.length < 2) return { err: 'Vui lòng nhập họ tên khách.' };
    if (ten.length > 50) return { err: 'Họ tên tối đa 50 ký tự.' };
    const sdt = String(d.sdt || '').replace(/\s/g, '');
    if (!/^0\d{9}$/.test(sdt)) return { err: 'Số điện thoại gồm 10 chữ số, bắt đầu bằng số 0.' };
    const nguon = d.nguon || 'khac';
    if (!LEAD_SOURCES[nguon]) return { err: 'Nguồn khách không hợp lệ.' };
    return {
      data: {
        ten: ten, sdt: sdt, nguon: nguon,
        nhuCau: String(d.nhuCau || '').trim().slice(0, 300),
        ghiChu: String(d.ghiChu || '').trim().slice(0, 300)
      }
    };
  },
  _user(id) { return DB.get('users', []).find((u) => u.id === id) || null; },
  /* Tạo khách mới. Số điện thoại đã có trong danh sách khách còn mở thì không tạo lại (ai đưa vào trước thì giữ khách). */
  create(d, extra) {
    const v = this.clean(d);
    if (v.err) return { ok: false, msg: v.err };
    const list = this.all();
    const dup = this.openByPhone(v.data.sdt, list);
    if (dup) return { ok: false, dup: dup, msg: 'Số điện thoại này đã có trong danh sách khách (' + dup.id + ' · ' + dup.ten + ').' };
    const lead = Object.assign({
      id: this.nextId(list), maCtv: null, maPhuTrach: null, trangThai: 'moi',
      taoLuc: new Date().toISOString(), capNhat: new Date().toISOString()
    }, v.data, extra || {});
    list.push(lead);
    return DB.set('leads', list) ? { ok: true, lead: lead } : { ok: false, msg: 'Không lưu được dữ liệu, bộ nhớ trình duyệt có thể đã đầy.' };
  },
  /* Như create nhưng nếu khách đã có thì dùng lại (dùng cho đăng ký, đặt lịch, form liên hệ). Không ghi đè nguồn hay người giới thiệu cũ. */
  ensure(d, extra) {
    const v = this.clean(d);
    if (v.err) return { ok: false, msg: v.err };
    const list = this.all();
    const old = this.openByPhone(v.data.sdt, list);
    if (!old) return this.create(d, extra);
    if (extra && extra.maKhach && !old.maKhach) {
      old.maKhach = extra.maKhach;
      old.capNhat = new Date().toISOString();
      DB.set('leads', list);
    }
    return { ok: true, lead: old, existed: true };
  },
  /* Đẩy trạng thái tiến lên (chưa liên hệ → đã liên hệ → đã xem). Không lùi, không đụng tới khách đã thuê hoặc đã hủy. */
  advance(sdt, status) {
    try {
      const list = this.all();
      const l = this.openByPhone(sdt, list);
      if (!l || LEAD_ORDER.indexOf(status) <= LEAD_ORDER.indexOf(l.trangThai)) return false;
      l.trangThai = status;
      l.capNhat = new Date().toISOString();
      return DB.set('leads', list);
    } catch (e) { return false; }
  },
  update(id, d) {
    const list = this.all();
    const l = list.find((x) => x.id === id);
    if (!l) return { ok: false, msg: 'Không tìm thấy khách này.' };
    const v = this.clean(Object.assign({}, l, d));
    if (v.err) return { ok: false, msg: v.err };
    const dup = list.find((x) => x.id !== id && x.sdt === v.data.sdt && x.trangThai !== 'huy' && x.trangThai !== 'daThue');
    if (dup && l.trangThai !== 'huy' && l.trangThai !== 'daThue') return { ok: false, msg: 'Số điện thoại này đã có ở khách ' + dup.id + ' (' + dup.ten + ').' };
    Object.assign(l, v.data, { capNhat: new Date().toISOString() });
    if (!DB.set('leads', list)) return { ok: false, msg: 'Không lưu được dữ liệu.' };
    Audit.log('khach', 'Sửa thông tin khách', l.id + ' · ' + l.ten, '');
    return { ok: true, lead: l };
  },
  setStatus(id, status) {
    if (LEAD_MANUAL.indexOf(status) < 0) return { ok: false, msg: 'Trạng thái "Đã thuê" được cập nhật tự động khi lập hợp đồng.' };
    const list = this.all();
    const l = list.find((x) => x.id === id);
    if (!l) return { ok: false, msg: 'Không tìm thấy khách này.' };
    if (l.trangThai === 'daThue') return { ok: false, msg: 'Khách đã thuê phòng, trạng thái đi theo hợp đồng ' + (l.maHopDong || '') + '.' };
    if (l.trangThai === status) return { ok: true, lead: l, unchanged: true };
    if (status !== 'huy') {
      const dup = this.openByPhone(l.sdt, list.filter((x) => x.id !== id));
      if (l.trangThai === 'huy' && dup) return { ok: false, msg: 'Số điện thoại này đang có ở khách ' + dup.id + ' nên không mở lại được.' };
    }
    const old = l.trangThai;
    l.trangThai = status;
    l.capNhat = new Date().toISOString();
    if (!DB.set('leads', list)) return { ok: false, msg: 'Không lưu được dữ liệu.' };
    Audit.log('khach', 'Đổi trạng thái khách', l.id + ' · ' + l.ten, (LEAD_STATUS[old] || {}).label + ' → ' + LEAD_STATUS[status].label);
    return { ok: true, lead: l };
  },
  /* Giao khách cho một cộng tác viên (ctvId rỗng = bỏ giao). Người đó vừa là người giới thiệu vừa là người theo dõi. */
  assign(id, ctvId) {
    const list = this.all();
    const l = list.find((x) => x.id === id);
    if (!l) return { ok: false, msg: 'Không tìm thấy khách này.' };
    let u = null;
    if (ctvId) {
      u = this._user(ctvId);
      if (!u || u.vaiTro !== 'ctv' || u.khoa) return { ok: false, msg: 'Chỉ giao được cho cộng tác viên đang hoạt động.' };
    }
    if ((l.maCtv || null) === (ctvId || null)) return { ok: true, lead: l, unchanged: true };
    if (l.trangThai === 'daThue') return { ok: false, msg: 'Khách đã thuê phòng, hoa hồng đã gắn với hợp đồng nên không giao lại được.' };
    l.maCtv = ctvId || null;
    l.maPhuTrach = ctvId || null;
    l.capNhat = new Date().toISOString();
    if (!DB.set('leads', list)) return { ok: false, msg: 'Không lưu được dữ liệu.' };
    Audit.log('khach', ctvId ? 'Giao khách cho CTV' : 'Bỏ giao khách', l.id + ' · ' + l.ten, u ? u.hoTen : '');
    if (u) Notify.add({ den: [u.id], loai: 'khach', tieuDe: 'Chủ trọ giao khách cho bạn', noiDung: l.ten + ' (' + l.sdt + ') vừa được giao cho bạn theo dõi.', link: 'khach.html' });
    return { ok: true, lead: l };
  },
  remove(id) {
    const list = this.all();
    const l = list.find((x) => x.id === id);
    if (!l) return { ok: false, msg: 'Không tìm thấy khách này.' };
    if (l.trangThai === 'daThue' || l.maHopDong) return { ok: false, msg: 'Khách đã thuê phòng (hợp đồng ' + l.maHopDong + ') nên không xóa được.' };
    if (!DB.set('leads', list.filter((x) => x.id !== id))) return { ok: false, msg: 'Không lưu được dữ liệu.' };
    Audit.log('khach', 'Xóa khách', l.id + ' · ' + l.ten, '');
    return { ok: true, lead: l };
  }
};

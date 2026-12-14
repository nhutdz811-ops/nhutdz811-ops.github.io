/* ===== hd-common.js =====
   Hợp đồng thuê (Lease) và hóa đơn hằng tháng (Bill) của chủ trọ. Dùng chung cho các trang chu/hop-dong.html,
   chu/hoa-don.html, chu/tong-quan.html và cho trang quản lý phòng (để biết phòng nào đang có hợp đồng).

   Quy tắc chính:
   - Mỗi phòng chỉ có một hợp đồng đang hiệu lực. Lập hợp đồng thì phòng chuyển sang "Đã thuê", kết thúc hợp đồng thì phòng "Còn trống".
   - Hóa đơn lập theo từng tháng. Số tiền không lưu sẵn mà tính lại từ các chỉ số (Bill.lines, Bill.total),
     nên sửa chỉ số là tiền tự đổi theo.
   - Phí (điện, nước, wifi...) được chép từ bảng phí của phòng vào hóa đơn lúc lập, nên đổi bảng phí sau này
     không làm đổi hóa đơn cũ.
   - Chỉ số điện nối tiếp nhau: số cũ của tháng này là số mới của hóa đơn trước, nên chỉ sửa hoặc xóa được hóa đơn mới nhất.
   - Mọi thao tác đụng tới nhiều bảng (hợp đồng + trạng thái phòng + hoa hồng + khách tiềm năng) được ghi bằng DB.setMany:
     hoặc tất cả cùng lưu, hoặc không gì thay đổi, nên hợp đồng và trạng thái phòng không bao giờ lệch nhau.
   - Mỗi thao tác thành công được ghi vào nhật ký (Audit). */

const LEASE_LIMITS = { money: 100000000, meter: 9999999, people: 20, bikes: 10, cars: 5 };

const isInt = (n, lo, hi) => Number.isInteger(n) && n >= lo && n <= hi;
const toNum = (v) => (v === '' || v === null || v === undefined) ? NaN : Number(v);
function isDate(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s || '')) return false;
  const p = s.split('-').map(Number);
  const d = new Date(p[0], p[1] - 1, p[2]);
  return d.getFullYear() === p[0] && d.getMonth() === p[1] - 1 && d.getDate() === p[2];
}

const Lease = {
  EXPIRY_DAYS: 30,                         // còn từng này ngày hoặc ít hơn thì báo "sắp hết hạn"

  all() { return DB.get('contracts', []); },
  save(list) { return DB.set('contracts', list); },
  find(id) { return this.all().find((c) => c.id === id) || null; },
  nextId() {
    const max = this.all().reduce((m, c) => Math.max(m, parseInt(String(c.id).replace(/\D/g, ''), 10) || 0), 0);
    return 'HD-' + String(max + 1).padStart(4, '0');
  },

  /* Hợp đồng đang hiệu lực của một phòng (hoặc null) */
  active(rid) { return this.all().find((c) => c.maPhong === rid && c.trangThai === 'hieuLuc') || null; },

  /* Số ngày còn lại tới ngày hết hạn hợp đồng; âm là đã quá hạn */
  daysLeft(c) {
    const a = new Date(Util.todayISO() + 'T00:00:00');
    const b = new Date(c.ngayKetThuc + 'T00:00:00');
    return Math.round((b - a) / 86400000);
  },
  /* 'conHan' | 'sapHet' | 'quaHan' | 'ketThuc' */
  expiry(c) {
    if (c.trangThai !== 'hieuLuc') return 'ketThuc';
    const d = this.daysLeft(c);
    return d < 0 ? 'quaHan' : d <= this.EXPIRY_DAYS ? 'sapHet' : 'conHan';
  },
  expiryText(c) {
    const e = this.expiry(c);
    const d = this.daysLeft(c);
    if (e === 'quaHan') return 'Quá hạn ' + (-d) + ' ngày';
    if (e === 'sapHet') return d === 0 ? 'Hết hạn hôm nay' : 'Còn ' + d + ' ngày';
    return '';
  },

  /* Kiểm tra và chuẩn hóa dữ liệu nhập. Trả về { err } hoặc { data } */
  _clean(d, room, isNew) {
    const ten = String(d.tenKhach || '').trim().replace(/\s+/g, ' ');
    if (ten.length < 2) return { err: 'Vui lòng nhập họ tên người thuê.' };
    if (ten.length > 50) return { err: 'Họ tên người thuê tối đa 50 ký tự.' };
    const sdt = String(d.sdt || '').replace(/\s/g, '');
    if (!/^0\d{9}$/.test(sdt)) return { err: 'Số điện thoại gồm 10 chữ số, bắt đầu bằng số 0.' };
    const nguoi = toNum(d.soNguoi);
    if (!isInt(nguoi, 1, LEASE_LIMITS.people)) return { err: 'Số người ở phải là số nguyên từ 1 trở lên.' };
    if (room && room.soNguoi && nguoi > room.soNguoi) return { err: room.ten + ' cho ở tối đa ' + room.soNguoi + ' người.' };
    const xeMay = toNum(d.soXeMay), xeOto = toNum(d.soXeOto);
    if (!isInt(xeMay, 0, LEASE_LIMITS.bikes)) return { err: 'Số xe máy là số nguyên từ 0 đến ' + LEASE_LIMITS.bikes + '.' };
    if (!isInt(xeOto, 0, LEASE_LIMITS.cars)) return { err: 'Số xe ô tô là số nguyên từ 0 đến ' + LEASE_LIMITS.cars + '.' };
    if (!isDate(d.ngayBatDau)) return { err: 'Vui lòng chọn ngày bắt đầu thuê.' };
    if (!isDate(d.ngayKetThuc)) return { err: 'Vui lòng chọn ngày hết hạn hợp đồng.' };
    if (d.ngayKetThuc <= d.ngayBatDau) return { err: 'Ngày hết hạn phải sau ngày bắt đầu thuê.' };
    if (isNew && d.ngayKetThuc < Util.todayISO()) return { err: 'Ngày hết hạn không được ở trong quá khứ.' };
    const gia = toNum(d.giaThue), coc = toNum(d.tienCoc), dien = toNum(d.chiSoDienDau);
    if (!isInt(gia, 1, LEASE_LIMITS.money)) return { err: 'Giá thuê phải là số nguyên lớn hơn 0 và không quá 100 triệu đồng.' };
    if (!isInt(coc, 0, LEASE_LIMITS.money)) return { err: 'Tiền cọc phải là số nguyên từ 0 đến 100 triệu đồng.' };
    if (!isInt(dien, 0, LEASE_LIMITS.meter)) return { err: 'Chỉ số điện ban đầu phải là số nguyên từ 0 trở lên.' };
    return {
      data: {
        tenKhach: ten, sdt: sdt, soNguoi: nguoi, soXeMay: xeMay, soXeOto: xeOto,
        ngayBatDau: d.ngayBatDau, ngayKetThuc: d.ngayKetThuc, giaThue: gia, tienCoc: coc, chiSoDienDau: dien,
        ghiChu: String(d.ghiChu || '').trim().slice(0, 200)
      }
    };
  },

  /* Kiểm tra phần mở rộng của hợp đồng: nguồn khách, người dẫn khách (sale/CTV hưởng hoa hồng), khách tiềm năng liên kết */
  _extra(d, isNew) {
    const nguon = d.nguon || '';
    if (nguon && !LEAD_SOURCES[nguon]) return { err: 'Nguồn khách không hợp lệ.' };
    const nd = d.maNguoiDan || null;
    if (nd) {
      const u = DB.get('users', []).find((x) => x.id === nd);
      if (!u || (u.vaiTro !== 'sale' && u.vaiTro !== 'ctv')) return { err: 'Người dẫn khách phải là tài khoản sale hoặc cộng tác viên đang có trong hệ thống.' };
    }
    let ml = d.maLead || null;
    if (!ml && isNew) {                         // lập hợp đồng cho khách đã có trong danh sách (cùng số điện thoại) thì tự gắn
      const auto = Lead.openByPhone(d.sdt);
      if (auto) ml = auto.id;
    }
    if (ml) {
      const l = Lead.all().find((x) => x.id === ml);
      if (!l) return { err: 'Không tìm thấy khách tiềm năng đã chọn.' };
      if (l.trangThai === 'daThue' && l.maHopDong && Lease.find(l.maHopDong)) return { err: 'Khách tiềm năng này đã được gắn với hợp đồng ' + l.maHopDong + '.' };
    }
    return { data: { nguon: nguon, maNguoiDan: nd, maLead: ml } };
  },

  /* Gợi ý người dẫn khách cho một phòng: sale gần nhất đã dẫn khách xem phòng đó (hoặc null) */
  suggestIntroducer(rid) {
    const list = Appt.all().filter((a) => a.trangThai === 'daDanXem' && a.maSale && a.dsPhong.indexOf(rid) >= 0)
      .sort((x, y) => String(y.ngayGioChot).localeCompare(String(x.ngayGioChot)));
    return list.length ? { maNguoiDan: list[0].maSale, nguon: list[0].nguon || '' } : null;
  },

  /* Lập hợp đồng mới cho một phòng chưa có hợp đồng. Một lần ghi duy nhất cho: hợp đồng, trạng thái phòng "Đã thuê",
     hoa hồng của người dẫn khách và khách tiềm năng liên kết. Lỗi ở bất kỳ bảng nào thì không bảng nào đổi. */
  create(d) {
    const rooms = DB.get('rooms', []);
    const room = rooms.find((r) => r.id === d.maPhong);
    if (!room) return { ok: false, msg: 'Vui lòng chọn phòng cho hợp đồng.' };
    if (this.active(room.id)) return { ok: false, msg: room.ten + ' đang có hợp đồng còn hiệu lực.' };
    const v = this._clean(d, room, true);
    if (v.err) return { ok: false, msg: v.err };
    const x = this._extra(d, true);
    if (x.err) return { ok: false, msg: x.err };
    const list = this.all();
    const c = Object.assign({ id: this.nextId(), maPhong: room.id, trangThai: 'hieuLuc', taoLuc: new Date().toISOString() }, v.data, x.data);
    list.push(c);
    room.trangThai = 'dathue';
    const writes = { contracts: list, rooms: rooms };

    let hh = null;
    if (c.maNguoiDan) {
      const cms = Commission.all();
      hh = Commission.build(c, DB.get('users', []).find((u) => u.id === c.maNguoiDan), cms);
      if (hh) { cms.push(hh); writes.commissions = cms; }
    }
    if (c.maLead) {
      const leads = Lead.all();
      const l = leads.find((y) => y.id === c.maLead);
      if (l) { l.trangThai = 'daThue'; l.maHopDong = c.id; l.capNhat = new Date().toISOString(); writes.leads = leads; }
    }
    if (!DB.setMany(writes)) return { ok: false, msg: 'Không lưu được dữ liệu (bộ nhớ trình duyệt có thể đã đầy). Chưa có thay đổi nào được ghi, hợp đồng và trạng thái phòng vẫn như cũ.' };

    Audit.log('hopdong', 'Lập hợp đồng', c.id + ' · ' + room.ten, 'Người thuê ' + c.tenKhach + ', ' + Util.money(c.giaThue) + '/tháng' + (hh ? ', hoa hồng ' + Util.money(hh.soTien) : ''));
    if (hh) Notify.add({ den: [hh.maNguoi], loai: 'hoahong', tieuDe: 'Khách bạn dẫn đã thuê ' + room.ten, noiDung: 'Hợp đồng ' + c.id + ': hoa hồng của bạn ' + Util.money(hh.soTien) + ' (' + hh.phanTram + '% tiền thuê một tháng), chờ chủ trọ thanh toán.', link: hh.vaiTro === 'ctv' ? 'tong-quan.html' : 'thu-nhap.html' });
    Notify.add({ den: ['chu', 'sale'], loai: 'phong', tieuDe: room.ten + ' đã cho thuê', noiDung: 'Hợp đồng ' + c.id + ' cho ' + c.tenKhach + ', phòng chuyển sang Đã thuê.', link: 'phong.html' });
    return { ok: true, contract: c, roomName: room.ten, commission: hh };
  },

  /* Sửa hợp đồng đang hiệu lực (không đổi phòng). Đã có hóa đơn thì không đổi chỉ số điện ban đầu nữa */
  update(id, d) {
    const list = this.all();
    const c = list.find((x) => x.id === id);
    if (!c) return { ok: false, msg: 'Không tìm thấy hợp đồng này.' };
    if (c.trangThai !== 'hieuLuc') return { ok: false, msg: 'Hợp đồng đã kết thúc nên không sửa được.' };
    const bills = Bill.forContract(id);
    const room = DB.get('rooms', []).find((r) => r.id === c.maPhong) || null;
    const input = Object.assign({}, d, bills.length ? { chiSoDienDau: c.chiSoDienDau } : {});
    const v = this._clean(input, room, false);
    if (v.err) return { ok: false, msg: v.err };
    if (bills.length && v.data.ngayBatDau.slice(0, 7) > bills[0].thang) {
      return { ok: false, msg: 'Ngày bắt đầu không được sau ' + Util.fmtMonth(bills[0].thang) + ', vì đã có hóa đơn từ tháng đó.' };
    }
    Object.assign(c, v.data);
    if (d.nguon !== undefined) {
      if (d.nguon && !LEAD_SOURCES[d.nguon]) return { ok: false, msg: 'Nguồn khách không hợp lệ.' };
      c.nguon = d.nguon || '';
    }
    if (!this.save(list)) return { ok: false, msg: 'Không lưu được dữ liệu.' };
    Audit.log('hopdong', 'Sửa hợp đồng', c.id + ' · ' + Util.roomName(c.maPhong), 'Người thuê ' + c.tenKhach);
    return { ok: true, contract: c };
  },

  /* Tính tiền cọc hoàn lại khi trả phòng: cọc trừ đi các hóa đơn chưa thu */
  settlement(c) {
    const unpaid = Bill.forContract(c.id).filter((i) => i.trangThai === 'chuaThu');
    const congNo = unpaid.reduce((t, i) => t + Bill.total(i), 0);
    return { unpaid: unpaid, congNo: congNo, hoanCoc: Math.max(0, c.tienCoc - congNo), conNo: Math.max(0, congNo - c.tienCoc) };
  },

  /* Trả phòng: kết thúc hợp đồng, phòng chuyển về "Còn trống". Hai bảng được ghi cùng lúc. */
  end(id, ngay) {
    const list = this.all();
    const c = list.find((x) => x.id === id);
    if (!c) return { ok: false, msg: 'Không tìm thấy hợp đồng này.' };
    if (c.trangThai !== 'hieuLuc') return { ok: false, msg: 'Hợp đồng này đã kết thúc rồi.' };
    if (!isDate(ngay)) return { ok: false, msg: 'Vui lòng chọn ngày trả phòng.' };
    if (ngay < c.ngayBatDau) return { ok: false, msg: 'Ngày trả phòng không được trước ngày bắt đầu thuê (' + Util.fmtDate(c.ngayBatDau) + ').' };
    if (ngay > Util.todayISO()) return { ok: false, msg: 'Ngày trả phòng không được ở tương lai. Nếu khách báo sẽ trả phòng sau, hãy sửa ngày hết hạn hợp đồng.' };
    const s = this.settlement(c);
    c.trangThai = 'ketThuc';
    c.ngayTraPhong = ngay;
    c.congNo = s.congNo;
    c.hoanCoc = s.hoanCoc;
    c.conNo = s.conNo;
    const writes = { contracts: list };
    const rooms = DB.get('rooms', []);
    const room = rooms.find((r) => r.id === c.maPhong);
    if (room) { room.trangThai = 'trong'; writes.rooms = rooms; }
    if (!DB.setMany(writes)) return { ok: false, msg: 'Không lưu được dữ liệu. Chưa có thay đổi nào được ghi, hợp đồng vẫn còn hiệu lực và phòng vẫn như cũ.' };
    Audit.log('hopdong', 'Trả phòng', c.id + ' · ' + Util.roomName(c.maPhong, rooms), 'Ngày trả ' + Util.fmtDate(ngay) + ', hoàn cọc ' + Util.money(s.hoanCoc) + (s.conNo ? ', khách còn nợ ' + Util.money(s.conNo) : ''));
    if (room) Notify.add({ den: ['chu', 'sale'], loai: 'phong', tieuDe: room.ten + ' đã trống', noiDung: 'Khách ' + c.tenKhach + ' đã trả phòng (hợp đồng ' + c.id + ').', link: 'phong.html' });
    return { ok: true, contract: c, settlement: s };
  },

  /* Xóa hợp đồng lập nhầm (chỉ khi chưa có hóa đơn và chưa trả hoa hồng). Hợp đồng, phòng, hoa hồng và khách tiềm năng được ghi cùng lúc. */
  remove(id) {
    const list = this.all();
    const c = list.find((x) => x.id === id);
    if (!c) return { ok: false, msg: 'Không tìm thấy hợp đồng này.' };
    if (Bill.forContract(id).length) return { ok: false, msg: 'Hợp đồng đã có hóa đơn nên không xóa được (để giữ lịch sử thu tiền).' };
    const cms = Commission.all();
    if (cms.some((x) => x.maHopDong === id && x.trangThai === 'daTra')) return { ok: false, msg: 'Hợp đồng đã trả hoa hồng nên không xóa được. Hãy hủy ghi nhận trả hoa hồng ở mục Hoa hồng trước.' };
    const writes = { contracts: list.filter((x) => x.id !== id) };
    if (cms.some((x) => x.maHopDong === id)) writes.commissions = cms.filter((x) => x.maHopDong !== id);
    if (c.trangThai === 'hieuLuc') {
      const rooms = DB.get('rooms', []);
      const room = rooms.find((r) => r.id === c.maPhong);
      if (room) { room.trangThai = 'trong'; writes.rooms = rooms; }
    }
    const leads = Lead.all();
    const l = leads.find((y) => y.maHopDong === id);
    if (l) { l.trangThai = 'daLienHe'; l.maHopDong = null; l.capNhat = new Date().toISOString(); writes.leads = leads; }
    if (!DB.setMany(writes)) return { ok: false, msg: 'Không lưu được dữ liệu. Chưa có thay đổi nào được ghi.' };
    Audit.log('hopdong', 'Xóa hợp đồng', c.id + ' · ' + Util.roomName(c.maPhong), 'Người thuê ' + c.tenKhach);
    return { ok: true, contract: c };
  }
};

const Bill = {
  all() { return DB.get('invoices', []); },
  save(list) { return DB.set('invoices', list); },
  find(id) { return this.all().find((i) => i.id === id) || null; },
  nextId() {
    const max = this.all().reduce((m, i) => Math.max(m, parseInt(String(i.id).replace(/\D/g, ''), 10) || 0), 0);
    return 'HDT-' + String(max + 1).padStart(4, '0');
  },

  /* Hóa đơn của một hợp đồng, tháng cũ lên trước */
  forContract(hd) { return this.all().filter((i) => i.maHopDong === hd).sort((a, b) => a.thang.localeCompare(b.thang)); },
  latest(hd) { const l = this.forContract(hd); return l.length ? l[l.length - 1] : null; },
  isLatest(inv) { const l = this.latest(inv.maHopDong); return !!l && l.id === inv.id; },

  /* Tháng kế tiếp / trước đó: shiftMonth('2026-12', 1) = '2027-01' */
  shiftMonth(ym, n) {
    const p = ym.split('-').map(Number);
    const d = new Date(p[0], p[1] - 1 + n, 1);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
  },

  /* Các dòng tiền của một hóa đơn, dùng để hiển thị, in và cộng tổng */
  lines(inv) {
    const p = inv.phi || {};
    const kwh = Math.max(0, (Number(inv.dienMoi) || 0) - (Number(inv.dienCu) || 0));
    const out = [];
    out.push({ key: 'phong', label: 'Tiền phòng', detail: '', amount: Number(inv.tienPhong) || 0 });
    out.push({ key: 'dien', label: 'Tiền điện', detail: inv.dienCu + ' → ' + inv.dienMoi + ': ' + kwh + ' kWh × ' + Util.fmt(p.dien || 0) + 'đ', amount: kwh * (p.dien || 0) });
    if (p.nuoc) out.push({ key: 'nuoc', label: 'Tiền nước', detail: inv.soNguoi + ' người × ' + Util.fmt(p.nuoc) + 'đ', amount: (Number(inv.soNguoi) || 0) * p.nuoc });
    if (p.wifi) out.push({ key: 'wifi', label: 'Internet (wifi)', detail: '', amount: p.wifi });
    if (p.rac) out.push({ key: 'rac', label: 'Rác và vệ sinh', detail: '', amount: p.rac });
    if (inv.soXeMay > 0 && p.xeMay) out.push({ key: 'xeMay', label: 'Gửi xe máy', detail: inv.soXeMay + ' xe × ' + Util.fmt(p.xeMay) + 'đ', amount: inv.soXeMay * p.xeMay });
    if (inv.soXeOto > 0 && p.xeOto) out.push({ key: 'xeOto', label: 'Gửi xe ô tô', detail: inv.soXeOto + ' xe × ' + Util.fmt(p.xeOto) + 'đ', amount: inv.soXeOto * p.xeOto });
    if (inv.khac > 0) out.push({ key: 'khac', label: 'Khoản khác', detail: inv.ghiChuKhac || '', amount: Number(inv.khac) || 0 });
    return out;
  },
  total(inv) { return this.lines(inv).reduce((t, l) => t + l.amount, 0); },

  /* Chỉ số điện cũ cho hóa đơn kế tiếp của hợp đồng */
  startReading(c) { const l = this.latest(c.id); return l ? l.dienMoi : c.chiSoDienDau; },

  /* Tổng công nợ: mọi hóa đơn chưa thu ở mọi tháng */
  debt() {
    const unpaid = this.all().filter((i) => i.trangThai === 'chuaThu');
    return { count: unpaid.length, sum: unpaid.reduce((t, i) => t + this.total(i), 0) };
  },

  /* Có lập được hóa đơn tháng này cho hợp đồng không. Trả về { ok, msg } */
  canCreate(c, thang) {
    if (!c) return { ok: false, msg: 'Không tìm thấy hợp đồng.' };
    if (!DB.get('rooms', []).some((r) => r.id === c.maPhong)) return { ok: false, msg: 'Phòng của hợp đồng này đã bị xóa nên không lập thêm hóa đơn.' };
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(thang || '')) return { ok: false, msg: 'Tháng không hợp lệ.' };
    if (thang < c.ngayBatDau.slice(0, 7)) return { ok: false, msg: 'Tháng này nằm trước ngày bắt đầu hợp đồng.' };
    if (thang > monthOf(0)) return { ok: false, msg: 'Chưa tới ' + Util.fmtMonth(thang).toLowerCase() + '.' };
    if (c.trangThai === 'ketThuc' && thang > c.ngayTraPhong.slice(0, 7)) return { ok: false, msg: 'Hợp đồng đã kết thúc từ ' + Util.fmtDate(c.ngayTraPhong) + '.' };
    if (this.forContract(c.id).some((i) => i.thang === thang)) return { ok: false, msg: Util.fmtMonth(thang) + ' đã có hóa đơn.' };
    const last = this.latest(c.id);
    if (last && thang < last.thang) return { ok: false, msg: 'Đã có hóa đơn ' + Util.fmtMonth(last.thang).toLowerCase() + ', không lập lùi lại tháng trước được.' };
    return { ok: true, msg: '' };
  },

  /* Kiểm tra các ô nhập của hóa đơn. dienCu cố định, lấy từ hóa đơn trước. Trả về { err } hoặc { data } */
  _clean(d, dienCu) {
    const moi = toNum(d.dienMoi);
    if (!isInt(moi, 0, LEASE_LIMITS.meter)) return { err: 'Vui lòng nhập chỉ số điện mới (số nguyên).' };
    if (moi < dienCu) return { err: 'Chỉ số điện mới (' + moi + ') không được nhỏ hơn chỉ số cũ (' + dienCu + ').' };
    if (moi - dienCu > 20000) return { err: 'Số điện tiêu thụ quá lớn (trên 20.000 kWh), hãy kiểm tra lại chỉ số mới.' };
    const nguoi = toNum(d.soNguoi), xeMay = toNum(d.soXeMay), xeOto = toNum(d.soXeOto);
    if (!isInt(nguoi, 1, LEASE_LIMITS.people)) return { err: 'Số người dùng nước phải là số nguyên từ 1 trở lên.' };
    if (!isInt(xeMay, 0, LEASE_LIMITS.bikes)) return { err: 'Số xe máy là số nguyên từ 0 đến ' + LEASE_LIMITS.bikes + '.' };
    if (!isInt(xeOto, 0, LEASE_LIMITS.cars)) return { err: 'Số xe ô tô là số nguyên từ 0 đến ' + LEASE_LIMITS.cars + '.' };
    const phong = toNum(d.tienPhong), khac = toNum(d.khac === '' || d.khac === undefined ? 0 : d.khac);
    if (!isInt(phong, 0, LEASE_LIMITS.money)) return { err: 'Tiền phòng phải là số nguyên từ 0 đến 100 triệu đồng.' };
    if (!isInt(khac, 0, LEASE_LIMITS.money)) return { err: 'Khoản khác phải là số nguyên từ 0 đến 100 triệu đồng.' };
    return {
      data: {
        dienMoi: moi, soNguoi: nguoi, soXeMay: xeMay, soXeOto: xeOto, tienPhong: phong,
        khac: khac, ghiChuKhac: String(d.ghiChuKhac || '').trim().slice(0, 80)
      }
    };
  },

  /* Lập hóa đơn tháng `thang` (YYYY-MM) cho hợp đồng `hd`. Phí chép từ bảng phí hiện tại của phòng */
  create(hd, thang, d) {
    const c = Lease.find(hd);
    const can = this.canCreate(c, thang);
    if (!can.ok) return can;
    const v = this._clean(d, this.startReading(c));
    if (v.err) return { ok: false, msg: v.err };
    const room = DB.get('rooms', []).find((r) => r.id === c.maPhong);
    const f = room.phi || {};
    const phi = {};
    ['dien', 'nuoc', 'wifi', 'rac', 'xeMay', 'xeOto'].forEach((k) => { phi[k] = Number(f[k]) || 0; });
    const list = this.all();
    const inv = Object.assign({
      id: this.nextId(), maHopDong: c.id, maPhong: c.maPhong, thang: thang, dienCu: this.startReading(c),
      phi: phi, trangThai: 'chuaThu', ngayThu: null, taoLuc: new Date().toISOString()
    }, v.data);
    list.push(inv);
    if (!this.save(list)) return { ok: false, msg: 'Không lưu được dữ liệu, bộ nhớ trình duyệt có thể đã đầy.' };
    Audit.log('hoadon', 'Lập hóa đơn', inv.id + ' · ' + Util.roomName(inv.maPhong), Util.fmtMonth(thang) + ', tổng ' + Util.money(this.total(inv)));
    return { ok: true, invoice: inv };
  },

  /* Sửa hóa đơn: chỉ khi chưa thu tiền và là hóa đơn mới nhất của hợp đồng */
  update(id, d) {
    const list = this.all();
    const inv = list.find((i) => i.id === id);
    if (!inv) return { ok: false, msg: 'Không tìm thấy hóa đơn này.' };
    if (inv.trangThai === 'daThu') return { ok: false, msg: 'Hóa đơn đã thu tiền. Hãy bấm "Hủy thu" trước nếu cần sửa.' };
    if (!this.isLatest(inv)) return { ok: false, msg: 'Chỉ sửa được hóa đơn mới nhất của hợp đồng, để chỉ số điện các tháng nối tiếp nhau.' };
    const v = this._clean(d, inv.dienCu);
    if (v.err) return { ok: false, msg: v.err };
    Object.assign(inv, v.data);
    if (!this.save(list)) return { ok: false, msg: 'Không lưu được dữ liệu.' };
    Audit.log('hoadon', 'Sửa hóa đơn', inv.id + ' · ' + Util.roomName(inv.maPhong), Util.fmtMonth(inv.thang) + ', tổng ' + Util.money(this.total(inv)));
    return { ok: true, invoice: inv };
  },

  /* Đánh dấu đã thu tiền; ngay mặc định là hôm nay */
  pay(id, ngay) {
    const list = this.all();
    const inv = list.find((i) => i.id === id);
    if (!inv) return { ok: false, msg: 'Không tìm thấy hóa đơn này.' };
    if (inv.trangThai === 'daThu') return { ok: false, msg: 'Hóa đơn này đã thu rồi.' };
    const day = ngay || Util.todayISO();
    if (!isDate(day) || day > Util.todayISO()) return { ok: false, msg: 'Ngày thu không hợp lệ.' };
    inv.trangThai = 'daThu';
    inv.ngayThu = day;
    if (!this.save(list)) return { ok: false, msg: 'Không lưu được dữ liệu.' };
    Audit.log('hoadon', 'Thu tiền', inv.id + ' · ' + Util.roomName(inv.maPhong), Util.fmtMonth(inv.thang) + ', ' + Util.money(this.total(inv)));
    return { ok: true, invoice: inv };
  },

  /* Hủy thu (bấm nhầm) */
  unpay(id) {
    const list = this.all();
    const inv = list.find((i) => i.id === id);
    if (!inv) return { ok: false, msg: 'Không tìm thấy hóa đơn này.' };
    if (inv.trangThai !== 'daThu') return { ok: false, msg: 'Hóa đơn này chưa thu tiền.' };
    inv.trangThai = 'chuaThu';
    inv.ngayThu = null;
    if (!this.save(list)) return { ok: false, msg: 'Không lưu được dữ liệu.' };
    Audit.log('hoadon', 'Hủy ghi nhận đã thu', inv.id + ' · ' + Util.roomName(inv.maPhong), Util.fmtMonth(inv.thang));
    return { ok: true, invoice: inv };
  },

  /* Xóa hóa đơn lập nhầm: chỉ khi chưa thu và là hóa đơn mới nhất */
  remove(id) {
    const list = this.all();
    const inv = list.find((i) => i.id === id);
    if (!inv) return { ok: false, msg: 'Không tìm thấy hóa đơn này.' };
    if (inv.trangThai === 'daThu') return { ok: false, msg: 'Hóa đơn đã thu tiền nên không xóa được. Hãy bấm "Hủy thu" trước.' };
    if (!this.isLatest(inv)) return { ok: false, msg: 'Chỉ xóa được hóa đơn mới nhất của hợp đồng.' };
    if (!this.save(list.filter((i) => i.id !== id))) return { ok: false, msg: 'Không lưu được dữ liệu.' };
    Audit.log('hoadon', 'Xóa hóa đơn', inv.id + ' · ' + Util.roomName(inv.maPhong), Util.fmtMonth(inv.thang));
    return { ok: true, invoice: inv };
  }
};

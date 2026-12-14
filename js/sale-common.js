/* ===== sale-common.js =====
   Các thao tác của sale trên lịch hẹn, dùng chung cho trang tổng quan và trang lịch hẹn.
   Mỗi thao tác đọc lại dữ liệu mới nhất trong localStorage trước khi sửa, vì khách hoặc
   sale khác có thể vừa đổi lịch này (ví dụ khách vừa hủy, hoặc sale khác vừa nhận).
   Thao tác thành công được ghi vào nhật ký, và gửi thông báo nội bộ cho chủ trọ khi cần. */

const SaleOps = {
  _find(list, id) { return list.find((x) => x.id === id); },

  _save(list) {
    return Appt.save(list)
      ? { ok: true }
      : { ok: false, msg: 'Không lưu được dữ liệu, bộ nhớ trình duyệt có thể đã đầy.' };
  },

  /* Lưu xong thì ghi nhật ký và (nếu có) gửi thông báo cho chủ trọ */
  _done(list, a, action, detail, notice) {
    const r = this._save(list);
    if (!r.ok) return r;
    Audit.log('lichhen', action, a.id, SaleView.customerName(a) + (detail ? ' · ' + detail : ''));
    if (notice) Notify.add(Object.assign({ den: ['chu'], loai: 'lichhen', link: 'lich-hen.html' }, notice));
    return r;
  },

  /* Tìm lịch đang ở trạng thái "đã nhận" và thuộc về sale này */
  _mineActive(list, id, saleId) {
    const a = this._find(list, id);
    if (!a) return { err: 'Không tìm thấy lịch hẹn này.' };
    if (a.maSale !== saleId) return { err: 'Lịch này không thuộc về bạn.' };
    if (a.trangThai === 'huy') return { err: 'Khách đã hủy lịch này.' };
    if (a.trangThai !== 'daNhan') return { err: 'Lịch này không còn ở trạng thái đã nhận.' };
    return { a: a };
  },

  /* Nhận một lịch đang chờ */
  claim(id, saleId) {
    const list = Appt.all();
    const a = this._find(list, id);
    if (!a) return { ok: false, msg: 'Không tìm thấy lịch hẹn này.' };
    if (a.trangThai === 'huy') return { ok: false, msg: 'Khách đã hủy lịch này.' };
    if (a.trangThai !== 'choNhan' || a.maSale) return { ok: false, msg: 'Lịch này đã có sale khác nhận.' };
    a.maSale = saleId;
    a.trangThai = 'daNhan';
    const res = this._done(list, a, 'Nhận lịch hẹn', SaleView.roomNames(a),
      { tieuDe: 'Sale đã nhận lịch ' + a.id, noiDung: SaleView.saleName(a) + ' nhận lịch của ' + SaleView.customerName(a) + ' (' + SaleView.roomNames(a) + ').' });
    if (res.ok) Lead.advance(a.sdt, 'daLienHe');
    return res;
  },

  /* Chốt giờ xem phòng với khách. value có dạng YYYY-MM-DDTHH:mm */
  setTime(id, saleId, value) {
    if (!value) return { ok: false, msg: 'Vui lòng chọn ngày giờ chốt với khách.' };
    const list = Appt.all();
    const r = this._mineActive(list, id, saleId);
    if (r.err) return { ok: false, msg: r.err };
    const a = r.a;
    if (a.ngayGioChot === value) return { ok: true, unchanged: true };
    if (value < Util.nowLocal()) return { ok: false, msg: 'Giờ chốt không được nằm trong quá khứ.' };
    a.ngayGioChot = value;
    /* Đổi giờ thì phải báo chủ lại */
    a.daBaoChu = false;
    a.baoChuLuc = null;
    return this._done(list, a, 'Chốt giờ xem phòng', Util.fmtDateTime(value));
  },

  /* Báo chủ trọ: hôm nay có khách đến xem phòng */
  report(id, saleId) {
    const list = Appt.all();
    const r = this._mineActive(list, id, saleId);
    if (r.err) return { ok: false, msg: r.err };
    if (!r.a.ngayGioChot) return { ok: false, msg: 'Hãy chốt giờ với khách trước khi báo chủ.' };
    r.a.daBaoChu = true;
    r.a.baoChuLuc = new Date().toISOString();
    return this._done(list, r.a, 'Báo chủ có khách xem phòng', Util.fmtDateTime(r.a.ngayGioChot),
      { tieuDe: 'Có khách xem phòng ' + Util.fmtDateTime(r.a.ngayGioChot), noiDung: SaleView.saleName(r.a) + ' dẫn ' + SaleView.customerName(r.a) + ' xem ' + SaleView.roomNames(r.a) + '.' });
  },

  /* Đã dẫn khách đi xem xong */
  finish(id, saleId) {
    const list = Appt.all();
    const r = this._mineActive(list, id, saleId);
    if (r.err) return { ok: false, msg: r.err };
    if (!r.a.ngayGioChot) return { ok: false, msg: 'Hãy chốt giờ với khách trước khi đánh dấu đã dẫn xem.' };
    r.a.trangThai = 'daDanXem';
    const res = this._done(list, r.a, 'Đánh dấu đã dẫn xem', SaleView.roomNames(r.a));
    if (res.ok) Lead.advance(r.a.sdt, 'daXem');
    return res;
  },

  /* Sale hủy lịch của mình */
  cancel(id, saleId) {
    const list = Appt.all();
    const r = this._mineActive(list, id, saleId);
    if (r.err) return { ok: false, msg: r.err };
    r.a.trangThai = 'huy';
    return this._done(list, r.a, 'Sale hủy lịch hẹn', SaleView.roomNames(r.a),
      { tieuDe: 'Sale hủy lịch ' + r.a.id, noiDung: SaleView.saleName(r.a) + ' đã hủy lịch của ' + SaleView.customerName(r.a) + '.' });
  }
};

/* Các hàm dựng chữ để hiển thị lịch hẹn */
const SaleView = {
  customer(a) {
    return DB.get('users', []).find((u) => u.id === a.maKhach) || null;
  },
  customerName(a) {
    const u = this.customer(a);
    return u ? u.hoTen : 'Khách (tài khoản đã bị xóa)';
  },
  /* Danh sách tên phòng, ví dụ "Phòng 101, Phòng 108" */
  roomNames(a) {
    const rooms = DB.get('rooms', []);
    return a.dsPhong.map((rid) => Util.roomName(rid, rooms)).join(', ');
  },
  /* Địa chỉ nơi xem phòng: gom các phòng cùng địa chỉ, ví dụ "Phòng 108, Phòng 210: 45 Quang Trung..." */
  addresses(a) {
    const rooms = DB.get('rooms', []);
    const groups = [];
    a.dsPhong.forEach((rid) => {
      const r = rooms.find((x) => x.id === rid);
      if (!r) return;
      const addr = r.diaChi || 'Chưa có địa chỉ';
      const g = groups.find((x) => x.addr === addr);
      if (g) g.names.push(r.ten); else groups.push({ addr: addr, names: [r.ten] });
    });
    return groups;
  },
  addressesHtml(a) {
    const groups = this.addresses(a);
    if (!groups.length) return 'Không có';
    return groups.map((g) => (groups.length > 1 ? '<b>' + Util.esc(g.names.join(', ')) + ':</b> ' : '') + Util.esc(g.addr)).join('<br>');
  },
  saleName(a) {
    const u = DB.get('users', []).find((x) => x.id === a.maSale);
    return u ? u.hoTen : 'Chưa có sale nhận';
  },
  /* Giờ khách mong muốn, ví dụ "Sáng 22/11/2026" */
  wish(a) {
    const slot = TIME_SLOTS[a.khungGio] ? TIME_SLOTS[a.khungGio].short : '';
    return (slot + ' ' + Util.fmtDate(a.ngayMongMuon)).trim();
  },
  phoneLink(a) {
    const p = Util.esc(a.sdt || '');
    return p ? '<a href="tel:' + p + '">' + p + '</a>' : 'Chưa có SĐT';
  }
};

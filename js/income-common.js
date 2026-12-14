/* ===== income-common.js =====
   Tính kết quả làm việc và thu nhập của sale, cộng tác viên. Dùng chung cho trang thu nhập của sale, trang tổng quan của CTV
   và báo cáo của chủ trọ, để mọi nơi cùng một cách tính. */

const Perf = {
  /* Sale: lịch đã nhận, đã dẫn xem, hợp đồng do sale dẫn khách, tỷ lệ chốt thuê trên số lần dẫn xem */
  sale(uid) {
    const ap = Appt.all().filter((a) => a.maSale === uid);
    const viewed = ap.filter((a) => a.trangThai === 'daDanXem').length;
    const rented = Lease.all().filter((c) => c.maNguoiDan === uid).length;
    return {
      assigned: ap.length,
      doing: ap.filter((a) => a.trangThai === 'daNhan').length,
      viewed: viewed,
      cancelled: ap.filter((a) => a.trangThai === 'huy').length,
      rented: rented,
      rate: viewed ? Math.min(100, Math.round(rented / viewed * 100)) : 0,
      money: Commission.totals(Commission.forUser(uid))
    };
  },
  /* Cộng tác viên: khách giới thiệu, đã đi xem, đã thuê */
  ctv(uid) {
    const leads = Lead.all().filter((l) => l.maCtv === uid);
    const n = (st) => leads.filter((l) => l.trangThai === st).length;
    const rented = n('daThue');
    return {
      leads: leads.length,
      fresh: n('moi'),
      contacted: n('daLienHe'),
      viewed: n('daXem') + rented,
      rented: rented,
      lost: n('huy'),
      signups: DB.get('users', []).filter((u) => u.vaiTro === 'khach' && u.maCtv === uid).length,
      rate: leads.length ? Math.round(rented / leads.length * 100) : 0,
      money: Commission.totals(Commission.forUser(uid))
    };
  }
};

const Income = {
  /* Bảng các khoản hoa hồng của một người, mới nhất trước */
  rows(uid) {
    const contracts = Lease.all();
    return Commission.forUser(uid).slice().sort((a, b) => String(b.taoLuc).localeCompare(String(a.taoLuc))).map((x) => {
      const c = contracts.find((k) => k.id === x.maHopDong);
      return { cm: x, tenant: c ? c.tenKhach : '', room: Util.roomName(x.maPhong) };
    });
  },
  /* Vẽ ô số liệu và bảng chi tiết vào hai phần tử. Trả về tổng để nơi gọi dùng tiếp. */
  render(uid, statsEl, tableEl) {
    const t = Commission.totals(Commission.forUser(uid));
    const month = Util.todayISO().slice(0, 7);
    const thisMonth = Commission.forUser(uid).filter((x) => String(x.taoLuc).slice(0, 7) === month)
      .reduce((s, x) => s + (Number(x.soTien) || 0), 0);
    if (statsEl) {
      statsEl.innerHTML =
        UI.statBox('Tổng hoa hồng', Util.moneyShort(t.total), t.count + ' hợp đồng thành công', 'coin', false) +
        UI.statBox('Đã nhận', Util.moneyShort(t.paid), t.paidCount + ' khoản đã được chủ trả', 'wallet', false) +
        UI.statBox('Chờ nhận', Util.moneyShort(t.unpaid), t.unpaidCount ? t.unpaidCount + ' khoản chờ chủ trả' : 'Không có khoản chờ', 'wallet', t.unpaidCount > 0) +
        UI.statBox('Phát sinh tháng này', Util.moneyShort(thisMonth), Util.fmtMonth(month), 'chart', false);
    }
    if (tableEl) {
      const rows = this.rows(uid);
      tableEl.innerHTML = rows.length
        ? '<div class="tbl-wrap"><table class="sheet-table"><thead><tr><th>Hợp đồng</th><th>Phòng và người thuê</th><th class="num">Tiền thuê</th><th class="num">Tỷ lệ</th><th class="num">Hoa hồng</th><th>Tình trạng</th></tr></thead><tbody>' +
          rows.map((r) =>
            '<tr><td>' + Util.esc(r.cm.maHopDong) + '<br><small class="muted">' + Util.esc(Util.fmtDate(String(r.cm.taoLuc).slice(0, 10))) + '</small></td>' +
            '<td>' + Util.esc(r.room) + '<br><small class="muted">' + Util.esc(r.tenant) + '</small></td>' +
            '<td class="num">' + Util.esc(Util.money(r.cm.tienThue)) + '</td>' +
            '<td class="num">' + r.cm.phanTram + '%</td>' +
            '<td class="num">' + Util.esc(Util.money(r.cm.soTien)) + '</td>' +
            '<td>' + (r.cm.trangThai === 'daTra'
              ? '<span class="chip chip-done">Đã nhận ' + Util.esc(Util.fmtDate(r.cm.ngayTra)) + '</span>'
              : '<span class="chip chip-wait">Chờ chủ trả</span>') + '</td></tr>').join('') +
          '</tbody></table></div>'
        : '<p class="muted">Chưa có khoản hoa hồng nào. Khi khách bạn dẫn ký hợp đồng thuê, hoa hồng sẽ hiện ở đây.</p>';
    }
    return t;
  }
};

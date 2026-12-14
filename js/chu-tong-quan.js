/* ===== chu-tong-quan.js =====
   chu/tong-quan.html: chủ trọ thấy khách đến xem phòng hôm nay (sale đã báo hay chưa), lịch sắp tới,
   tỷ lệ lấp đầy, sơ đồ phòng, tiền phòng 6 tháng gần đây và các việc cần chú ý (hợp đồng sắp hết hạn, hóa đơn chưa thu).
   Chủ trọ chỉ theo dõi lịch xem phòng, không cần duyệt lịch của sale. */
(function () {
  DB.init();
  const user = Auth.require('chu');
  if (!user) return;
  UI.staffHeader('tongquan', user);

  const $ = (id) => document.getElementById(id);
  const esc = Util.esc;

  /* Lịch đã được sale chốt giờ (đang chờ đi xem hoặc đã dẫn xem) */
  const scheduled = (a) => (a.trangThai === 'daNhan' || a.trangThai === 'daDanXem') && !!a.ngayGioChot;

  function stats(appts, rooms, users, todayList, money) {
    const free = rooms.filter((r) => r.trangThai === 'trong').length;
    const pct = rooms.length ? Math.round(((rooms.length - free) / rooms.length) * 100) : 0;
    const pending = appts.filter((a) => a.trangThai === 'choNhan').length;
    const sales = users.filter((u) => u.vaiTro === 'sale');
    const locked = sales.filter((u) => u.khoa).length;
    const reported = todayList.filter((a) => a.daBaoChu).length;
    const box = (tag, href, label, num, note, icon, amber) =>
      '<' + tag + ' class="card stat"' + (href ? ' href="' + href + '"' : '') + '>' +
        '<div class="stat-body"><small>' + label + '</small><strong>' + num + '</strong><span>' + note + '</span></div>' +
        '<span class="stat-icon' + (amber ? ' amber' : '') + '">' + UI.icon(icon) + '</span>' +
      '</' + tag + '>';
    $('stats').innerHTML =
      box('a', 'phong.html', 'Phòng còn trống', free, 'Trên tổng ' + rooms.length + ' phòng', 'home', true) +
      box('a', 'lich-hen.html?loc=homnay', 'Khách xem hôm nay', todayList.length, reported + ' lịch sale đã báo', 'users', false) +
      box('a', 'lich-hen.html?loc=choNhan', 'Chờ sale nhận', pending, pending ? 'Chưa sale nào nhận' : 'Không có lịch tồn', 'inbox', true) +
      box('a', 'sale.html', 'Nhân viên sale', sales.length - locked, locked ? locked + ' tài khoản đang khóa' : 'Đang hoạt động', 'calcheck', false) +
      box('a', 'hoa-don.html', 'Công nợ chưa thu', Util.moneyShort(money.debt.sum), money.debt.count ? money.debt.count + ' hóa đơn chưa thu' : 'Không có hóa đơn nợ', 'wallet', true) +
      box('a', 'hoa-don.html', 'Hóa đơn tháng này', money.made + '/' + money.expected, money.expected - money.made > 0 ? (money.expected - money.made) + ' hợp đồng chưa lập' : 'Đã lập đủ', 'receipt', false);
  }

  /* ----- Tiền phòng: biểu đồ cột 6 tháng và các việc cần chú ý ----- */
  function moneyData() {
    const bills = Bill.all();
    const now = monthOf(0);
    const active = Lease.all().filter((c) => c.trangThai === 'hieuLuc' && c.ngayBatDau.slice(0, 7) <= now);
    return {
      debt: Bill.debt(),
      expected: active.length,
      made: active.filter((c) => bills.some((i) => i.maHopDong === c.id && i.thang === now)).length
    };
  }

  function barsHtml() {
    const bills = Bill.all();
    const months = [];
    for (let k = -5; k <= 0; k++) months.push(monthOf(k));
    const data = months.map((m) => {
      const list = bills.filter((i) => i.thang === m);
      const paid = list.filter((i) => i.trangThai === 'daThu').reduce((t, i) => t + Bill.total(i), 0);
      const unpaid = list.filter((i) => i.trangThai === 'chuaThu').reduce((t, i) => t + Bill.total(i), 0);
      return { m: m, paid: paid, unpaid: unpaid, total: paid + unpaid };
    });
    const max = Math.max.apply(null, data.map((d) => d.total).concat([1]));
    const label = 'Tiền phòng 6 tháng gần đây. ' + data.map((d) => Util.fmtMonth(d.m) + ': đã thu ' + Util.money(d.paid) + ', chưa thu ' + Util.money(d.unpaid)).join('; ');
    $('bars').setAttribute('role', 'img');
    $('bars').setAttribute('aria-label', label);
    return data.map((d, i) =>
      '<div class="bar-col' + (i === data.length - 1 ? ' now' : '') + '">' +
        '<span class="bar-val">' + (d.total ? esc(Util.moneyShort(d.total)) : '–') + '</span>' +
        '<div class="bar-area"><div class="bar-stack" style="height:' + (d.total / max * 100).toFixed(1) + '%">' +
          '<i class="bar-paid" style="height:' + (d.total ? (d.paid / d.total * 100).toFixed(1) : 0) + '%"></i>' +
          '<i class="bar-unpaid" style="height:' + (d.total ? (d.unpaid / d.total * 100).toFixed(1) : 0) + '%"></i>' +
        '</div></div>' +
        '<span class="bar-lab">T' + parseInt(d.m.slice(5), 10) + '</span>' +
      '</div>'
    ).join('');
  }

  function attentionHtml(rooms) {
    const rows = [];
    const row = (main, sub, href, btn) =>
      '<div class="attn-row"><div class="item-main"><strong>' + main + '</strong><span class="muted">' + sub + '</span></div>' +
      '<a class="btn btn-outline btn-sm" href="' + href + '">' + btn + '</a></div>';
    const roomName = (rid) => Util.roomName(rid, rooms);

    Lease.all().filter((c) => c.trangThai === 'hieuLuc' && (Lease.expiry(c) === 'sapHet' || Lease.expiry(c) === 'quaHan'))
      .sort((a, b) => a.ngayKetThuc.localeCompare(b.ngayKetThuc))
      .forEach((c) => rows.push(row(
        esc(roomName(c.maPhong)) + ' · ' + esc(c.tenKhach) + ' ' + (Lease.expiry(c) === 'quaHan' ? '<span class="chip chip-late">' : '<span class="chip chip-wait">') + esc(Lease.expiryText(c)) + '</span>',
        'Hợp đồng ' + esc(c.id) + ' hết hạn ngày ' + esc(Util.fmtDate(c.ngayKetThuc)) + '. Gia hạn bằng cách sửa ngày hết hạn, hoặc làm thủ tục trả phòng.',
        'hop-dong.html?loc=sapHet', 'Xem hợp đồng')));

    rooms.filter((r) => r.trangThai === 'dathue' && !Lease.active(r.id))
      .forEach((r) => rows.push(row(
        esc(r.ten) + ' đã thuê nhưng chưa có hợp đồng',
        'Lập hợp đồng để theo dõi người thuê và lập hóa đơn hằng tháng.',
        'hop-dong.html?tao=' + encodeURIComponent(r.id), 'Lập hợp đồng')));

    const m = moneyData();
    if (m.expected - m.made > 0) {
      rows.push(row(m.expected - m.made + ' hợp đồng chưa lập hóa đơn ' + esc(Util.fmtMonth(monthOf(0)).toLowerCase()),
        'Nhập chỉ số điện mới để hóa đơn tự tính tiền.', 'hoa-don.html', 'Lập hóa đơn'));
    }
    if (m.debt.count) {
      const oldest = Bill.all().filter((i) => i.trangThai === 'chuaThu').map((i) => i.thang).sort()[0];
      rows.push(row(m.debt.count + ' hóa đơn chưa thu, tổng ' + esc(Util.money(m.debt.sum)),
        'Cũ nhất là ' + esc(Util.fmtMonth(oldest).toLowerCase()) + '.', 'hoa-don.html?thang=' + oldest, 'Thu tiền'));
    }
    /* Khách tiềm năng mới và hoa hồng chưa trả */
    const fresh = Lead.all().filter((l) => l.trangThai === 'moi');
    if (fresh.length) {
      const bySrc = {};
      fresh.forEach((l) => { bySrc[l.nguon] = (bySrc[l.nguon] || 0) + 1; });
      const top = Object.keys(bySrc).sort((x, y) => bySrc[y] - bySrc[x])[0];
      rows.push(row(fresh.length + ' khách mới chưa liên hệ',
        'Gọi khách sớm để không bỏ lỡ. Nhiều nhất từ nguồn ' + esc(LEAD_SOURCES[top] || top) + ' (' + bySrc[top] + ' khách).', 'khach-tiem-nang.html', 'Xem khách'));
    }
    const unpaidCom = Commission.all().filter((x) => x.trangThai !== 'daTra');
    if (unpaidCom.length) {
      const sum = unpaidCom.reduce((t, x) => t + x.soTien, 0);
      rows.push(row(unpaidCom.length + ' khoản hoa hồng chưa trả, tổng ' + esc(Util.money(sum)),
        'Hoa hồng của sale và cộng tác viên có khách đã ký hợp đồng.', 'hoa-hong.html', 'Xem hoa hồng'));
    }
    return rows.length ? rows.join('') : '<p class="muted">Không có việc nào cần xử lý.</p>';
  }

  function who(a) {
    return '<strong>' + esc(SaleView.customerName(a)) + ' · ' + SaleView.phoneLink(a) + '</strong>' +
      '<span class="muted">Xem: ' + esc(SaleView.roomNames(a)) + ' · Sale: ' + esc(SaleView.saleName(a)) + '</span>';
  }

  function todayHtml(list) {
    if (!list.length) return '<p class="muted">Hôm nay chưa có khách nào đã chốt giờ xem phòng.</p>';
    return list.map((a) => {
      const chip = a.trangThai === 'daDanXem'
        ? '<span class="chip chip-done">Đã dẫn xem</span>'
        : a.daBaoChu
          ? '<span class="chip chip-done">Sale đã báo lúc ' + esc(Util.fmtClock(a.baoChuLuc)) + '</span>'
          : '<span class="chip chip-wait">Sale chưa báo</span>';
      return '<div class="item-row" data-id="' + esc(a.id) + '">' +
        '<div class="item-time">' + esc(a.ngayGioChot.slice(11, 16)) + '</div>' +
        '<div class="item-main">' + who(a) + '</div>' +
        '<div class="item-actions">' + chip + '</div>' +
      '</div>';
    }).join('');
  }

  function upcomingHtml(list) {
    if (!list.length) return '<p class="muted">Chưa có lịch nào được chốt cho những ngày tới.</p>';
    return list.map((a) =>
      '<div class="item-row" data-id="' + esc(a.id) + '">' +
        '<div class="item-time">' + esc(a.ngayGioChot.slice(11, 16)) + '</div>' +
        '<div class="item-main"><strong>' + esc(Util.fmtDate(a.ngayGioChot)) + ' · ' + esc(SaleView.customerName(a)) + '</strong>' +
          '<span class="muted">Xem: ' + esc(SaleView.roomNames(a)) + ' · Sale: ' + esc(SaleView.saleName(a)) + '</span></div>' +
      '</div>'
    ).join('');
  }

  function render() {
    const appts = Appt.all();
    const rooms = DB.get('rooms', []);
    const users = DB.get('users', []);
    const today = Util.todayISO();
    const byTime = (x, y) => x.ngayGioChot.localeCompare(y.ngayGioChot);

    const todayList = appts.filter((a) => scheduled(a) && a.ngayGioChot.slice(0, 10) === today).sort(byTime);
    const upcoming = appts.filter((a) => a.trangThai === 'daNhan' && a.ngayGioChot && a.ngayGioChot.slice(0, 10) > today).sort(byTime);

    stats(appts, rooms, users, todayList, moneyData());
    $('bars').innerHTML = barsHtml();
    $('attn-list').innerHTML = attentionHtml(rooms);
    $('today-list').innerHTML = todayHtml(todayList);
    $('upcoming-list').innerHTML = upcomingHtml(upcoming.slice(0, 6));
    $('up-more').hidden = upcoming.length <= 6;
    $('occupancy').innerHTML = Dash.occupancyHtml(rooms);
    $('room-map').innerHTML = Dash.mapHtml(rooms);
    UI.updatePending();
  }

  $('hello').textContent = 'Xin chào ' + user.hoTen + ', đây là tình hình nhà trọ hôm nay.';
  render();
})();

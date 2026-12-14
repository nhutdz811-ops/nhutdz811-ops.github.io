/* ===== sale-tong-quan.js =====
   sale/tong-quan.html: số liệu nhanh, khách đến xem hôm nay (báo chủ), lịch đang chờ nhận,
   tỷ lệ lấp đầy và sơ đồ phòng theo tầng (xem dash-common.js). */
(function () {
  DB.init();
  const user = Auth.require('sale');
  if (!user) return;
  UI.staffHeader('tongquan', user);

  const $ = (id) => document.getElementById(id);
  const esc = Util.esc;

  function showMsg(ok, html) {
    $('msg').innerHTML = '<div class="notice' + (ok ? '' : ' error') + '" role="status">' + html + '</div>';
  }

  /* ----- Bốn ô số liệu ----- */
  function stats(appts, rooms, todayList) {
    const pending = appts.filter((a) => a.trangThai === 'choNhan').length;
    const mine = appts.filter((a) => a.maSale === user.id && a.trangThai === 'daNhan').length;
    const free = rooms.filter((r) => r.trangThai === 'trong').length;
    const box = (tag, href, label, num, note, icon, amber) =>
      '<' + tag + ' class="card stat"' + (href ? ' href="' + href + '"' : '') + '>' +
        '<div class="stat-body"><small>' + label + '</small><strong>' + num + '</strong><span>' + note + '</span></div>' +
        '<span class="stat-icon' + (amber ? ' amber' : '') + '">' + UI.icon(icon) + '</span>' +
      '</' + tag + '>';
    $('stats').innerHTML =
      box('a', 'lich-hen.html?tab=choNhan', 'Chờ nhận', pending, 'Bấm để xem và nhận', 'inbox', true) +
      box('a', 'lich-hen.html?tab=cuaToi', 'Lịch của tôi', mine, 'Đã nhận, chưa dẫn xem', 'calcheck', false) +
      box('div', '', 'Khách hôm nay', todayList.length, 'Theo giờ đã chốt', 'users', false) +
      box('a', 'phong.html', 'Phòng còn trống', free, 'Trên tổng ' + rooms.length + ' phòng', 'home', true);
  }

  /* ----- Hai danh sách việc cần làm ----- */
  function todayHtml(list) {
    if (!list.length) {
      return '<p class="muted">Hôm nay bạn chưa có khách nào đến xem phòng.</p>';
    }
    return list.map((a) =>
      '<div class="item-row">' +
        '<div class="item-time">' + esc(a.ngayGioChot.slice(11, 16)) + '</div>' +
        '<div class="item-main">' +
          '<strong>' + esc(SaleView.customerName(a)) + ' · ' + SaleView.phoneLink(a) + '</strong>' +
          '<span class="muted">Xem: ' + esc(SaleView.roomNames(a)) + '</span>' +
        '</div>' +
        '<div class="item-actions">' +
          (a.daBaoChu
            ? '<span class="chip chip-done">Đã báo chủ lúc ' + esc(Util.fmtClock(a.baoChuLuc)) + '</span>'
            : '<span class="chip chip-wait">Chưa báo chủ</span>' +
              '<button type="button" class="btn btn-primary" data-act="report" data-id="' + esc(a.id) + '">Báo chủ</button>') +
        '</div>' +
      '</div>'
    ).join('');
  }

  function pendingHtml(list) {
    if (!list.length) return '<p class="muted">Hiện không có lịch nào đang chờ nhận.</p>';
    return list.slice(0, 5).map((a) =>
      '<div class="item-row">' +
        '<div class="item-main">' +
          '<strong>' + esc(SaleView.customerName(a)) + ' · ' + SaleView.phoneLink(a) + '</strong>' +
          '<span class="muted">Phòng: ' + esc(SaleView.roomNames(a)) + ' · Mong muốn: ' + esc(SaleView.wish(a)) + '</span>' +
          (a.ghiChu ? '<span class="appt-note">Ghi chú: ' + esc(a.ghiChu) + '</span>' : '') +
        '</div>' +
        '<div class="item-actions">' +
          '<button type="button" class="btn btn-primary" data-act="claim" data-id="' + esc(a.id) + '">Nhận lịch</button>' +
        '</div>' +
      '</div>'
    ).join('');
  }

  function render() {
    const appts = Appt.all();
    const rooms = DB.get('rooms', []);
    const today = Util.todayISO();

    const todayList = appts
      .filter((a) => a.maSale === user.id && a.trangThai === 'daNhan' && a.ngayGioChot && a.ngayGioChot.slice(0, 10) === today)
      .sort((x, y) => x.ngayGioChot.localeCompare(y.ngayGioChot));
    const pending = appts
      .filter((a) => a.trangThai === 'choNhan')
      .sort((x, y) => String(x.taoLuc).localeCompare(String(y.taoLuc)));

    stats(appts, rooms, todayList);
    $('today-list').innerHTML = todayHtml(todayList);
    $('pending-list').innerHTML = pendingHtml(pending);
    $('pending-more').hidden = pending.length <= 5;
    $('occupancy').innerHTML = Dash.occupancyHtml(rooms);
    $('room-map').innerHTML = Dash.mapHtml(rooms);
    UI.updatePending();
  }

  document.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-act]');
    if (!btn) return;
    const id = btn.dataset.id;
    let res;
    if (btn.dataset.act === 'claim') {
      res = SaleOps.claim(id, user.id);
      if (res.ok) {
        showMsg(true, 'Đã nhận lịch ' + esc(id) + '. Hãy gọi cho khách để chốt giờ ở mục <a href="lich-hen.html?tab=cuaToi">Lịch hẹn</a>.');
      }
    } else if (btn.dataset.act === 'report') {
      res = SaleOps.report(id, user.id);
      if (res.ok) showMsg(true, 'Đã báo chủ trọ: hôm nay có khách đến xem phòng (lịch ' + esc(id) + ').');
    }
    if (res && !res.ok) showMsg(false, esc(res.msg));
    render();
  });

  $('hello').textContent = 'Xin chào ' + user.hoTen + ', đây là việc cần làm của bạn hôm nay.';
  render();
})();

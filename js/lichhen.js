/* ===== lichhen.js =====
   khach/lich-hen.html: xem các lịch hẹn của mình, lọc theo trạng thái, hủy lịch. */
(function () {
  DB.init();
  const user = Auth.require('khach');
  if (!user) return;
  UI.header('lichhen', user);

  const $ = (id) => document.getElementById(id);
  const esc = Util.esc;
  const rooms = DB.get('rooms', []);
  const users = DB.get('users', []);
  const TABS = [['all', 'Tất cả'], ['choNhan', 'Chờ nhận'], ['daNhan', 'Đã nhận'], ['daDanXem', 'Đã dẫn xem'], ['huy', 'Đã hủy']];
  let filter = 'all';

  /* Lịch của khách đang đăng nhập, mới nhất lên đầu */
  function mine() {
    return Appt.all()
      .filter((a) => a.maKhach === user.id)
      .sort((a, b) => String(b.taoLuc).localeCompare(String(a.taoLuc)));
  }

  function roomLinks(ids) {
    return ids.map((rid) => {
      const r = rooms.find((x) => x.id === rid);
      return r ? '<a href="chi-tiet.html?id=' + encodeURIComponent(r.id) + '">' + esc(r.ten) + '</a>' : esc(Util.roomName(rid, rooms));
    }).join(', ');
  }

  function card(a) {
    const st = APPT_STATUS[a.trangThai] || { label: a.trangThai, chip: 'chip-cancel' };
    const slot = TIME_SLOTS[a.khungGio] ? TIME_SLOTS[a.khungGio].short : '';
    const sale = users.find((u) => u.id === a.maSale);
    const canCancel = a.trangThai === 'choNhan' || a.trangThai === 'daNhan';
    return '<article class="card appt">' +
      '<div class="appt-head"><strong>' + esc(a.id) + '</strong><span class="chip ' + st.chip + '">' + st.label + '</span></div>' +
      '<div class="appt-facts">' +
        '<div class="appt-fact"><small>Phòng</small><span>' + roomLinks(a.dsPhong) + '</span></div>' +
        '<div class="appt-fact"><small>Giờ bạn mong muốn</small><span>' + esc((slot + ' ' + Util.fmtDate(a.ngayMongMuon)).trim()) + '</span></div>' +
        '<div class="appt-fact"><small>Giờ đã chốt với sale</small><span>' + (a.ngayGioChot ? esc(Util.fmtDateTime(a.ngayGioChot)) : 'Chưa có') + '</span></div>' +
        '<div class="appt-fact"><small>Sale phụ trách</small><span>' + (sale ? esc(sale.hoTen) : 'Chưa có sale nhận') + '</span></div>' +
        (a.trangThai === 'daNhan' ? '<div class="appt-fact wide"><small>Địa chỉ xem phòng</small><span>' + SaleView.addressesHtml(a) + '</span></div>' : '') +
      '</div>' +
      (a.ghiChu ? '<div class="muted">Ghi chú của bạn: ' + esc(a.ghiChu) + '</div>' : '') +
      (canCancel ? '<div><button type="button" class="btn btn-ghost btn-cancel" data-id="' + esc(a.id) + '">Hủy lịch</button></div>' : '') +
    '</article>';
  }

  function render() {
    const all = mine();
    $('tabs').innerHTML = TABS.map((t) => {
      const n = t[0] === 'all' ? all.length : all.filter((a) => a.trangThai === t[0]).length;
      return '<button type="button" class="tab' + (filter === t[0] ? ' active' : '') + '" data-f="' + t[0] + '">' + t[1] + ' (' + n + ')</button>';
    }).join('');

    const list = filter === 'all' ? all : all.filter((a) => a.trangThai === filter);
    $('appt-list').innerHTML = list.length
      ? list.map(card).join('')
      : '<div class="card empty"><p>' + (all.length ? 'Không có lịch hẹn nào ở trạng thái này.' : 'Bạn chưa có lịch hẹn nào.') + '</p>' +
        '<a class="btn btn-primary" href="phong.html">Xem danh sách phòng</a></div>';
  }

  /* Thông báo sau khi vừa gửi yêu cầu đặt lịch (?moi=LH-xxxx) */
  const moi = new URLSearchParams(location.search).get('moi');
  if (moi && mine().some((a) => a.id === moi)) {
    $('banner').innerHTML = '<div class="notice">Đã gửi yêu cầu đặt lịch ' + esc(moi) + '. Nhân viên sale sẽ nhận lịch và gọi xác nhận giờ với bạn.</div>';
  }

  $('tabs').addEventListener('click', (e) => {
    const btn = e.target.closest('.tab');
    if (!btn) return;
    filter = btn.dataset.f;
    render();
  });

  $('appt-list').addEventListener('click', async (e) => {
    const btn = e.target.closest('.btn-cancel');
    if (!btn) return;
    if (!(await UI.confirm('Bạn chắc chắn muốn hủy lịch hẹn này?', { title: 'Hủy lịch hẹn', ok: 'Hủy lịch hẹn', cancel: 'Giữ lịch', danger: true }))) return;
    const list = Appt.all();
    const a = list.find((x) => x.id === btn.dataset.id && x.maKhach === user.id);
    if (a && (a.trangThai === 'choNhan' || a.trangThai === 'daNhan')) {
      a.trangThai = 'huy';
      if (Appt.save(list)) {
        const rooms = DB.get('rooms', []);
        Notify.add({ den: a.maSale ? ['chu', a.maSale] : ['chu', 'sale'], loai: 'lichhen', tieuDe: 'Khách hủy lịch ' + a.id,
          noiDung: user.hoTen + ' đã hủy lịch xem ' + a.dsPhong.map((rid) => Util.roomName(rid, rooms)).join(', ') + '.', link: 'lich-hen.html' });
        UI.toast('Đã hủy lịch hẹn ' + a.id + '.');
      } else {
        UI.toast('Chưa hủy được vì không lưu được dữ liệu. Lịch hẹn vẫn như cũ.', 'error');
      }
    } else {
      UI.toast('Lịch này không còn ở trạng thái có thể hủy.', 'error');
    }
    render();
  });

  render();
})();

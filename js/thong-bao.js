/* ===== thong-bao.js =====
   Trang Thông báo dùng chung cho chủ trọ, sale và cộng tác viên (chu/, sale/, ctv/ thong-bao.html).
   Vai trò lấy từ thuộc tính data-role của thẻ html. Có lọc theo loại, đánh dấu đã đọc, tự cập nhật khi tab khác thêm thông báo. */
(function () {
  DB.init();
  const role = document.documentElement.dataset.role;
  const user = Auth.require(role);
  if (!user) return;
  UI.staffHeader('thongbao', user);

  const $ = (id) => document.getElementById(id);
  const esc = Util.esc;

  /* Trang đích hợp lệ cho từng vai trò (thông báo lưu đường dẫn tương đối nên phải kiểm tra trước khi chuyển trang) */
  const PAGES = {
    chu: ['tong-quan', 'phong', 'hop-dong', 'hoa-don', 'lich-hen', 'khach-tiem-nang', 'sale', 'hoa-hong', 'bao-cao', 'nhat-ky', 'thong-bao', 'he-thong'],
    sale: ['tong-quan', 'phong', 'lich-hen', 'thu-nhap', 'thong-bao'],
    ctv: ['tong-quan', 'khach', 'thong-bao']
  };
  const safeLink = (l) => {
    const m = /^([a-z-]+)\.html$/.exec(l || '');
    return m && PAGES[role].indexOf(m[1]) >= 0 ? l : '';
  };

  const TYPES = {
    lichhen: { label: 'Lịch hẹn', icon: 'calendar' },
    phong: { label: 'Phòng', icon: 'rooms' },
    khach: { label: 'Khách', icon: 'lead' },
    hopdong: { label: 'Hợp đồng', icon: 'contract' },
    hoahong: { label: 'Hoa hồng', icon: 'coin' },
    khac: { label: 'Khác', icon: 'bell' }
  };
  const TABS = [['all', 'Tất cả'], ['unread', 'Chưa đọc'], ['lichhen', 'Lịch hẹn'], ['phong', 'Phòng'], ['khach', 'Khách'], ['khac', 'Khác']];
  let tab = 'all';

  const isRead = (n) => (n.docBoi || []).indexOf(user.id) >= 0;
  const typeOf = (n) => TYPES[n.loai] ? n.loai : 'khac';
  const inTab = (n, t) => t === 'all' || (t === 'unread' ? !isRead(n) : (t === 'khac' ? ['lichhen', 'phong', 'khach'].indexOf(typeOf(n)) < 0 : typeOf(n) === t));

  function ago(iso) {
    const t = new Date(iso).getTime();
    if (isNaN(t)) return '';
    const s = Math.max(0, Math.round((Date.now() - t) / 1000));
    if (s < 60) return 'Vừa xong';
    if (s < 3600) return Math.floor(s / 60) + ' phút trước';
    if (s < 86400) return Math.floor(s / 3600) + ' giờ trước';
    const d = new Date(t);
    const p = (x) => String(x).padStart(2, '0');
    const days = Math.floor(s / 86400);
    return (days === 1 ? 'Hôm qua' : p(d.getDate()) + '/' + p(d.getMonth() + 1) + '/' + d.getFullYear()) + ', ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }

  function render() {
    const all = Notify.forUser(user);
    const unread = all.filter((n) => !isRead(n)).length;
    $('count-text').textContent = all.length
      ? (unread ? unread + ' thông báo chưa đọc trên tổng ' + all.length + '.' : 'Bạn đã đọc hết ' + all.length + ' thông báo.')
      : 'Chưa có thông báo nào.';
    $('btn-read-all').disabled = unread === 0;
    $('tabs').innerHTML = TABS.map((t) => {
      const n = all.filter((x) => inTab(x, t[0])).length;
      return '<button type="button" class="tab' + (tab === t[0] ? ' active' : '') + '" data-tab="' + t[0] + '">' + t[1] + ' (' + n + ')</button>';
    }).join('');
    const list = all.filter((n) => inTab(n, tab));
    $('noti-list').innerHTML = list.length
      ? list.map((n) => {
          const ty = TYPES[typeOf(n)];
          const link = safeLink(n.link);
          const un = !isRead(n);
          const body = '<span class="noti-ico noti-' + typeOf(n) + '" aria-hidden="true">' + UI.icon(ty.icon, 20) + '</span>' +
            '<span class="noti-main"><strong>' + esc(n.tieuDe) + '</strong><span>' + esc(n.noiDung) + '</span>' +
            '<small>' + esc(ty.label) + ' · ' + esc(ago(n.luc)) + '</small></span>' +
            (un ? '<span class="noti-dot" title="Chưa đọc"><span class="sr-only">Chưa đọc</span></span>' : '');
          return '<div class="noti-item' + (un ? ' unread' : '') + '" data-id="' + esc(n.id) + '">' +
            (link
              ? '<a class="noti-body" href="' + esc(link) + '" data-id="' + esc(n.id) + '">' + body + '</a>'
              : '<div class="noti-body">' + body + '</div>') +
            (un ? '<button type="button" class="btn btn-ghost btn-sm" data-act="read" data-id="' + esc(n.id) + '">Đã đọc</button>' : '') +
          '</div>';
        }).join('')
      : '<p class="muted noti-empty">' + (tab === 'unread' ? 'Không còn thông báo chưa đọc.' : 'Chưa có thông báo nào trong mục này.') + '</p>';
    UI.updateNotif();
  }

  function mark(id) {
    if (!Notify.markRead(user, id)) {
      $('msg').innerHTML = '<div class="notice error" role="alert">Chưa đánh dấu đã đọc được vì không lưu được dữ liệu.</div>';
      return false;
    }
    $('msg').innerHTML = '';
    return true;
  }

  $('tabs').addEventListener('click', (e) => {
    const b = e.target.closest('.tab');
    if (!b) return;
    tab = b.dataset.tab;
    render();
  });
  $('btn-read-all').addEventListener('click', () => { if (mark('')) render(); });
  $('noti-list').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-act=read]');
    if (b) { if (mark(b.dataset.id)) render(); return; }
    const a = e.target.closest('a.noti-body');
    if (a) mark(a.dataset.id);                         // mở thông báo thì tự đánh dấu đã đọc rồi để trình duyệt chuyển trang
  });

  /* Tab khác (ví dụ khách vừa đặt lịch) thêm thông báo thì trang này tự cập nhật */
  window.addEventListener('storage', (e) => { if (e.key === 'pt_notifications') render(); });

  render();
})();

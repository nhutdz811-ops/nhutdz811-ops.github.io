/* ===== chu-lichhen.js =====
   chu/lich-hen.html: chủ trọ xem toàn bộ lịch hẹn của khách và sale (chỉ xem, sale tự xử lý lịch). */
(function () {
  DB.init();
  const user = Auth.require('chu');
  if (!user) return;
  UI.staffHeader('lichhen', user);

  const $ = (id) => document.getElementById(id);
  const esc = Util.esc;
  const TABS = [['homnay', 'Hôm nay'], ['sapToi', 'Sắp tới'], ['choNhan', 'Chờ sale nhận'], ['daDanXem', 'Đã dẫn xem'], ['huy', 'Đã hủy'], ['all', 'Tất cả']];
  const q = new URLSearchParams(location.search).get('loc');
  let tab = TABS.some((t) => t[0] === q) ? q : 'homnay';

  const day = (a) => (a.ngayGioChot ? a.ngayGioChot.slice(0, 10) : '');

  /* Lịch nào hiện ở tab nào */
  function inTab(a, key) {
    const today = Util.todayISO();
    switch (key) {
      case 'homnay':   return (a.trangThai === 'daNhan' || a.trangThai === 'daDanXem') && day(a) === today;
      case 'sapToi':   return a.trangThai === 'daNhan' && day(a) > today;
      case 'choNhan':  return a.trangThai === 'choNhan';
      case 'daDanXem': return a.trangThai === 'daDanXem';
      case 'huy':      return a.trangThai === 'huy';
      default:         return true;
    }
  }

  function matches(a) {
    const sale = $('f-sale').value;
    if (sale && a.maSale !== sale) return false;
    const kw = Util.norm($('f-q').value.trim());
    if (!kw) return true;
    const hay = Util.norm([SaleView.customerName(a), a.sdt, SaleView.roomNames(a), a.id].join(' '));
    return hay.indexOf(kw) >= 0;
  }

  function sorted(list, key) {
    const byTime = (x, y) => String(x.ngayGioChot || '').localeCompare(String(y.ngayGioChot || ''));
    if (key === 'homnay' || key === 'sapToi') return list.sort(byTime);
    return list.sort((x, y) => String(y.taoLuc).localeCompare(String(x.taoLuc)));       // mới nhất lên đầu
  }

  function reportChip(a) {
    if (a.trangThai !== 'daNhan' && a.trangThai !== 'daDanXem') return '—';
    if (!a.ngayGioChot) return 'Sale chưa chốt giờ';
    return a.daBaoChu
      ? '<span class="chip chip-done">Đã báo lúc ' + esc(Util.fmtClock(a.baoChuLuc)) + '</span>'
      : '<span class="chip chip-wait">Chưa báo</span>';
  }

  function card(a) {
    const st = APPT_STATUS[a.trangThai] || { label: a.trangThai, chip: 'chip-cancel' };
    return '<article class="card appt" data-id="' + esc(a.id) + '">' +
      '<div class="appt-head"><strong>' + esc(a.id) + ' · ' + esc(SaleView.customerName(a)) + '</strong>' +
        '<span class="chip ' + st.chip + '">' + st.label + '</span></div>' +
      '<div class="appt-facts">' +
        '<div class="appt-fact"><small>Điện thoại khách</small><span>' + SaleView.phoneLink(a) + '</span></div>' +
        '<div class="appt-fact"><small>Phòng muốn xem</small><span>' + esc(SaleView.roomNames(a)) + '</span></div>' +
        '<div class="appt-fact"><small>Giờ khách mong muốn</small><span>' + esc(SaleView.wish(a)) + '</span></div>' +
        '<div class="appt-fact"><small>Giờ đã chốt</small><span>' + (a.ngayGioChot ? esc(Util.fmtDateTime(a.ngayGioChot)) : 'Chưa chốt') + '</span></div>' +
        '<div class="appt-fact"><small>Sale phụ trách</small><span>' + esc(SaleView.saleName(a)) + '</span></div>' +
        '<div class="appt-fact"><small>Sale báo chủ</small><span>' + reportChip(a) + '</span></div>' +
        '<div class="appt-fact wide"><small>Địa chỉ nhà trọ</small><span>' + SaleView.addressesHtml(a) + '</span></div>' +
      '</div>' +
      (a.ghiChu ? '<div class="appt-note">Ghi chú của khách: ' + esc(a.ghiChu) + '</div>' : '') +
    '</article>';
  }

  function render() {
    const all = Appt.all().filter(matches);
    $('tabs').innerHTML = TABS.map((t) => {
      const n = all.filter((a) => inTab(a, t[0])).length;
      return '<button type="button" class="tab' + (tab === t[0] ? ' active' : '') + '" data-tab="' + t[0] + '">' + t[1] + ' (' + n + ')</button>';
    }).join('');
    const list = sorted(all.filter((a) => inTab(a, tab)), tab);
    const empty = {
      homnay: 'Hôm nay chưa có khách nào đã chốt giờ xem phòng.',
      sapToi: 'Chưa có lịch nào được chốt cho những ngày tới.',
      choNhan: 'Không có lịch nào đang chờ sale nhận.',
      daDanXem: 'Chưa có lịch nào đã dẫn xem.',
      huy: 'Không có lịch nào bị hủy.',
      all: 'Chưa có lịch hẹn nào.'
    }[tab];
    $('appt-list').innerHTML = list.length ? list.map(card).join('') : '<div class="card empty"><p>' + empty + '</p></div>';
    UI.updatePending();
  }

  $('f-sale').innerHTML = '<option value="">Tất cả</option>' +
    DB.get('users', []).filter((u) => u.vaiTro === 'sale')
      .map((u) => '<option value="' + esc(u.id) + '">' + esc(u.hoTen) + (u.khoa ? ' (đã khóa)' : '') + '</option>').join('');

  $('tabs').addEventListener('click', (e) => {
    const btn = e.target.closest('.tab');
    if (!btn) return;
    tab = btn.dataset.tab;
    render();
  });
  $('f-form').addEventListener('input', render);
  $('f-form').addEventListener('change', render);
  $('f-form').addEventListener('submit', (e) => e.preventDefault());

  render();
})();

/* ===== sale-lichhen.js =====
   sale/lich-hen.html: nhận lịch, chốt giờ với khách, báo chủ, cập nhật kết quả. */
(function () {
  DB.init();
  const user = Auth.require('sale');
  if (!user) return;
  UI.staffHeader('lichhen', user);

  const $ = (id) => document.getElementById(id);
  const esc = Util.esc;
  const TABS = [['choNhan', 'Chờ nhận'], ['cuaToi', 'Của tôi'], ['daDanXem', 'Đã dẫn xem'], ['huy', 'Đã hủy']];
  const q = new URLSearchParams(location.search).get('tab');
  let tab = TABS.some((t) => t[0] === q) ? q : 'choNhan';

  /* Lịch nào hiện ở tab nào. Sale chỉ thấy lịch chờ nhận (của mọi khách) và lịch của chính mình. */
  function inTab(a, key) {
    switch (key) {
      case 'choNhan':  return a.trangThai === 'choNhan';
      case 'cuaToi':   return a.trangThai === 'daNhan' && a.maSale === user.id;
      case 'daDanXem': return a.trangThai === 'daDanXem' && a.maSale === user.id;
      case 'huy':      return a.trangThai === 'huy' && a.maSale === user.id;
      default:         return false;
    }
  }

  function sorted(list, key) {
    const byCreated = (x, y) => String(x.taoLuc).localeCompare(String(y.taoLuc));
    if (key === 'choNhan') return list.sort(byCreated);                           // chờ lâu nhất lên đầu
    if (key === 'cuaToi') {
      return list.sort((x, y) => String(x.ngayGioChot || '9').localeCompare(String(y.ngayGioChot || '9')) || byCreated(x, y));
    }
    return list.sort((x, y) => byCreated(y, x));                                  // mới nhất lên đầu
  }

  function showMsg(ok, html) {
    $('msg').innerHTML = '<div class="notice' + (ok ? '' : ' error') + '" role="status">' + html + '</div>';
  }

  function actionsHtml(a) {
    const id = esc(a.id);
    if (a.trangThai === 'choNhan') {
      return '<div class="appt-actions"><button type="button" class="btn btn-primary" data-act="claim" data-id="' + id + '">Nhận lịch</button></div>';
    }
    if (a.trangThai === 'daNhan' && a.maSale === user.id) {
      const hasTime = !!a.ngayGioChot;
      const reported = !!a.daBaoChu;
      return '<div class="time-form">' +
          '<div class="field"><label for="t-' + id + '">Giờ chốt với khách</label>' +
          '<input class="input in-time" id="t-' + id + '" type="datetime-local" min="' + Util.nowLocal() + '" value="' + esc(a.ngayGioChot || '') + '"></div>' +
          '<button type="button" class="btn btn-outline" data-act="time" data-id="' + id + '">Lưu giờ chốt</button>' +
        '</div>' +
        '<div class="appt-actions">' +
          (reported
            ? '<span class="chip chip-done">Đã báo chủ lúc ' + esc(Util.fmtClock(a.baoChuLuc)) + '</span>'
            : '<button type="button" class="btn btn-primary" data-act="report" data-id="' + id + '"' + (hasTime ? '' : ' disabled') + '>Báo chủ</button>' +
              (hasTime ? '' : '<span class="help">Chốt giờ với khách rồi mới báo chủ được.</span>')) +
          '<button type="button" class="btn btn-ghost" data-act="done" data-id="' + id + '"' + (hasTime ? '' : ' disabled') + '>Đã dẫn xem</button>' +
          '<button type="button" class="btn btn-ghost" data-act="cancel" data-id="' + id + '">Hủy lịch</button>' +
        '</div>';
    }
    return '';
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
        '<div class="appt-fact wide"><small>Địa chỉ nhà trọ</small><span>' + SaleView.addressesHtml(a) + '</span></div>' +
      '</div>' +
      (a.ghiChu ? '<div class="appt-note">Ghi chú của khách: ' + esc(a.ghiChu) + '</div>' : '') +
      actionsHtml(a) +
    '</article>';
  }

  function render() {
    const all = Appt.all();
    $('tabs').innerHTML = TABS.map((t) => {
      const n = all.filter((a) => inTab(a, t[0])).length;
      return '<button type="button" class="tab' + (tab === t[0] ? ' active' : '') + '" data-tab="' + t[0] + '">' + t[1] + ' (' + n + ')</button>';
    }).join('');

    const list = sorted(all.filter((a) => inTab(a, tab)), tab);
    const empty = {
      choNhan: 'Hiện không có lịch nào đang chờ nhận.',
      cuaToi: 'Bạn chưa nhận lịch nào. Sang tab Chờ nhận để nhận lịch.',
      daDanXem: 'Bạn chưa dẫn khách nào đi xem.',
      huy: 'Không có lịch nào bị hủy.'
    }[tab];
    $('appt-list').innerHTML = list.length ? list.map(card).join('') : '<div class="card empty"><p>' + empty + '</p></div>';
    UI.updatePending();
  }

  $('tabs').addEventListener('click', (e) => {
    const btn = e.target.closest('.tab');
    if (!btn) return;
    tab = btn.dataset.tab;
    $('msg').innerHTML = '';
    render();
  });

  $('appt-list').addEventListener('click', async (e) => {
    const btn = e.target.closest('button[data-act]');
    if (!btn || btn.disabled) return;
    const id = btn.dataset.id;
    let res;
    switch (btn.dataset.act) {
      case 'claim':
        res = SaleOps.claim(id, user.id);
        if (res.ok) {
          tab = 'cuaToi';
          showMsg(true, 'Đã nhận lịch ' + esc(id) + '. Hãy gọi cho khách để chốt giờ rồi bấm "Lưu giờ chốt".');
        }
        break;
      case 'time': {
        const input = btn.closest('.appt').querySelector('.in-time');
        res = SaleOps.setTime(id, user.id, input.value);
        if (res.ok) showMsg(true, res.unchanged ? 'Giờ chốt không thay đổi.' : 'Đã lưu giờ chốt cho lịch ' + esc(id) + '. Khách sẽ thấy giờ này trong mục Lịch hẹn của họ.');
        break;
      }
      case 'report':
        res = SaleOps.report(id, user.id);
        if (res.ok) showMsg(true, 'Đã báo chủ trọ: có khách đến xem phòng (lịch ' + esc(id) + ').');
        break;
      case 'done':
        if (!(await UI.confirm('Xác nhận đã dẫn khách đi xem phòng?', { title: 'Đã dẫn khách xem', ok: 'Xác nhận' }))) return;
        res = SaleOps.finish(id, user.id);
        if (res.ok) showMsg(true, 'Đã chuyển lịch ' + esc(id) + ' sang "Đã dẫn xem".');
        break;
      case 'cancel':
        if (!(await UI.confirm('Bạn chắc chắn muốn hủy lịch hẹn này?', { title: 'Hủy lịch hẹn', ok: 'Hủy lịch hẹn', cancel: 'Giữ lịch', danger: true }))) return;
        res = SaleOps.cancel(id, user.id);
        if (res.ok) showMsg(true, 'Đã hủy lịch ' + esc(id) + '.');
        break;
      default:
        return;
    }
    if (res && !res.ok) showMsg(false, esc(res.msg));
    render();
  });

  render();
})();

/* ===== ctv-khach.js =====
   ctv/khach.html: cộng tác viên nhập và theo dõi khách mình giới thiệu. Chỉ thấy và sửa khách của chính mình.
   Khách đã thuê hoặc có hợp đồng thì chỉ xem. Chủ trọ cập nhật trạng thái "đã đi xem" và "đã thuê" khi có lịch xem và hợp đồng. */
(function () {
  DB.init();
  const user = Auth.require('ctv');
  if (!user) return;
  UI.staffHeader('khach', user);

  const $ = (id) => document.getElementById(id);
  const esc = Util.esc;
  const TABS = [['all', 'Tất cả'], ['moi', 'Mới'], ['daLienHe', 'Đã liên hệ'], ['daXem', 'Đã đi xem'], ['daThue', 'Đã thuê'], ['huy', 'Không thuê']];
  let tab = 'all';
  let editingId = null;

  const mine = () => Lead.all().filter((l) => l.maCtv === user.id);
  const fmtDay = (iso) => { const d = new Date(iso); return isNaN(d.getTime()) ? '' : Util.fmtDate(d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0')); };
  const showMsg = (ok, text) => { $('msg').innerHTML = '<div class="notice' + (ok ? '' : ' error') + '" role="' + (ok ? 'status' : 'alert') + '">' + esc(text) + '</div>'; };
  const fact = (label, html, wide) => '<div class="appt-fact' + (wide ? ' wide' : '') + '"><small>' + label + '</small><span>' + html + '</span></div>';
  /* Mọi thao tác kiểm tra lại quyền sở hữu trước khi gọi Lead.*, vì dữ liệu có thể vừa được chủ trọ đổi người phụ trách */
  const ownLead = (id) => { const l = Lead.find(id); return l && l.maCtv === user.id ? l : null; };

  function card(l) {
    const st = LEAD_STATUS[l.trangThai] || LEAD_STATUS.moi;
    const open = l.trangThai === 'moi' || l.trangThai === 'daLienHe' || l.trangThai === 'daXem';
    const btn = (act, label, cls) => '<button type="button" class="btn ' + (cls || 'btn-outline') + '" data-act="' + act + '" data-id="' + esc(l.id) + '">' + label + '</button>';
    const hh = l.maHopDong ? Commission.all().find((x) => x.maHopDong === l.maHopDong && x.maNguoi === user.id) : null;
    return '<article class="card lead" data-id="' + esc(l.id) + '">' +
      '<div class="appt-head"><strong>' + esc(l.ten) + '</strong><span class="chips"><span class="chip ' + st.chip + '">' + st.label + '</span></span></div>' +
      '<div class="appt-facts">' +
        fact('Số điện thoại', '<a href="tel:' + esc(l.sdt) + '">' + esc(l.sdt) + '</a>') +
        fact('Nhu cầu', esc(l.nhuCau || 'Chưa ghi'), true) +
        fact('Ngày thêm', esc(fmtDay(l.taoLuc))) +
        (hh ? fact('Hoa hồng', '<b>' + esc(Util.money(hh.soTien)) + '</b> · ' + (hh.trangThai === 'daTra' ? 'đã nhận' : 'chờ chủ trả')) : '') +
      '</div>' +
      (l.ghiChu ? '<div class="appt-note">Ghi chú: ' + esc(l.ghiChu) + '</div>' : '') +
      '<div class="appt-actions">' +
        (l.trangThai === 'moi' ? btn('st-daLienHe', 'Đã liên hệ', 'btn-primary') : '') +
        (open ? btn('st-huy', 'Không thuê', 'btn-ghost') : '') +
        (l.trangThai === 'huy' ? btn('st-moi', 'Mở lại') : '') +
        (l.trangThai !== 'daThue' ? btn('edit', 'Sửa', 'btn-ghost') : '') +
        (l.trangThai === 'moi' ? '<button type="button" class="btn btn-ghost btn-danger" data-act="delete" data-id="' + esc(l.id) + '" aria-label="Xóa khách ' + esc(l.ten) + '">Xóa</button>' : '') +
      '</div>' +
    '</article>';
  }

  function render() {
    const all = mine();
    $('tabs').innerHTML = TABS.map((t) => '<button type="button" class="tab' + (tab === t[0] ? ' active' : '') + '" data-tab="' + t[0] + '">' + t[1] + ' (' + all.filter((l) => t[0] === 'all' || l.trangThai === t[0]).length + ')</button>').join('');
    const list = all.filter((l) => tab === 'all' || l.trangThai === tab).sort((a, b) => String(b.taoLuc).localeCompare(String(a.taoLuc)));
    $('count-text').textContent = all.length ? all.length + ' khách bạn đã giới thiệu' : 'Bạn chưa có khách nào';
    $('lead-list').innerHTML = list.length
      ? list.map(card).join('')
      : '<div class="card empty"><p>' + (all.length ? 'Không có khách nào ở mục này.' : 'Bấm "Thêm khách" để nhập khách đầu tiên, hoặc gửi link giới thiệu ở trang Tổng quan.') + '</p></div>';
  }

  const dlg = $('dlg');
  const openDlg = () => { if (typeof dlg.showModal === 'function') dlg.showModal(); else dlg.setAttribute('open', ''); };
  const closeDlg = () => { if (typeof dlg.close === 'function') dlg.close(); else dlg.removeAttribute('open'); };

  function openForm(id) {
    const l = id ? ownLead(id) : null;
    if (id && !l) { showMsg(false, 'Khách này không còn thuộc danh sách của bạn.'); render(); return; }
    editingId = id;
    $('dlg-title').textContent = l ? 'Sửa khách' : 'Thêm khách';
    $('l-error').textContent = '';
    $('l-ten').value = l ? l.ten : '';
    $('l-sdt').value = l ? l.sdt : '';
    $('l-nhucau').value = l ? l.nhuCau : '';
    $('l-ghichu').value = l ? l.ghiChu : '';
    openDlg();
    $('l-ten').focus();
  }

  $('btn-add').addEventListener('click', () => openForm(null));
  $('dlg-close').addEventListener('click', closeDlg);
  $('dlg-cancel').addEventListener('click', closeDlg);
  $('form-lead').addEventListener('submit', (e) => {
    e.preventDefault();
    const d = { ten: $('l-ten').value, sdt: $('l-sdt').value, nhuCau: $('l-nhucau').value, ghiChu: $('l-ghichu').value };
    let res;
    if (editingId) {
      const l = ownLead(editingId);
      if (!l) { $('l-error').textContent = 'Khách này không còn thuộc danh sách của bạn.'; return; }
      res = Lead.update(editingId, d);       // giữ nguyên nguồn khách
    } else {
      res = Lead.create(Object.assign(d, { nguon: 'ctv' }), { maCtv: user.id, maPhuTrach: user.id });
      if (res.ok) {
        Audit.log('khach', 'CTV thêm khách', res.lead.id + ' · ' + res.lead.ten, user.hoTen);
        Notify.add({ den: ['chu'], loai: 'khach', tieuDe: 'CTV ' + user.hoTen + ' thêm khách mới', noiDung: res.lead.ten + ' (' + res.lead.sdt + ')' + (res.lead.nhuCau ? ': ' + res.lead.nhuCau : '') + '.', link: 'khach-tiem-nang.html' });
      } else if (res.dup) {
        /* Không tiết lộ khách của người khác: chỉ nói rõ khi khách đó là của chính CTV này */
        res.msg = res.dup.maCtv === user.id
          ? 'Khách này đã có trong danh sách của bạn (' + res.dup.ten + ').'
          : 'Số điện thoại này đã có trong hệ thống nên không thêm lại được. Khách thuộc về người đã đưa vào trước, hoa hồng không ghi cho bạn.';
      }
    }
    if (!res.ok) { $('l-error').textContent = res.msg; return; }
    closeDlg();
    showMsg(true, editingId ? 'Đã cập nhật khách.' : 'Đã thêm khách ' + res.lead.ten + '. Chủ trọ đã nhận được thông báo.');
    render();
  });

  $('lead-list').addEventListener('click', async (e) => {
    const b = e.target.closest('button[data-act]');
    if (!b) return;
    const id = b.dataset.id, act = b.dataset.act;
    const l = ownLead(id);
    if (!l) { showMsg(false, 'Khách này không còn thuộc danh sách của bạn.'); render(); return; }
    if (act === 'edit') { openForm(id); return; }
    if (act.indexOf('st-') === 0) {
      const res = Lead.setStatus(id, act.slice(3));
      showMsg(res.ok, res.ok ? 'Đã đổi trạng thái khách thành "' + LEAD_STATUS[act.slice(3)].label + '".' : res.msg);
      render();
    } else if (act === 'delete') {
      if (l.trangThai !== 'moi') { showMsg(false, 'Chỉ xóa được khách mới thêm, chưa liên hệ.'); return; }
      if (Appt.all().some((a) => a.sdt === l.sdt)) { showMsg(false, 'Khách này đã đặt lịch xem phòng nên không xóa được.'); return; }
      if (!(await UI.confirm('Xóa khách ' + l.ten + ' khỏi danh sách của bạn?', { title: 'Xóa khách', ok: 'Xóa khách', danger: true }))) return;
      const again = ownLead(id);
      if (!again) { showMsg(false, 'Khách này không còn thuộc danh sách của bạn.'); render(); return; }
      const res = Lead.remove(id);
      showMsg(res.ok, res.ok ? 'Đã xóa khách ' + l.ten + '.' : res.msg);
      render();
    }
  });
  $('tabs').addEventListener('click', (e) => { const b = e.target.closest('.tab'); if (!b) return; tab = b.dataset.tab; render(); });
  window.addEventListener('storage', (e) => { if (e.key === 'pt_leads') render(); });

  render();
})();

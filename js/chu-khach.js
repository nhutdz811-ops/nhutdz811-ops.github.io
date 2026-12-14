/* ===== chu-khach.js =====
   chu/khach-tiem-nang.html: chủ trọ quản lý khách tiềm năng (lead): thêm, sửa, đổi trạng thái, giao cho cộng tác viên,
   chuyển sang lập hợp đồng. Khách tự đăng ký, đặt lịch, gửi form liên hệ hoặc do cộng tác viên nhập đều vào đây. */
(function () {
  DB.init();
  const user = Auth.require('chu');
  if (!user) return;
  UI.staffHeader('khach', user);

  const $ = (id) => document.getElementById(id);
  const esc = Util.esc;
  const TABS = [['all', 'Tất cả'], ['moi', 'Mới'], ['daLienHe', 'Đã liên hệ'], ['daXem', 'Đã đi xem'], ['daThue', 'Đã thuê'], ['huy', 'Không thuê']];
  const params = new URLSearchParams(location.search);
  let tab = TABS.some((t) => t[0] === params.get('loc')) ? params.get('loc') : 'all';
  let editingId = null;

  const users = () => DB.get('users', []);
  const ctvs = () => users().filter((u) => u.vaiTro === 'ctv').sort((a, b) => a.hoTen.localeCompare(b.hoTen, 'vi'));
  const nameOf = (uid) => { const u = users().find((x) => x.id === uid); return u ? u.hoTen + (u.khoa ? ' (đã khóa)' : '') : ''; };
  const fmtDay = (iso) => { const d = new Date(iso); return isNaN(d.getTime()) ? '' : Util.fmtDate(d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0')); };

  function showMsg(ok, text) {
    $('msg').innerHTML = '<div class="notice' + (ok ? '' : ' error') + '" role="' + (ok ? 'status' : 'alert') + '">' + esc(text) + '</div>';
  }

  /* ----- Số liệu ----- */
  function stats(all) {
    const n = (st) => all.filter((l) => l.trangThai === st).length;
    const rented = n('daThue');
    const closed = rented + n('huy');
    const rate = all.length ? Math.round(rented / all.length * 100) : 0;
    $('stats').innerHTML =
      UI.statBox('Tổng số khách', all.length, 'Từ mọi nguồn', 'lead', false) +
      UI.statBox('Chờ liên hệ', n('moi'), n('moi') ? 'Cần gọi sớm' : 'Không có khách chờ', 'phone', n('moi') > 0) +
      UI.statBox('Đã đi xem', n('daXem'), 'Đang cân nhắc', 'calcheck', false) +
      UI.statBox('Đã thuê', rented, 'Tỷ lệ thuê ' + rate + '% (' + closed + ' khách đã có kết quả)', 'contract', false);
  }

  function card(l) {
    const st = LEAD_STATUS[l.trangThai] || LEAD_STATUS.moi;
    const open = l.trangThai !== 'daThue' && l.trangThai !== 'huy';
    const appts = Appt.all().filter((a) => a.sdt === l.sdt);
    const btn = (act, label, cls) => '<button type="button" class="btn ' + (cls || 'btn-outline') + '" data-act="' + act + '" data-id="' + esc(l.id) + '">' + label + '</button>';
    const ctvOpts = '<option value="">Chưa giao cho CTV</option>' + ctvs().filter((u) => !u.khoa || u.id === l.maCtv)
      .map((u) => '<option value="' + esc(u.id) + '"' + (u.id === l.maCtv ? ' selected' : '') + '>' + esc(u.hoTen) + '</option>').join('');
    return '<article class="card lead" data-id="' + esc(l.id) + '">' +
      '<div class="appt-head"><strong>' + esc(l.id) + ' · ' + esc(l.ten) + '</strong>' +
        '<span class="chips"><span class="chip ' + st.chip + '">' + st.label + '</span><span class="chip chip-code">' + esc(LEAD_SOURCES[l.nguon] || l.nguon) + '</span></span></div>' +
      '<div class="appt-facts">' +
        fact('Số điện thoại', '<a href="tel:' + esc(l.sdt) + '">' + esc(l.sdt) + '</a>') +
        fact('Nhu cầu', esc(l.nhuCau || 'Chưa ghi'), true) +
        fact('Người phụ trách', l.maCtv ? esc(nameOf(l.maCtv)) + ' (CTV)' : (l.maPhuTrach ? esc(nameOf(l.maPhuTrach)) : 'Chủ trọ')) +
        fact('Tạo lúc', esc(fmtDay(l.taoLuc))) +
        fact('Hoạt động', (l.maKhach ? 'Có tài khoản web' : 'Chưa có tài khoản') + ' · ' + appts.length + ' lịch hẹn') +
        (l.maHopDong ? fact('Hợp đồng', '<a href="hop-dong.html?q=' + encodeURIComponent(l.maHopDong) + '">' + esc(l.maHopDong) + '</a>') : '') +
      '</div>' +
      (l.ghiChu ? '<div class="appt-note">Ghi chú: ' + esc(l.ghiChu) + '</div>' : '') +
      '<div class="appt-actions">' +
        (open ? (l.trangThai === 'moi' ? btn('st-daLienHe', 'Đã liên hệ', 'btn-primary') : '') +
                (l.trangThai !== 'daXem' ? btn('st-daXem', 'Đã đi xem') : '') +
                '<a class="btn btn-primary" href="hop-dong.html?khach=' + encodeURIComponent(l.id) + '">Lập hợp đồng</a>' +
                btn('st-huy', 'Không thuê', 'btn-ghost')
              : (l.trangThai === 'huy' ? btn('st-moi', 'Mở lại', 'btn-outline') : '')) +
        btn('edit', 'Sửa', 'btn-ghost') +
        (l.trangThai !== 'daThue' ? '<label class="inline-select"><span class="sr-only">Giao cho cộng tác viên</span><select class="select" data-act="assign" data-id="' + esc(l.id) + '" aria-label="Giao ' + esc(l.ten) + ' cho cộng tác viên">' + ctvOpts + '</select></label>' : '') +
        (l.trangThai !== 'daThue' ? '<button type="button" class="btn btn-ghost btn-danger" data-act="delete" data-id="' + esc(l.id) + '" aria-label="Xóa khách ' + esc(l.ten) + '">Xóa</button>' : '') +
      '</div>' +
    '</article>';
  }
  const fact = (label, html, wide) => '<div class="appt-fact' + (wide ? ' wide' : '') + '"><small>' + label + '</small><span>' + html + '</span></div>';

  function fillFilters() {
    $('f-nguon').innerHTML = '<option value="">Tất cả nguồn</option>' + Object.keys(LEAD_SOURCES).map((k) => '<option value="' + k + '">' + esc(LEAD_SOURCES[k]) + '</option>').join('');
    const cur = $('f-ctv').value;
    $('f-ctv').innerHTML = '<option value="">Tất cả mọi người</option><option value="none">Chủ trọ (chưa giao)</option>' + ctvs().map((u) => '<option value="' + esc(u.id) + '">' + esc(u.hoTen) + '</option>').join('');
    $('f-ctv').value = cur;
  }

  function render() {
    const all = Lead.all();
    stats(all);
    const kw = Util.norm($('f-q').value.trim());
    const src = $('f-nguon').value, who = $('f-ctv').value;
    const byFilter = all.filter((l) => (!kw || Util.norm([l.ten, l.sdt, l.nhuCau, l.id].join(' ')).indexOf(kw) >= 0) &&
      (!src || l.nguon === src) && (!who || (who === 'none' ? !l.maCtv : l.maCtv === who)));
    $('tabs').innerHTML = TABS.map((t) =>
      '<button type="button" class="tab' + (tab === t[0] ? ' active' : '') + '" data-tab="' + t[0] + '">' + t[1] + ' (' + byFilter.filter((l) => t[0] === 'all' || l.trangThai === t[0]).length + ')</button>').join('');
    const list = byFilter.filter((l) => tab === 'all' || l.trangThai === tab)
      .sort((a, b) => String(b.taoLuc).localeCompare(String(a.taoLuc)));
    $('count-text').textContent = all.length ? all.length + ' khách trong danh sách' : 'Chưa có khách nào';
    $('lead-list').innerHTML = list.length
      ? list.map(card).join('')
      : '<div class="card empty"><p>' + (all.length ? 'Không có khách nào phù hợp bộ lọc.' : 'Chưa có khách tiềm năng. Khách đăng ký, đặt lịch hoặc gửi form liên hệ trên web sẽ tự xuất hiện ở đây.') + '</p></div>';
    UI.updatePending();
  }

  /* ----- Form thêm / sửa ----- */
  const dlg = $('dlg');
  const openDlg = () => { if (typeof dlg.showModal === 'function') dlg.showModal(); else dlg.setAttribute('open', ''); };
  const closeDlg = () => { if (typeof dlg.close === 'function') dlg.close(); else dlg.removeAttribute('open'); };

  function openForm(id) {
    editingId = id;
    const l = id ? Lead.find(id) : null;
    $('dlg-title').textContent = l ? 'Sửa khách ' + l.id : 'Thêm khách';
    $('l-error').textContent = '';
    $('l-nguon').innerHTML = Object.keys(LEAD_SOURCES).map((k) => '<option value="' + k + '">' + esc(LEAD_SOURCES[k]) + '</option>').join('');
    $('l-ctv').innerHTML = '<option value="">Chưa giao</option>' + ctvs().filter((u) => !u.khoa || (l && u.id === l.maCtv)).map((u) => '<option value="' + esc(u.id) + '">' + esc(u.hoTen) + '</option>').join('');
    $('l-ten').value = l ? l.ten : '';
    $('l-sdt').value = l ? l.sdt : '';
    $('l-nhucau').value = l ? l.nhuCau : '';
    $('l-nguon').value = l ? l.nguon : 'tructiep';
    $('l-ctv').value = l ? (l.maCtv || '') : '';
    $('l-ctv').disabled = !!(l && l.trangThai === 'daThue');
    $('l-ghichu').value = l ? l.ghiChu : '';
    openDlg();
    $('l-ten').focus();
  }

  $('btn-add').addEventListener('click', () => openForm(null));
  $('dlg-close').addEventListener('click', closeDlg);
  $('dlg-cancel').addEventListener('click', closeDlg);
  $('form-lead').addEventListener('submit', (e) => {
    e.preventDefault();
    const d = { ten: $('l-ten').value, sdt: $('l-sdt').value, nhuCau: $('l-nhucau').value, nguon: $('l-nguon').value, ghiChu: $('l-ghichu').value };
    const ctv = $('l-ctv').value || null;
    let res;
    if (editingId) {
      res = Lead.update(editingId, d);
      if (res.ok && !$('l-ctv').disabled) { const a = Lead.assign(editingId, ctv); if (!a.ok) res = a; }
    } else {
      res = Lead.create(d, ctv ? { maCtv: ctv, maPhuTrach: ctv } : {});
      if (res.ok) {
        Audit.log('khach', 'Thêm khách', res.lead.id + ' · ' + res.lead.ten, 'Nguồn ' + LEAD_SOURCES[res.lead.nguon]);
        if (ctv) Notify.add({ den: [ctv], loai: 'khach', tieuDe: 'Chủ trọ giao khách cho bạn', noiDung: res.lead.ten + ' (' + res.lead.sdt + ') vừa được giao cho bạn theo dõi.', link: 'khach.html' });
      }
    }
    if (!res.ok) { $('l-error').textContent = res.msg; return; }
    closeDlg();
    showMsg(true, editingId ? 'Đã cập nhật khách ' + editingId + '.' : 'Đã thêm khách ' + res.lead.id + ' (' + res.lead.ten + ').');
    render();
  });

  /* ----- Nút trong danh sách ----- */
  $('lead-list').addEventListener('click', async (e) => {
    const b = e.target.closest('button[data-act]');
    if (!b) return;
    const id = b.dataset.id, act = b.dataset.act;
    if (act === 'edit') { openForm(id); return; }
    if (act.indexOf('st-') === 0) {
      const res = Lead.setStatus(id, act.slice(3));
      showMsg(res.ok, res.ok ? 'Đã đổi trạng thái khách ' + id + ' thành "' + LEAD_STATUS[act.slice(3)].label + '".' : res.msg);
      render();
    } else if (act === 'delete') {
      const l = Lead.find(id);
      if (!l) return;
      if (!(await UI.confirm('Xóa khách ' + l.id + ' (' + l.ten + ') khỏi danh sách? Việc này không hoàn tác được.', { title: 'Xóa khách', ok: 'Xóa khách', danger: true }))) return;
      const res = Lead.remove(id);
      showMsg(res.ok, res.ok ? 'Đã xóa khách ' + id + '.' : res.msg);
      render();
    }
  });
  $('lead-list').addEventListener('change', (e) => {
    const s = e.target.closest('select[data-act=assign]');
    if (!s) return;
    const res = Lead.assign(s.dataset.id, s.value || null);
    showMsg(res.ok, res.ok ? (s.value ? 'Đã giao khách ' + s.dataset.id + ' cho ' + nameOf(s.value) + '.' : 'Đã bỏ giao khách ' + s.dataset.id + '.') : res.msg);
    render();
  });
  $('tabs').addEventListener('click', (e) => {
    const b = e.target.closest('.tab');
    if (!b) return;
    tab = b.dataset.tab;
    render();
  });
  $('f-form').addEventListener('input', render);
  $('f-form').addEventListener('submit', (e) => { e.preventDefault(); render(); });
  window.addEventListener('storage', (e) => { if (e.key === 'pt_leads') render(); });

  fillFilters();
  if (params.get('q')) $('f-q').value = params.get('q');
  render();
})();

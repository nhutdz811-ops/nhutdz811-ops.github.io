/* ===== chu-sale.js =====
   chu/sale.html: chủ trọ tạo, sửa, khóa và xóa tài khoản sale và cộng tác viên (CTV).
   Khóa một sale thì lịch họ đang xử lý được trả về danh sách chờ để sale khác nhận.
   Mọi thao tác ghi nhiều bảng dùng DB.setMany (cùng lưu hoặc không đổi gì) và đều kiểm tra kết quả lưu. */
(function () {
  DB.init();
  const user = Auth.require('chu');
  if (!user) return;
  UI.staffHeader('sale', user);

  const $ = (id) => document.getElementById(id);
  const esc = Util.esc;
  const dlg = $('dlg');
  let editingId = null;

  const staff = () => DB.get('users', []).filter((u) => u.vaiTro === 'sale' || u.vaiTro === 'ctv')
    .sort((a, b) => (a.vaiTro === b.vaiTro ? 0 : a.vaiTro === 'sale' ? -1 : 1));

  function showMsg(ok, text) {
    $('msg').innerHTML = '<div class="notice' + (ok ? '' : ' error') + '" role="status">' + esc(text) + '</div>';
  }

  function statsOf(u, appts) {
    const mine = appts.filter((a) => a.maSale === u.id);
    const today = Util.todayISO();
    return {
      total: mine.length,
      doing: mine.filter((a) => a.trangThai === 'daNhan').length,
      today: mine.filter((a) => (a.trangThai === 'daNhan' || a.trangThai === 'daDanXem') && a.ngayGioChot && a.ngayGioChot.slice(0, 10) === today).length,
      done: mine.filter((a) => a.trangThai === 'daDanXem').length,
      cancelled: mine.filter((a) => a.trangThai === 'huy').length
    };
  }

  function card(u, appts, leads, contracts, comms) {
    const initials = u.hoTen.trim().split(/\s+/).slice(-1)[0].charAt(0).toUpperCase();
    const isCtv = u.vaiTro === 'ctv';
    let stats;
    if (isCtv) {
      const myLeads = leads.filter((l) => l.maCtv === u.id || l.maPhuTrach === u.id);
      const t = Commission.totals(comms.filter((c) => c.maNguoi === u.id));
      stats = '<span><b>' + myLeads.length + '</b> khách</span><span><b>' + myLeads.filter((l) => l.trangThai === 'daThue').length + '</b> đã thuê</span>' +
        '<span><b>' + contracts.filter((c) => c.maNguoiDan === u.id).length + '</b> hợp đồng</span><span><b>' + Util.moneyShort(t.unpaid) + '</b> hoa hồng chưa trả</span>';
    } else {
      const s = statsOf(u, appts);
      stats = '<span><b>' + s.doing + '</b> đang xử lý</span><span><b>' + s.today + '</b> hôm nay</span>' +
        '<span><b>' + s.done + '</b> đã dẫn xem</span><span><b>' + s.cancelled + '</b> đã hủy</span>';
    }
    return '<article class="card srow' + (u.khoa ? ' locked' : '') + '" data-id="' + esc(u.id) + '">' +
      '<span class="avatar" aria-hidden="true">' + esc(initials) + '</span>' +
      '<div class="srow-info">' +
        '<div class="fav-name">' + esc(u.hoTen) + ' <span class="chip ' + (isCtv ? 'chip-wait' : 'chip-free') + '">' + (isCtv ? 'Cộng tác viên' : 'Sale') + '</span> ' +
          '<span class="chip ' + (u.khoa ? 'chip-cancel' : 'chip-done') + '">' + (u.khoa ? 'Đã khóa' : 'Đang hoạt động') + '</span></div>' +
        '<div class="muted">Điện thoại đăng nhập: <a href="tel:' + esc(u.sdt) + '">' + esc(u.sdt) + '</a>' + (isCtv && u.maGioiThieu ? ' · Mã giới thiệu: <b>' + esc(u.maGioiThieu) + '</b>' : '') + '</div>' +
        '<div class="srow-stats">' + stats + '</div>' +
      '</div>' +
      '<div class="srow-actions">' +
        '<button type="button" class="btn btn-outline" data-act="edit" data-id="' + esc(u.id) + '">Sửa</button>' +
        '<button type="button" class="btn btn-ghost" data-act="lock" data-id="' + esc(u.id) + '">' + (u.khoa ? 'Mở khóa' : 'Khóa') + '</button>' +
        '<button type="button" class="btn btn-ghost btn-danger" data-act="delete" data-id="' + esc(u.id) + '" aria-label="Xóa tài khoản ' + esc(u.hoTen) + '">Xóa</button>' +
      '</div>' +
    '</article>';
  }

  function render() {
    const list = staff();
    const appts = Appt.all(), leads = Lead.all(), contracts = Lease.all(), comms = Commission.all();
    const locked = list.filter((u) => u.khoa).length;
    const nSale = list.filter((u) => u.vaiTro === 'sale').length;
    $('count-text').textContent = nSale + ' sale · ' + (list.length - nSale) + ' cộng tác viên' + (locked ? ' · ' + locked + ' đang khóa' : '');
    $('sale-list').innerHTML = list.length
      ? list.map((u) => card(u, appts, leads, contracts, comms)).join('')
      : '<div class="card empty"><p>Chưa có tài khoản sale hoặc cộng tác viên nào. Bấm "Tạo tài khoản" để thêm.</p></div>';
    UI.updatePending();
  }

  /* ----- Hộp thoại tạo / sửa ----- */
  function openForm(id) {
    editingId = id;
    const u = id ? staff().find((x) => x.id === id) : null;
    $('dlg-title').textContent = u ? 'Sửa tài khoản ' + u.hoTen : 'Tạo tài khoản';
    $('s-vaitro').value = u ? u.vaiTro : 'sale';
    $('s-vaitro').disabled = !!u;
    $('s-ten').value = u ? u.hoTen : '';
    $('s-sdt').value = u ? u.sdt : '';
    $('s-mk').value = '';
    $('s-mk-label').textContent = u ? 'Mật khẩu mới (để trống nếu không đổi)' : 'Mật khẩu';
    $('s-mk-help').textContent = u
      ? 'Nhập nếu muốn đặt lại mật khẩu cho nhân viên, ít nhất 6 ký tự.'
      : 'Ít nhất 6 ký tự. Hãy gửi mật khẩu này cho nhân viên. Hệ thống chỉ lưu bản mã hóa, sau này không xem lại được.';
    $('s-error').textContent = '';
    if (typeof dlg.showModal === 'function') dlg.showModal(); else dlg.setAttribute('open', '');
    $('s-ten').focus();
  }
  function closeForm() {
    if (typeof dlg.close === 'function') dlg.close(); else dlg.removeAttribute('open');
  }
  $('dlg-close').addEventListener('click', closeForm);
  $('dlg-cancel').addEventListener('click', closeForm);
  $('btn-add').addEventListener('click', () => openForm(null));

  $('form-sale').addEventListener('submit', (e) => {
    e.preventDefault();
    const err = $('s-error');
    const ten = $('s-ten').value.trim().replace(/\s+/g, ' ');
    const sdt = $('s-sdt').value.replace(/\s/g, '');
    const mk = $('s-mk').value;
    const vaiTro = $('s-vaitro').value === 'ctv' ? 'ctv' : 'sale';
    if (ten.length < 2) { err.textContent = 'Vui lòng nhập họ và tên.'; return; }
    if (!/^0\d{9}$/.test(sdt)) { err.textContent = 'Số điện thoại gồm 10 chữ số, bắt đầu bằng số 0.'; return; }
    const users = DB.get('users', []);
    if (users.some((x) => x.sdt === sdt && x.id !== editingId)) { err.textContent = 'Số điện thoại này đã có tài khoản khác dùng.'; return; }
    if (editingId === null && mk.length < 6) { err.textContent = 'Mật khẩu cần ít nhất 6 ký tự.'; return; }
    if (editingId !== null && mk && mk.length < 6) { err.textContent = 'Mật khẩu mới cần ít nhất 6 ký tự.'; return; }

    let target;
    if (editingId === null) {
      const maxId = users.reduce((m, x) => Math.max(m, parseInt(String(x.id).replace(/\D/g, ''), 10) || 0), 0);
      target = { id: 'U' + (maxId + 1), hoTen: ten, sdt: sdt, vaiTro: vaiTro, taoLuc: new Date().toISOString() };
      if (vaiTro === 'ctv') target.maGioiThieu = 'CTV' + (maxId + 1);
      Pw.set(target, mk);
      users.push(target);
    } else {
      target = users.find((x) => x.id === editingId && (x.vaiTro === 'sale' || x.vaiTro === 'ctv'));
      if (!target) { err.textContent = 'Tài khoản này không còn tồn tại.'; return; }
      target.hoTen = ten;
      target.sdt = sdt;
      if (mk) Pw.set(target, mk);
    }
    if (!DB.set('users', users)) { err.textContent = 'Không lưu được dữ liệu, chưa có thay đổi nào được ghi.'; return; }
    const adding = editingId === null;
    Audit.log('taikhoan', adding ? 'Tạo tài khoản ' + (vaiTro === 'ctv' ? 'CTV' : 'sale') : 'Sửa tài khoản', ten + ' (' + sdt + ')', mk && !adding ? 'Đặt lại mật khẩu' : '');
    closeForm();
    showMsg(true, adding ? 'Đã tạo tài khoản cho ' + ten + '. Nhân viên đăng nhập bằng số ' + sdt + '.' : 'Đã cập nhật tài khoản của ' + ten + '.');
    render();
  });

  /* ----- Khóa / mở khóa / xóa: kiểm tra kết quả lưu, báo đúng thực tế ----- */
  async function toggleLock(id) {
    const users = DB.get('users', []);
    const u = users.find((x) => x.id === id && (x.vaiTro === 'sale' || x.vaiTro === 'ctv'));
    if (!u) { showMsg(false, 'Tài khoản này không còn tồn tại.'); return; }
    if (u.khoa) {
      delete u.khoa;
      if (!DB.set('users', users)) { showMsg(false, 'Không lưu được nên chưa mở khóa cho ' + u.hoTen + '.'); return; }
      Audit.log('taikhoan', 'Mở khóa tài khoản', u.hoTen, '');
      showMsg(true, 'Đã mở khóa tài khoản của ' + u.hoTen + '.');
      return;
    }
    const appts = Appt.all();
    const doing = u.vaiTro === 'sale' ? appts.filter((a) => a.maSale === id && a.trangThai === 'daNhan') : [];
    const warn = doing.length
      ? 'Khóa tài khoản của ' + u.hoTen + '? Nhân viên sẽ không đăng nhập được nữa. ' + doing.length + ' lịch đang xử lý sẽ được trả về danh sách chờ để sale khác nhận (khách cần chốt lại giờ).'
      : 'Khóa tài khoản của ' + u.hoTen + '? Nhân viên sẽ không đăng nhập được nữa.';
    if (!(await UI.confirm(warn, { title: 'Khóa tài khoản', ok: 'Khóa tài khoản', danger: true }))) return;
    /* Đọc lại dữ liệu mới nhất sau khi chủ trọ bấm xác nhận, rồi ghi lịch hẹn và tài khoản cùng lúc */
    const users2 = DB.get('users', []);
    const u2 = users2.find((x) => x.id === id);
    const appts2 = Appt.all();
    const doing2 = u2 && u2.vaiTro === 'sale' ? appts2.filter((a) => a.maSale === id && a.trangThai === 'daNhan') : [];
    if (!u2) { showMsg(false, 'Tài khoản này không còn tồn tại.'); return; }
    doing2.forEach((a) => { a.maSale = null; a.trangThai = 'choNhan'; a.ngayGioChot = null; a.daBaoChu = false; a.baoChuLuc = null; });
    u2.khoa = true;
    const writes = { users: users2 };
    if (doing2.length) writes.appointments = appts2;
    if (!DB.setMany(writes)) {
      showMsg(false, 'Không lưu được nên chưa khóa tài khoản của ' + u2.hoTen + '. Lịch hẹn và tài khoản vẫn như cũ.');
      return;
    }
    Audit.log('taikhoan', 'Khóa tài khoản', u2.hoTen, doing2.length ? 'Trả ' + doing2.length + ' lịch về danh sách chờ' : '');
    if (doing2.length) Notify.add({ den: ['sale'], loai: 'lichhen', tieuDe: doing2.length + ' lịch hẹn cần người nhận', noiDung: 'Lịch của ' + u2.hoTen + ' đã được trả về danh sách chờ.', link: 'lich-hen.html' });
    showMsg(true, 'Đã khóa tài khoản của ' + u2.hoTen + (doing2.length ? ' và trả ' + doing2.length + ' lịch về danh sách chờ nhận.' : '.'));
  }

  async function deleteSale(id) {
    const users = DB.get('users', []);
    const u = users.find((x) => x.id === id && (x.vaiTro === 'sale' || x.vaiTro === 'ctv'));
    if (!u) { showMsg(false, 'Tài khoản này không còn tồn tại.'); return; }
    const hasAppt = Appt.all().filter((a) => a.maSale === id).length;
    const hasLead = Lead.all().filter((l) => l.maCtv === id || l.maPhuTrach === id).length;
    const hasCms = Commission.all().filter((c) => c.maNguoi === id).length;
    const hasCtr = Lease.all().filter((c) => c.maNguoiDan === id).length;
    const hasUsers = DB.get('users', []).filter((x) => x.maCtv === id).length;
    if (hasAppt || hasLead || hasCms || hasCtr || hasUsers) {
      const parts = [];
      if (hasAppt) parts.push(hasAppt + ' lịch hẹn');
      if (hasLead) parts.push(hasLead + ' khách tiềm năng');
      if (hasCtr) parts.push(hasCtr + ' hợp đồng');
      if (hasCms) parts.push(hasCms + ' khoản hoa hồng');
      if (hasUsers) parts.push(hasUsers + ' khách đăng ký qua mã giới thiệu');
      showMsg(false, u.hoTen + ' đã từng phụ trách ' + parts.join(', ') + ' nên không xóa được (để giữ lịch sử). Hãy dùng nút Khóa để ngừng cho nhân viên này đăng nhập.');
      return;
    }
    if (!(await UI.confirm('Xóa tài khoản của ' + u.hoTen + '? Việc này không hoàn tác được.', { title: 'Xóa tài khoản', ok: 'Xóa', danger: true }))) return;
    const fresh = DB.get('users', []);
    if (!DB.set('users', fresh.filter((x) => x.id !== id))) { showMsg(false, 'Không lưu được nên chưa xóa tài khoản của ' + u.hoTen + '.'); return; }
    Audit.log('taikhoan', 'Xóa tài khoản', u.hoTen, u.vaiTro === 'ctv' ? 'CTV' : 'Sale');
    showMsg(true, 'Đã xóa tài khoản của ' + u.hoTen + '.');
  }

  $('sale-list').addEventListener('click', async (e) => {
    const btn = e.target.closest('button[data-act]');
    if (!btn) return;
    const id = btn.dataset.id;
    if (btn.dataset.act === 'edit') { openForm(id); return; }
    if (btn.dataset.act === 'lock') await toggleLock(id);
    else if (btn.dataset.act === 'delete') await deleteSale(id);
    render();
  });

  render();
})();

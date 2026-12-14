/* ===== he-thong.js =====
   chu/he-thong.html: dung lượng bộ nhớ, sao lưu và khôi phục (tải file JSON, nạp lại từ file, bản tự động trong trình duyệt),
   xóa dữ liệu mẫu để bắt đầu dùng dữ liệu thật, thông tin phiên bản và các giới hạn của bản chạy trong trình duyệt. */
(function () {
  DB.init();
  const user = Auth.require('chu');
  if (!user) return;
  UI.staffHeader('hethong', user);

  const $ = (id) => document.getElementById(id);
  const esc = Util.esc;

  function showMsg(ok, text) {
    $('msg').innerHTML = '<div class="notice' + (ok ? '' : ' error') + '" role="status">' + esc(text) + '</div>';
  }

  function reasonText(code) {
    const m = /^nang-cap-v(\d+)-v(\d+)$/.exec(code || '');
    if (m) return 'Tự động trước khi nâng cấp dữ liệu từ bản ' + m[1] + ' lên bản ' + m[2];
    return ({
      'thu-cong': 'Sao lưu thủ công',
      'truoc-khoi-phuc': 'Tự động trước khi khôi phục dữ liệu',
      'truoc-xoa-du-lieu-mau': 'Tự động trước khi xóa dữ liệu mẫu',
      'truoc-nap-lai-du-lieu-mau': 'Tự động trước khi nạp lại dữ liệu mẫu',
      'truoc-reset': 'Tự động trước khi đặt lại dữ liệu'
    })[code] || (code || 'Sao lưu');
  }

  /* `luc` được lưu dạng ISO (UTC): đổi sang giờ máy của người dùng để hiển thị */
  function fmtLocal(iso) {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    const p = (n) => String(n).padStart(2, '0');
    return p(d.getHours()) + ':' + p(d.getMinutes()) + ', ' + p(d.getDate()) + '/' + p(d.getMonth() + 1) + '/' + d.getFullYear();
  }

  const kb = (n) => (n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.round(n / 1024) + ' KB');

  function renderUsage() {
    const u = DB.usage();
    const own = u.total - u.backups;                     // bản sao lưu tự động sẽ được xóa khi cần chỗ nên không tính
    const pct = Math.min(100, Math.round(own / u.budget * 100));
    $('usage-bar').style.width = pct + '%';
    $('usage-meter').className = 'meter' + (pct >= 80 ? ' warn' : '');
    $('usage-text').textContent = 'Đã dùng khoảng ' + kb(own) + ' trên ' + kb(u.budget) + ' (' + pct + '%)' + (pct >= 80 ? '. Sắp đầy, hãy tải bản sao lưu về máy và bớt ảnh.' : '.');
    $('usage-detail').textContent = 'Trong đó ảnh phòng: ' + kb(u.images) + '. Bản sao lưu tự động trong trình duyệt: ' + kb(u.backups) + ' (không tính vào dung lượng ở trên).';
  }

  function renderBackups() {
    const list = DB.backups();
    $('backup-list').innerHTML = list.length
      ? list.map((b) =>
          '<div class="item-row" data-key="' + esc(b.key) + '">' +
            '<div class="item-main"><strong>' + esc(reasonText(b.lyDo)) + '</strong>' +
              '<span class="muted">' + esc(fmtLocal(b.luc)) + ' · ' + kb(b.size) + ' · dữ liệu bản ' + esc(b.schema) + (b.slim ? ' · <b>bản rút gọn, không có ảnh</b>' : '') + '</span></div>' +
            '<div class="item-actions"><button type="button" class="btn btn-outline btn-sm" data-act="restore" data-key="' + esc(b.key) + '">Khôi phục bản này</button></div>' +
          '</div>').join('')
      : '<p class="muted">Chưa có bản sao lưu tự động nào.</p>';
  }

  function renderInfo() {
    const real = DB.get('mode', '') === 'real';
    const rows = [
      ['Phiên bản dữ liệu', 'Bản ' + DB.get('schemaVersion', 1) + ' (web hiện tại: bản ' + SCHEMA_VERSION + ')'],
      ['Chế độ dữ liệu', real ? 'Dữ liệu thật' : 'Dữ liệu mẫu (để học và thử)'],
      ['Số phòng', DB.get('rooms', []).length],
      ['Số hợp đồng / hóa đơn', DB.get('contracts', []).length + ' / ' + DB.get('invoices', []).length],
      ['Tài khoản', DB.get('users', []).length + ' (chủ trọ, sale, cộng tác viên, khách)'],
      ['Dòng nhật ký thao tác', DB.get('audit', []).length]
    ];
    $('info-rows').innerHTML = rows.map((r) => '<tr><td>' + esc(r[0]) + '</td><td>' + esc(r[1]) + '</td></tr>').join('');
    const log = DB.get('migrationLog', []);
    $('mig-log').innerHTML = log.length
      ? '<h3 class="sub-h">Lịch sử nâng cấp dữ liệu</h3>' + log.slice().reverse().map((l) =>
          '<p class="muted">' + esc(fmtLocal(l.luc)) + ': từ bản ' + l.tu + ' lên bản ' + l.den + ', ' +
          (l.saoLuu === 'day' ? 'đã sao lưu đầy đủ trước khi nâng cấp' : l.saoLuu === 'rutGon' ? 'đã sao lưu bản rút gọn (không có ảnh) vì bộ nhớ gần đầy' : 'không sao lưu được vì bộ nhớ đầy (dữ liệu cũ vẫn giữ nguyên)') + '.</p>').join('')
      : '';
    $('real-text').textContent = real
      ? 'Bạn đang dùng dữ liệu thật. Nút xóa dữ liệu mẫu đã bị tắt để tránh xóa nhầm.'
      : 'Phòng, ảnh, hợp đồng, hóa đơn và tài khoản hiện tại đều là dữ liệu mẫu để thử website. Khi sẵn sàng nhập nhà trọ của bạn, hãy xóa dữ liệu mẫu rồi tự thêm phòng, ảnh và địa chỉ thật.';
    $('btn-clear').disabled = real;
  }

  function refresh() { renderUsage(); renderBackups(); renderInfo(); }

  /* ----- Tải về máy ----- */
  $('btn-download').addEventListener('click', () => {
    const text = DB.exportJSON();
    const d = new Date();
    const p = (n) => String(n).padStart(2, '0');
    const name = 'phongtro-sao-luu-' + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes()) + '.json';
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    Audit.log('hethong', 'Tải bản sao lưu về máy', name, kb(text.length));
    showMsg(true, 'Đã tạo file ' + name + ' (' + kb(text.length) + '). Hãy cất file này ở nơi an toàn.');
  });

  $('btn-snap').addEventListener('click', () => {
    const r = DB.backup('thu-cong');
    if (!r.ok) { showMsg(false, 'Bộ nhớ trình duyệt không đủ chỗ để sao lưu. Hãy dùng nút Tải bản sao lưu về máy.'); return; }
    Audit.log('hethong', 'Sao lưu vào trình duyệt', '', r.slim ? 'Bản rút gọn, không có ảnh' : 'Đầy đủ');
    showMsg(true, r.slim ? 'Đã sao lưu bản rút gọn (không có ảnh vì bộ nhớ gần đầy). Nên tải file sao lưu về máy.' : 'Đã sao lưu vào trình duyệt.');
    refresh();
  });

  /* ----- Khôi phục từ file ----- */
  $('file-restore').addEventListener('change', (e) => {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    if (f.size > 20 * 1024 * 1024) { showMsg(false, 'File quá lớn (trên 20 MB) nên không phải file sao lưu của web này.'); return; }
    const rd = new FileReader();
    rd.onerror = () => showMsg(false, 'Không đọc được file này.');
    rd.onload = async () => {
      const ok = await UI.confirm('Khôi phục dữ liệu từ file "' + f.name + '"? Toàn bộ dữ liệu hiện tại sẽ được thay bằng dữ liệu trong file. Web tự sao lưu bản hiện tại trước khi thay.', { title: 'Khôi phục từ file', ok: 'Khôi phục', danger: true });
      if (!ok) return;
      const r = DB.importJSON(String(rd.result));
      if (!r.ok) { showMsg(false, r.msg); return; }
      Audit.log('hethong', 'Khôi phục dữ liệu từ file', f.name, r.rooms + ' phòng, ' + r.users + ' tài khoản');
      showMsg(true, 'Đã khôi phục ' + r.rooms + ' phòng và ' + r.users + ' tài khoản từ file. Trang sẽ tải lại.');
      setTimeout(() => location.reload(), 1200);
    };
    rd.readAsText(f, 'utf-8');
  });

  $('backup-list').addEventListener('click', async (e) => {
    const btn = e.target.closest('button[data-act=restore]');
    if (!btn) return;
    if (!(await UI.confirm('Khôi phục bản sao lưu này? Dữ liệu hiện tại sẽ được thay thế (web tự sao lưu bản hiện tại trước).', { title: 'Khôi phục bản sao lưu', ok: 'Khôi phục', danger: true }))) return;
    const r = DB.restoreBackup(btn.dataset.key);
    if (!r.ok) { showMsg(false, r.msg); return; }
    Audit.log('hethong', 'Khôi phục từ bản sao lưu trong trình duyệt', '', r.slim ? 'Bản rút gọn' : '');
    showMsg(true, 'Đã khôi phục.' + (r.slim ? ' Lưu ý: bản này là bản rút gọn nên không có ảnh phòng.' : '') + ' Trang sẽ tải lại.');
    setTimeout(() => location.reload(), 1200);
  });

  /* ----- Xóa dữ liệu mẫu ----- */
  const dlg = $('dlg-clear');
  const openClear = () => {
    $('clear-confirm').value = '';
    $('clear-error').textContent = '';
    if (typeof dlg.showModal === 'function') dlg.showModal(); else dlg.setAttribute('open', '');
    $('clear-confirm').focus();
  };
  const closeClear = () => { if (typeof dlg.close === 'function') dlg.close(); else dlg.removeAttribute('open'); };
  $('btn-clear').addEventListener('click', openClear);
  $('clear-close').addEventListener('click', closeClear);
  $('clear-cancel').addEventListener('click', closeClear);
  $('form-clear').addEventListener('submit', (e) => {
    e.preventDefault();
    if ($('clear-confirm').value.trim().toUpperCase() !== 'XOA') { $('clear-error').textContent = 'Bạn cần gõ đúng chữ XOA để xác nhận.'; return; }
    const r = DB.clearDemo();
    if (!r.ok) { $('clear-error').textContent = r.msg; return; }
    closeClear();
    Audit.log('hethong', 'Xóa dữ liệu mẫu, bắt đầu dùng dữ liệu thật', '', 'Đã sao lưu trước khi xóa' + (r.slim ? ' (bản rút gọn)' : ''));
    showMsg(true, 'Đã xóa dữ liệu mẫu. Hãy đổi mật khẩu mặc định, rồi thêm phòng đầu tiên ở mục Quản lý phòng.');
    refresh();
    setTimeout(() => location.reload(), 1500);
  });

  refresh();
})();

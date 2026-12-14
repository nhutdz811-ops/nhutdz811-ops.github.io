/* ===== nhat-ky.js =====
   chu/nhat-ky.html: xem nhật ký thao tác (Audit) của mọi người dùng nội bộ: lọc theo nhóm, người, ngày, từ khóa; phân trang; xuất CSV. */
(function () {
  DB.init();
  const user = Auth.require('chu');
  if (!user) return;
  UI.staffHeader('nhatky', user);

  const $ = (id) => document.getElementById(id);
  const esc = Util.esc;
  const PER_PAGE = 40;
  let page = 1;

  const p2 = (n) => String(n).padStart(2, '0');
  /* Giờ lưu dạng ISO (UTC): đổi sang giờ máy để hiển thị và để so khớp ngày lọc */
  const localDay = (iso) => { const d = new Date(iso); return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()); };
  const fmtLocal = (iso) => {
    const d = new Date(iso);
    return isNaN(d.getTime()) ? '' : p2(d.getHours()) + ':' + p2(d.getMinutes()) + ':' + p2(d.getSeconds()) + ' ' + p2(d.getDate()) + '/' + p2(d.getMonth() + 1) + '/' + d.getFullYear();
  };
  const ROLE = { chu: 'Chủ trọ', sale: 'Sale', ctv: 'CTV', khach: 'Khách' };

  const all = () => Audit.all().slice().reverse();                  // mới nhất lên đầu

  function fillSelects() {
    const nhom = $('f-nhom');
    nhom.innerHTML = '<option value="">Tất cả nhóm</option>' + Object.keys(AUDIT_GROUPS).map((k) => '<option value="' + k + '">' + esc(AUDIT_GROUPS[k]) + '</option>').join('');
    const seen = {};
    all().forEach((x) => { if (x.maNguoi && !seen[x.maNguoi]) seen[x.maNguoi] = x.ten + ' (' + (ROLE[x.vaiTro] || x.vaiTro) + ')'; });
    $('f-nguoi').innerHTML = '<option value="">Tất cả mọi người</option>' + Object.keys(seen).map((k) => '<option value="' + esc(k) + '">' + esc(seen[k]) + '</option>').join('');
  }

  function filtered() {
    const q = $('f-q').value.trim().toLowerCase();
    const g = $('f-nhom').value, who = $('f-nguoi').value, from = $('f-tu').value, to = $('f-den').value;
    return all().filter((x) => {
      if (g && x.nhom !== g) return false;
      if (who && x.maNguoi !== who) return false;
      const day = localDay(x.luc);
      if (from && day < from) return false;
      if (to && day > to) return false;
      if (q && (x.ten + ' ' + x.hanhDong + ' ' + x.doiTuong + ' ' + x.chiTiet + ' ' + x.id).toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
  }

  function render() {
    const list = filtered();
    const total = all().length;
    const pages = Math.max(1, Math.ceil(list.length / PER_PAGE));
    page = Math.min(page, pages);
    $('count-text').textContent = total
      ? (list.length === total ? total + ' dòng nhật ký.' : 'Hiện ' + list.length + ' trên tổng ' + total + ' dòng nhật ký.')
      : 'Chưa có dòng nhật ký nào.';
    const rows = list.slice((page - 1) * PER_PAGE, page * PER_PAGE);
    $('log-body').innerHTML = rows.map((x) =>
      '<tr>' +
        '<td class="log-time">' + esc(fmtLocal(x.luc)) + '<br><small class="muted">' + esc(x.id) + '</small></td>' +
        '<td>' + esc(x.ten) + '<br><small class="muted">' + esc(ROLE[x.vaiTro] || (x.vaiTro ? x.vaiTro : 'Hệ thống')) + '</small></td>' +
        '<td><span class="chip chip-code">' + esc(AUDIT_GROUPS[x.nhom] || x.nhom) + '</span></td>' +
        '<td><strong>' + esc(x.hanhDong) + '</strong>' + (x.doiTuong ? '<br>' + esc(x.doiTuong) : '') + (x.chiTiet ? '<br><span class="muted">' + esc(x.chiTiet) + '</span>' : '') + '</td>' +
      '</tr>').join('');
    $('log-empty').hidden = rows.length > 0;
    $('btn-csv').disabled = list.length === 0;
    $('pager').innerHTML = pages > 1
      ? '<button type="button" class="btn btn-ghost" data-p="' + (page - 1) + '"' + (page <= 1 ? ' disabled' : '') + '>‹ Trước</button>' +
        '<span class="muted">Trang ' + page + ' / ' + pages + '</span>' +
        '<button type="button" class="btn btn-ghost" data-p="' + (page + 1) + '"' + (page >= pages ? ' disabled' : '') + '>Sau ›</button>'
      : '';
  }

  $('btn-csv').addEventListener('click', () => {
    const list = filtered();
    const rows = [['Mã', 'Thời gian', 'Người thực hiện', 'Vai trò', 'Nhóm', 'Việc đã làm', 'Đối tượng', 'Chi tiết']].concat(list.map((x) =>
      [x.id, fmtLocal(x.luc), x.ten, ROLE[x.vaiTro] || x.vaiTro || 'Hệ thống', AUDIT_GROUPS[x.nhom] || x.nhom, x.hanhDong, x.doiTuong, x.chiTiet]));
    const name = CSV.download('nhat-ky', rows);
    $('msg').innerHTML = '<div class="notice" role="status">Đã tạo file ' + esc(name) + ' gồm ' + list.length + ' dòng.</div>';
  });

  ['f-q', 'f-nhom', 'f-nguoi', 'f-tu', 'f-den'].forEach((id) => $(id).addEventListener('input', () => { page = 1; render(); }));
  $('f-form').addEventListener('submit', (e) => e.preventDefault());
  $('f-form').addEventListener('reset', () => setTimeout(() => { page = 1; render(); }, 0));
  $('pager').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-p]');
    if (!b || b.disabled) return;
    page = Number(b.dataset.p);
    render();
    window.scrollTo({ top: 0 });
  });
  window.addEventListener('storage', (e) => { if (e.key === 'pt_audit') { fillSelects(); render(); } });

  fillSelects();
  render();
})();

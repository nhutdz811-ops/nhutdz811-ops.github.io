/* ===== chu-hoadon.js =====
   chu/hoa-don.html: hóa đơn tiền phòng theo tháng. Mỗi hợp đồng một dòng: chưa lập, chưa thu hoặc đã thu.
   Chủ trọ nhập chỉ số điện mới, các phí tự tính (xem Bill.lines trong hd-common.js), đánh dấu đã thu và in hóa đơn. */
(function () {
  DB.init();
  const user = Auth.require('chu');
  if (!user) return;
  UI.staffHeader('hoadon', user);

  const $ = (id) => document.getElementById(id);
  const esc = Util.esc;
  const params = new URLSearchParams(location.search);
  const NOW = monthOf(0);
  const TABS = [['all', 'Tất cả'], ['chuaLap', 'Chưa lập'], ['chuaThu', 'Chưa thu'], ['daThu', 'Đã thu']];
  const STATUS = {
    chuaLap: { label: 'Chưa lập', chip: 'chip-cancel' },
    chuaThu: { label: 'Chưa thu', chip: 'chip-wait' },
    daThu:   { label: 'Đã thu',   chip: 'chip-done' }
  };

  let month = /^\d{4}-(0[1-9]|1[0-2])$/.test(params.get('thang') || '') && params.get('thang') <= NOW ? params.get('thang') : NOW;
  let tab = 'all';
  let formCtx = null;         // { hd, thang, invId } của hộp thoại đang mở

  const rooms = () => DB.get('rooms', []);
  const roomName = (rid) => Util.roomName(rid, rooms());

  function showMsg(ok, text) {
    $('msg').innerHTML = '<div class="notice' + (ok ? '' : ' error') + '" role="status">' + esc(text) + '</div>';
  }

  /* Tháng sớm nhất có thể xem: tháng bắt đầu của hợp đồng cũ nhất (không có hợp đồng thì chỉ tháng này) */
  function minMonth() {
    const starts = Lease.all().map((c) => c.ngayBatDau.slice(0, 7));
    return starts.length ? starts.reduce((a, b) => (a < b ? a : b)) : NOW;
  }

  /* Các dòng của tháng đang xem: hợp đồng còn trong thời gian thuê tháng đó, hoặc đã có hóa đơn tháng đó */
  function rowsOf(thang) {
    const bills = Bill.all();
    const out = [];
    Lease.all().forEach((c) => {
      const inv = bills.find((i) => i.maHopDong === c.id && i.thang === thang) || null;
      const endM = c.trangThai === 'ketThuc' ? c.ngayTraPhong.slice(0, 7) : '9999-12';
      if (!inv && !(c.ngayBatDau.slice(0, 7) <= thang && thang <= endM)) return;
      out.push({ c: c, inv: inv, st: inv ? inv.trangThai : 'chuaLap' });
    });
    return out.sort((a, b) => roomName(a.c.maPhong).localeCompare(roomName(b.c.maPhong), 'vi', { numeric: true }));
  }

  /* ----- Số liệu của tháng ----- */
  function stats(rows) {
    const invs = rows.filter((r) => r.inv);
    const sum = (list) => list.reduce((t, r) => t + Bill.total(r.inv), 0);
    const paid = sum(invs.filter((r) => r.st === 'daThu'));
    const unpaid = sum(invs.filter((r) => r.st === 'chuaThu'));
    const missing = rows.filter((r) => r.st === 'chuaLap').length;
    const debt = Bill.debt();
    const box = (label, num, note, icon, amber) =>
      '<div class="card stat"><div class="stat-body"><small>' + label + '</small><strong>' + num + '</strong><span>' + note + '</span></div>' +
      '<span class="stat-icon' + (amber ? ' amber' : '') + '">' + UI.icon(icon) + '</span></div>';
    $('stats').innerHTML =
      box('Tổng hóa đơn tháng', Util.moneyShort(paid + unpaid), invs.length + ' hóa đơn đã lập', 'receipt', false) +
      box('Đã thu', Util.moneyShort(paid), invs.filter((r) => r.st === 'daThu').length + ' hóa đơn', 'wallet', false) +
      box('Còn phải thu', Util.moneyShort(unpaid), 'Công nợ mọi tháng: ' + Util.money(debt.sum), 'wallet', true) +
      box('Chưa lập hóa đơn', missing, missing ? 'Hợp đồng cần lập' : 'Đã lập đủ', 'contract', true);
  }

  /* ----- Danh sách ----- */
  const fact = (label, html) => '<div class="appt-fact"><small>' + label + '</small><span>' + html + '</span></div>';

  function rowHtml(r) {
    const c = r.c, inv = r.inv;
    const name = roomName(c.maPhong);
    const head = '<div class="appt-head"><strong>' + esc(name) + ' · ' + esc(c.tenKhach) + '</strong>' +
      '<span class="chip ' + STATUS[r.st].chip + '">' + STATUS[r.st].label + '</span></div>';
    if (!inv) {
      const can = Bill.canCreate(c, month);
      return '<article class="card bill-row" data-hd="' + esc(c.id) + '">' + head +
        '<div class="appt-facts">' +
          fact('Hợp đồng', esc(c.id)) +
          fact('Chỉ số điện cũ', esc(Bill.startReading(c)) + ' kWh') +
          fact('Tiền phòng theo hợp đồng', esc(Util.money(c.giaThue))) +
        '</div>' +
        '<div class="appt-actions"><button type="button" class="btn btn-primary" data-act="create" data-hd="' + esc(c.id) + '"' + (can.ok ? '' : ' disabled') + '>Lập hóa đơn ' + esc(Util.fmtMonth(month).toLowerCase()) + '</button>' +
          (can.ok ? '' : '<span class="help">' + esc(can.msg) + '</span>') + '</div>' +
      '</article>';
    }
    const kwh = Math.max(0, inv.dienMoi - inv.dienCu);
    const latest = Bill.isLatest(inv);
    return '<article class="card bill-row" data-id="' + esc(inv.id) + '">' + head +
      '<div class="appt-facts">' +
        fact('Tổng tiền', '<b class="bill-total">' + esc(Util.money(Bill.total(inv))) + '</b>') +
        fact('Điện', esc(inv.dienCu) + ' → ' + esc(inv.dienMoi) + ' · ' + kwh + ' kWh') +
        fact('Hóa đơn · hợp đồng', esc(inv.id) + ' · ' + esc(c.id)) +
        (inv.trangThai === 'daThu' ? fact('Ngày thu', esc(Util.fmtDate(inv.ngayThu))) : '') +
      '</div>' +
      '<div class="appt-actions">' +
        (inv.trangThai === 'chuaThu' ? '<button type="button" class="btn btn-primary" data-act="pay" data-id="' + esc(inv.id) + '">Đã thu tiền</button>' : '') +
        '<button type="button" class="btn btn-outline" data-act="view" data-id="' + esc(inv.id) + '">Xem và in</button>' +
        (inv.trangThai === 'chuaThu' && latest ? '<button type="button" class="btn btn-ghost" data-act="edit" data-id="' + esc(inv.id) + '">Sửa</button>' +
          '<button type="button" class="btn btn-ghost btn-danger" data-act="delete" data-id="' + esc(inv.id) + '" aria-label="Xóa hóa đơn ' + esc(inv.id) + '">Xóa</button>' : '') +
        (inv.trangThai === 'daThu' ? '<button type="button" class="btn btn-ghost" data-act="unpay" data-id="' + esc(inv.id) + '">Hủy thu</button>' : '') +
      '</div>' +
    '</article>';
  }

  function render() {
    const kw = Util.norm($('f-q').value.trim());
    const rows = rowsOf(month).filter((r) =>
      !kw || Util.norm([roomName(r.c.maPhong), r.c.tenKhach, r.c.sdt, r.c.id].join(' ')).indexOf(kw) >= 0);

    $('m-label').textContent = Util.fmtMonth(month);
    $('m-prev').disabled = month <= minMonth();
    $('m-next').disabled = month >= NOW;
    $('m-now').hidden = month === NOW;
    stats(rows);

    $('tabs').innerHTML = TABS.map((t) => {
      const n = t[0] === 'all' ? rows.length : rows.filter((r) => r.st === t[0]).length;
      return '<button type="button" class="tab' + (tab === t[0] ? ' active' : '') + '" data-tab="' + t[0] + '">' + t[1] + ' (' + n + ')</button>';
    }).join('');

    const list = tab === 'all' ? rows : rows.filter((r) => r.st === tab);
    $('bill-list').innerHTML = list.length
      ? list.map(rowHtml).join('')
      : '<div class="card empty"><p>' + (Lease.all().length
          ? 'Không có hóa đơn nào phù hợp ở ' + esc(Util.fmtMonth(month).toLowerCase()) + '.'
          : 'Chưa có hợp đồng nào nên chưa có hóa đơn. Hãy lập hợp đồng ở mục Hợp đồng trước.') + '</p>' +
        (Lease.all().length ? '' : '<a class="btn btn-primary" href="hop-dong.html">Đi tới Hợp đồng</a>') + '</div>';
    UI.updatePending();
  }

  $('m-prev').addEventListener('click', () => { month = Bill.shiftMonth(month, -1); render(); });
  $('m-next').addEventListener('click', () => { if (month < NOW) { month = Bill.shiftMonth(month, 1); render(); } });
  $('m-now').addEventListener('click', () => { month = NOW; render(); });
  $('tabs').addEventListener('click', (e) => {
    const b = e.target.closest('.tab');
    if (!b) return;
    tab = b.dataset.tab;
    render();
  });
  $('f-form').addEventListener('input', render);
  $('f-form').addEventListener('submit', (e) => { e.preventDefault(); render(); });

  /* ----- Hộp thoại lập / sửa hóa đơn ----- */
  const dlg = $('dlg');
  const openDlg = (d) => { if (typeof d.showModal === 'function') d.showModal(); else d.setAttribute('open', ''); };
  const closeDlg = (d) => { if (typeof d.close === 'function') d.close(); else d.removeAttribute('open'); };

  /* Đọc các ô nhập thành một hóa đơn nháp để xem trước tiền (ô trống coi như 0) */
  function readInputs() {
    return {
      dienMoi: $('b-moi').value, soNguoi: $('b-nguoi').value, soXeMay: $('b-xemay').value, soXeOto: $('b-xeoto').value,
      tienPhong: $('b-phong').value, khac: $('b-khac').value, ghiChuKhac: $('b-ghichu').value
    };
  }

  function renderPreview() {
    if (!formCtx) return;
    const n = (v) => (v === '' || isNaN(Number(v)) ? 0 : Number(v));
    const raw = readInputs();
    const draft = {
      dienCu: formCtx.dienCu, dienMoi: raw.dienMoi === '' ? formCtx.dienCu : n(raw.dienMoi), phi: formCtx.phi,
      soNguoi: n(raw.soNguoi), soXeMay: n(raw.soXeMay), soXeOto: n(raw.soXeOto),
      tienPhong: n(raw.tienPhong), khac: n(raw.khac), ghiChuKhac: raw.ghiChuKhac
    };
    const lines = Bill.lines(draft);
    $('b-preview').innerHTML = '<table class="sheet-table"><tbody>' +
      lines.map((l) => '<tr><td>' + esc(l.label) + '</td><td class="muted">' + esc(l.detail) + '</td><td class="num">' + esc(Util.money(l.amount)) + '</td></tr>').join('') +
      '</tbody><tfoot><tr><td colspan="2">Tổng cộng</td><td class="num" id="b-total">' + esc(Util.money(Bill.total(draft))) + '</td></tr></tfoot></table>';
  }

  function openForm(hd, thang, invId) {
    const c = Lease.find(hd);
    if (!c) return;
    const inv = invId ? Bill.find(invId) : null;
    const room = rooms().find((r) => r.id === c.maPhong);
    const f = (room && room.phi) || {};
    const phiNow = {};
    ['dien', 'nuoc', 'wifi', 'rac', 'xeMay', 'xeOto'].forEach((k) => { phiNow[k] = Number(f[k]) || 0; });
    formCtx = { hd: hd, thang: thang, invId: invId || null, dienCu: inv ? inv.dienCu : Bill.startReading(c), phi: inv ? inv.phi : phiNow };

    $('dlg-title').textContent = (inv ? 'Sửa hóa đơn ' : 'Lập hóa đơn ') + Util.fmtMonth(thang).toLowerCase() + ' · ' + roomName(c.maPhong);
    $('b-info').textContent = 'Người thuê: ' + c.tenKhach + ' · Hợp đồng ' + c.id + '. Phí điện, nước, wifi, rác, giữ xe lấy theo bảng phí của phòng' + (inv ? ' lúc lập hóa đơn này.' : ' hiện tại.');
    $('b-cu').value = formCtx.dienCu;
    $('b-moi').value = inv ? inv.dienMoi : '';
    $('b-nguoi').value = inv ? inv.soNguoi : c.soNguoi;
    $('b-xemay').value = inv ? inv.soXeMay : c.soXeMay;
    $('b-xeoto').value = inv ? inv.soXeOto : c.soXeOto;
    $('b-phong').value = inv ? inv.tienPhong : c.giaThue;
    $('b-khac').value = inv && inv.khac ? inv.khac : '';
    $('b-ghichu').value = inv ? inv.ghiChuKhac : '';
    $('b-moi').min = formCtx.dienCu;
    $('b-error').textContent = '';
    renderPreview();
    openDlg(dlg);
    dlg.scrollTop = 0;
    $('b-moi').focus();
  }

  $('form-bill').addEventListener('input', renderPreview);
  $('dlg-close').addEventListener('click', () => closeDlg(dlg));
  $('dlg-cancel').addEventListener('click', () => closeDlg(dlg));

  $('form-bill').addEventListener('submit', (e) => {
    e.preventDefault();
    const raw = readInputs();
    const res = formCtx.invId ? Bill.update(formCtx.invId, raw) : Bill.create(formCtx.hd, formCtx.thang, raw);
    if (!res.ok) { $('b-error').textContent = res.msg; return; }
    closeDlg(dlg);
    const c = Lease.find(res.invoice.maHopDong);
    showMsg(true, (formCtx.invId ? 'Đã cập nhật hóa đơn ' : 'Đã lập hóa đơn ') + Util.fmtMonth(res.invoice.thang).toLowerCase() + ' của ' + roomName(c.maPhong) +
      ': ' + Util.money(Bill.total(res.invoice)) + '.');
    formCtx = null;
    render();
  });

  /* ----- Xem và in ----- */
  const dlgPrint = $('dlg-print');

  function sheetHtml(inv) {
    const c = Lease.find(inv.maHopDong);
    const room = rooms().find((r) => r.id === inv.maPhong);
    const lines = Bill.lines(inv);
    return '<div class="sheet-top"><div class="sheet-brand">' + UI.logoMark(34) + '<strong>' + esc(BRAND) + '</strong></div>' +
        '<div class="sheet-title"><h2 id="inv-title">HÓA ĐƠN TIỀN PHÒNG</h2><p>' + esc(Util.fmtMonth(inv.thang)) + ' · Số ' + esc(inv.id) + '</p></div></div>' +
      '<dl class="sheet-meta">' +
        '<div><dt>Phòng</dt><dd>' + esc(roomName(inv.maPhong)) + '</dd></div>' +
        '<div><dt>Người thuê</dt><dd>' + esc(c ? c.tenKhach : '') + '</dd></div>' +
        '<div><dt>Điện thoại</dt><dd>' + esc(c ? c.sdt : '') + '</dd></div>' +
        '<div><dt>Hợp đồng</dt><dd>' + esc(inv.maHopDong) + '</dd></div>' +
        (room && room.diaChi ? '<div class="wide"><dt>Địa chỉ</dt><dd>' + esc(room.diaChi) + '</dd></div>' : '') +
      '</dl>' +
      '<table class="sheet-table"><thead><tr><th>Khoản</th><th>Chi tiết</th><th class="num">Thành tiền</th></tr></thead><tbody>' +
        lines.map((l) => '<tr><td>' + esc(l.label) + '</td><td>' + esc(l.detail) + '</td><td class="num">' + esc(Util.money(l.amount)) + '</td></tr>').join('') +
      '</tbody><tfoot><tr><td colspan="2">Tổng cộng</td><td class="num">' + esc(Util.money(Bill.total(inv))) + '</td></tr></tfoot></table>' +
      '<p class="sheet-status ' + (inv.trangThai === 'daThu' ? 'paid' : 'unpaid') + '">' +
        (inv.trangThai === 'daThu' ? 'Đã thanh toán ngày ' + esc(Util.fmtDate(inv.ngayThu)) : 'Chưa thanh toán') + '</p>' +
      '<p class="sheet-foot">Cảm ơn quý khách đã thuê phòng tại ' + esc(BRAND) + '. Mọi thắc mắc xin liên hệ chủ trọ.</p>';
  }

  function openSheet(id) {
    const inv = Bill.find(id);
    if (!inv) return;
    $('sheet').innerHTML = sheetHtml(inv);
    openDlg(dlgPrint);
    $('print-go').focus();
  }
  $('print-close').addEventListener('click', () => closeDlg(dlgPrint));
  $('print-cancel').addEventListener('click', () => closeDlg(dlgPrint));
  $('print-go').addEventListener('click', () => window.print());

  /* ----- Nút trong danh sách ----- */
  $('bill-list').addEventListener('click', async (e) => {
    const btn = e.target.closest('button[data-act]');
    if (!btn || btn.disabled) return;
    const id = btn.dataset.id;
    let res;
    switch (btn.dataset.act) {
      case 'create': openForm(btn.dataset.hd, month, null); return;
      case 'edit': openForm(Bill.find(id).maHopDong, Bill.find(id).thang, id); return;
      case 'view': openSheet(id); return;
      case 'pay':
        res = Bill.pay(id);
        if (res.ok) showMsg(true, 'Đã ghi nhận thu ' + Util.money(Bill.total(res.invoice)) + ' của ' + roomName(res.invoice.maPhong) + ' (' + Util.fmtMonth(res.invoice.thang).toLowerCase() + ').');
        break;
      case 'unpay':
        if (!(await UI.confirm('Hủy ghi nhận đã thu của hóa đơn này? Hóa đơn sẽ về trạng thái chưa thu.', { title: 'Hủy ghi nhận đã thu', ok: 'Hủy ghi nhận' }))) return;
        res = Bill.unpay(id);
        if (res.ok) showMsg(true, 'Đã hủy ghi nhận thu của hóa đơn ' + id + '.');
        break;
      case 'delete':
        if (!(await UI.confirm('Xóa hóa đơn ' + id + '? Việc này không hoàn tác được.', { title: 'Xóa hóa đơn', ok: 'Xóa hóa đơn', danger: true }))) return;
        res = Bill.remove(id);
        if (res.ok) showMsg(true, 'Đã xóa hóa đơn ' + id + '.');
        break;
      default: return;
    }
    if (res && !res.ok) showMsg(false, res.msg);
    render();
  });

  if (params.get('q')) $('f-q').value = params.get('q');
  render();
})();

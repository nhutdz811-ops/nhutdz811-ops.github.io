/* ===== chu-hopdong.js =====
   chu/hop-dong.html: chủ trọ lập hợp đồng thuê, sửa, trả phòng (kết thúc hợp đồng, tính hoàn cọc) và xóa hợp đồng lập nhầm.
   Việc tính toán nằm ở hd-common.js (Lease), trang này chỉ nhập liệu và hiển thị. */
(function () {
  DB.init();
  const user = Auth.require('chu');
  if (!user) return;
  UI.staffHeader('hopdong', user);

  const $ = (id) => document.getElementById(id);
  const esc = Util.esc;
  const TABS = [['hieuLuc', 'Đang hiệu lực'], ['sapHet', 'Sắp hết hạn'], ['ketThuc', 'Đã kết thúc'], ['all', 'Tất cả']];
  const params = new URLSearchParams(location.search);
  let tab = TABS.some((t) => t[0] === params.get('loc')) ? params.get('loc') : 'hieuLuc';
  let editingId = null;       // mã hợp đồng đang sửa (null = đang lập mới)
  let endingId = null;        // mã hợp đồng đang làm thủ tục trả phòng

  const rooms = () => DB.get('rooms', []);
  const roomName = (rid) => Util.roomName(rid, rooms());

  function showMsg(ok, text) {
    $('msg').innerHTML = '<div class="notice' + (ok ? '' : ' error') + '" role="status">' + esc(text) + '</div>';
  }

  /* ----- Danh sách ----- */
  const inTab = (c, key) => {
    if (key === 'hieuLuc') return c.trangThai === 'hieuLuc';
    if (key === 'sapHet') return c.trangThai === 'hieuLuc' && (Lease.expiry(c) === 'sapHet' || Lease.expiry(c) === 'quaHan');
    if (key === 'ketThuc') return c.trangThai === 'ketThuc';
    return true;
  };

  function sorted(list) {
    return list.slice().sort((a, b) => {
      if (a.trangThai !== b.trangThai) return a.trangThai === 'hieuLuc' ? -1 : 1;          // hợp đồng đang hiệu lực lên trước
      if (a.trangThai === 'hieuLuc') return a.ngayKetThuc.localeCompare(b.ngayKetThuc);     // sắp hết hạn lên đầu
      return String(b.ngayTraPhong).localeCompare(String(a.ngayTraPhong));                 // đã kết thúc: mới nhất lên đầu
    });
  }

  function statusChip(c) {
    const e = Lease.expiry(c);
    if (e === 'ketThuc') return '<span class="chip chip-cancel">Đã kết thúc</span>';
    if (e === 'quaHan') return '<span class="chip chip-late">' + esc(Lease.expiryText(c)) + '</span>';
    if (e === 'sapHet') return '<span class="chip chip-wait">Sắp hết hạn · ' + esc(Lease.expiryText(c)) + '</span>';
    return '<span class="chip chip-done">Đang hiệu lực</span>';
  }

  const fact = (label, html, wide) => '<div class="appt-fact' + (wide ? ' wide' : '') + '"><small>' + label + '</small><span>' + html + '</span></div>';

  function historyHtml(c, bills) {
    if (!bills.length) return '';
    const rows = bills.slice().reverse().map((i) =>
      '<tr><td>' + esc(Util.fmtMonth(i.thang)) + '</td><td>' + esc(Util.money(Bill.total(i))) + '</td>' +
      '<td>' + (i.trangThai === 'daThu' ? '<span class="chip chip-done">Đã thu ' + esc(Util.fmtDate(i.ngayThu)) + '</span>' : '<span class="chip chip-wait">Chưa thu</span>') + '</td>' +
      '<td><a href="hoa-don.html?thang=' + esc(i.thang) + '&amp;q=' + encodeURIComponent(roomName(c.maPhong)) + '">Xem hóa đơn</a></td></tr>'
    ).join('');
    return '<details><summary>Lịch sử hóa đơn (' + bills.length + ')</summary>' +
      '<table class="fee-table hist-table"><tbody>' + rows + '</tbody></table></details>';
  }

  function commissionFact(c) {
    const hh = Commission.all().find((x) => x.maHopDong === c.id);
    if (!hh) return '';
    return fact('Hoa hồng', '<b>' + esc(Util.money(hh.soTien)) + '</b> (' + hh.phanTram + '%) · ' + (hh.trangThai === 'daTra' ? 'đã trả ' + esc(Util.fmtDate(hh.ngayTra)) : '<a href="hoa-hong.html">chưa trả</a>'));
  }

  function card(c) {
    const bills = Bill.forContract(c.id);
    const settle = Lease.settlement(c);
    const last = bills.length ? bills[bills.length - 1].dienMoi : c.chiSoDienDau;
    const active = c.trangThai === 'hieuLuc';
    const ended = !active
      ? fact('Ngày trả phòng', esc(Util.fmtDate(c.ngayTraPhong))) +
        fact('Hoàn lại tiền cọc', '<b>' + esc(Util.money(Math.max(0, c.tienCoc - settle.congNo))) + '</b>' + (settle.congNo > 0 ? ' (đã trừ nợ ' + esc(Util.money(Math.min(settle.congNo, c.tienCoc))) + ')' : ''))
      : '';
    return '<article class="card lease' + (active ? '' : ' ended') + '" data-id="' + esc(c.id) + '">' +
      '<div class="appt-head"><strong>' + esc(c.id) + ' · ' + esc(roomName(c.maPhong)) + '</strong>' +
        '<span class="chips">' + statusChip(c) + (settle.congNo > 0 ? '<span class="chip chip-late">Nợ ' + esc(Util.money(settle.congNo)) + '</span>' : '') + '</span></div>' +
      '<div class="appt-facts">' +
        fact('Người thuê', esc(c.tenKhach) + ' · <a href="tel:' + esc(c.sdt) + '">' + esc(c.sdt) + '</a>') +
        fact('Thời hạn', esc(Util.fmtDate(c.ngayBatDau)) + ' – ' + esc(Util.fmtDate(c.ngayKetThuc))) +
        fact('Giá thuê / Tiền cọc', esc(Util.money(c.giaThue)) + ' / ' + esc(Util.money(c.tienCoc))) +
        fact('Số người · xe', c.soNguoi + ' người · ' + c.soXeMay + ' xe máy' + (c.soXeOto ? ' · ' + c.soXeOto + ' ô tô' : '')) +
        fact('Nguồn khách', esc(LEAD_SOURCES[c.nguon] || 'Chưa rõ') + (c.maNguoiDan ? ' · dẫn bởi ' + esc(userName(c.maNguoiDan) || c.maNguoiDan) : '')) +
        commissionFact(c) +
        fact('Chỉ số điện', c.chiSoDienDau + ' lúc bàn giao' + (bills.length ? ' · ' + last + ' ở hóa đơn gần nhất' : '')) +
        ended +
      '</div>' +
      (c.ghiChu ? '<div class="appt-note">Ghi chú: ' + esc(c.ghiChu) + '</div>' : '') +
      '<div class="appt-actions">' +
        (active ? '<button type="button" class="btn btn-primary" data-act="edit" data-id="' + esc(c.id) + '">Sửa hợp đồng</button>' +
                  '<button type="button" class="btn btn-outline" data-act="end" data-id="' + esc(c.id) + '">Trả phòng</button>' : '') +
        '<a class="btn btn-ghost" href="hoa-don.html?q=' + encodeURIComponent(roomName(c.maPhong)) + '">Hóa đơn</a>' +
        (bills.length === 0 ? '<button type="button" class="btn btn-ghost btn-danger" data-act="delete" data-id="' + esc(c.id) + '" aria-label="Xóa hợp đồng ' + esc(c.id) + '">Xóa</button>' : '') +
      '</div>' +
      historyHtml(c, bills) +
    '</article>';
  }

  function render() {
    const all = Lease.all();
    const kw = Util.norm($('f-q').value.trim());
    $('tabs').innerHTML = TABS.map((t) =>
      '<button type="button" class="tab' + (tab === t[0] ? ' active' : '') + '" data-tab="' + t[0] + '">' + t[1] + ' (' + all.filter((c) => inTab(c, t[0])).length + ')</button>'
    ).join('');

    const list = sorted(all.filter((c) => inTab(c, tab) &&
      (!kw || Util.norm([c.id, c.tenKhach, c.sdt, roomName(c.maPhong)].join(' ')).indexOf(kw) >= 0)));
    const active = all.filter((c) => c.trangThai === 'hieuLuc').length;
    $('count-text').textContent = all.length + ' hợp đồng · ' + active + ' đang hiệu lực · ' + (all.length - active) + ' đã kết thúc';
    $('lease-list').innerHTML = list.length
      ? list.map(card).join('')
      : '<div class="card empty"><p>' + (all.length ? 'Không có hợp đồng nào phù hợp.' : 'Chưa có hợp đồng nào. Bấm "Lập hợp đồng" khi có khách thuê phòng.') + '</p></div>';
    UI.updatePending();
  }

  $('tabs').addEventListener('click', (e) => {
    const b = e.target.closest('.tab');
    if (!b) return;
    tab = b.dataset.tab;
    render();
  });
  $('f-form').addEventListener('input', render);
  $('f-form').addEventListener('submit', (e) => { e.preventDefault(); render(); });

  /* ----- Hộp thoại lập / sửa hợp đồng ----- */
  const dlg = $('dlg');
  const openDlg = (d) => { if (typeof d.showModal === 'function') d.showModal(); else d.setAttribute('open', ''); };
  const closeDlg = (d) => { if (typeof d.close === 'function') d.close(); else d.removeAttribute('open'); };

  function addMonthsISO(iso, n) {
    const p = iso.split('-').map(Number);
    const d = new Date(p[0], p[1] - 1 + n, p[2]);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  /* Phòng nào lập được hợp đồng mới: chưa có hợp đồng đang hiệu lực (còn trống, hoặc đã đánh dấu thuê nhưng chưa lập hợp đồng) */
  const freeRooms = () => rooms().filter((r) => !Lease.active(r.id))
    .sort((a, b) => a.ten.localeCompare(b.ten, 'vi', { numeric: true }));

  function applyRoomDefaults(r) {
    if (!r) return;
    $('c-gia').value = r.giaThue;
    $('c-coc').value = (r.phi && r.phi.coc !== undefined) ? r.phi.coc : r.giaThue;
    $('c-nguoi-help').textContent = 'Phòng này cho ở tối đa ' + r.soNguoi + ' người.';
  }

  /* ----- Nguồn khách, khách tiềm năng, người dẫn khách ----- */
  const introducers = () => DB.get('users', []).filter((u) => (u.vaiTro === 'sale' || u.vaiTro === 'ctv') && !u.khoa)
    .sort((a, b) => a.hoTen.localeCompare(b.hoTen, 'vi'));
  const userName = (uid) => { const u = DB.get('users', []).find((x) => x.id === uid); return u ? u.hoTen + ' (' + (u.vaiTro === 'ctv' ? 'CTV' : 'Sale') + ')' : ''; };
  const openLeads = () => Lead.all().filter((l) => l.trangThai !== 'huy' && l.trangThai !== 'daThue')
    .sort((a, b) => String(b.taoLuc).localeCompare(String(a.taoLuc)));

  function fillSourceFields(c, presetLead) {
    $('c-nguon').innerHTML = '<option value="">Chưa rõ</option>' + Object.keys(LEAD_SOURCES).map((k) => '<option value="' + k + '">' + esc(LEAD_SOURCES[k]) + '</option>').join('');
    const people = introducers();
    $('c-dan').innerHTML = '<option value="">Không có (khách tự đến)</option>' + people.map((u) => '<option value="' + esc(u.id) + '">' + esc(u.hoTen) + ' · ' + (u.vaiTro === 'ctv' ? 'Cộng tác viên' : 'Sale') + '</option>').join('');
    if (c) {
      const lead = c.maLead ? Lead.find(c.maLead) : null;
      $('c-lead').innerHTML = '<option>' + (lead ? esc(lead.id + ' · ' + lead.ten) : 'Không gắn khách tiềm năng') + '</option>';
      $('c-lead').disabled = true;
      $('c-lead-help').textContent = '';
      $('c-nguon').value = c.nguon || '';
      if (c.maNguoiDan && !people.some((u) => u.id === c.maNguoiDan)) {
        $('c-dan').innerHTML += '<option value="' + esc(c.maNguoiDan) + '">' + esc(userName(c.maNguoiDan) || c.maNguoiDan) + '</option>';
      }
      $('c-dan').value = c.maNguoiDan || '';
      $('c-dan').disabled = true;
      const hh = Commission.all().find((x) => x.maHopDong === c.id);
      $('c-dan-help').textContent = hh
        ? 'Hoa hồng ' + Util.money(hh.soTien) + ' (' + hh.phanTram + '%) đã chốt khi lập hợp đồng, không đổi được. Nếu chọn nhầm, hãy xóa hợp đồng (khi chưa có hóa đơn) rồi lập lại.'
        : 'Người dẫn khách đã chốt khi lập hợp đồng, không đổi được.';
      return;
    }
    const leads = openLeads();
    $('c-lead').disabled = false;
    $('c-lead').innerHTML = '<option value="">Không chọn (khách mới, chưa có trong danh sách)</option>' +
      leads.map((l) => '<option value="' + esc(l.id) + '">' + esc(l.id + ' · ' + l.ten + ' · ' + l.sdt) + '</option>').join('');
    $('c-lead-help').textContent = leads.length ? 'Chọn để tự điền tên, số điện thoại, nguồn và người dẫn khách. Nhập trùng số điện thoại thì hệ thống cũng tự gắn.' : 'Chưa có khách tiềm năng nào đang chờ.';
    $('c-nguon').value = '';
    $('c-dan').disabled = false;
    $('c-dan').value = '';
    if (presetLead && leads.some((l) => l.id === presetLead)) {
      $('c-lead').value = presetLead;
      applyLead();
    } else {
      suggestFromRoom();
    }
    updateCommissionHelp();
  }

  /* Chọn khách tiềm năng thì điền sẵn thông tin liên quan */
  function applyLead() {
    const l = Lead.find($('c-lead').value);
    if (!l) { updateCommissionHelp(); return; }
    $('c-ten').value = l.ten;
    $('c-sdt').value = l.sdt;
    $('c-nguon').value = l.nguon || '';
    const dan = l.maCtv || ((l.maPhuTrach && introducers().some((u) => u.id === l.maPhuTrach)) ? l.maPhuTrach : '');
    if (dan && introducers().some((u) => u.id === dan)) $('c-dan').value = dan;
    else suggestFromRoom();
    updateCommissionHelp();
  }

  /* Chưa có người dẫn khách thì gợi ý sale đã dẫn khách xem đúng phòng này gần nhất */
  function suggestFromRoom() {
    if ($('c-dan').value || editingId !== null) return;
    const s = Lease.suggestIntroducer($('c-phong').value);
    if (s && introducers().some((u) => u.id === s.maNguoiDan)) {
      $('c-dan').value = s.maNguoiDan;
      if (!$('c-nguon').value && s.nguon && LEAD_SOURCES[s.nguon]) $('c-nguon').value = s.nguon;
    }
  }

  function updateCommissionHelp() {
    if (editingId !== null) return;
    const u = DB.get('users', []).find((x) => x.id === $('c-dan').value);
    const gia = Number($('c-gia').value) || 0;
    if (!u) { $('c-dan-help').textContent = 'Chọn người dẫn khách để ghi nhận hoa hồng. Bỏ trống nếu khách tự đến.'; return; }
    const pct = Commission.settings().hoaHong[u.vaiTro].phanTram;
    $('c-dan-help').textContent = 'Hoa hồng dự kiến: ' + Util.money(Math.round(gia * pct / 100)) + ' (' + pct + '% tiền thuê một tháng), ghi nhận khi lưu hợp đồng.';
  }

  function openForm(id, presetRoom, presetLead) {
    editingId = id;
    const c = id ? Lease.find(id) : null;
    $('dlg-title').textContent = c ? 'Sửa hợp đồng ' + c.id : 'Lập hợp đồng';
    $('c-error').textContent = '';
    const sel = $('c-phong');

    if (c) {
      sel.innerHTML = '<option value="' + esc(c.maPhong) + '">' + esc(roomName(c.maPhong)) + '</option>';
      sel.disabled = true;
      $('c-phong-help').textContent = 'Không đổi được phòng của hợp đồng đã lập. Nếu lập nhầm phòng, hãy xóa (khi chưa có hóa đơn) rồi lập lại.';
      const r = rooms().find((x) => x.id === c.maPhong);
      $('c-nguoi-help').textContent = r ? 'Phòng này cho ở tối đa ' + r.soNguoi + ' người.' : '';
      $('c-ten').value = c.tenKhach;
      $('c-sdt').value = c.sdt;
      $('c-nguoi').value = c.soNguoi;
      $('c-xemay').value = c.soXeMay;
      $('c-xeoto').value = c.soXeOto;
      $('c-bd').value = c.ngayBatDau;
      $('c-kt').value = c.ngayKetThuc;
      $('c-gia').value = c.giaThue;
      $('c-coc').value = c.tienCoc;
      $('c-dien').value = c.chiSoDienDau;
      const hasBills = Bill.forContract(c.id).length > 0;
      $('c-dien').disabled = hasBills;
      $('c-dien-help').textContent = hasBills ? 'Đã có hóa đơn nên không đổi chỉ số điện ban đầu nữa.' : 'Số trên đồng hồ điện lúc bàn giao phòng.';
      $('c-ghichu').value = c.ghiChu || '';
      $('c-submit').disabled = false;
    } else {
      const free = freeRooms();
      sel.disabled = !free.length;
      sel.innerHTML = free.length
        ? free.map((r) => '<option value="' + esc(r.id) + '">' + esc(r.ten) + (r.ma ? ' (' + esc(r.ma) + ')' : '') + ' · ' + esc(Util.money(r.giaThue)) + '/tháng · ' +
            (r.trangThai === 'trong' ? 'còn trống' : 'đã thuê, chưa có hợp đồng') + '</option>').join('')
        : '<option value="">Không còn phòng nào chưa có hợp đồng</option>';
      if (presetRoom && free.some((r) => r.id === presetRoom)) sel.value = presetRoom;
      $('c-phong-help').textContent = free.length ? 'Chỉ hiện các phòng chưa có hợp đồng đang hiệu lực.' : 'Hãy thêm phòng mới, hoặc trả phòng ở hợp đồng cũ trước.';
      $('c-ten').value = '';
      $('c-sdt').value = '';
      $('c-nguoi').value = 1;
      $('c-xemay').value = 1;
      $('c-xeoto').value = 0;
      $('c-bd').value = Util.todayISO();
      $('c-kt').value = addMonthsISO(Util.todayISO(), 12);
      $('c-dien').value = 0;
      $('c-dien').disabled = false;
      $('c-dien-help').textContent = 'Số trên đồng hồ điện lúc bàn giao phòng.';
      $('c-ghichu').value = '';
      applyRoomDefaults(free.find((r) => r.id === sel.value));
      $('c-submit').disabled = !free.length;
    }
    fillSourceFields(c, presetLead);
    openDlg(dlg);
    dlg.scrollTop = 0;
    (c ? $('c-ten') : (sel.disabled ? $('dlg-cancel') : sel)).focus();
  }

  $('c-phong').addEventListener('change', () => {
    if (editingId === null) {
      applyRoomDefaults(rooms().find((r) => r.id === $('c-phong').value));
      suggestFromRoom();
      updateCommissionHelp();
    }
  });
  $('c-lead').addEventListener('change', applyLead);
  $('c-dan').addEventListener('change', updateCommissionHelp);
  $('c-gia').addEventListener('input', updateCommissionHelp);
  $('dlg-close').addEventListener('click', () => closeDlg(dlg));
  $('dlg-cancel').addEventListener('click', () => closeDlg(dlg));
  $('btn-add').addEventListener('click', () => openForm(null));

  $('form-lease').addEventListener('submit', (e) => {
    e.preventDefault();
    const data = {
      maPhong: $('c-phong').value, tenKhach: $('c-ten').value, sdt: $('c-sdt').value,
      soNguoi: $('c-nguoi').value, soXeMay: $('c-xemay').value, soXeOto: $('c-xeoto').value,
      ngayBatDau: $('c-bd').value, ngayKetThuc: $('c-kt').value,
      giaThue: $('c-gia').value, tienCoc: $('c-coc').value, chiSoDienDau: $('c-dien').value, ghiChu: $('c-ghichu').value,
      nguon: $('c-nguon').value, maNguoiDan: $('c-dan').value || null, maLead: $('c-lead').value || null
    };
    const adding = editingId === null;
    if (!adding) { delete data.maNguoiDan; delete data.maLead; }       // người dẫn khách và khách tiềm năng đã chốt lúc lập hợp đồng
    const res = adding ? Lease.create(data) : Lease.update(editingId, data);
    if (!res.ok) { $('c-error').textContent = res.msg; return; }
    closeDlg(dlg);
    showMsg(true, adding
      ? 'Đã lập hợp đồng ' + res.contract.id + ' cho ' + res.contract.tenKhach + ' (' + res.roomName + '). Phòng đã chuyển sang trạng thái Đã thuê.' +
          (res.commission ? ' Đã ghi hoa hồng ' + Util.money(res.commission.soTien) + ' cho ' + userName(res.commission.maNguoi) + '.' : '')
      : 'Đã cập nhật hợp đồng ' + res.contract.id + '.');
    tab = 'hieuLuc';
    render();
  });

  /* ----- Trả phòng ----- */
  const dlgEnd = $('dlg-end');

  function renderSettle() {
    const c = Lease.find(endingId);
    if (!c) return;
    const s = Lease.settlement(c);
    let html = '<div class="settle-row"><span>Tiền cọc đã nhận</span><b>' + esc(Util.money(c.tienCoc)) + '</b></div>';
    if (s.unpaid.length) {
      html += '<div class="settle-row"><span>Hóa đơn chưa thu (' + s.unpaid.length + '): ' + esc(s.unpaid.map((i) => Util.fmtMonth(i.thang)).join(', ')) + '</span><b>− ' + esc(Util.money(Math.min(s.congNo, c.tienCoc))) + '</b></div>';
    }
    html += '<div class="settle-row total"><span>Hoàn lại cho khách</span><b>' + esc(Util.money(s.hoanCoc)) + '</b></div>';
    if (s.conNo > 0) html += '<div class="settle-warn">Khách còn nợ thêm ' + esc(Util.money(s.conNo)) + ' ngoài tiền cọc. Hóa đơn chưa thu vẫn được giữ ở mục Hóa đơn.</div>';
    html += '<p class="help">Chưa lập hóa đơn tháng cuối? Hãy lập ở <a href="hoa-don.html?q=' + encodeURIComponent(roomName(c.maPhong)) + '">mục Hóa đơn</a> trước khi trả phòng để được tính vào tiền cọc.</p>';
    $('end-settle').innerHTML = html;
  }

  function openEnd(id) {
    const c = Lease.find(id);
    if (!c) return;
    endingId = id;
    $('end-title').textContent = 'Trả phòng ' + roomName(c.maPhong);
    $('end-info').textContent = 'Hợp đồng ' + c.id + ' của ' + c.tenKhach + ', thuê từ ' + Util.fmtDate(c.ngayBatDau) + ' đến ' + Util.fmtDate(c.ngayKetThuc) + '.';
    $('end-ngay').value = Util.todayISO();
    $('end-ngay').min = c.ngayBatDau;
    $('end-ngay').max = Util.todayISO();
    $('end-error').textContent = '';
    renderSettle();
    openDlg(dlgEnd);
    $('end-ngay').focus();
  }
  $('end-close').addEventListener('click', () => closeDlg(dlgEnd));
  $('end-cancel').addEventListener('click', () => closeDlg(dlgEnd));
  $('form-end').addEventListener('submit', (e) => {
    e.preventDefault();
    const res = Lease.end(endingId, $('end-ngay').value);
    if (!res.ok) { $('end-error').textContent = res.msg; return; }
    closeDlg(dlgEnd);
    showMsg(true, 'Đã trả phòng ' + roomName(res.contract.maPhong) + ' (hợp đồng ' + res.contract.id + '). Hoàn lại cho khách ' + Util.money(res.settlement.hoanCoc) +
      (res.settlement.conNo > 0 ? ', khách còn nợ thêm ' + Util.money(res.settlement.conNo) : '') + '. Phòng đã chuyển về Còn trống.');
    tab = 'ketThuc';
    render();
  });

  /* ----- Nút trong danh sách ----- */
  $('lease-list').addEventListener('click', async (e) => {
    const btn = e.target.closest('button[data-act]');
    if (!btn) return;
    const id = btn.dataset.id;
    if (btn.dataset.act === 'edit') { openForm(id); return; }
    if (btn.dataset.act === 'end') { openEnd(id); return; }
    if (btn.dataset.act === 'delete') {
      const c = Lease.find(id);
      if (!c) return;
      if (!(await UI.confirm('Xóa hợp đồng ' + id + ' của ' + c.tenKhach + '?' + (c.trangThai === 'hieuLuc' ? ' Phòng sẽ chuyển về Còn trống.' : '') + ' Việc này không hoàn tác được.', { title: 'Xóa hợp đồng', ok: 'Xóa hợp đồng', danger: true }))) return;
      const res = Lease.remove(id);
      showMsg(res.ok, res.ok ? 'Đã xóa hợp đồng ' + id + '.' : res.msg);
      render();
    }
  });

  /* Mở từ trang khác: ?q=tên phòng điền sẵn ô tìm, ?tao=P101 mở sẵn form lập hợp đồng cho phòng đó, ?khach=KH-0001 điền sẵn khách tiềm năng */
  if (params.get('q')) $('f-q').value = params.get('q');
  render();
  if (params.get('tao') || params.get('khach')) openForm(null, params.get('tao'), params.get('khach'));
})();

/* ===== hoa-hong.js =====
   chu/hoa-hong.html: chủ trọ đặt tỷ lệ hoa hồng, xem tổng hợp theo người, trả hoặc hủy trả từng khoản, trả hết cho một người, xuất CSV. */
(function () {
  DB.init();
  const user = Auth.require('chu');
  if (!user) return;
  UI.staffHeader('hoahong', user);

  const $ = (id) => document.getElementById(id);
  const esc = Util.esc;
  const TABS = [['chuaTra', 'Chưa trả'], ['daTra', 'Đã trả'], ['all', 'Tất cả']];
  let tab = 'chuaTra';

  const users = () => DB.get('users', []);
  const who = (uid) => users().find((u) => u.id === uid) || null;
  const whoName = (uid) => { const u = who(uid); return u ? u.hoTen : uid + ' (đã xóa)'; };
  const roleText = (r) => r === 'ctv' ? 'Cộng tác viên' : 'Sale';
  const showMsg = (ok, text) => { $('msg').innerHTML = '<div class="notice' + (ok ? '' : ' error') + '" role="' + (ok ? 'status' : 'alert') + '">' + esc(text) + '</div>'; };
  const tenantOf = (cm) => { const c = Lease.find(cm.maHopDong); return c ? c.tenKhach : ''; };

  function filtered() {
    const person = $('f-nguoi').value, month = $('f-thang').value;
    return Commission.all().filter((x) => (tab === 'all' || (tab === 'daTra' ? x.trangThai === 'daTra' : x.trangThai !== 'daTra')) &&
      (!person || x.maNguoi === person) && (!month || String(x.taoLuc).slice(0, 7) === month))
      .sort((a, b) => String(b.taoLuc).localeCompare(String(a.taoLuc)));
  }

  function renderStats() {
    const all = Commission.all();
    const t = Commission.totals(all);
    $('stats').innerHTML =
      UI.statBox('Tổng hoa hồng đã ghi', Util.moneyShort(t.total), t.count + ' khoản', 'coin', false) +
      UI.statBox('Đã trả', Util.moneyShort(t.paid), t.paidCount + ' khoản', 'wallet', false) +
      UI.statBox('Chưa trả', Util.moneyShort(t.unpaid), t.unpaidCount ? t.unpaidCount + ' khoản đang chờ' : 'Đã trả hết', 'wallet', t.unpaidCount > 0);
  }

  function renderSummary() {
    const groups = {};
    Commission.all().forEach((x) => { (groups[x.maNguoi] = groups[x.maNguoi] || []).push(x); });
    const ids = Object.keys(groups).sort((a, b) => Commission.totals(groups[b]).unpaid - Commission.totals(groups[a]).unpaid);
    $('sum-table').innerHTML = ids.length
      ? '<div class="tbl-wrap"><table class="sheet-table" id="sum"><thead><tr><th>Người nhận</th><th class="num">Số khoản</th><th class="num">Chưa trả</th><th class="num">Đã trả</th><th class="num">Tổng</th><th></th></tr></thead><tbody>' +
        ids.map((uid) => {
          const t = Commission.totals(groups[uid]);
          return '<tr><td>' + esc(whoName(uid)) + '<br><small class="muted">' + roleText(groups[uid][0].vaiTro) + '</small></td>' +
            '<td class="num">' + t.count + '</td><td class="num">' + esc(Util.money(t.unpaid)) + '</td><td class="num">' + esc(Util.money(t.paid)) + '</td><td class="num">' + esc(Util.money(t.total)) + '</td>' +
            '<td>' + (t.unpaidCount ? '<button type="button" class="btn btn-outline btn-sm" data-act="pay-all" data-uid="' + esc(uid) + '">Trả hết (' + t.unpaidCount + ')</button>' : '') + '</td></tr>';
        }).join('') + '</tbody></table></div>'
      : '<p class="muted">Chưa có khoản hoa hồng nào. Khi lập hợp đồng và chọn người dẫn khách, hoa hồng sẽ tự được ghi ở đây.</p>';
  }

  function renderList() {
    const all = Commission.all();
    $('tabs').innerHTML = TABS.map((t) => '<button type="button" class="tab' + (tab === t[0] ? ' active' : '') + '" data-tab="' + t[0] + '">' + t[1] + '</button>').join('');
    const list = filtered();
    $('btn-csv').disabled = list.length === 0;
    $('list-table').innerHTML = list.length
      ? '<div class="tbl-wrap"><table class="sheet-table" id="list"><thead><tr><th>Mã</th><th>Người nhận</th><th>Hợp đồng</th><th class="num">Tiền thuê</th><th class="num">Tỷ lệ</th><th class="num">Hoa hồng</th><th>Tình trạng</th><th></th></tr></thead><tbody>' +
        list.map((x) =>
          '<tr data-id="' + esc(x.id) + '"><td>' + esc(x.id) + '</td>' +
          '<td>' + esc(whoName(x.maNguoi)) + '<br><small class="muted">' + roleText(x.vaiTro) + '</small></td>' +
          '<td>' + esc(x.maHopDong) + '<br><small class="muted">' + esc(Util.roomName(x.maPhong)) + ' · ' + esc(tenantOf(x)) + '</small></td>' +
          '<td class="num">' + esc(Util.money(x.tienThue)) + '</td><td class="num">' + x.phanTram + '%</td><td class="num">' + esc(Util.money(x.soTien)) + '</td>' +
          '<td>' + (x.trangThai === 'daTra' ? '<span class="chip chip-done">Đã trả ' + esc(Util.fmtDate(x.ngayTra)) + '</span>' : '<span class="chip chip-wait">Chưa trả</span>') + '</td>' +
          '<td>' + (x.trangThai === 'daTra'
            ? '<button type="button" class="btn btn-ghost btn-sm" data-act="unpay" data-id="' + esc(x.id) + '">Hủy trả</button>'
            : '<button type="button" class="btn btn-primary btn-sm" data-act="pay" data-id="' + esc(x.id) + '">Đã trả</button>') + '</td></tr>').join('') +
        '</tbody></table></div>'
      : '<p class="muted">' + (all.length ? 'Không có khoản nào phù hợp bộ lọc.' : 'Chưa có khoản hoa hồng nào.') + '</p>';
  }

  function fillFilters() {
    const ids = Array.from(new Set(Commission.all().map((x) => x.maNguoi)));
    const cur = $('f-nguoi').value;
    $('f-nguoi').innerHTML = '<option value="">Tất cả mọi người</option>' + ids.map((uid) => '<option value="' + esc(uid) + '">' + esc(whoName(uid)) + '</option>').join('');
    $('f-nguoi').value = cur;
  }

  function render() { renderStats(); renderSummary(); renderList(); }

  function loadSettings() {
    const s = Commission.settings().hoaHong;
    $('s-sale').value = s.sale.phanTram;
    $('s-ctv').value = s.ctv.phanTram;
  }

  $('form-set').addEventListener('submit', (e) => {
    e.preventDefault();
    const sale = $('s-sale').value === '' ? NaN : Number($('s-sale').value);
    const ctv = $('s-ctv').value === '' ? NaN : Number($('s-ctv').value);
    const r = Commission.saveSettings(sale, ctv);
    $('set-error').textContent = r.ok ? '' : r.msg;
    if (r.ok) showMsg(true, 'Đã lưu tỷ lệ hoa hồng: sale ' + sale + '%, cộng tác viên ' + ctv + '%. Áp dụng cho hợp đồng lập từ bây giờ.');
  });

  /* Trả: ghi nhận đã trả cho một khoản (hoặc tất cả khoản chưa trả của một người) */
  async function pay(ids, label, sum) {
    if (!(await UI.confirm('Xác nhận đã trả ' + label + ' (' + Util.money(sum) + ')? Người nhận sẽ nhận được thông báo.', { title: 'Xác nhận trả hoa hồng', ok: 'Đã trả' }))) return;
    const r = Commission.payMany(ids);
    showMsg(r.ok, r.ok ? 'Đã ghi nhận trả ' + r.count + ' khoản hoa hồng, tổng ' + Util.money(r.sum) + '.' : r.msg);
    render();
  }

  document.addEventListener('click', async (e) => {
    const b = e.target.closest('button[data-act]');
    if (!b) return;
    if (b.dataset.act === 'pay') {
      const x = Commission.all().find((i) => i.id === b.dataset.id);
      if (!x) { showMsg(false, 'Không tìm thấy khoản hoa hồng này.'); render(); return; }
      await pay([x.id], 'hoa hồng ' + x.id + ' cho ' + whoName(x.maNguoi), x.soTien);
    } else if (b.dataset.act === 'pay-all') {
      const todo = Commission.all().filter((x) => x.maNguoi === b.dataset.uid && x.trangThai !== 'daTra');
      if (!todo.length) { render(); return; }
      await pay(todo.map((x) => x.id), todo.length + ' khoản hoa hồng của ' + whoName(b.dataset.uid), todo.reduce((t, x) => t + x.soTien, 0));
    } else if (b.dataset.act === 'unpay') {
      if (!(await UI.confirm('Hủy ghi nhận đã trả của khoản ' + b.dataset.id + '? Khoản này sẽ quay lại danh sách chưa trả.', { title: 'Hủy ghi nhận đã trả', ok: 'Hủy ghi nhận', danger: true }))) return;
      const r = Commission.unpay(b.dataset.id);
      showMsg(r.ok, r.ok ? 'Đã chuyển khoản ' + b.dataset.id + ' về chưa trả.' : r.msg);
      render();
    }
  });

  $('tabs').addEventListener('click', (e) => { const b = e.target.closest('.tab'); if (!b) return; tab = b.dataset.tab; renderList(); });
  $('f-form').addEventListener('input', renderList);
  $('f-form').addEventListener('submit', (e) => e.preventDefault());

  $('btn-csv').addEventListener('click', () => {
    const list = filtered();
    const rows = [['Mã', 'Người nhận', 'Vai trò', 'Hợp đồng', 'Phòng', 'Người thuê', 'Tiền thuê', 'Tỷ lệ (%)', 'Hoa hồng', 'Tình trạng', 'Ngày trả']].concat(list.map((x) =>
      [x.id, whoName(x.maNguoi), roleText(x.vaiTro), x.maHopDong, Util.roomName(x.maPhong), tenantOf(x), x.tienThue, x.phanTram, x.soTien, x.trangThai === 'daTra' ? 'Đã trả' : 'Chưa trả', x.ngayTra ? Util.fmtDate(x.ngayTra) : '']));
    showMsg(true, 'Đã tạo file ' + CSV.download('hoa-hong', rows) + ' gồm ' + list.length + ' khoản.');
  });
  window.addEventListener('storage', (e) => { if (e.key === 'pt_commissions') { fillFilters(); render(); } });

  fillFilters();
  loadSettings();
  render();
})();

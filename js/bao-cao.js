/* ===== bao-cao.js =====
   chu/bao-cao.html: ba báo cáo cho chủ trọ.
   1. Doanh thu và công nợ: số liệu theo tháng, biểu đồ hóa đơn 12 tháng, phòng nào đã trả / chưa trả / chưa lập hóa đơn.
   2. Nhân viên và CTV: lịch nhận, dẫn xem, hợp đồng, tỷ lệ chốt, hoa hồng.
   3. Tiếp thị: lượt truy cập, liên hệ, đã xem, đã thuê, theo nguồn khách.
   Mọi số liệu tính từ dữ liệu gốc (hóa đơn, hợp đồng, khách, lịch hẹn), không lưu số tổng sẵn. */
(function () {
  DB.init();
  const user = Auth.require('chu');
  if (!user) return;
  UI.staffHeader('baocao', user);

  const $ = (id) => document.getElementById(id);
  const esc = Util.esc;
  const TABS = ['doanhthu', 'nhansu', 'marketing'];
  const params = new URLSearchParams(location.search);
  let tab = TABS.indexOf(params.get('tab')) >= 0 ? params.get('tab') : 'doanhthu';
  const thisMonth = Util.todayISO().slice(0, 7);
  let month = /^\d{4}-(0[1-9]|1[0-2])$/.test(params.get('thang') || '') ? params.get('thang') : thisMonth;
  let tableView = false;
  const csvRows = {};            // dữ liệu CSV của từng báo cáo, cập nhật mỗi lần vẽ

  const num = (n) => Util.fmt(Math.round(n || 0));
  const userName = (uid) => { const u = DB.get('users', []).find((x) => x.id === uid); return u ? u.hoTen : uid; };
  const pct = (a, b) => b ? Math.round(a / b * 100) : 0;
  const localDay = (iso) => { const d = new Date(iso); return isNaN(d.getTime()) ? '' : d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const showMsg = (ok, text) => { $('msg').innerHTML = '<div class="notice' + (ok ? '' : ' error') + '" role="' + (ok ? 'status' : 'alert') + '">' + esc(text) + '</div>'; };

  /* ================= 1. Doanh thu và công nợ ================= */
  function monthRows(ym) {
    const contracts = Lease.all().filter((c) => c.ngayBatDau.slice(0, 7) <= ym && (c.trangThai === 'hieuLuc' || String(c.ngayTraPhong || '').slice(0, 7) >= ym));
    return contracts.map((c) => {
      const inv = Bill.forContract(c.id).find((i) => i.thang === ym) || null;
      return { c: c, inv: inv, st: inv ? inv.trangThai : 'chuaLap', total: inv ? Bill.total(inv) : 0 };
    }).sort((a, b) => Util.roomName(a.c.maPhong).localeCompare(Util.roomName(b.c.maPhong), 'vi', { numeric: true }));
  }

  /* Tổng hóa đơn từng tháng trong 12 tháng kết thúc ở tháng đang xem */
  function series12(endYm) {
    const out = [];
    for (let i = 11; i >= 0; i--) {
      const ym = Bill.shiftMonth(endYm, -i);
      const invs = Bill.all().filter((x) => x.thang === ym);
      const paid = invs.filter((x) => x.trangThai === 'daThu').reduce((t, x) => t + Bill.total(x), 0);
      const debt = invs.filter((x) => x.trangThai !== 'daThu').reduce((t, x) => t + Bill.total(x), 0);
      out.push({ ym: ym, paid: paid, debt: debt, total: paid + debt });
    }
    return out;
  }

  function renderRevenueStats(rows) {
    const invs = rows.filter((r) => r.inv);
    const paid = invs.filter((r) => r.st === 'daThu').reduce((t, r) => t + r.total, 0);
    const unpaid = invs.filter((r) => r.st === 'chuaThu').reduce((t, r) => t + r.total, 0);
    const paidRooms = rows.filter((r) => r.st === 'daThu').length;
    const missing = rows.filter((r) => r.st === 'chuaLap').length;
    const debt = Bill.debt();
    $('rev-stats').innerHTML =
      UI.statBox('Doanh thu đã lập', Util.moneyShort(paid + unpaid), invs.length + ' hóa đơn trong tháng', 'receipt', false) +
      UI.statBox('Đã thu', Util.moneyShort(paid), paidRooms + ' trên ' + rows.length + ' phòng đã trả tiền', 'wallet', false) +
      UI.statBox('Còn phải thu tháng này', Util.moneyShort(unpaid), missing ? missing + ' phòng chưa lập hóa đơn' : 'Đã lập hóa đơn đủ', 'wallet', unpaid > 0 || missing > 0) +
      UI.statBox('Công nợ mọi tháng', Util.moneyShort(debt.sum), debt.count + ' hóa đơn chưa thu', 'chart', debt.count > 0);
  }

  function renderRoomTable(rows) {
    const label = { daThu: 'Đã thu', chuaThu: 'Chưa thu', chuaLap: 'Chưa lập hóa đơn' };
    const chip = { daThu: 'chip-done', chuaThu: 'chip-late', chuaLap: 'chip-wait' };
    csvRows.doanhthu = [['Phòng', 'Người thuê', 'Hợp đồng', 'Tháng', 'Tổng hóa đơn', 'Tình trạng', 'Ngày thu']].concat(rows.map((r) =>
      [Util.roomName(r.c.maPhong), r.c.tenKhach, r.c.id, Util.fmtMonth(month), r.inv ? r.total : '', label[r.st], r.inv && r.inv.ngayThu ? Util.fmtDate(r.inv.ngayThu) : '']));
    $('room-table').innerHTML = rows.length
      ? '<div class="tbl-wrap"><table class="sheet-table" id="rooms"><thead><tr><th>Phòng</th><th>Người thuê</th><th class="num">Hóa đơn</th><th>Tình trạng</th></tr></thead><tbody>' +
        rows.map((r) => '<tr><td>' + esc(Util.roomName(r.c.maPhong)) + '<br><small class="muted">' + esc(r.c.id) + '</small></td><td>' + esc(r.c.tenKhach) + '</td>' +
          '<td class="num">' + (r.inv ? esc(Util.money(r.total)) : '–') + '</td>' +
          '<td><span class="chip ' + chip[r.st] + '">' + label[r.st] + '</span>' + (r.st === 'daThu' && r.inv.ngayThu ? ' <small class="muted">' + esc(Util.fmtDate(r.inv.ngayThu)) + '</small>' : '') + '</td></tr>').join('') +
        '</tbody></table></div>'
      : '<p class="muted">Tháng này chưa có phòng nào đang cho thuê.</p>';
  }

  /* ----- Biểu đồ cột chồng: Đã thu và Còn nợ ----- */
  const tip = document.createElement('div');
  tip.className = 'chart-tip';
  tip.hidden = true;

  function niceStep(raw) {
    const mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const f = raw / mag;
    return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * mag;
  }
  const tick = (v, big) => v === 0 ? '0' : big ? (v / 1e6).toLocaleString('vi-VN') + ' tr' : (v / 1e3).toLocaleString('vi-VN') + 'K';
  /* Cột bo góc 4px ở đầu, vuông ở chân */
  function topRound(x, y, w, h, r) {
    if (h <= 0) return '';
    r = Math.min(r, h, w / 2);
    return 'M' + x + ',' + (y + h) + 'L' + x + ',' + (y + r) + 'Q' + x + ',' + y + ' ' + (x + r) + ',' + y + 'L' + (x + w - r) + ',' + y + 'Q' + (x + w) + ',' + y + ' ' + (x + w) + ',' + (y + r) + 'L' + (x + w) + ',' + (y + h) + 'Z';
  }
  const rect = (x, y, w, h) => h <= 0 ? '' : 'M' + x + ',' + y + 'h' + w + 'v' + h + 'h' + (-w) + 'Z';

  function drawChart() {
    const data = series12(month);
    const wrap = $('chart-wrap');
    const W = Math.max(300, wrap.clientWidth || 600), H = 270;
    const ml = 46, mr = 10, mt = 22, mb = 40;
    const pw = W - ml - mr, ph = H - mt - mb;
    const maxV = Math.max.apply(null, data.map((d) => d.total).concat([1]));
    const step = niceStep(maxV / 4);
    const top = Math.max(step * 4, Math.ceil(maxV / step) * step);
    const big = top >= 1e6;
    const band = pw / 12, barW = Math.min(24, Math.round(band * 0.6));
    const y = (v) => mt + ph - v / top * ph;
    const base = mt + ph;
    let svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '" role="img" aria-label="Biểu đồ cột: hóa đơn đã thu và còn nợ trong 12 tháng gần nhất. Xem số liệu ở dạng bảng bằng nút phía trên.">';
    for (let v = 0; v <= top + 1; v += step) {
      svg += '<line class="grid" x1="' + ml + '" x2="' + (W - mr) + '" y1="' + y(v) + '" y2="' + y(v) + '"/>' +
        '<text class="ax" x="' + (ml - 8) + '" y="' + (y(v) + 4) + '" text-anchor="end">' + tick(v, big) + '</text>';
    }
    const maxIdx = data.reduce((m, d, i) => d.total > data[m].total ? i : m, 0);
    const skip = band < 34 ? 2 : 1;
    data.forEach((d, i) => {
      const cx = ml + band * (i + 0.5), x = Math.round(cx - barW / 2);
      const hp = d.paid / top * ph, hd = d.debt / top * ph;
      const gap = d.paid > 0 && d.debt > 0 ? 2 : 0;
      const yp = base - hp, yd = yp - gap - hd;
      const label = Util.fmtMonth(d.ym) + ': đã thu ' + Util.money(d.paid) + ', còn nợ ' + Util.money(d.debt);
      svg += '<g class="col" tabindex="0" role="img" aria-label="' + esc(label) + '" data-i="' + i + '">' +
        '<rect class="hit" x="' + Math.round(ml + band * i) + '" y="' + mt + '" width="' + Math.round(band) + '" height="' + (ph + mb - 8) + '"/>' +
        (d.paid > 0 ? '<path class="seg sg-paid" d="' + (d.debt > 0 ? rect(x, yp, barW, hp) : topRound(x, yp, barW, hp, 4)) + '"/>' : '') +
        (d.debt > 0 ? '<path class="seg sg-debt" d="' + topRound(x, yd, barW, hd, 4) + '"/>' : '') +
        '</g>';
      if (i % skip === (data.length - 1) % skip) {
        const mm = Number(d.ym.slice(5));
        svg += '<text class="ax" x="' + cx + '" y="' + (base + 18) + '" text-anchor="middle">T' + mm + '</text>';
        if (i === 0 || mm === 1) svg += '<text class="ax ax-year" x="' + cx + '" y="' + (base + 32) + '" text-anchor="middle">' + d.ym.slice(0, 4) + '</text>';
      }
      /* Chỉ ghi số ở cột cao nhất và cột tháng đang xem */
      if (d.total > 0 && (i === maxIdx || i === data.length - 1)) {
        svg += '<text class="val" x="' + cx + '" y="' + (Math.min(yd, yp) - 6) + '" text-anchor="middle">' + Util.moneyShort(d.total) + '</text>';
      }
    });
    svg += '<line class="axis" x1="' + ml + '" x2="' + (W - mr) + '" y1="' + base + '" y2="' + base + '"/></svg>';
    wrap.innerHTML = svg;
    wrap.appendChild(tip);

    const show = (g) => {
      const d = data[Number(g.dataset.i)];
      tip.textContent = '';
      const t = document.createElement('strong');
      t.textContent = Util.fmtMonth(d.ym);
      tip.appendChild(t);
      [['sw-paid', 'Đã thu', d.paid], ['sw-debt', 'Còn nợ', d.debt], [null, 'Tổng hóa đơn', d.total]].forEach((r) => {
        const row = document.createElement('div');
        row.className = 'tip-row';
        const key = document.createElement('i');
        key.className = r[0] ? 'tip-key ' + r[0] : 'tip-key none';
        const v = document.createElement('b');
        v.textContent = Util.money(r[2]);
        const n = document.createElement('span');
        n.textContent = r[1];
        row.appendChild(key); row.appendChild(v); row.appendChild(n);
        tip.appendChild(row);
      });
      tip.hidden = false;
      const gb = g.getBoundingClientRect(), wb = wrap.getBoundingClientRect();
      let left = gb.left - wb.left + gb.width / 2 - tip.offsetWidth / 2;
      left = Math.max(0, Math.min(left, wb.width - tip.offsetWidth));
      tip.style.left = left + 'px';
      tip.style.top = Math.max(0, gb.top - wb.top - tip.offsetHeight - 6) + 'px';
    };
    wrap.querySelectorAll('.col').forEach((g) => {
      g.addEventListener('pointermove', () => show(g));
      g.addEventListener('pointerleave', () => { tip.hidden = true; });
      g.addEventListener('focus', () => show(g));
      g.addEventListener('blur', () => { tip.hidden = true; });
    });
    wrap.addEventListener('pointerleave', () => { tip.hidden = true; });

    $('chart-table').innerHTML = '<div class="tbl-wrap"><table class="sheet-table"><thead><tr><th>Tháng</th><th class="num">Đã thu</th><th class="num">Còn nợ</th><th class="num">Tổng hóa đơn</th></tr></thead><tbody>' +
      data.map((d) => '<tr><td>' + esc(Util.fmtMonth(d.ym)) + '</td><td class="num">' + esc(Util.money(d.paid)) + '</td><td class="num">' + esc(Util.money(d.debt)) + '</td><td class="num">' + esc(Util.money(d.total)) + '</td></tr>').join('') + '</tbody></table></div>';
  }

  function renderRevenue() {
    $('m-label').textContent = Util.fmtMonth(month);
    $('m-next').disabled = month >= thisMonth;
    const rows = monthRows(month);
    renderRevenueStats(rows);
    renderRoomTable(rows);
    $('chart-table').hidden = !tableView;
    $('chart-wrap').hidden = tableView;
    $('btn-table').textContent = tableView ? 'Xem dạng biểu đồ' : 'Xem dạng bảng';
    $('btn-table').setAttribute('aria-pressed', String(tableView));
    if (!tableView) drawChart(); else drawChart();
  }

  $('m-prev').addEventListener('click', () => { month = Bill.shiftMonth(month, -1); renderRevenue(); });
  $('m-next').addEventListener('click', () => { if (month < thisMonth) { month = Bill.shiftMonth(month, 1); renderRevenue(); } });
  $('m-now').addEventListener('click', () => { month = thisMonth; renderRevenue(); });
  $('btn-table').addEventListener('click', () => { tableView = !tableView; renderRevenue(); });

  /* ================= 2. Nhân viên và CTV ================= */
  function renderStaff() {
    const users = DB.get('users', []);
    const sales = users.filter((u) => u.vaiTro === 'sale');
    const ctvs = users.filter((u) => u.vaiTro === 'ctv');
    const sRows = sales.map((u) => ({ u: u, p: Perf.sale(u.id) }));
    const cRows = ctvs.map((u) => ({ u: u, p: Perf.ctv(u.id) }));
    const sum = (rows, f) => rows.reduce((t, r) => t + f(r.p), 0);
    const name = (u) => esc(u.hoTen) + (u.khoa ? ' <span class="chip chip-cancel">Đã khóa</span>' : '');

    $('sale-table').innerHTML = sRows.length
      ? '<div class="tbl-wrap"><table class="sheet-table" id="sale-perf"><thead><tr><th>Nhân viên</th><th class="num">Lịch đã nhận</th><th class="num">Đã dẫn xem</th><th class="num">Hợp đồng</th><th class="num">Tỷ lệ chốt</th><th class="num">Hoa hồng chưa trả</th><th class="num">Hoa hồng đã trả</th></tr></thead><tbody>' +
        sRows.map((r) => '<tr><td>' + name(r.u) + '</td><td class="num">' + r.p.assigned + '</td><td class="num">' + r.p.viewed + '</td><td class="num">' + r.p.rented + '</td><td class="num">' + r.p.rate + '%</td><td class="num">' + esc(Util.money(r.p.money.unpaid)) + '</td><td class="num">' + esc(Util.money(r.p.money.paid)) + '</td></tr>').join('') +
        '</tbody><tfoot><tr><td>Tổng</td><td class="num">' + sum(sRows, (p) => p.assigned) + '</td><td class="num">' + sum(sRows, (p) => p.viewed) + '</td><td class="num">' + sum(sRows, (p) => p.rented) + '</td><td class="num">' + pct(sum(sRows, (p) => p.rented), sum(sRows, (p) => p.viewed)) + '%</td><td class="num">' + esc(Util.money(sum(sRows, (p) => p.money.unpaid))) + '</td><td class="num">' + esc(Util.money(sum(sRows, (p) => p.money.paid))) + '</td></tr></tfoot></table></div>'
      : '<p class="muted">Chưa có tài khoản sale nào.</p>';

    $('ctv-table').innerHTML = cRows.length
      ? '<div class="tbl-wrap"><table class="sheet-table" id="ctv-perf"><thead><tr><th>Cộng tác viên</th><th class="num">Khách giới thiệu</th><th class="num">Đã đi xem</th><th class="num">Đã thuê</th><th class="num">Tỷ lệ thuê</th><th class="num">Hoa hồng chưa trả</th><th class="num">Hoa hồng đã trả</th></tr></thead><tbody>' +
        cRows.map((r) => '<tr><td>' + name(r.u) + '</td><td class="num">' + r.p.leads + '</td><td class="num">' + r.p.viewed + '</td><td class="num">' + r.p.rented + '</td><td class="num">' + r.p.rate + '%</td><td class="num">' + esc(Util.money(r.p.money.unpaid)) + '</td><td class="num">' + esc(Util.money(r.p.money.paid)) + '</td></tr>').join('') +
        '</tbody><tfoot><tr><td>Tổng</td><td class="num">' + sum(cRows, (p) => p.leads) + '</td><td class="num">' + sum(cRows, (p) => p.viewed) + '</td><td class="num">' + sum(cRows, (p) => p.rented) + '</td><td class="num">' + pct(sum(cRows, (p) => p.rented), sum(cRows, (p) => p.leads)) + '%</td><td class="num">' + esc(Util.money(sum(cRows, (p) => p.money.unpaid))) + '</td><td class="num">' + esc(Util.money(sum(cRows, (p) => p.money.paid))) + '</td></tr></tfoot></table></div>'
      : '<p class="muted">Chưa có cộng tác viên nào.</p>';

    csvRows.nhansu = [['Vai trò', 'Họ tên', 'Lịch đã nhận / Khách giới thiệu', 'Đã dẫn xem / Đã đi xem', 'Hợp đồng / Đã thuê', 'Tỷ lệ (%)', 'Hoa hồng chưa trả', 'Hoa hồng đã trả']]
      .concat(sRows.map((r) => ['Sale', r.u.hoTen, r.p.assigned, r.p.viewed, r.p.rented, r.p.rate, r.p.money.unpaid, r.p.money.paid]))
      .concat(cRows.map((r) => ['Cộng tác viên', r.u.hoTen, r.p.leads, r.p.viewed, r.p.rented, r.p.rate, r.p.money.unpaid, r.p.money.paid]));
  }

  /* ================= 3. Tiếp thị ================= */
  function renderMarketing() {
    const n = Number($('mk-range').value);
    const today = Util.todayISO();
    let from = '0000-01-01';
    if (n > 0) { const d = new Date(); d.setDate(d.getDate() - (n - 1)); from = localDay(d.toISOString()); }
    const traffic = Stats.sum(from, today);
    const leads = Lead.all().filter((l) => localDay(l.taoLuc) >= from && localDay(l.taoLuc) <= today);
    const viewed = leads.filter((l) => l.trangThai === 'daXem' || l.trangThai === 'daThue').length;
    const rented = leads.filter((l) => l.trangThai === 'daThue').length;

    $('mk-stats').innerHTML =
      UI.statBox('Lượt truy cập', num(traffic.visit), num(traffic.view) + ' lượt xem trang', 'chart', false) +
      UI.statBox('Khách liên hệ', num(leads.length), 'Tỷ lệ liên hệ ' + pct(leads.length, traffic.visit) + '% số lượt truy cập', 'lead', false) +
      UI.statBox('Khách đã thuê', num(rented), 'Chuyển đổi ' + pct(rented, leads.length) + '% số khách liên hệ', 'contract', false);

    const stages = [['Lượt truy cập web', traffic.visit, ''], ['Khách liên hệ (đăng ký, đặt lịch, form, CTV)', leads.length, 'Bằng ' + pct(leads.length, traffic.visit) + '% lượt truy cập'],
      ['Khách đã đi xem phòng', viewed, 'Bằng ' + pct(viewed, leads.length) + '% khách liên hệ'], ['Khách đã thuê phòng', rented, 'Bằng ' + pct(rented, viewed) + '% khách đã xem']];
    const max = Math.max.apply(null, stages.map((s) => s[1]).concat([1]));
    $('funnel').innerHTML = '<div class="funnel">' + stages.map((s) =>
      '<div class="f-row"><div class="f-label">' + esc(s[0]) + (s[2] ? '<small>' + esc(s[2]) + '</small>' : '') + '</div>' +
      '<div class="f-track"><span class="f-bar" style="width:' + (s[1] ? Math.max(1.5, s[1] / max * 100) : 0) + '%"></span></div>' +
      '<div class="f-val">' + num(s[1]) + '</div></div>').join('') + '</div>';

    const bySrc = {};
    leads.forEach((l) => {
      const g = bySrc[l.nguon] = bySrc[l.nguon] || { n: 0, v: 0, r: 0 };
      g.n++;
      if (l.trangThai === 'daXem' || l.trangThai === 'daThue') g.v++;
      if (l.trangThai === 'daThue') g.r++;
    });
    const srcs = Object.keys(bySrc).sort((a, b) => bySrc[b].n - bySrc[a].n);
    $('src-table').innerHTML = srcs.length
      ? '<div class="tbl-wrap"><table class="sheet-table" id="src"><thead><tr><th>Nguồn</th><th class="num">Khách liên hệ</th><th class="num">Đã đi xem</th><th class="num">Đã thuê</th><th class="num">Tỷ lệ thuê</th></tr></thead><tbody>' +
        srcs.map((k) => '<tr><td>' + esc(LEAD_SOURCES[k] || k) + '</td><td class="num">' + bySrc[k].n + '</td><td class="num">' + bySrc[k].v + '</td><td class="num">' + bySrc[k].r + '</td><td class="num">' + pct(bySrc[k].r, bySrc[k].n) + '%</td></tr>').join('') +
        '</tbody><tfoot><tr><td>Tổng</td><td class="num">' + leads.length + '</td><td class="num">' + viewed + '</td><td class="num">' + rented + '</td><td class="num">' + pct(rented, leads.length) + '%</td></tr></tfoot></table></div>'
      : '<p class="muted">Chưa có khách nào trong khoảng thời gian này.</p>';

    const rooms = Stats.all().rooms || {};
    const top = Object.keys(rooms).sort((a, b) => rooms[b] - rooms[a]).slice(0, 5);
    const all = DB.get('rooms', []);
    $('top-table').innerHTML = top.length
      ? '<div class="tbl-wrap"><table class="sheet-table"><thead><tr><th>Phòng</th><th class="num">Lượt xem chi tiết</th><th>Tình trạng</th></tr></thead><tbody>' +
        top.map((rid) => { const r = all.find((x) => x.id === rid); return '<tr><td>' + esc(Util.roomName(rid, all)) + '</td><td class="num">' + rooms[rid] + '</td><td>' + (r ? (r.trangThai === 'trong' ? '<span class="chip chip-free">Còn trống</span>' : '<span class="chip chip-rented">Đã thuê</span>') : '<span class="chip chip-cancel">Đã xóa</span>') + '</td></tr>'; }).join('') + '</tbody></table></div>'
      : '<p class="muted">Chưa có lượt xem phòng nào.</p>';

    csvRows.marketing = [['Nguồn', 'Khách liên hệ', 'Đã đi xem', 'Đã thuê', 'Tỷ lệ thuê (%)']].concat(srcs.map((k) => [LEAD_SOURCES[k] || k, bySrc[k].n, bySrc[k].v, bySrc[k].r, pct(bySrc[k].r, bySrc[k].n)]));
  }
  $('mk-form').addEventListener('input', renderMarketing);
  $('mk-form').addEventListener('submit', (e) => e.preventDefault());

  /* ================= Chuyển báo cáo, CSV ================= */
  function showTab() {
    TABS.forEach((t) => { $('tab-' + t).hidden = t !== tab; });
    document.querySelectorAll('#tabs .tab').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
    if (tab === 'doanhthu') renderRevenue(); else if (tab === 'nhansu') renderStaff(); else renderMarketing();
    $('btn-csv').disabled = !(csvRows[tab] && csvRows[tab].length > 1);
  }
  $('tabs').addEventListener('click', (e) => { const b = e.target.closest('.tab'); if (!b) return; tab = b.dataset.tab; $('msg').innerHTML = ''; showTab(); });
  $('btn-csv').addEventListener('click', () => {
    const rows = csvRows[tab];
    if (!rows || rows.length < 2) return;
    const base = { doanhthu: 'bao-cao-doanh-thu-' + month, nhansu: 'bao-cao-nhan-su', marketing: 'bao-cao-tiep-thi' }[tab];
    showMsg(true, 'Đã tạo file ' + CSV.download(base, rows) + ' gồm ' + (rows.length - 1) + ' dòng.');
  });
  let rt;
  window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { if (tab === 'doanhthu' && !tableView) drawChart(); }, 120); });

  showTab();
})();

/* ===== sale-phong.js =====
   sale/phong.html và chu/phong.html: cập nhật phòng trống, sửa thông tin (kể cả địa chỉ nhà trọ), hình ảnh và các khoản phí.
   Chủ trọ làm được thêm hai việc: thêm phòng mới và xóa phòng.
   Phòng đang có hợp đồng thuê (xem hd-common.js) thì không đổi sang "Còn trống" ở đây được: chủ trọ phải trả phòng ở mục Hợp đồng.
   Ảnh chi tiết được thu nhỏ bằng canvas (ưu tiên định dạng WebP nhẹ hơn JPEG, tự chọn bản nhỏ hơn) rồi lưu dạng chuỗi base64 trong localStorage
   (dung lượng có hạn, khoảng 5 MB; web thật nên lưu ảnh thành file riêng trên máy chủ).
   Mỗi ảnh có một tên (Phòng ngủ, Ban công...) để khách biết đang xem góc nào.
   Địa chỉ gồm 4 ô (số nhà, đường, phường, quận). Mỗi phòng có mã thống nhất KHU-TÒA-SỐ và lịch sử giá thuê.
   Mọi thay đổi được ghi vào nhật ký thao tác; đổi trạng thái phòng gửi thông báo cho chủ trọ và sale. */
(function () {
  DB.init();
  /* Cùng một mã chạy cho hai trang: chu/phong.html (<html data-area="chu">) và sale/phong.html. Mỗi trang chỉ cho đúng vai trò vào. */
  const isOwner = document.documentElement.dataset.area === 'chu';
  const user = Auth.require(isOwner ? 'chu' : 'sale');
  if (!user) return;
  UI.staffHeader('phong', user);

  const $ = (id) => document.getElementById(id);
  const esc = Util.esc;
  const MAX_IMGS = 10;         // số ảnh tối đa mỗi phòng
  const MAX_SIDE = 720;        // cạnh dài nhất của ảnh sau khi thu nhỏ (px)
  const JPEG_Q = 0.65;         // chất lượng JPEG
  const WEBP_Q = 0.7;          // chất lượng WebP
  const MAX_FILE = 10 * 1024 * 1024;

  let editingId = null;        // mã phòng đang sửa (null = đang thêm phòng mới)
  let oldAddr = '';            // địa chỉ của phòng trước khi sửa, để cập nhật luôn các phòng cùng nhà trọ
  let imgs = [];               // bản nháp danh sách ảnh [{ src, nhan }] trong hộp thoại, chỉ lưu khi bấm Lưu

  const loadRooms = () => DB.get('rooms', []);

  /* ----- Các ô nhập phí tạo từ FEE_FIELDS (khai báo ở data.js) ----- */
  $('fee-fields').innerHTML = FEE_FIELDS.map((f) =>
    '<div class="field"><label for="fee-' + f.key + '">' + f.label + (f.unit ? ' (đ / ' + f.unit + ')' : ' (đ, một lần)') + '</label>' +
    '<input class="input" id="fee-' + f.key + '" type="number" min="0" step="1000" inputmode="numeric"></div>'
  ).join('');

  $('nhan-goiy').innerHTML = IMG_LABELS.map((l) => '<option value="' + esc(l) + '"></option>').join('');

  function fillAreas() {
    const areas = Array.from(new Set(loadRooms().map((r) => r.khuVuc))).sort((a, b) => a.localeCompare(b, 'vi'));
    $('kv-list').innerHTML = areas.map((a) => '<option value="' + esc(a) + '"></option>').join('');
  }

  /* ----- Danh sách phòng ----- */
  function feeTable(r) {
    return '<table class="fee-table"><tbody>' + FEE_FIELDS.map((f) => {
      const v = r.phi ? r.phi[f.key] : null;
      const text = (v === undefined || v === null || v === '')
        ? 'Chưa nhập'
        : Util.fmt(v) + 'đ' + (f.unit ? ' / ' + f.unit : ' (một lần)');
      return '<tr><td>' + f.label + '</td><td>' + text + '</td></tr>';
    }).join('') + '</tbody></table>';
  }

  /* Dòng ghi tình trạng hợp đồng của phòng đã thuê. Chủ trọ thấy tên người thuê, sale chỉ biết là đã có hợp đồng */
  function leaseLine(r, lease) {
    if (lease) {
      return isOwner
        ? '<div class="soft">Người thuê: <b>' + esc(lease.tenKhach) + '</b> · hợp đồng ' + esc(lease.id) + ' đến ' + esc(Util.fmtDate(lease.ngayKetThuc)) + '</div>'
        : '<div class="soft">Đang có hợp đồng thuê. Chủ trọ sẽ chuyển về còn trống khi khách trả phòng.</div>';
    }
    if (r.trangThai === 'trong') return '';
    return isOwner
      ? '<div class="soft"><span class="chip chip-wait">Chưa có hợp đồng</span> Phòng đã thuê nhưng chưa lập hợp đồng.</div>'
      : '';
  }

  function cardHtml(r) {
    const free = r.trangThai === 'trong';
    const lease = Lease.active(r.id);
    const nImg = (r.anh || []).length;
    return '<article class="card mroom" data-id="' + esc(r.id) + '">' +
      '<div class="mroom-thumb">' + Util.imgBox(r.anh && r.anh[0], 'Chưa có ảnh') + '</div>' +
      '<div class="mroom-info">' +
        '<div class="fav-name">' + esc(r.ten) + ' <span class="chip chip-code" title="Mã phòng">' + esc(r.ma || '') + '</span> <span class="chip ' + (free ? 'chip-free' : 'chip-rented') + '">' + (free ? 'Còn trống' : 'Đã thuê') + '</span></div>' +
        '<div class="fav-price">' + Util.fmt(r.giaThue) + 'đ / tháng</div>' +
        '<div class="muted">' + esc(Room.TYPES[r.loaiPhong] || '') + ' · ' + esc(Room.FURNISH[r.noiThat] || '') + ' · ' + r.dienTich + ' m² · ' + esc(r.khuVuc) + ' · Tầng ' + r.tang + ' · Tối đa ' + r.soNguoi + ' người · ' + nImg + ' ảnh</div>' +
        (r.diaChi ? '<div class="soft">Địa chỉ: ' + esc(r.diaChi) + '</div>' : '<div class="soft"><span class="chip chip-wait">Chưa có địa chỉ</span> Hãy bấm Sửa thông tin để nhập.</div>') +
        '<div class="soft">' + esc(r.tienNghi.join(' · ')) + '</div>' +
        leaseLine(r, lease) +
      '</div>' +
      '<div class="mroom-actions">' +
        (lease ? '' : '<button type="button" class="btn btn-ghost" data-act="status" data-id="' + esc(r.id) + '">' + (free ? 'Đánh dấu đã thuê' : 'Đánh dấu còn trống') + '</button>') +
        (isOwner && lease ? '<a class="btn btn-ghost" href="hop-dong.html?q=' + encodeURIComponent(r.ten) + '">Xem hợp đồng</a>' : '') +
        (isOwner && !lease && !free ? '<a class="btn btn-ghost" href="hop-dong.html?tao=' + encodeURIComponent(r.id) + '">Lập hợp đồng</a>' : '') +
        '<button type="button" class="btn btn-outline" data-act="photos" data-id="' + esc(r.id) + '">Ảnh phòng (' + nImg + ')</button>' +
        '<button type="button" class="btn btn-primary" data-act="edit" data-id="' + esc(r.id) + '">Sửa thông tin</button>' +
        (isOwner ? '<button type="button" class="btn btn-ghost btn-danger" data-act="delete" data-id="' + esc(r.id) + '" aria-label="Xóa ' + esc(r.ten) + '">Xóa</button>' : '') +
      '</div>' +
      '<details><summary>Xem bảng phí đầy đủ</summary>' + feeTable(r) + '</details>' +
    '</article>';
  }

  function render() {
    const all = loadRooms();
    const kw = Util.norm($('s-tim').value.trim());
    const st = $('s-tt').value;
    const list = all.filter((r) =>
      (!st || r.trangThai === st) &&
      (!kw || Util.norm([r.ten, r.ma || '', r.khuVuc, r.diaChi || '', r.tienNghi.join(' ')].join(' ')).indexOf(kw) >= 0));
    const free = all.filter((r) => r.trangThai === 'trong').length;
    $('count-text').textContent = 'Hiển thị ' + list.length + ' trên ' + all.length + ' phòng · ' + free + ' còn trống · ' + (all.length - free) + ' đã thuê';
    $('room-list').innerHTML = list.length
      ? list.map(cardHtml).join('')
      : '<div class="card empty"><p>Không có phòng nào phù hợp.</p></div>';
    UI.updatePending();
  }

  function showMsg(ok, text) {
    $('msg').innerHTML = '<div class="notice' + (ok ? '' : ' error') + '" role="status">' + esc(text) + '</div>';
  }

  $('s-form').addEventListener('input', render);
  $('s-form').addEventListener('change', render);
  $('s-form').addEventListener('submit', (e) => { e.preventDefault(); render(); });
  $('s-form').addEventListener('reset', () => setTimeout(render, 0));

  $('room-list').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-act]');
    if (!btn) return;
    const id = btn.dataset.id;
    if (btn.dataset.act === 'edit') { openEdit(id, false); return; }
    if (btn.dataset.act === 'photos') { openEdit(id, true); return; }
    if (btn.dataset.act === 'delete') { deleteRoom(id); return; }

    /* Đổi nhanh trạng thái trống / đã thuê */
    const rooms = loadRooms();
    const r = rooms.find((x) => x.id === id);
    if (!r) return;
    if (Lease.active(id)) {
      showMsg(false, r.ten + ' đang có hợp đồng thuê nên không đổi được trạng thái ở đây. Chủ trọ cần làm thủ tục trả phòng ở mục Hợp đồng.');
      render();
      return;
    }
    const before = r.trangThai;
    r.trangThai = r.trangThai === 'trong' ? 'dathue' : 'trong';
    if (DB.set('rooms', rooms)) {
      showMsg(true, 'Đã cập nhật ' + r.ten + ': ' + (r.trangThai === 'trong' ? 'còn trống' : 'đã thuê') + '.');
      announceStatus(r, before);
    } else {
      showMsg(false, 'Không lưu được thay đổi, ' + r.ten + ' vẫn giữ trạng thái cũ.');
    }
    render();
    const again = $('room-list').querySelector('[data-act="status"][data-id="' + id + '"]');
    if (again) again.focus();
  });

  /* Ghi nhật ký và báo cho chủ trọ, sale khi trạng thái phòng đổi */
  function announceStatus(r, before) {
    Audit.log('phong', 'Đổi trạng thái phòng', r.ten + ' (' + (r.ma || r.id) + ')', (before === 'trong' ? 'Còn trống' : 'Đã thuê') + ' → ' + (r.trangThai === 'trong' ? 'Còn trống' : 'Đã thuê'));
    Notify.add({ den: ['chu', 'sale'], loai: 'phong', tieuDe: r.ten + (r.trangThai === 'trong' ? ' đã còn trống' : ' đã được thuê'),
      noiDung: user.hoTen + ' cập nhật trạng thái ' + r.ten + ' (' + (r.ma || r.id) + ').', link: 'phong.html' });
  }

  /* ----- Hộp thoại sửa phòng ----- */
  const dlg = $('dlg');
  $('e-loai').innerHTML = Object.keys(Room.TYPES).map((k) => '<option value="' + k + '">' + esc(Room.TYPES[k]) + '</option>').join('');
  $('e-noithat').innerHTML = Object.keys(Room.FURNISH).map((k) => '<option value="' + k + '">' + esc(Room.FURNISH[k]) + '</option>').join('');

  /* Giá trị gợi ý cho phòng mới của chủ trọ */
  const NEW_ROOM = { ten: '', giaThue: '', dienTich: '', khuVuc: '', diaChi: '', diaChiChiTiet: { soNha: '', duong: '', phuong: '', quan: '' }, ma: '', loaiPhong: 'phongTro', noiThat: 'coBan', lichSuGia: [],
    tang: 1, soNguoi: 2, trangThai: 'trong', tienNghi: [], moTa: '',
    phi: { dien: 3500, nuoc: 20000, wifi: 100000, rac: 30000, xeMay: 100000, xeOto: 800000, coc: '' } };

  /* Các phòng khác đang cùng địa chỉ với địa chỉ cũ (cùng một nhà trọ) */
  function sameHouse(addr, exceptId) {
    return addr ? loadRooms().filter((x) => x.id !== exceptId && x.diaChi === addr) : [];
  }

  function renderSync() {
    const others = sameHouse(oldAddr, editingId);
    const box = $('sync-box');
    box.hidden = !others.length;
    if (others.length) {
      $('sync-text').textContent = 'Nếu bạn đổi địa chỉ, cập nhật luôn cho ' + others.length + ' phòng khác đang cùng địa chỉ này (' +
        others.map((x) => x.ten).join(', ') + ').';
    }
  }

  function readAddr() {
    return { soNha: $('e-sonha').value.trim(), duong: $('e-duong').value.trim().replace(/\s+/g, ' '), phuong: $('e-phuong').value.trim().replace(/\s+/g, ' '), quan: $('e-quan').value.trim().replace(/\s+/g, ' ') };
  }
  function renderAddrPreview() {
    const a = readAddr();
    $('addr-preview').textContent = (a.soNha || a.duong || a.phuong || a.quan) ? 'Địa chỉ hiển thị: ' + Room.compose(a) : 'Nhập đủ 4 ô, hệ thống tự ghép thành địa chỉ đầy đủ.';
  }
  ['e-sonha', 'e-duong', 'e-phuong', 'e-quan'].forEach((id) => $(id).addEventListener('input', renderAddrPreview));

  function renderPriceHist(r) {
    const h = (r && Array.isArray(r.lichSuGia)) ? r.lichSuGia.slice().reverse() : [];
    $('price-hist-box').hidden = !h.length;
    $('price-hist').innerHTML = h.length
      ? '<table class="fee-table"><thead><tr><th>Ngày</th><th>Giá cũ</th><th>Giá mới</th><th>Người đổi</th></tr></thead><tbody>' +
        h.map((x) => '<tr><td>' + esc(Util.fmtDate(x.luc)) + '</td><td>' + Util.fmt(x.cu) + 'đ</td><td><b>' + Util.fmt(x.moi) + 'đ</b> ' +
          (x.moi > x.cu ? '<span class="chip chip-late">Tăng</span>' : '<span class="chip chip-free">Giảm</span>') + '</td><td>' + esc(x.boi || '') + '</td></tr>').join('') +
        '</tbody></table>'
      : '';
  }

  function openEdit(id, focusPhotos) {
    const adding = id === null;
    const r = adding ? NEW_ROOM : loadRooms().find((x) => x.id === id);
    if (!r) return;
    editingId = adding ? null : id;
    oldAddr = adding ? '' : (r.diaChi || '');
    imgs = adding ? [] : Util.roomImages(r);
    $('dlg-title').textContent = adding ? 'Thêm phòng mới' : 'Sửa ' + r.ten;
    $('e-ten').value = r.ten;
    $('e-gia').value = r.giaThue;
    $('e-dt').value = r.dienTich;
    $('e-kv').value = r.khuVuc;
    const dc = r.diaChiChiTiet || Room.parse(r.diaChi);
    $('e-sonha').value = dc.soNha || '';
    $('e-duong').value = dc.duong || '';
    $('e-phuong').value = dc.phuong || '';
    $('e-quan').value = dc.quan || '';
    $('e-sync').checked = true;
    $('e-loai').value = Room.TYPES[r.loaiPhong] ? r.loaiPhong : 'phongTro';
    $('e-noithat').value = Room.FURNISH[r.noiThat] ? r.noiThat : 'coBan';
    $('e-ma').value = r.ma || '';
    renderAddrPreview();
    renderPriceHist(r);
    renderSync();
    $('e-tang').value = r.tang;
    $('e-songuoi').value = r.soNguoi;
    $('e-tt').value = r.trangThai;
    const lease = adding ? null : Lease.active(id);
    $('e-tt').disabled = !!lease;
    $('e-tt-help').hidden = !lease;
    if (lease) $('e-tt-help').textContent = 'Phòng đang có hợp đồng thuê nên giữ trạng thái Đã thuê. Khi khách trả phòng, chủ trọ làm thủ tục ở mục Hợp đồng.';
    $('e-tiennghi').value = r.tienNghi.join(', ');
    $('e-mota').value = r.moTa || '';
    FEE_FIELDS.forEach((f) => {
      $('fee-' + f.key).value = (r.phi && r.phi[f.key] !== undefined && r.phi[f.key] !== null) ? r.phi[f.key] : '';
    });
    $('e-error').textContent = '';
    $('img-error').textContent = '';
    renderImgs();
    fillAreas();
    if (typeof dlg.showModal === 'function') dlg.showModal();
    else dlg.setAttribute('open', '');
    dlg.scrollTop = 0;
    if (focusPhotos) {
      $('sec-anh').scrollIntoView({ block: 'start' });
      $('e-files').focus({ preventScroll: true });
    }
  }

  function closeDlg() {
    if (typeof dlg.close === 'function') dlg.close();
    else dlg.removeAttribute('open');
  }
  $('dlg-close').addEventListener('click', closeDlg);
  $('dlg-cancel').addEventListener('click', closeDlg);

  /* Ước lượng bộ nhớ trình duyệt đã dùng (ký tự), có tính cả ảnh đang soạn mà chưa lưu */
  const MEM_BUDGET = 5000000;
  function memoryUsed() {
    let n = 0;
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k.indexOf(DB.BAK_PREFIX) === 0) continue;      // bản sao lưu tự động sẽ được xóa khi cần chỗ, không tính
      n += k.length + (localStorage.getItem(k) || '').length;
    }
    const saved = loadRooms().find((x) => x.id === editingId);
    const savedLen = saved ? (saved.anh || []).reduce((t, s) => t + s.length, 0) : 0;
    const draftLen = imgs.reduce((t, x) => t + x.src.length, 0);
    return n - savedLen + draftLen;
  }

  function renderMeter() {
    const used = memoryUsed();
    const pct = Math.min(100, Math.round((used / MEM_BUDGET) * 100));
    const level = used > MEM_BUDGET ? 'over' : pct >= 80 ? 'warn' : 'ok';
    const text = used > MEM_BUDGET
      ? 'Bộ nhớ trình duyệt gần như đầy, có thể không lưu được. Hãy bớt ảnh ở phòng này hoặc phòng khác.'
      : pct >= 80
        ? 'Bộ nhớ trình duyệt sắp đầy. Nên bớt ảnh trước khi thêm tiếp.'
        : 'Ảnh của các phòng dùng bộ nhớ trình duyệt vừa đủ.';
    $('mem-meter').className = 'meter ' + level;
    $('mem-meter').innerHTML =
      '<div class="meter-bar" role="img" aria-label="Đã dùng khoảng ' + pct + ' phần trăm bộ nhớ"><i style="width:' + pct + '%"></i></div>' +
      '<small>Bộ nhớ đã dùng khoảng ' + (used / 1000000).toFixed(used < 1000000 ? 2 : 1).replace('.', ',') + ' / 5 MB. ' + text + '</small>';
  }

  function renderImgs() {
    $('img-count').textContent = imgs.length + '/' + MAX_IMGS + ' ảnh';
    $('img-grid').innerHTML = imgs.length
      ? imgs.map((it, i) =>
          '<div class="img-item"><div class="img-frame"><img src="' + esc(it.src) + '" alt="Ảnh ' + (i + 1) + ' của phòng">' +
            (i === 0 ? '<span class="chip chip-free img-first">Ảnh bìa</span>' : '') + '</div>' +
          '<input class="input img-nhan" type="text" list="nhan-goiy" maxlength="30" autocomplete="off" data-i="' + i + '"' +
            ' placeholder="Tên ảnh, ví dụ: Giường ngủ" aria-label="Tên ảnh ' + (i + 1) + '" value="' + esc(it.nhan) + '">' +
          '<div class="img-btns">' +
            '<button type="button" class="btn btn-ghost btn-sm" data-img="left" data-i="' + i + '" aria-label="Chuyển ảnh ' + (i + 1) + ' lên trước"' + (i === 0 ? ' disabled' : '') + '>‹ Trước</button>' +
            '<button type="button" class="btn btn-ghost btn-sm" data-img="right" data-i="' + i + '" aria-label="Chuyển ảnh ' + (i + 1) + ' ra sau"' + (i === imgs.length - 1 ? ' disabled' : '') + '>Sau ›</button>' +
            (i > 0 ? '<button type="button" class="btn btn-ghost btn-sm" data-img="first" data-i="' + i + '" aria-label="Đặt ảnh ' + (i + 1) + ' làm ảnh bìa">Làm ảnh bìa</button>' : '') +
            '<button type="button" class="btn btn-ghost btn-sm btn-danger" data-img="del" data-i="' + i + '" aria-label="Xóa ảnh ' + (i + 1) + '">Xóa</button>' +
          '</div></div>').join('')
      : '<p class="muted img-empty">Phòng này chưa có ảnh. Khách sẽ thấy ảnh giữ chỗ cho tới khi bạn thêm ảnh thật.</p>';
    renderMeter();
  }

  /* Gõ tên ảnh: chỉ cập nhật bản nháp, không vẽ lại để con trỏ không bị mất */
  $('img-grid').addEventListener('input', (e) => {
    const inp = e.target.closest('.img-nhan');
    if (!inp) return;
    imgs[parseInt(inp.dataset.i, 10)].nhan = inp.value;
  });

  $('img-grid').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-img]');
    if (!btn) return;
    const i = parseInt(btn.dataset.i, 10);
    const act = btn.dataset.img;
    let focusSel = null;
    if (act === 'del') {
      imgs.splice(i, 1);
      focusSel = '#e-files';
    } else if (act === 'first') {
      imgs.unshift(imgs.splice(i, 1)[0]);
      focusSel = '.img-item:first-child .img-nhan';
    } else if (act === 'left' && i > 0) {
      imgs.splice(i - 1, 0, imgs.splice(i, 1)[0]);
      focusSel = '[data-img="left"][data-i="' + (i - 1) + '"]:not([disabled]), [data-img="right"][data-i="' + (i - 1) + '"]';
    } else if (act === 'right' && i < imgs.length - 1) {
      imgs.splice(i + 1, 0, imgs.splice(i, 1)[0]);
      focusSel = '[data-img="right"][data-i="' + (i + 1) + '"]:not([disabled]), [data-img="left"][data-i="' + (i + 1) + '"]';
    }
    $('img-error').textContent = '';
    renderImgs();
    const el = focusSel && $('sec-anh').querySelector(focusSel);
    if (el) el.focus();
  });

  /* Trình duyệt có xuất được WebP không (Safari cũ thì không) */
  let webpOk = null;
  function supportsWebp() {
    if (webpOk === null) {
      try {
        const c = document.createElement('canvas');
        c.width = c.height = 1;
        webpOk = c.toDataURL('image/webp').indexOf('data:image/webp') === 0;
      } catch (e) { webpOk = false; }
    }
    return webpOk;
  }
  /* Xuất ảnh dạng WebP nếu được, rồi so với JPEG và lấy bản nhẹ hơn */
  function encodeSmallest(canvas) {
    const jpg = canvas.toDataURL('image/jpeg', JPEG_Q);
    if (!supportsWebp()) return jpg;
    const web = canvas.toDataURL('image/webp', WEBP_Q);
    return web.length <= jpg.length ? web : jpg;
  }

  /* Thu nhỏ ảnh để vừa bộ nhớ trình duyệt */
  function shrink(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('read'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('decode'));
        img.onload = () => {
          const scale = Math.min(1, MAX_SIDE / Math.max(img.width, img.height));
          const w = Math.max(1, Math.round(img.width * scale));
          const h = Math.max(1, Math.round(img.height * scale));
          const c = document.createElement('canvas');
          c.width = w;
          c.height = h;
          const ctx = c.getContext('2d');
          ctx.fillStyle = '#fff';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          resolve(encodeSmallest(c));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  /* Nhận danh sách file từ ô chọn ảnh hoặc từ thao tác kéo thả */
  let adding = false;
  async function addFiles(fileList) {
    if (adding) return;
    adding = true;
    const files = Array.from(fileList);
    const err = $('img-error');
    err.textContent = '';
    const zone = $('dropzone');
    zone.classList.add('busy');
    for (const f of files) {
      if (imgs.length >= MAX_IMGS) { err.textContent = 'Mỗi phòng chỉ có tối đa ' + MAX_IMGS + ' ảnh.'; break; }
      if (!/^image\//.test(f.type)) { err.textContent = '"' + f.name + '" không phải file ảnh.'; continue; }
      if (f.size > MAX_FILE) { err.textContent = '"' + f.name + '" quá lớn (tối đa 10 MB).'; continue; }
      try {
        imgs.push({ src: await shrink(f), nhan: '' });
      } catch (ex) {
        err.textContent = 'Không đọc được ảnh "' + f.name + '".';
      }
    }
    zone.classList.remove('busy');
    adding = false;
    renderImgs();
  }

  $('e-files').addEventListener('change', (e) => {
    const files = Array.from(e.target.files);
    e.target.value = '';
    addFiles(files);
  });

  const zone = $('dropzone');
  ['dragenter', 'dragover'].forEach((ev) => zone.addEventListener(ev, (e) => { e.preventDefault(); zone.classList.add('drag'); }));
  ['dragleave', 'dragend'].forEach((ev) => zone.addEventListener(ev, () => zone.classList.remove('drag')));
  zone.addEventListener('drop', (e) => {
    e.preventDefault();
    zone.classList.remove('drag');
    if (e.dataTransfer && e.dataTransfer.files.length) addFiles(e.dataTransfer.files);
  });

  /* Đọc và kiểm tra dữ liệu trong form. Trả về { err } hoặc { data } */
  function readForm() {
    const ten = $('e-ten').value.trim();
    if (ten.length < 2) return { err: 'Tên phòng cần ít nhất 2 ký tự.' };
    if (loadRooms().some((x) => x.id !== editingId && Util.norm(x.ten) === Util.norm(ten))) {
      return { err: 'Đã có phòng khác tên "' + ten + '".' };
    }
    const gia = Number($('e-gia').value);
    if (!Number.isFinite(gia) || gia <= 0 || gia > 100000000) return { err: 'Giá thuê phải lớn hơn 0 và không quá 100 triệu đồng.' };
    const dt = Number($('e-dt').value);
    if (!Number.isFinite(dt) || dt <= 0 || dt > 500) return { err: 'Diện tích phải lớn hơn 0 và không quá 500 m².' };
    const kv = $('e-kv').value.trim();
    if (!kv) return { err: 'Vui lòng nhập khu vực.' };
    const chiTiet = readAddr();
    const addrErr = Room.validate(chiTiet);
    if (addrErr) return { err: addrErr };
    const diaChi = Room.compose(chiTiet);
    const loai = $('e-loai').value, noiThat = $('e-noithat').value;
    const ma = $('e-ma').value.trim().toUpperCase().replace(/\s+/g, '');
    if (ma) {
      if (!/^[A-Z0-9][A-Z0-9-]{2,19}$/.test(ma)) return { err: 'Mã phòng chỉ gồm chữ không dấu, số và dấu gạch ngang (3 đến 20 ký tự), ví dụ GV-01-101.' };
      if (loadRooms().some((x) => x.id !== editingId && x.ma === ma)) return { err: 'Mã phòng "' + ma + '" đã dùng cho phòng khác.' };
    }
    const tang = Number($('e-tang').value);
    if (!Number.isInteger(tang) || tang < 1 || tang > 50) return { err: 'Tầng phải là số nguyên từ 1 đến 50.' };
    const so = Number($('e-songuoi').value);
    if (!Number.isInteger(so) || so < 1 || so > 20) return { err: 'Số người tối đa phải là số nguyên từ 1 đến 20.' };

    const phi = {};
    for (const f of FEE_FIELDS) {
      const raw = $('fee-' + f.key).value.trim();
      if (raw === '') return { err: 'Vui lòng nhập phí "' + f.label + '" (nhập 0 nếu không thu).' };
      const v = Number(raw);
      if (!Number.isFinite(v) || v < 0 || v > 100000000) return { err: 'Phí "' + f.label + '" phải từ 0 đến 100 triệu đồng.' };
      phi[f.key] = v;
    }

    if (editingId !== null && $('e-tt').value === 'trong' && Lease.active(editingId)) {
      return { err: 'Phòng đang có hợp đồng thuê nên không chuyển sang Còn trống được. Hãy trả phòng ở mục Hợp đồng.' };
    }

    const tienNghi = Array.from(new Set($('e-tiennghi').value.split(',').map((s) => s.trim()).filter(Boolean)));
    if (tienNghi.length > 12) return { err: 'Tiện nghi tối đa 12 mục, ngăn cách bằng dấu phẩy.' };

    return {
      data: {
        ten: ten, giaThue: gia, dienTich: dt, khuVuc: kv, diaChi: diaChi, diaChiChiTiet: chiTiet, ma: ma, loaiPhong: loai, noiThat: noiThat,
        tang: tang, soNguoi: so,
        tienNghi: tienNghi, moTa: $('e-mota').value.trim(), trangThai: $('e-tt').value,
        phi: phi,
        anh: imgs.map((x) => x.src),
        anhNhan: imgs.map((x) => x.nhan.trim())
      }
    };
  }

  /* Mã phòng mới: P + số trong tên phòng (Phòng 301 -> P301), thêm hậu tố nếu bị trùng */
  function newRoomId(ten, rooms) {
    const digits = ten.replace(/\D/g, '');
    const base = 'P' + (digits || Date.now().toString(36));
    let id = base, n = 2;
    while (rooms.some((x) => x.id === id)) id = base + '-' + (n++);
    return id;
  }

  $('form-edit').addEventListener('submit', (e) => {
    e.preventDefault();
    const err = $('e-error');
    const res = readForm();
    if (res.err) { err.textContent = res.err; return; }

    const rooms = loadRooms();
    const d = res.data;
    let extra = '';
    let saved, before = null;
    if (editingId === null) {
      saved = Room.fill(Object.assign({ id: newRoomId(d.ten, rooms) }, d));
      if (!saved.ma) saved.ma = Room.genCode(rooms, saved);
      rooms.push(saved);
    } else {
      const i = rooms.findIndex((x) => x.id === editingId);
      if (i < 0) { err.textContent = 'Phòng này không còn tồn tại.'; return; }
      before = rooms[i];
      /* Đổi địa chỉ nhà trọ: cập nhật luôn các phòng đang cùng địa chỉ cũ nếu được tick */
      if (oldAddr && d.diaChi !== oldAddr && $('e-sync').checked) {
        let n = 0;
        rooms.forEach((x) => { if (x.id !== editingId && x.diaChi === oldAddr) { x.diaChi = d.diaChi; x.diaChiChiTiet = Object.assign({}, d.diaChiChiTiet); n++; } });
        if (n) extra = ' Địa chỉ mới cũng được áp dụng cho ' + n + ' phòng khác cùng nhà trọ.';
      }
      saved = Room.fill(Object.assign({}, before, d));
      if (!d.ma) saved.ma = before.ma || Room.genCode(rooms.filter((x) => x.id !== editingId), saved);
      if (Number(before.giaThue) !== Number(d.giaThue)) Room.recordPrice(saved, Number(before.giaThue), Number(d.giaThue), user.hoTen);
      rooms[i] = saved;
    }
    if (!DB.set('rooms', rooms)) {
      err.textContent = 'Bộ nhớ trình duyệt đã đầy nên không lưu được, chưa có thay đổi nào được ghi. Hãy bớt ảnh hoặc xóa ảnh ở phòng khác rồi thử lại.';
      return;
    }
    const wasNew = editingId === null;
    /* Nhật ký: ghi rõ những gì đã đổi */
    const changes = [];
    if (before) {
      if (Number(before.giaThue) !== Number(d.giaThue)) changes.push('Giá thuê: ' + Util.money(before.giaThue) + ' → ' + Util.money(d.giaThue));
      if (before.trangThai !== d.trangThai) changes.push('Trạng thái: ' + (before.trangThai === 'trong' ? 'Còn trống' : 'Đã thuê') + ' → ' + (d.trangThai === 'trong' ? 'Còn trống' : 'Đã thuê'));
      if (before.diaChi !== d.diaChi) changes.push('Địa chỉ: ' + before.diaChi + ' → ' + d.diaChi);
      if ((before.anh || []).length !== d.anh.length) changes.push('Ảnh: ' + (before.anh || []).length + ' → ' + d.anh.length);
      JSON.stringify(before.phi) !== JSON.stringify(d.phi) && changes.push('Bảng phí đã đổi');
      if (before.ten !== d.ten) changes.push('Tên: ' + before.ten + ' → ' + d.ten);
    }
    Audit.log('phong', wasNew ? 'Thêm phòng' : 'Sửa thông tin phòng', d.ten + ' (' + saved.ma + ')', wasNew ? Util.money(d.giaThue) + '/tháng, ' + d.diaChi : (changes.join('; ') || 'Cập nhật thông tin khác'));
    if (before && before.trangThai !== d.trangThai) announceStatus(saved, before.trangThai);
    if (wasNew) Notify.add({ den: ['sale'], loai: 'phong', tieuDe: 'Có phòng mới: ' + d.ten, noiDung: d.ten + ' (' + saved.ma + ') ' + Util.money(d.giaThue) + '/tháng, ' + d.khuVuc + '.', link: 'phong.html' });
    closeDlg();
    showMsg(true, (wasNew ? 'Đã thêm ' : 'Đã lưu thông tin ') + d.ten + '.' + extra);
    fillAreas();
    render();
  });

  /* Chủ trọ xóa phòng: không xóa nếu còn lịch hẹn xem phòng đang chờ. Phòng, danh sách yêu thích và tên phòng đã xóa được ghi cùng lúc. */
  async function deleteRoom(id) {
    const rooms = loadRooms();
    const r = rooms.find((x) => x.id === id);
    if (!r) return;
    if (Lease.active(id)) {
      showMsg(false, 'Không xóa được ' + r.ten + ' vì đang có hợp đồng thuê. Hãy làm thủ tục trả phòng ở mục Hợp đồng trước.');
      return;
    }
    const active = Appt.all().filter((a) => (a.trangThai === 'choNhan' || a.trangThai === 'daNhan') && a.dsPhong.indexOf(id) >= 0);
    if (active.length) {
      showMsg(false, 'Không xóa được ' + r.ten + ' vì còn ' + active.length + ' lịch hẹn xem phòng đang xử lý (' +
        active.map((a) => a.id).join(', ') + '). Hãy đợi các lịch này xong hoặc bị hủy rồi xóa sau.');
      return;
    }
    if (!(await UI.confirm('Xóa ' + r.ten + '? Phòng sẽ biến mất khỏi danh sách và khỏi mục yêu thích của khách. Việc này không hoàn tác được.', { title: 'Xóa phòng', ok: 'Xóa phòng', danger: true }))) return;
    const gone = DB.get('deletedRooms', {});
    gone[id] = r.ten;
    const ok = DB.setMany({ rooms: loadRooms().filter((x) => x.id !== id), favorites: Fav.all().filter((f) => f.maPhong !== id), deletedRooms: gone });
    if (!ok) { showMsg(false, 'Không lưu được nên chưa xóa ' + r.ten + '. Mọi dữ liệu vẫn như cũ.'); return; }
    Audit.log('phong', 'Xóa phòng', r.ten + ' (' + (r.ma || r.id) + ')', Util.money(r.giaThue) + '/tháng, ' + (r.diaChi || ''));
    showMsg(true, 'Đã xóa ' + r.ten + '.');
    fillAreas();
    render();
  }

  if ($('btn-add')) $('btn-add').addEventListener('click', () => openEdit(null, false));

  /* Bấm một ô trong sơ đồ phòng ở trang Tổng quan sẽ mở trang này với ô tìm kiếm điền sẵn tên phòng */
  const presetSearch = new URLSearchParams(location.search).get('tim');
  if (presetSearch) $('s-tim').value = presetSearch;

  fillAreas();
  render();
})();

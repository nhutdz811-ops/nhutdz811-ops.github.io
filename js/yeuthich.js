/* ===== yeuthich.js =====
   khach/yeu-thich.html: danh sách phòng yêu thích, chọn nhiều phòng và đặt lịch xem (hộp thoại). */
(function () {
  DB.init();
  const user = Auth.require('khach');
  if (!user) return;
  UI.header('yeuthich', user);

  const $ = (id) => document.getElementById(id);
  const esc = Util.esc;
  const selected = new Set();           // mã các phòng đang được tick (chỉ là trạng thái tạm trong trang)

  function favRooms() {
    const rooms = DB.get('rooms', []);
    return Fav.list(user.id).map((rid) => rooms.find((r) => r.id === rid)).filter(Boolean);
  }

  function rowHtml(r) {
    const free = r.trangThai === 'trong';
    return '<div class="card fav-row">' +
      '<label class="check-wrap"><input type="checkbox" class="checkbox pick" data-id="' + esc(r.id) + '"' +
        (selected.has(r.id) ? ' checked' : '') + (free ? '' : ' disabled') +
        ' aria-label="' + (free ? 'Chọn ' + esc(r.ten) + ' để đặt lịch' : esc(r.ten) + ' đã thuê, không thể chọn') + '"></label>' +
      '<div class="fav-thumb">' + Util.imgBox(r.anh && r.anh[0], 'Ảnh') + '</div>' +
      '<div class="fav-info">' +
        '<div class="fav-name">' + esc(r.ten) + ' <span class="chip ' + (free ? 'chip-free' : 'chip-rented') + '">' + (free ? 'Còn trống' : 'Đã thuê') + '</span></div>' +
        '<div class="fav-price">' + Util.fmt(r.giaThue) + 'đ / tháng</div>' +
        '<div class="muted">' + r.dienTich + ' m² · ' + esc(r.khuVuc) + '</div>' +
        (free ? '' : '<div class="soft"><b>Phòng đã có người thuê nên không thể đặt lịch xem.</b></div>') +
      '</div>' +
      '<div class="fav-actions">' +
        '<a class="btn btn-outline" href="chi-tiet.html?id=' + encodeURIComponent(r.id) + '">Xem chi tiết</a>' +
        '<button type="button" class="btn btn-ghost btn-unfav" data-id="' + esc(r.id) + '">Bỏ yêu thích</button>' +
      '</div>' +
    '</div>';
  }

  function render(focusSel) {
    const list = favRooms();
    const freeList = list.filter((r) => r.trangThai === 'trong');
    Array.from(selected).forEach((rid) => {
      if (!freeList.some((r) => r.id === rid)) selected.delete(rid);
    });
    $('fav-count').textContent = list.length + ' phòng trong danh sách';

    if (!list.length) {
      $('fav-area').innerHTML = '<div class="card empty"><p>Bạn chưa thêm phòng nào vào yêu thích.</p>' +
        '<a class="btn btn-primary" href="phong.html">Xem danh sách phòng</a></div>';
      return;
    }

    const names = list.filter((r) => selected.has(r.id)).map((r) => r.ten).join(', ');
    $('fav-area').innerHTML =
      '<div class="notice">Chọn một hoặc nhiều phòng còn trống, rồi bấm "Đặt lịch xem phòng" để hẹn nhân viên dẫn đi xem cùng lúc.</div>' +
      '<label class="select-all"><input type="checkbox" class="checkbox" id="pick-all"' + (freeList.length ? '' : ' disabled') + '> Chọn tất cả phòng còn trống</label>' +
      '<div class="fav-list">' + list.map(rowHtml).join('') + '</div>' +
      '<div class="action-bar">' +
        '<div><strong>Đã chọn ' + selected.size + ' phòng</strong><div class="muted">' + (names ? esc(names) : 'Chưa chọn phòng nào') + '</div></div>' +
        '<div class="btns">' +
          '<a class="btn btn-lg btn-outline" href="phong.html">Xem thêm phòng khác</a>' +
          '<button type="button" class="btn btn-lg btn-primary" id="btn-book"' + (selected.size ? '' : ' disabled') + '>Đặt lịch xem phòng (' + selected.size + ')</button>' +
        '</div>' +
      '</div>';

    const all = $('pick-all');
    all.checked = freeList.length > 0 && selected.size === freeList.length;
    all.indeterminate = selected.size > 0 && selected.size < freeList.length;

    if (focusSel) {
      const el = $('fav-area').querySelector(focusSel);
      if (el) el.focus();
    }
  }

  $('fav-area').addEventListener('change', (e) => {
    const t = e.target;
    if (t.classList.contains('pick')) {
      if (t.checked) selected.add(t.dataset.id);
      else selected.delete(t.dataset.id);
      render('.pick[data-id="' + t.dataset.id + '"]');
    } else if (t.id === 'pick-all') {
      const freeIds = favRooms().filter((r) => r.trangThai === 'trong').map((r) => r.id);
      selected.clear();
      if (t.checked) freeIds.forEach((rid) => selected.add(rid));
      render('#pick-all');
    }
  });

  $('fav-area').addEventListener('click', (e) => {
    const unfav = e.target.closest('.btn-unfav');
    if (unfav) {
      Fav.remove(user.id, unfav.dataset.id);
      selected.delete(unfav.dataset.id);
      UI.updateFavBadge(user.id);
      render();
      return;
    }
    if (e.target.closest('#btn-book')) openDialog();
  });

  /* ----- Hộp thoại đặt lịch ----- */
  const dlg = $('dlg');

  function openDialog() {
    if (!selected.size) return;
    const rooms = DB.get('rooms', []);
    $('dlg-title-count').textContent = 'Phòng đã chọn (' + selected.size + ')';
    $('dlg-rooms').innerHTML = Array.from(selected).map((rid) => {
      const r = rooms.find((x) => x.id === rid);
      return r
        ? '<div class="chosen"><div><strong>' + esc(r.ten) + '</strong><small>' + r.dienTich + ' m² · ' + esc(r.khuVuc) + '</small></div>' +
          '<span class="price">' + Util.fmt(r.giaThue) + 'đ / tháng</span></div>'
        : '';
    }).join('');
    $('b-ngay').min = Util.todayISO();
    $('b-ngay').value = '';
    $('b-sdt').value = user.sdt || '';
    $('b-gc').value = '';
    $('b-nguon').value = user.nguon && LEAD_SOURCES[user.nguon] ? user.nguon : 'website';
    $('book-error').textContent = '';
    if (typeof dlg.showModal === 'function') dlg.showModal();
    else dlg.setAttribute('open', '');
  }

  function closeDialog() {
    if (typeof dlg.close === 'function') dlg.close();
    else dlg.removeAttribute('open');
  }

  $('dlg-close').addEventListener('click', closeDialog);
  $('dlg-cancel').addEventListener('click', closeDialog);

  $('b-nguon').innerHTML = Object.keys(LEAD_SOURCES).map((k) => '<option value="' + k + '">' + esc(LEAD_SOURCES[k]) + '</option>').join('');

  $('form-book').addEventListener('submit', (e) => {
    e.preventDefault();
    const err = $('book-error');
    const ngay = $('b-ngay').value;
    const gio = $('b-gio').value;
    const sdt = $('b-sdt').value.replace(/\s/g, '');
    const ghiChu = $('b-gc').value.trim();

    if (!selected.size) { err.textContent = 'Bạn chưa chọn phòng nào.'; return; }
    if (!ngay) { err.textContent = 'Vui lòng chọn ngày muốn xem.'; return; }
    if (ngay < Util.todayISO()) { err.textContent = 'Ngày xem không được nằm trong quá khứ.'; return; }
    if (!/^0\d{9}$/.test(sdt)) { err.textContent = 'Số điện thoại gồm 10 chữ số, bắt đầu bằng số 0.'; return; }

    /* Đọc lại dữ liệu mới nhất: phòng có thể vừa được thuê hoặc bị xóa kể từ lúc khách tick chọn */
    const rooms = DB.get('rooms', []);
    const gone = Array.from(selected).filter((rid) => {
      const r = rooms.find((x) => x.id === rid);
      return !r || r.trangThai !== 'trong';
    });
    if (gone.length) {
      const names = gone.map((rid) => Util.roomName(rid, rooms)).join(', ');
      gone.forEach((rid) => selected.delete(rid));
      closeDialog();
      render();
      $('start-note').innerHTML = '<div class="notice error" role="alert">Không đặt lịch được vì ' + esc(names) + ' vừa có người thuê hoặc không còn nữa. Phòng đó đã được bỏ khỏi lựa chọn, bạn kiểm tra lại rồi đặt lịch lần nữa.</div>';
      return;
    }

    const list = Appt.all();
    const newId = Appt.nextId();
    const nguon = $('b-nguon').value || user.nguon || 'website';
    list.push({
      id: newId,
      maKhach: user.id,
      dsPhong: Array.from(selected),
      ngayMongMuon: ngay,
      khungGio: gio,
      sdt: sdt,
      ghiChu: ghiChu,
      nguon: LEAD_SOURCES[nguon] ? nguon : 'website',
      maCtv: user.maCtv || null,
      maSale: null,              // sale nhận lịch sẽ điền vào
      ngayGioChot: null,         // sale chốt giờ chính xác với khách
      trangThai: 'choNhan',
      taoLuc: new Date().toISOString()
    });
    /* Chỉ báo thành công khi dữ liệu đã được lưu thật */
    if (!Appt.save(list)) {
      err.textContent = 'Chưa đặt lịch được vì không lưu được dữ liệu (bộ nhớ trình duyệt có thể đã đầy). Lịch hẹn chưa được tạo, bạn thử lại sau nhé.';
      return;
    }
    const names = Array.from(selected).map((rid) => Util.roomName(rid, rooms)).join(', ');
    Lead.ensure({ ten: user.hoTen, sdt: sdt, nguon: LEAD_SOURCES[nguon] ? nguon : 'website', nhuCau: 'Đặt lịch xem ' + names },
      { maKhach: user.id, maCtv: user.maCtv || null, maPhuTrach: user.maCtv || null });
    Notify.add({ den: ['chu', 'sale'], loai: 'lichhen', tieuDe: 'Lịch hẹn mới ' + newId,
      noiDung: user.hoTen + ' đặt lịch xem ' + names + ' vào ' + Util.fmtDate(ngay) + ' (' + (TIME_SLOTS[gio] ? TIME_SLOTS[gio].short.toLowerCase() : gio) + ').', link: 'lich-hen.html' });
    location.href = 'lich-hen.html?moi=' + encodeURIComponent(newId);
  });

  /* Từ trang chi tiết bấm "Đặt lịch xem phòng này": thêm vào yêu thích, tick sẵn phòng đó và mở form đặt lịch */
  let autoOpen = false;
  const datId = new URLSearchParams(location.search).get('dat');
  if (datId) {
    history.replaceState(null, '', location.pathname);      // F5 không mở lại form
    const target = DB.get('rooms', []).find((x) => x.id === datId);
    if (target && target.trangThai === 'trong') {
      if (!Fav.has(user.id, target.id)) Fav.toggle(user.id, target.id);
      UI.updateFavBadge(user.id);
      selected.add(target.id);
      autoOpen = true;
    } else {
      $('start-note').innerHTML = '<div class="notice error" role="status">Không đặt lịch được vì phòng này không còn trống hoặc không tồn tại.</div>';
    }
  }

  render();
  if (autoOpen) openDialog();
})();

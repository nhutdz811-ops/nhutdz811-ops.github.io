/* ===== phong.js =====
   khach/phong.html: danh sách phòng cho cả khách vãng lai và khách đã đăng nhập.
   Có tìm kiếm, lọc nâng cao (khu vực, giá, diện tích, loại phòng, nội thất, số người, tiện nghi), sắp xếp,
   sơ đồ khu vực, phân trang và nút yêu thích. Bộ lọc được ghi lên địa chỉ trang (?kv=...&gia=...) để chia sẻ hoặc quay lại. */
(function () {
  DB.init();
  const user = Auth.viewer();            // null = khách vãng lai, false = đã chuyển trang
  if (user === false) return;
  UI.header('phong', user);
  UI.footer();
  Stats.pageview();

  const PER_PAGE = 6;
  const rooms = DB.get('rooms', []);
  const $ = (id) => document.getElementById(id);
  const esc = Util.esc;
  const customer = Pub.isCustomer(user);
  let page = 1;
  let showMap = false;
  let lastFocusId = null;
  let lastGridHtml = '';

  /* ----- Nạp các ô chọn từ chính dữ liệu ----- */
  Array.from(new Set(rooms.map((r) => r.khuVuc)))
    .sort((a, b) => a.localeCompare(b, 'vi'))
    .forEach((kv) => $('f-khuvuc').insertAdjacentHTML('beforeend', '<option value="' + esc(kv) + '">' + esc(kv) + '</option>'));
  Object.keys(Room.TYPES).forEach((k) => $('f-loai').insertAdjacentHTML('beforeend', '<option value="' + k + '">' + esc(Room.TYPES[k]) + '</option>'));
  Object.keys(Room.FURNISH).forEach((k) => $('f-noithat').insertAdjacentHTML('beforeend', '<option value="' + k + '">' + esc(Room.FURNISH[k]) + '</option>'));
  $('f-tiennghi').innerHTML = Room.AMENITY_FILTERS.map((t, i) =>
    '<label class="check"><input type="checkbox" name="tn" id="f-tn-' + i + '" value="' + esc(t) + '"> ' + esc(t) + '</label>').join('');

  /* ----- Đọc bộ lọc từ địa chỉ trang ----- */
  (function fromUrl() {
    const q = new URLSearchParams(location.search);
    const setSel = (id, key) => {
      const v = q.get(key), el = $(id);
      if (v && Array.prototype.some.call(el.options, (o) => o.value === v)) el.value = v;
    };
    if (q.get('q')) $('f-tim').value = q.get('q').slice(0, 60);
    setSel('f-khuvuc', 'kv'); setSel('f-gia', 'gia'); setSel('f-dientich', 'dt'); setSel('f-loai', 'loai');
    setSel('f-noithat', 'nt'); setSel('f-nguoi', 'ng'); setSel('f-sapxep', 'sx');
    const tn = (q.get('tn') || '').split(',');
    document.querySelectorAll('#f-tiennghi input').forEach((c) => { c.checked = tn.indexOf(c.value) >= 0; });
    $('f-trong').checked = q.get('trong') === '1';
    showMap = q.get('v') === 'map';
    const p = parseInt(q.get('p'), 10);
    if (p > 0) page = p;
  })();

  function inPrice(v, code) {
    switch (code) {
      case 'lt2': return v < 2000000;
      case '2-3': return v >= 2000000 && v < 3000000;
      case '3-4': return v >= 3000000 && v < 4000000;
      case 'gt4': return v >= 4000000;
      default: return true;
    }
  }

  function inArea(v, code) {
    switch (code) {
      case 'lt20': return v < 20;
      case '20-30': return v >= 20 && v <= 30;
      case 'gt30': return v > 30;
      default: return true;
    }
  }

  function checkedAmenities() {
    return Array.prototype.map.call(document.querySelectorAll('#f-tiennghi input:checked'), (c) => c.value);
  }

  /* Địa chỉ chính xác chỉ được dùng để tìm kiếm khi đã đăng nhập (khách vãng lai chỉ tìm được theo phường, quận) */
  function haystack(r) {
    return Util.norm([r.ten, r.ma || '', r.khuVuc, Room.TYPES[r.loaiPhong] || '', Room.publicAddr(r), user ? (r.diaChi || '') : '', r.tienNghi.join(' ')].join(' '));
  }

  /* ignoreKv = true: không áp bộ lọc khu vực (dùng để đếm phòng cho sơ đồ khu vực) */
  function filtered(ignoreKv) {
    const kw = Util.norm($('f-tim').value.trim());
    const kv = $('f-khuvuc').value;
    const gia = $('f-gia').value, dt = $('f-dientich').value, loai = $('f-loai').value, nt = $('f-noithat').value;
    const ng = parseInt($('f-nguoi').value, 10) || 0;
    const tn = checkedAmenities();
    const onlyFree = $('f-trong').checked;
    const list = rooms.filter((r) =>
      (!kw || haystack(r).indexOf(kw) >= 0) &&
      (ignoreKv || !kv || r.khuVuc === kv) &&
      inPrice(r.giaThue, gia) && inArea(r.dienTich, dt) &&
      (!loai || r.loaiPhong === loai) && (!nt || r.noiThat === nt) &&
      (!ng || r.soNguoi >= ng) &&
      tn.every((t) => r.tienNghi.indexOf(t) >= 0) &&
      (!onlyFree || r.trangThai === 'trong'));
    if (ignoreKv) return list;
    const sx = $('f-sapxep').value;
    if (sx === 'giaTang') list.sort((a, b) => a.giaThue - b.giaThue);
    else if (sx === 'giaGiam') list.sort((a, b) => b.giaThue - a.giaThue);
    else if (sx === 'dienTich') list.sort((a, b) => b.dienTich - a.dienTich);
    else if (sx === 'trong') list.sort((a, b) => (a.trangThai === 'trong' ? 0 : 1) - (b.trangThai === 'trong' ? 0 : 1));
    return list;
  }

  /* Số bộ lọc nâng cao đang bật (hiện trên nút "Bộ lọc" ở điện thoại) */
  function activeCount() {
    let n = 0;
    ['f-khuvuc', 'f-gia', 'f-dientich', 'f-loai', 'f-noithat', 'f-nguoi'].forEach((id) => { if ($(id).value) n++; });
    n += checkedAmenities().length;
    if ($('f-trong').checked) n++;
    return n;
  }

  function syncUrl() {
    const q = new URLSearchParams();
    const put = (k, v) => { if (v) q.set(k, v); };
    put('q', $('f-tim').value.trim()); put('kv', $('f-khuvuc').value); put('gia', $('f-gia').value); put('dt', $('f-dientich').value);
    put('loai', $('f-loai').value); put('nt', $('f-noithat').value); put('ng', $('f-nguoi').value); put('sx', $('f-sapxep').value);
    put('tn', checkedAmenities().join(',')); put('trong', $('f-trong').checked ? '1' : '');
    put('v', showMap ? 'map' : ''); put('p', page > 1 ? String(page) : '');
    try { history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q.toString() : '')); } catch (e) { /* mở bằng file:// có thể không cho */ }
  }

  function renderPager(pages) {
    const el = $('pager');
    if (pages <= 1) { el.innerHTML = ''; return; }
    let html = '<button type="button" data-page="' + (page - 1) + '" aria-label="Trang trước"' + (page === 1 ? ' disabled' : '') + '>‹</button>';
    for (let i = 1; i <= pages; i++) {
      html += '<button type="button" data-page="' + i + '"' + (i === page ? ' class="active" aria-current="page"' : '') + '>' + i + '</button>';
    }
    html += '<button type="button" data-page="' + (page + 1) + '" aria-label="Trang sau"' + (page === pages ? ' disabled' : '') + '>›</button>';
    el.innerHTML = html;
  }

  function renderMap() {
    $('map-card').hidden = !showMap;
    $('v-list').classList.toggle('active', !showMap);
    $('v-list').setAttribute('aria-pressed', String(!showMap));
    $('v-map').classList.toggle('active', showMap);
    $('v-map').setAttribute('aria-pressed', String(showMap));
    if (!showMap) return;
    const counts = {};
    filtered(true).forEach((r) => {
      const c = counts[r.khuVuc] = counts[r.khuVuc] || { total: 0, free: 0 };
      c.total++;
      if (r.trangThai === 'trong') c.free++;
    });
    /* Khu vực đang chọn mà không còn phòng nào khớp vẫn phải hiện để bỏ chọn được */
    const sel = $('f-khuvuc').value;
    if (sel && !counts[sel]) counts[sel] = { total: 0, free: 0 };
    if (!Object.keys(counts).length) {
      $('area-map').innerHTML = '<div class="empty"><p>Không có khu vực nào có phòng phù hợp với bộ lọc.</p></div>';
      return;
    }
    Pub.areaMap($('area-map'), counts, sel, (kv) => {
      $('f-khuvuc').value = $('f-khuvuc').value === kv ? '' : kv;
      page = 1;
      render();
      $('room-grid').scrollIntoView({ block: 'start', behavior: 'smooth' });
    });
  }

  function render() {
    const list = filtered();
    const pages = Math.max(1, Math.ceil(list.length / PER_PAGE));
    if (page > pages) page = pages;
    const slice = list.slice((page - 1) * PER_PAGE, page * PER_PAGE);
    $('count-text').textContent = 'Hiển thị ' + slice.length + ' trên ' + list.length + ' phòng';
    const gridHtml = slice.length
      ? slice.map((r) => Pub.roomCard(r, user, '')).join('')
      : '<div class="card empty span-all"><p>Không có phòng nào phù hợp. Hãy thử bỏ bớt bộ lọc.</p>' +
        '<button type="button" class="btn btn-outline" id="btn-clear-empty">Xóa tất cả bộ lọc</button></div>';
    /* Chỉ vẽ lại khi nội dung đổi: vẽ lại giữa lúc người dùng đang bấm chuột sẽ làm mất cú bấm */
    if (gridHtml !== lastGridHtml) { $('room-grid').innerHTML = gridHtml; lastGridHtml = gridHtml; }
    renderPager(pages);
    const n = activeCount();
    $('filter-count').textContent = n;
    $('filter-count').hidden = n === 0;
    renderMap();
    syncUrl();
    if (lastFocusId) {
      const again = document.querySelector('.fav-btn[data-id="' + lastFocusId + '"]');
      if (again) again.focus();
      lastFocusId = null;
    }
  }

  /* ----- Thẻ SEO (tiêu đề, mô tả, dữ liệu có cấu trúc) ----- */
  (function seo() {
    const free = rooms.filter((r) => r.trangThai === 'trong');
    const areas = Array.from(new Set(rooms.map((r) => r.khuVuc)));
    UI.seo({
      title: 'Phòng trọ cho thuê tại ' + Room.CITY + ' – ' + BRAND,
      description: 'Hiện có ' + free.length + ' phòng trọ, studio, căn hộ mini còn trống tại ' + areas.join(', ') + '. Giá và phí minh bạch, có nhân viên dẫn xem tận nơi.',
      canonical: Pub.absUrl('khach/phong.html'),
      jsonld: [
        Pub.breadcrumbLd([['Trang chủ', 'index.html'], ['Phòng trọ', 'khach/phong.html']]),
        {
          '@context': 'https://schema.org', '@type': 'ItemList', name: 'Phòng trọ cho thuê',
          itemListElement: free.slice(0, 10).map((r, i) => ({
            '@type': 'ListItem', position: i + 1, name: r.ten + ' – ' + r.khuVuc,
            url: Pub.absUrl('khach/chi-tiet.html?id=' + encodeURIComponent(r.id))
          }))
        }
      ]
    });
  })();

  /* ----- Sự kiện ----- */
  /* Bấm ♥ để thêm hoặc bỏ yêu thích (khách vãng lai bấm ♥ sẽ được đưa tới trang đăng nhập) */
  $('room-grid').addEventListener('click', (e) => {
    const clear = e.target.closest('#btn-clear-empty');
    if (clear) { $('filters').reset(); return; }
    const btn = e.target.closest('button.fav-btn');
    if (!btn || !customer) return;
    Fav.toggle(user.id, btn.dataset.id);
    UI.updateFavBadge(user.id);
    lastFocusId = btn.dataset.id;
    render();
  });

  $('pager').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-page]');
    if (!btn || btn.disabled) return;
    page = parseInt(btn.dataset.page, 10);
    render();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  $('v-list').addEventListener('click', () => { showMap = false; render(); });
  $('v-map').addEventListener('click', () => { showMap = true; render(); });

  /* Điện thoại: bộ lọc nâng cao thu gọn sau nút "Bộ lọc" */
  const more = $('filter-more'), toggle = $('filter-toggle');
  function setSheet(open) {
    more.classList.toggle('open', open);
    toggle.setAttribute('aria-expanded', String(open));
  }
  toggle.addEventListener('click', () => setSheet(!more.classList.contains('open')));

  const form = $('filters');
  /* Ô tìm kiếm đã được xử lý ở sự kiện input; bỏ qua change của nó (xảy ra lúc rời ô, ngay khi người dùng bấm nút khác) */
  ['input', 'change'].forEach((ev) => form.addEventListener(ev, (e) => {
    if (ev === 'change' && e.target.id === 'f-tim') return;
    page = 1;
    render();
  }));
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    page = 1;
    render();
    if (more.classList.contains('open')) { setSheet(false); $('room-grid').scrollIntoView({ block: 'start', behavior: 'smooth' }); }
  });
  form.addEventListener('reset', () => setTimeout(() => { page = 1; render(); }, 0));

  render();
})();

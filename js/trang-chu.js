/* ===== trang-chu.js =====
   index.html: trang chủ công khai. Ô tìm nhanh chuyển sang khach/phong.html kèm bộ lọc,
   phòng nổi bật (phòng trống được xem nhiều nhất), khu vực và lời kêu gọi theo vai trò đang đăng nhập. */
(function () {
  const user = Pub.boot('home');
  const $ = (id) => document.getElementById(id);
  const esc = Util.esc;
  const rooms = DB.get('rooms', []);
  const free = rooms.filter((r) => r.trangThai === 'trong');
  const customer = Pub.isCustomer(user);

  /* Ô tìm nhanh */
  Array.from(new Set(rooms.map((r) => r.khuVuc))).sort((a, b) => a.localeCompare(b, 'vi'))
    .forEach((kv) => $('h-kv').insertAdjacentHTML('beforeend', '<option value="' + esc(kv) + '">' + esc(kv) + '</option>'));
  Object.keys(Room.TYPES).forEach((k) => $('h-loai').insertAdjacentHTML('beforeend', '<option value="' + k + '">' + esc(Room.TYPES[k]) + '</option>'));

  /* Hình ô cửa sáng đèn: phòng trống sáng đèn hổ phách, phòng đã thuê tối màu */
  (function art() {
    const lit = [1, 0, 1, 1, 0, 1, 0, 1, 1, 1, 0, 0];
    let w = '';
    lit.forEach((on, i) => {
      const x = 74 + (i % 4) * 66, y = 70 + Math.floor(i / 4) * 62;
      w += '<rect x="' + x + '" y="' + y + '" width="46" height="42" rx="6" fill="' + (on ? '#F2A33A' : '#17706A') + '"/>' +
           (on ? '<rect x="' + (x + 21) + '" y="' + y + '" width="4" height="42" fill="#C9831F"/><rect x="' + x + '" y="' + (y + 19) + '" width="46" height="4" fill="#C9831F"/>' : '');
    });
    $('home-art').innerHTML =
      '<svg viewBox="0 0 380 330" role="presentation">' +
        '<rect x="40" y="36" width="300" height="256" rx="20" fill="#0A423D"/>' + w +
        '<rect x="158" y="236" width="64" height="56" rx="8" fill="#F7F4EE"/><rect x="170" y="248" width="40" height="44" rx="5" fill="#F2A33A"/>' +
        '<rect x="20" y="292" width="340" height="10" rx="5" fill="#0A423D" opacity=".55"/></svg>';
  })();

  /* Dải số liệu */
  const prices = free.map((r) => r.giaThue);
  const nSale = DB.get('users', []).filter((u) => u.vaiTro === 'sale').length;
  $('home-bar').innerHTML = [
    [free.length, 'phòng còn trống'],
    [new Set(rooms.map((r) => r.khuVuc)).size, 'khu vực'],
    [prices.length ? Util.moneyShort(Math.min.apply(null, prices)) : '–', 'giá thấp nhất mỗi tháng'],
    [nSale, 'nhân viên dẫn xem tận nơi']
  ].map((x) => '<div class="item"><strong>' + esc(x[0]) + '</strong><small>' + esc(x[1]) + '</small></div>').join('');

  /* Phòng nổi bật: phòng trống được xem nhiều nhất, tối đa 6 */
  const views = Stats.all().rooms || {};
  const featured = free.slice().sort((a, b) => (views[b.id] || 0) - (views[a.id] || 0)).slice(0, 6);
  $('featured').innerHTML = featured.length
    ? featured.map((r) => Pub.roomCard(r, user, 'khach/')).join('')
    : '<div class="card empty span-all"><p>Hiện chưa có phòng trống. Vui lòng quay lại sau hoặc liên hệ để được báo khi có phòng.</p><a class="btn btn-primary" href="lien-he.html">Liên hệ</a></div>';
  $('featured').addEventListener('click', (e) => {
    const btn = e.target.closest('button.fav-btn');
    if (!btn || !customer) return;
    Fav.toggle(user.id, btn.dataset.id);
    UI.updateFavBadge(user.id);
    const card = btn.closest('.room-card');
    const r = rooms.find((x) => x.id === btn.dataset.id);
    card.outerHTML = Pub.roomCard(r, user, 'khach/');
    const again = document.querySelector('.fav-btn[data-id="' + btn.dataset.id + '"]');
    if (again) again.focus();
  });

  /* Khu vực */
  const byArea = {};
  rooms.forEach((r) => {
    const a = byArea[r.khuVuc] = byArea[r.khuVuc] || { free: 0, min: Infinity };
    if (r.trangThai === 'trong') { a.free++; a.min = Math.min(a.min, r.giaThue); }
  });
  $('areas').innerHTML = Object.keys(byArea).sort((a, b) => a.localeCompare(b, 'vi')).map((kv) => {
    const a = byArea[kv];
    return '<a class="card area-tile" href="khach/phong.html?kv=' + encodeURIComponent(kv) + '"><strong>' + esc(kv) + '</strong>' +
      '<span><b>' + a.free + '</b> phòng trống' + (a.free ? ' · từ ' + esc(Util.moneyShort(a.min)) + ' / tháng' : '') + '</span></a>';
  }).join('');

  /* Lời kêu gọi theo vai trò */
  $('home-cta').innerHTML = !user
    ? '<div><h2>Sẵn sàng tìm phòng?</h2><p class="soft">Tạo tài khoản miễn phí để xem địa chỉ và bảng phí đầy đủ, lưu phòng yêu thích và đặt lịch xem.</p></div>' +
      '<div class="actions"><a class="btn btn-lg btn-primary" href="dang-ky.html" id="cta-register">Tạo tài khoản</a><a class="btn btn-lg btn-ghost" href="dang-nhap.html">Đăng nhập</a></div>'
    : customer
      ? '<div><h2>Chọn thêm vài phòng rồi đặt lịch xem</h2><p class="soft">Bạn đang lưu ' + Fav.count(user.id) + ' phòng yêu thích.</p></div>' +
        '<div class="actions"><a class="btn btn-lg btn-primary" href="khach/yeu-thich.html">Xem phòng yêu thích</a><a class="btn btn-lg btn-ghost" href="khach/phong.html">Xem thêm phòng</a></div>'
      : '<div><h2>Bạn đang xem trang công khai với tư cách nhân viên</h2><p class="soft">Đây là trang khách nhìn thấy khi chưa đăng nhập.</p></div>' +
        '<div class="actions"><a class="btn btn-lg btn-primary" href="' + esc(Auth.homeOf(user)) + '">Về trang quản lý</a></div>';
})();

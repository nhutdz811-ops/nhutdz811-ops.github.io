/* ===== public.js =====
   Phần dùng chung của các trang công khai (trang chủ, danh sách phòng, chi tiết phòng, giới thiệu, liên hệ, chính sách).
   Nạp sau auth.js. Những trang này không bắt buộc đăng nhập: khách vãng lai xem được phòng
   (CONFIG.guestView), còn địa chỉ chính xác và bảng phí đầy đủ chỉ hiện sau khi đăng nhập. */
const Pub = {
  /* Khởi động một trang công khai: dữ liệu, thanh trên, chân trang, đếm lượt truy cập.
     Trả về tài khoản đang đăng nhập, hoặc null nếu là khách vãng lai. */
  boot(active) {
    DB.init();
    const user = Auth.current();
    UI.header(active, user);
    UI.footer();
    Stats.pageview();
    return user;
  },

  /* Địa chỉ trang đăng nhập, nhớ trang đang xem để quay lại sau khi đăng nhập */
  loginUrl(next) {
    return Auth.root() + 'dang-nhap.html?next=' + encodeURIComponent(next || Auth._here());
  },

  isCustomer(user) { return !!(user && user.vaiTro === 'khach'); },

  /* Đường dẫn tuyệt đối dùng cho SEO (canonical, sitemap). Đổi CONFIG.siteUrl khi đưa web lên mạng. */
  absUrl(path) { return String(CONFIG.siteUrl || '').replace(/\/+$/, '') + '/' + String(path || '').replace(/^\/+/, ''); },

  /* Ảnh minh họa (SVG tự vẽ của dữ liệu mẫu) khác với ảnh thật do sale tải lên */
  isArt(src) { return typeof src === 'string' && src.indexOf(SVG_PREFIX) === 0; },

  /* Tóm tắt một dòng: loại phòng, diện tích, số người */
  summary(r) {
    return [Room.TYPES[r.loaiPhong] || 'Phòng trọ', r.dienTich + ' m²', 'tối đa ' + r.soNguoi + ' người'].join(' · ');
  },

  /* Thẻ phòng dùng ở trang chủ và danh sách.
     base: đường dẫn từ trang hiện tại tới thư mục khach/ ('khach/' từ trang chủ, '' từ trang trong khach/). */
  roomCard(r, user, base) {
    const esc = Util.esc;
    const customer = Pub.isCustomer(user);
    const fav = customer && Fav.has(user.id, r.id);
    const free = r.trangThai === 'trong';
    const img = r.anh && r.anh[0];
    let heart = '';
    if (customer) {
      heart = '<button type="button" class="fav-btn" data-id="' + esc(r.id) + '" aria-pressed="' + fav + '" ' +
        'aria-label="' + (fav ? 'Bỏ ' : 'Thêm ') + esc(r.ten) + (fav ? ' khỏi' : ' vào') + ' yêu thích">' + Util.heart(fav) + '</button>';
    } else if (!user) {
      heart = '<a class="fav-btn" href="' + esc(Pub.loginUrl()) + '" aria-label="Đăng nhập để lưu ' + esc(r.ten) + ' vào yêu thích" title="Đăng nhập để lưu phòng yêu thích">' + Util.heart(false) + '</a>';
    }
    return '<article class="card room-card" data-id="' + esc(r.id) + '">' +
      '<div class="room-img">' +
        Util.imgBox(img, 'Ảnh phòng') + heart +
        '<span class="chip room-status ' + (free ? 'chip-free' : 'chip-rented') + '">' + (free ? 'Còn trống' : 'Đã thuê') + '</span>' +
        ((r.anh && r.anh.length > 1) ? '<span class="chip room-photos">' + r.anh.length + ' ảnh</span>' : '') +
      '</div>' +
      '<div class="room-body">' +
        '<div class="room-name">' + esc(r.ten) + (r.ma ? ' <span class="chip chip-code" title="Mã phòng">' + esc(r.ma) + '</span>' : '') + '</div>' +
        '<div class="room-price"><strong>' + Util.fmt(r.giaThue) + 'đ</strong><span>/ tháng</span></div>' +
        '<div class="muted">' + r.dienTich + ' m² · ' + esc(r.khuVuc) + '</div>' +
        '<div class="soft">' + esc((Room.TYPES[r.loaiPhong] || 'Phòng trọ') + (r.tienNghi.length ? ' · ' + r.tienNghi.slice(0, 2).join(' · ') : '')) + '</div>' +
        '<a class="btn btn-outline" href="' + base + 'chi-tiet.html?id=' + encodeURIComponent(r.id) + '">Xem chi tiết</a>' +
      '</div>' +
    '</article>';
  },

  /* Sơ đồ khu vực (SVG tự vẽ, không phải bản đồ chính xác): mỗi khu vực là một chấm tròn,
     to dần theo số phòng. counts: { 'Gò Vấp': { total, free } }. onPick(khuVuc) khi bấm vào chấm. */
  areaMap(el, counts, selected, onPick) {
    const W = 640, H = 400, PAD = 70;
    const geo = Room.KV_GEO;
    const names = Object.keys(counts);
    const known = names.filter((n) => geo[n]);
    const lats = known.map((n) => geo[n].lat), lngs = known.map((n) => geo[n].lng);
    const minLat = Math.min.apply(null, lats.concat(10.72)), maxLat = Math.max.apply(null, lats.concat(10.86));
    const minLng = Math.min.apply(null, lngs.concat(106.65)), maxLng = Math.max.apply(null, lngs.concat(106.77));
    const pos = (n) => ({
      x: PAD + (geo[n].lng - minLng) / (maxLng - minLng) * (W - PAD * 2),
      y: PAD + (maxLat - geo[n].lat) / (maxLat - minLat) * (H - PAD * 2 - 24)
    });
    const maxTotal = Math.max.apply(null, names.map((n) => counts[n].total).concat(1));
    const radius = (n) => 22 + Math.round(18 * counts[n].total / maxTotal);
    const dot = (n, x, y) => {
      const c = counts[n], on = selected === n, rad = radius(n);
      return '<g class="map-dot' + (on ? ' on' : '') + (c.free ? '' : ' none') + '" data-kv="' + Util.esc(n) + '" tabindex="0" role="button" aria-pressed="' + on + '" ' +
        'aria-label="' + Util.esc(n) + ': ' + c.total + ' phòng, ' + c.free + ' còn trống. Bấm để lọc theo khu vực này.">' +
        '<circle cx="' + x + '" cy="' + y + '" r="' + (rad + 8) + '" class="halo"/>' +
        '<circle cx="' + x + '" cy="' + y + '" r="' + rad + '" class="disc"/>' +
        '<text x="' + x + '" y="' + (y + 6) + '" text-anchor="middle" class="num">' + c.free + '</text>' +
        '<text x="' + x + '" y="' + (y + rad + 22) + '" text-anchor="middle" class="name">' + Util.esc(n) + '</text>' +
      '</g>';
    };
    let dots = known.map((n) => { const p = pos(n); return dot(n, Math.round(p.x), Math.round(p.y)); }).join('');
    const unknown = names.filter((n) => !geo[n]);
    unknown.forEach((n, i) => { dots += dot(n, PAD + i * 90, H - 40); });
    el.innerHTML =
      '<svg viewBox="0 0 ' + W + ' ' + H + '" role="group" aria-label="Sơ đồ các khu vực có phòng trọ">' +
        '<rect width="' + W + '" height="' + H + '" rx="14" class="map-bg"/>' +
        '<path d="M' + Math.round(W * 0.64) + ' -10 C ' + Math.round(W * 0.56) + ' ' + Math.round(H * 0.25) + ', ' + Math.round(W * 0.78) + ' ' + Math.round(H * 0.45) + ', ' + Math.round(W * 0.66) + ' ' + Math.round(H * 0.7) + ' S ' + Math.round(W * 0.74) + ' ' + Math.round(H * 0.95) + ', ' + Math.round(W * 0.8) + ' ' + (H + 10) + '" class="map-river"/>' +
        '<text x="' + Math.round(W * 0.7) + '" y="' + Math.round(H * 0.58) + '" class="map-river-label">Sông Sài Gòn</text>' +
        dots +
      '</svg>';
    const pick = (g) => { if (g) onPick(g.dataset.kv); };
    el.onclick = (e) => pick(e.target.closest('.map-dot'));
    el.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { const g = e.target.closest('.map-dot'); if (g) { e.preventDefault(); pick(g); } } };
  },

  /* Bản đồ nhúng của OpenStreetMap quanh khu vực (gần đúng, không lộ địa chỉ chính xác) */
  osmEmbed(kv, title) {
    const g = Room.KV_GEO[kv];
    if (!g) return '';
    const d = 0.012, e = 0.008;
    const bbox = [g.lng - d, g.lat - e, g.lng + d, g.lat + e].map((n) => n.toFixed(5)).join('%2C');
    return '<iframe class="osm" loading="lazy" title="' + Util.esc(title || 'Bản đồ khu vực') + '" ' +
      'src="https://www.openstreetmap.org/export/embed.html?bbox=' + bbox + '&amp;layer=mapnik&amp;marker=' + g.lat + '%2C' + g.lng + '"></iframe>' +
      '<a class="map-link" target="_blank" rel="noopener noreferrer" href="https://www.openstreetmap.org/?mlat=' + g.lat + '&amp;mlon=' + g.lng + '#map=15/' + g.lat + '/' + g.lng + '">Mở bản đồ lớn hơn (tab mới)</a>';
  },

  /* JSON-LD cho trang có nhiều phòng */
  breadcrumbLd(items) {
    return {
      '@context': 'https://schema.org', '@type': 'BreadcrumbList',
      itemListElement: items.map((it, i) => ({ '@type': 'ListItem', position: i + 1, name: it[0], item: Pub.absUrl(it[1]) }))
    };
  }
};

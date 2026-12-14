/* ===== chi-tiet.js =====
   khach/chi-tiet.html?id=P205: thư viện ảnh chi tiết (có tên ảnh, phóng to), thông tin, bảng phí,
   nút đặt lịch xem, yêu thích và các phòng khác cùng khu vực.
   Khách vãng lai (khi CONFIG.guestView bật) xem được phòng nhưng chỉ thấy phường, quận và phải đăng nhập mới thấy
   địa chỉ chính xác, bảng phí đầy đủ, đặt lịch và lưu yêu thích. Nhân viên xem thử thì thấy đầy đủ nhưng không đặt lịch. */
(function () {
  DB.init();
  const user = Auth.viewer();            // null = khách vãng lai, false = đã chuyển trang
  if (user === false) return;
  const customer = Pub.isCustomer(user);
  UI.header('phong', user);
  UI.footer();
  Stats.pageview();

  const root = document.getElementById('detail');
  const esc = Util.esc;
  const id = new URLSearchParams(location.search).get('id');
  const rooms = DB.get('rooms', []);
  const room = rooms.find((r) => r.id === id);

  if (!room) {
    root.innerHTML = '<div class="card empty"><p>Không tìm thấy phòng này.</p>' +
      '<a class="btn btn-primary" href="phong.html">Về danh sách phòng</a></div>';
    document.title = 'Không tìm thấy phòng – ' + BRAND;
    const nm = document.createElement('meta');
    nm.name = 'robots'; nm.content = 'noindex';
    document.head.appendChild(nm);
    return;
  }

  const free = room.trangThai === 'trong';
  const images = Util.roomImages(room);       // [{ src, nhan }]
  const hasImages = images.length > 0;
  let current = 0;
  const bookHref = 'yeu-thich.html?dat=' + encodeURIComponent(room.id);

  function fact(label, value) {
    return '<div class="fact"><small>' + label + '</small><b>' + esc(value) + '</b></div>';
  }

  /* Địa chỉ nhà trọ. Khách vãng lai chỉ thấy phường, quận; đăng nhập rồi mới thấy số nhà, tên đường và liên kết bản đồ */
  function addressFact() {
    if (!user) {
      return '<div class="fact wide"><small>Địa chỉ nhà trọ</small><b>' + esc(Room.publicAddr(room)) + '</b>' +
        '<span class="help">Số nhà và tên đường hiện sau khi bạn <a href="' + esc(Pub.loginUrl()) + '">đăng nhập</a>.</span></div>';
    }
    if (!room.diaChi) {
      return '<div class="fact wide"><small>Địa chỉ nhà trọ</small><b>Nhân viên sale sẽ cho bạn biết địa chỉ khi xác nhận lịch xem.</b></div>';
    }
    return '<div class="fact wide"><small>Địa chỉ nhà trọ</small><b>' + esc(room.diaChi) + '</b>' +
      '<a class="map-link" target="_blank" rel="noopener noreferrer" href="https://www.google.com/maps/search/?api=1&query=' +
      encodeURIComponent(room.diaChi) + '">Xem trên bản đồ (mở tab mới)</a></div>';
  }

  function feeRows() {
    return FEE_FIELDS.map((f) => {
      const v = room.phi ? room.phi[f.key] : null;
      if (v === undefined || v === null || v === '') return '';
      const text = f.unit ? Util.fmt(v) + 'đ / ' + f.unit : Util.fmt(v) + 'đ (một lần)';
      return '<div class="fee-row"><span>' + f.label + '</span><strong>' + text + '</strong></div>';
    }).join('');
  }

  function feeCard() {
    if (user) return '<section class="card fee-card"><h2>Bảng phí hàng tháng</h2>' + feeRows() + '</section>';
    return '<section class="card lock-card" id="fee-lock"><h2>Bảng phí hàng tháng</h2>' +
      '<p class="soft">Phí điện, nước, internet, rác, gửi xe và tiền cọc của phòng này hiện đầy đủ sau khi bạn đăng nhập. Không có khoản phí nào bị giấu.</p>' +
      '<div class="lock-actions"><a class="btn btn-primary" id="btn-login-fee" href="' + esc(Pub.loginUrl()) + '">Đăng nhập để xem phí</a>' +
      '<a class="btn btn-outline" href="../dang-ky.html">Tạo tài khoản miễn phí</a></div></section>';
  }

  /* Biến động giá thuê (tối đa 5 lần gần nhất) */
  function priceHistory() {
    const h = (room.lichSuGia || []).slice(-5).reverse();
    if (!h.length) return '';
    return '<section class="card pad stack" id="price-hist"><h2>Biến động giá thuê</h2><ul class="price-hist">' + h.map((x) => {
      const up = x.moi > x.cu;
      return '<li><span>' + Util.fmtDate(x.luc) + '</span><span class="' + (up ? 'up' : 'down') + '">' + Util.fmt(x.cu) + 'đ → ' + Util.fmt(x.moi) + 'đ (' +
        (up ? 'tăng ' : 'giảm ') + Util.fmt(Math.abs(x.moi - x.cu)) + 'đ)</span></li>';
    }).join('') + '</ul></section>';
  }

  function areaMapCard() {
    const emb = Pub.osmEmbed(room.khuVuc, 'Bản đồ khu vực ' + room.khuVuc);
    if (!emb) return '';
    return '<section class="card pad stack" id="area-card"><h2>Vị trí khu vực</h2>' + emb +
      '<p class="help">Bản đồ chỉ cho biết khu vực ' + esc(room.khuVuc) + ' (vị trí gần đúng).' + (user ? '' : ' Địa chỉ chính xác hiện sau khi đăng nhập.') + '</p></section>';
  }

  function otherCards() {
    const list = rooms
      .filter((r) => r.id !== room.id && r.khuVuc === room.khuVuc && r.trangThai === 'trong')
      .slice(0, 3);
    if (!list.length) return '';
    return '<section class="stack"><h2 class="section-title">Phòng khác cùng khu vực để so sánh</h2>' +
      '<div class="others-grid">' +
      list.map((r) =>
        '<article class="card mini-card">' +
          '<div class="room-img">' + Util.imgBox(r.anh && r.anh[0], 'Ảnh phòng') + '</div>' +
          '<div class="room-body">' +
            '<div class="room-name">' + esc(r.ten) + '</div>' +
            '<div class="fav-price">' + Util.fmt(r.giaThue) + 'đ / tháng</div>' +
            '<div class="muted">' + r.dienTich + ' m² · ' + esc(r.khuVuc) + '</div>' +
            '<a class="btn btn-outline" href="chi-tiet.html?id=' + encodeURIComponent(r.id) + '">Xem chi tiết</a>' +
          '</div>' +
        '</article>'
      ).join('') +
      '</div></section>';
  }

  root.innerHTML =
    '<div class="breadcrumb"><a href="phong.html">‹ Quay lại danh sách</a><span>/</span><strong>' + esc(room.ten) + '</strong></div>' +
    '<div class="detail-layout">' +
      '<div class="detail-col wide">' +
        '<div class="gallery" id="gallery"><div class="gallery-main" id="g-main"></div><div class="thumbs" id="g-thumbs"></div></div>' +
        (images.some((x) => Pub.isArt(x.src)) ? '<p class="help" id="art-note">Ảnh minh họa. Ảnh thật của phòng do nhân viên sale cập nhật.</p>' : '') +
        '<section class="card pad stack">' +
          '<h2>Mô tả</h2>' +
          '<p class="soft">' + esc(room.moTa || 'Chưa có mô tả.') + '</p>' +
          '<div class="tags">' + room.tienNghi.map((t) => '<span class="tag">' + esc(t) + '</span>').join('') + '</div>' +
        '</section>' +
        priceHistory() +
        areaMapCard() +
      '</div>' +
      '<div class="detail-col">' +
        '<section class="card pad stack">' +
          '<div class="info-head"><h1>' + esc(room.ten) + '</h1>' +
            '<span class="chip ' + (free ? 'chip-free' : 'chip-rented') + '">' + (free ? 'Còn trống' : 'Đã thuê') + '</span></div>' +
          '<div class="price-line"><strong>' + Util.fmt(room.giaThue) + 'đ</strong><span>/ tháng</span></div>' +
          '<div class="facts">' +
            (room.ma ? fact('Mã phòng', room.ma) : '') +
            fact('Loại phòng', Room.TYPES[room.loaiPhong] || 'Phòng trọ') +
            fact('Nội thất', Room.FURNISH[room.noiThat] || '') +
            fact('Diện tích', room.dienTich + ' m²') +
            fact('Khu vực', room.khuVuc) +
            fact('Tầng', 'Tầng ' + room.tang) +
            fact('Số người tối đa', room.soNguoi + ' người') +
            addressFact() +
          '</div>' +
          '<div class="stack" id="fav-actions"></div>' +
        '</section>' +
        feeCard() +
      '</div>' +
    '</div>' +
    otherCards();

  /* ----- Thư viện ảnh ----- */
  function navButtons() {
    return '<button type="button" class="g-nav prev" data-g="prev" aria-label="Ảnh trước">‹</button>' +
           '<button type="button" class="g-nav next" data-g="next" aria-label="Ảnh sau">›</button>';
  }

  function renderGallery() {
    const main = document.getElementById('g-main');
    const thumbs = document.getElementById('g-thumbs');
    if (!hasImages) {
      main.innerHTML = Util.imgBox(null, 'Phòng chưa có ảnh');
      thumbs.innerHTML = '';
      return;
    }
    const it = images[current];
    const alt = it.nhan || room.ten;
    main.innerHTML =
      '<button type="button" class="g-open" data-g="open" aria-label="Phóng to ảnh ' + (current + 1) + ': ' + esc(alt) + '">' + Util.imgBox(it.src, alt) + '</button>' +
      (images.length > 1 ? navButtons() : '') +
      (it.nhan ? '<span class="g-tag g-cap">' + esc(it.nhan) + '</span>' : '') +
      '<span class="g-tag g-count">' + (current + 1) + ' / ' + images.length + '</span>' +
      '<span class="g-tag g-hint">Bấm để phóng to</span>';
    thumbs.innerHTML = images.length > 1 ? images.map((x, i) =>
      '<button type="button" class="thumb' + (i === current ? ' active' : '') + '" data-i="' + i + '" aria-label="Xem ảnh ' + (i + 1) + (x.nhan ? ': ' + esc(x.nhan) : '') + '"' + (i === current ? ' aria-current="true"' : '') + '>' +
        '<img src="' + esc(x.src) + '" alt="">' +
        '<span>' + esc(x.nhan || 'Ảnh ' + (i + 1)) + '</span>' +
      '</button>').join('') : '';
    const t = thumbs.querySelector('.active');
    if (t) thumbs.scrollLeft = t.offsetLeft - (thumbs.clientWidth - t.offsetWidth) / 2;
  }

  /* Cửa sổ phóng to toàn màn hình */
  const lb = document.createElement('dialog');
  lb.className = 'lightbox';
  lb.setAttribute('aria-label', 'Xem ảnh phòng phóng to');
  lb.innerHTML =
    '<button type="button" class="lb-close" data-lb="close" aria-label="Đóng ảnh phóng to">✕</button>' +
    '<div class="lb-stage" id="lb-stage"></div>' + navButtons() +
    '<div class="lb-bar" id="lb-bar"></div>';
  if (hasImages) document.body.appendChild(lb);

  function renderLightbox() {
    const it = images[current];
    document.getElementById('lb-stage').innerHTML = '<img src="' + esc(it.src) + '" alt="' + esc(it.nhan || room.ten) + '">';
    document.getElementById('lb-bar').innerHTML =
      '<b>' + esc(room.ten) + (it.nhan ? ' · ' + esc(it.nhan) : '') + '</b>' +
      '<span>' + (current + 1) + ' / ' + images.length + (images.length > 1 ? '<span class="lb-keys"> · dùng phím ← → để chuyển ảnh</span>' : '') + '</span>';
    lb.querySelectorAll('.g-nav').forEach((b) => { b.hidden = images.length < 2; });
  }

  function openLightbox() {
    renderLightbox();
    if (typeof lb.showModal === 'function') lb.showModal();
    else lb.setAttribute('open', '');
  }
  function closeLightbox() {
    if (typeof lb.close === 'function') lb.close();
    else lb.removeAttribute('open');
  }

  function go(delta) {
    if (images.length < 2) return;
    current = (current + delta + images.length) % images.length;
    renderGallery();
    if (lb.open) renderLightbox();
  }

  function swipe(el) {
    let x0 = null, y0 = 0;
    el.addEventListener('touchstart', (e) => { x0 = e.changedTouches[0].clientX; y0 = e.changedTouches[0].clientY; }, { passive: true });
    el.addEventListener('touchend', (e) => {
      if (x0 === null) return;
      const dx = e.changedTouches[0].clientX - x0;
      const dy = e.changedTouches[0].clientY - y0;
      x0 = null;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) go(dx < 0 ? 1 : -1);
    }, { passive: true });
  }

  /* ----- Nút đặt lịch và yêu thích ----- */
  function renderFavActions() {
    const box = document.getElementById('fav-actions');
    if (!customer) {
      const login = esc(Pub.loginUrl());
      box.innerHTML = user
        ? '<div class="notice" id="staff-note">Bạn đang xem với tư cách nhân viên nên không đặt lịch hay lưu yêu thích được. <a href="' + esc(Auth.homeOf(user)) + '">Về trang quản lý</a></div>'
        : (free
            ? '<a class="btn btn-lg btn-primary" id="btn-book-login" href="' + login + '">Đăng nhập để đặt lịch xem phòng</a>' +
              '<p class="help">Đăng nhập (hoặc tạo tài khoản miễn phí) để lưu phòng yêu thích, chọn thêm vài phòng rồi đặt một lịch xem chung.</p>'
            : '<div class="notice">Phòng này đã có người thuê nên chưa đặt lịch xem được. Bạn có thể xem phòng khác cùng khu vực bên dưới.</div>') +
          '<a class="btn btn-lg btn-outline" id="btn-fav-login" href="' + login + '">' + Util.heart(false) + 'Đăng nhập để lưu yêu thích</a>' +
          '<a class="btn btn-lg btn-ghost" href="../dang-ky.html">Tạo tài khoản</a>';
      return;
    }
    const fav = Fav.has(user.id, room.id);
    const book = free
      ? '<a class="btn btn-lg btn-primary" id="btn-book" href="' + bookHref + '">Đặt lịch xem phòng này</a>' +
        '<p class="help">Bạn vẫn có thể chọn thêm phòng khác trước khi gửi. Nhân viên sale sẽ nhận lịch và gọi xác nhận giờ với bạn.</p>'
      : '<div class="notice">Phòng này đã có người thuê nên chưa đặt lịch xem được. Bạn có thể lưu vào yêu thích hoặc xem phòng khác cùng khu vực bên dưới.</div>';
    box.innerHTML =
      book +
      '<button type="button" class="btn btn-lg btn-outline" id="btn-fav" aria-pressed="' + fav + '">' +
        Util.heart(fav) + (fav ? 'Bỏ khỏi yêu thích' : 'Thêm vào yêu thích') +
      '</button>' +
      '<a class="btn btn-lg btn-ghost" href="yeu-thich.html">Xem danh sách yêu thích (' + Fav.count(user.id) + ')</a>';
  }

  root.addEventListener('click', (e) => {
    const g = e.target.closest('[data-g]');
    if (g) {
      const act = g.dataset.g;
      if (act === 'open') openLightbox();
      else {
        go(act === 'next' ? 1 : -1);
        const again = root.querySelector('[data-g="' + act + '"]');
        if (again) again.focus();
      }
      return;
    }
    const thumb = e.target.closest('.thumb');
    if (thumb) {
      current = parseInt(thumb.dataset.i, 10);
      renderGallery();
      const again = root.querySelector('.thumb.active');
      if (again) again.focus();
      return;
    }
    if (customer && e.target.closest('#btn-fav')) {
      Fav.toggle(user.id, room.id);
      UI.updateFavBadge(user.id);
      renderFavActions();
      const again = document.getElementById('btn-fav');
      if (again) again.focus();
    }
  });

  lb.addEventListener('click', (e) => {
    const g = e.target.closest('[data-g]');
    if (g) { go(g.dataset.g === 'next' ? 1 : -1); return; }
    if (e.target.closest('[data-lb="close"]') || e.target === lb) closeLightbox();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    const inGallery = e.target.closest && e.target.closest('#gallery');
    if (!lb.open && !inGallery) return;
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
    e.preventDefault();
    go(e.key === 'ArrowRight' ? 1 : -1);
  });

  swipe(document.getElementById('g-main'));
  swipe(lb);

  /* Thanh đặt lịch cố định ở đáy màn hình điện thoại (nhân viên xem thử thì không có) */
  if (free && (customer || !user)) {
    const bar = document.createElement('div');
    bar.className = 'cta-bar';
    bar.innerHTML = '<div class="cta-price"><strong>' + Util.fmt(room.giaThue) + 'đ</strong><small>/ tháng</small></div>' +
      (customer
        ? '<a class="btn btn-primary btn-lg" href="' + bookHref + '">Đặt lịch xem</a>'
        : '<a class="btn btn-primary btn-lg" href="' + esc(Pub.loginUrl()) + '">Đăng nhập để đặt lịch</a>');
    document.body.appendChild(bar);
    document.body.classList.add('has-cta');
  }

  renderGallery();
  renderFavActions();

  /* ----- SEO: tiêu đề, mô tả, dữ liệu có cấu trúc. Khách vãng lai chỉ có phường, quận nên JSON-LD không đưa số nhà. ----- */
  (function seo() {
    const url = Pub.absUrl('khach/chi-tiet.html?id=' + encodeURIComponent(room.id));
    const real = images.map((x) => x.src).filter((u) => /^https?:/.test(u));
    const desc = (Room.TYPES[room.loaiPhong] || 'Phòng trọ') + ' ' + room.dienTich + ' m² tại ' + Room.publicAddr(room) + ', giá ' + Util.fmt(room.giaThue) +
      'đ/tháng, ' + (free ? 'còn trống' : 'đã có người thuê') + '. ' + room.tienNghi.slice(0, 4).join(', ') + '.';
    UI.seo({
      title: room.ten + ' ' + room.dienTich + ' m² – ' + Util.fmt(room.giaThue) + 'đ/tháng tại ' + room.khuVuc + ' | ' + BRAND,
      description: desc,
      canonical: url,
      image: real[0],
      jsonld: [
        Pub.breadcrumbLd([['Trang chủ', 'index.html'], ['Phòng trọ', 'khach/phong.html'], [room.ten, 'khach/chi-tiet.html?id=' + encodeURIComponent(room.id)]]),
        {
          '@context': 'https://schema.org', '@type': 'Apartment', '@id': url + '#phong', name: room.ten + ' – ' + room.khuVuc, description: desc, url: url,
          floorSize: { '@type': 'QuantitativeValue', value: room.dienTich, unitCode: 'MTK' },
          occupancy: { '@type': 'QuantitativeValue', maxValue: room.soNguoi },
          address: { '@type': 'PostalAddress', addressLocality: room.khuVuc, addressRegion: Room.CITY, addressCountry: 'VN' },
          amenityFeature: room.tienNghi.map((t) => ({ '@type': 'LocationFeatureSpecification', name: t, value: true }))
        },
        {
          '@context': 'https://schema.org', '@type': 'Offer', url: url, price: room.giaThue, priceCurrency: 'VND',
          availability: free ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock', itemOffered: { '@id': url + '#phong' }
        }
      ]
    });
  })();
  Stats.hit('roomView', room.id);
})();

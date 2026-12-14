/* ===== lien-he.js =====
   lien-he.html: thông tin liên hệ lấy từ CONFIG và biểu mẫu "để lại số điện thoại".
   Gửi biểu mẫu tạo (hoặc dùng lại) một khách tiềm năng nguồn "Website" và báo cho chủ trọ. */
(function () {
  const user = Pub.boot('lienhe');
  const $ = (id) => document.getElementById(id);
  const esc = Util.esc;

  const row = (icon, label, html) =>
    '<li>' + UI.icon(icon, 22) + '<div><small>' + esc(label) + '</small><b>' + html + '</b></div></li>';
  $('contact-list').innerHTML =
    row('phone', 'Hotline', '<a href="tel:' + esc(CONFIG.zalo) + '">' + esc(CONFIG.hotline) + '</a>') +
    row('user', 'Zalo', '<a href="https://zalo.me/' + esc(CONFIG.zalo) + '" target="_blank" rel="noopener noreferrer">Nhắn Zalo ' + esc(CONFIG.hotline) + '</a>') +
    row('mail', 'Email', '<a href="mailto:' + esc(CONFIG.email) + '">' + esc(CONFIG.email) + '</a>') +
    row('pin', 'Địa chỉ văn phòng', esc(CONFIG.diaChi)) +
    row('calendar', 'Giờ làm việc', esc(CONFIG.gioLamViec));

  /* Khách đang đăng nhập thì điền sẵn tên và số điện thoại */
  if (Pub.isCustomer(user)) {
    $('c-ten').value = user.hoTen || '';
    $('c-sdt').value = user.sdt || '';
  }

  const err = $('c-error'), ok = $('c-ok');
  const showErr = (m) => { ok.hidden = true; err.textContent = m; err.hidden = false; };

  $('contact-form').addEventListener('submit', (e) => {
    e.preventDefault();
    err.hidden = true; ok.hidden = true;
    if ($('c-web').value) return;                       // ô bẫy dành cho chương trình gửi tự động
    try {
      const last = parseInt(sessionStorage.getItem('pt_contact_last'), 10) || 0;
      if (Date.now() - last < 30000) { showErr('Bạn vừa gửi thông tin xong. Vui lòng chờ khoảng 30 giây rồi gửi lại.'); return; }
    } catch (x) { /* bỏ qua */ }

    const data = { ten: $('c-ten').value, sdt: $('c-sdt').value, nhuCau: $('c-nhucau').value, nguon: 'website' };
    const extra = Pub.isCustomer(user) ? { maKhach: user.id } : {};
    const r = Lead.ensure(data, extra);
    if (!r.ok) { showErr(r.msg); return; }

    const l = r.lead;
    const need = String(data.nhuCau || '').trim();
    if (r.existed) {
      /* Khách đã có trong danh sách: không tạo trùng, chỉ báo cho chủ trọ biết khách vừa liên hệ lại */
      Notify.add({ den: ['chu'], loai: 'khach', tieuDe: 'Khách liên hệ lại qua website', noiDung: l.ten + ' (' + l.sdt + ') vừa gửi lại thông tin.' + (need ? ' Nhu cầu: ' + need : ''), link: 'khach-tiem-nang.html' });
      if (l.maCtv) Notify.add({ den: [l.maCtv], loai: 'khach', tieuDe: 'Khách bạn giới thiệu liên hệ lại', noiDung: l.ten + ' vừa gửi lại thông tin qua website.', link: 'khach.html' });
    } else {
      Notify.add({ den: ['chu'], loai: 'khach', tieuDe: 'Khách mới liên hệ qua website', noiDung: l.ten + ' (' + l.sdt + ') để lại thông tin.' + (need ? ' Nhu cầu: ' + need : ''), link: 'khach-tiem-nang.html' });
    }
    try { sessionStorage.setItem('pt_contact_last', String(Date.now())); } catch (x) { /* bỏ qua */ }
    $('contact-form').reset();
    ok.textContent = 'Cảm ơn ' + l.ten + '. Chúng tôi đã nhận thông tin và sẽ gọi lại số ' + l.sdt + ' trong giờ làm việc (' + CONFIG.gioLamViec + ').';
    ok.hidden = false;
    ok.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  });
})();

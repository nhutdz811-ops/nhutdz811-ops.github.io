/* ===== ctv-tong-quan.js =====
   ctv/tong-quan.html: link giới thiệu, kết quả giới thiệu khách và thu nhập hoa hồng của cộng tác viên. */
(function () {
  DB.init();
  const user = Auth.require('ctv');
  if (!user) return;
  UI.staffHeader('tongquan', user);
  const $ = (id) => document.getElementById(id);

  $('hello').textContent = 'Xin chào, ' + user.hoTen.trim().split(/\s+/).slice(-1)[0];
  const code = user.maGioiThieu || ('CTV' + String(user.id).replace(/\D/g, ''));
  $('ref-code').textContent = code;
  /* new URL xử lý đúng cả khi mở web bằng file:// lẫn khi đặt trên máy chủ */
  const link = new URL('../dang-ky.html?ref=' + encodeURIComponent(code), location.href).href;
  $('ref-link').value = link;

  $('btn-copy').addEventListener('click', async () => {
    let ok = false;
    try { await navigator.clipboard.writeText(link); ok = true; } catch (e) { /* thử cách dự phòng bên dưới */ }
    if (!ok) {
      const i = $('ref-link');
      i.focus(); i.select();
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    }
    UI.toast(ok ? 'Đã sao chép link giới thiệu.' : 'Chưa sao chép được, hãy bấm giữ vào ô link rồi chọn Sao chép.', ok ? 'ok' : 'error');
  });

  Income.render(user.id, $('stats'), $('income-table'));
  const p = Perf.ctv(user.id);
  const box = (l, v) => '<div><small>' + l + '</small><strong>' + v + '</strong></div>';
  $('perf').innerHTML = box('Khách đã giới thiệu', p.leads) + box('Đăng ký qua link', p.signups) + box('Chờ liên hệ', p.fresh) +
    box('Đã đi xem', p.viewed) + box('Đã thuê', p.rented) + box('Tỷ lệ thuê', p.rate + '%');
})();

/* ===== trang-tinh.js =====
   Trang nội dung tĩnh (giới thiệu, chính sách, nội quy, 404): thanh trên, chân trang và đếm lượt truy cập.
   <html data-active="gioithieu"> cho biết mục nào của thanh trên được tô sáng. */
(function () {
  Pub.boot(document.documentElement.dataset.active || '');
})();

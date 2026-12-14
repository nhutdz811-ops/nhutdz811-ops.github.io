/* ===== dash-common.js =====
   Phần dùng chung của trang Tổng quan (sale và chủ trọ): vòng tròn lấp đầy và sơ đồ phòng theo tầng.
   Ô sáng đèn (hổ phách) = phòng trống, ô xanh thông = đã thuê. Bấm ô để mở trang phòng với tên phòng đã điền sẵn. */

const Dash = {
  priceShort(v) {
    return (v / 1000000).toFixed(1).replace('.', ',') + ' tr';
  },

  occupancyHtml(rooms) {
    const total = rooms.length;
    const rented = rooms.filter((r) => r.trangThai !== 'trong').length;
    const pct = total ? Math.round((rented / total) * 100) : 0;
    return '<div class="ring" style="--p:' + pct + '" role="img" aria-label="Tỷ lệ lấp đầy ' + pct + ' phần trăm"><strong>' + pct + '%</strong></div>' +
      '<div class="occ-text"><strong>' + rented + ' / ' + total + ' phòng đã thuê</strong>' +
      '<span class="muted">' + (total - rented) + ' phòng đang trống</span></div>';
  },

  mapHtml(rooms) {
    const esc = Util.esc;
    if (!rooms.length) return '<p class="muted">Chưa có phòng nào.</p>';
    const floors = Array.from(new Set(rooms.map((r) => r.tang))).sort((a, b) => a - b);
    return floors.map((f) => {
      const tiles = rooms
        .filter((r) => r.tang === f)
        .sort((a, b) => a.ten.localeCompare(b.ten, 'vi', { numeric: true }))
        .map((r) => {
          const free = r.trangThai === 'trong';
          const num = r.ten.replace(/^Phòng\s*/i, '');
          return '<a class="tile ' + (free ? 'free' : 'rented') + '" href="phong.html?tim=' + encodeURIComponent(r.ten) + '" ' +
            'aria-label="' + esc(r.ten) + ', ' + Dash.priceShort(r.giaThue) + ' một tháng, ' + (free ? 'còn trống' : 'đã thuê') + '">' +
            '<b>' + esc(num) + '</b><em>' + Dash.priceShort(r.giaThue) + '</em><small>' + (free ? 'Trống' : 'Đã thuê') + '</small></a>';
        }).join('');
      return '<div class="map-floor"><h3>Tầng ' + f + '</h3><div class="map-tiles">' + tiles + '</div></div>';
    }).join('');
  }
};

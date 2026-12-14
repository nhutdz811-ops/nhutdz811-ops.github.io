/* ===== data.js =====
   Kho dữ liệu giả lập bằng localStorage, dữ liệu mẫu và các hàm tiện ích.
   Mỗi "bảng" là một mảng JSON lưu dưới khóa pt_<tên>: users, rooms, favorites, appointments, contracts, invoices,
   leads, commissions, notifications, audit, stats, settings.
   Các mô-đun mới (mật khẩu băm, mã phòng, nhật ký, thông báo...) nằm ở core.js. */

/* Tên thương hiệu hiển thị ở logo và thanh menu. Muốn đổi tên: sửa ở đây và đổi chữ "PhongtroYuno" trong thẻ <title> các file .html */
const BRAND = 'PhongtroYuno';

/* TÊN CÁC TÀI KHOẢN MẪU: muốn đổi tên thì sửa ở đúng một chỗ này (số điện thoại và mật khẩu giữ nguyên).
   - Máy mới hoặc sau khi gõ DB.reset() trong Console: dùng ngay tên mới.
   - Máy đang có dữ liệu mẫu của bản trước: DB.renameDemo() tự đổi tên cũ sang tên mới ở mọi bảng, không mất dữ liệu. */
const DEMO_NAMES = {
  U1: 'Nguyễn Minh Khôi',   // khách thuê
  U2: 'Trần Thị Ngọc Anh', // sale
  U3: 'Hoàng Đình Nam',    // chủ trọ
  U4: 'Lê Quốc Việt',        // sale
  U5: 'Phạm Thu Hà',         // khách thuê
  U6: 'Đặng Quang Vinh',   // khách thuê, đăng ký qua link của cộng tác viên
  U7: 'Võ Thị Thanh Tâm'   // cộng tác viên (mã CTV7)
};

/* Tên cũ của bản trước (A, B, C...) và số điện thoại đi kèm, chỉ dùng để nhận ra dữ liệu mẫu cũ khi đổi tên */
const OLD_DEMO_NAMES = {
  U1: ['Nguyễn Văn A', '0900000001'],
  U2: ['Trần Thị B', '0900000002'],
  U3: ['Hoàng Minh D', '0900000003'],
  U4: ['Lê Văn C', '0900000004'],
  U5: ['Phạm Thu E', '0900000005'],
  U6: ['Đặng Minh F', '0900000006'],
  U7: ['Võ Thanh G', '0900000007']
};

const SEED_VERSION = 3;
/* Phiên bản cấu trúc dữ liệu. Tăng số này khi thêm trường mới, DB.migrate() sẽ nâng cấp dữ liệu cũ mà không xóa gì.
   2 = mỗi phòng có thêm anhNhan (tên của từng ảnh, cùng thứ tự với anh)
   3 = mỗi phòng có thêm diaChi (địa chỉ chính xác của nhà trọ)
   4 = thêm hai bảng pt_contracts (hợp đồng thuê) và pt_invoices (hóa đơn hằng tháng) cho chủ trọ
   5 = mật khẩu băm (mkHash + salt), phòng có địa chỉ chi tiết, mã phòng, loại phòng, nội thất, lịch sử giá;
       thêm các bảng leads, commissions, notifications, audit, stats, settings và vai trò ctv (cộng tác viên).
   Trước mỗi lần nâng cấp, DB.migrate() tự sao lưu toàn bộ dữ liệu (DB.backup) và ghi mọi bảng cùng lúc (DB.setMany) nên không bao giờ nâng cấp dở dang. */
const SCHEMA_VERSION = 5;

/* Địa chỉ nhà trọ mẫu theo khu vực (số nhà là số giả, chỉ để minh họa) */
const SEED_ADDR = {
  'Gò Vấp':     '45 Quang Trung, Phường 10, Quận Gò Vấp, TP. Hồ Chí Minh',
  'Bình Thạnh': '128 Điện Biên Phủ, Phường 15, Quận Bình Thạnh, TP. Hồ Chí Minh',
  'Thủ Đức':    '22 Võ Văn Ngân, Phường Linh Chiểu, TP. Thủ Đức, TP. Hồ Chí Minh',
  'Quận 7':     '89 Huỳnh Tấn Phát, Phường Tân Thuận Đông, Quận 7, TP. Hồ Chí Minh'
};

/* Gợi ý tên ảnh khi sale đặt tên cho ảnh phòng (vẫn có thể gõ tên khác) */
const IMG_LABELS = ['Phòng chính', 'Giường ngủ', 'Ban công', 'Nhà vệ sinh', 'Bếp', 'Cửa sổ và view', 'Lối đi, hành lang', 'Bãi giữ xe', 'Mặt tiền tòa nhà', 'Khác'];

/* Ngày tính từ hôm nay (0 = hôm nay, 1 = ngày mai, -1 = hôm qua), dạng YYYY-MM-DD */
function isoDay(offset) {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

/* Tháng tính từ tháng này (0 = tháng này, -1 = tháng trước), dạng YYYY-MM */
function monthOf(offset) {
  const d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() + offset);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
}

/* Các khoản phí của một phòng (dùng cho trang chi tiết và trang của sale sau này) */
const FEE_FIELDS = [
  { key: 'dien',  label: 'Điện',            unit: 'kWh' },
  { key: 'nuoc',  label: 'Nước',            unit: 'người' },
  { key: 'wifi',  label: 'Internet (wifi)', unit: 'phòng' },
  { key: 'rac',   label: 'Rác và vệ sinh',  unit: 'phòng' },
  { key: 'xeMay', label: 'Gửi xe máy',      unit: 'xe' },
  { key: 'xeOto', label: 'Gửi xe ô tô',     unit: 'xe' },
  { key: 'coc',   label: 'Tiền cọc',        unit: null }
];

const TIME_SLOTS = {
  sang:  { label: 'Sáng (8:00 – 11:30)',   short: 'Sáng' },
  chieu: { label: 'Chiều (13:30 – 17:00)', short: 'Chiều' },
  toi:   { label: 'Tối (18:00 – 20:00)',   short: 'Tối' }
};

const APPT_STATUS = {
  choNhan:  { label: 'Chờ nhận',   chip: 'chip-wait' },
  daNhan:   { label: 'Đã nhận',    chip: 'chip-free' },
  daDanXem: { label: 'Đã dẫn xem', chip: 'chip-done' },
  huy:      { label: 'Đã hủy',     chip: 'chip-cancel' }
};

/* ----- Ảnh minh họa cho phòng mẫu: vẽ bằng SVG nên không cần file ảnh.
   Sale có thể thay bằng ảnh thật ở trang Quản lý phòng. ----- */
const ART_PALETTES = [
  { wall: '#F3E8D4', floor: '#CDB48E', cover: '#0F5C54', sky: '#BFDCE0' },
  { wall: '#E6EFEA', floor: '#C2B59B', cover: '#C8452F', sky: '#CFE3EE' },
  { wall: '#F6E3D3', floor: '#BFA788', cover: '#2F6B8A', sky: '#C7DDE6' },
  { wall: '#EBE6F2', floor: '#CDBFA6', cover: '#8A5A2B', sky: '#D6E2F0' },
  { wall: '#EEF0DC', floor: '#C7B796', cover: '#5B3E8A', sky: '#CBE3DC' }
];
let roomCounter = 0;

function artSvg(kind, p) {
  let body = '';
  if (kind === 'ban-cong') {
    body =
      '<rect width="640" height="440" fill="' + p.sky + '"/>' +
      '<circle cx="520" cy="86" r="40" fill="#F2A33A" opacity=".9"/>' +
      '<rect x="30" y="160" width="100" height="190" fill="#9DB8B2"/><rect x="140" y="120" width="120" height="230" fill="#B3C9C3"/>' +
      '<rect x="270" y="180" width="90" height="170" fill="#9DB8B2"/><rect x="370" y="140" width="130" height="210" fill="#B3C9C3"/>' +
      '<rect x="160" y="150" width="22" height="30" fill="#FFE9B8"/><rect x="200" y="200" width="22" height="30" fill="#FFE9B8"/>' +
      '<rect x="50" y="200" width="22" height="30" fill="#FFE9B8"/><rect x="400" y="190" width="22" height="30" fill="#FFE9B8"/>' +
      '<rect y="330" width="640" height="110" fill="' + p.floor + '"/>' +
      '<rect y="286" width="640" height="12" fill="#fff"/>' +
      [30, 90, 150, 210, 270, 330, 390, 450, 510, 570].map((x) => '<rect x="' + x + '" y="298" width="8" height="40" fill="#fff"/>').join('') +
      '<rect x="60" y="376" width="70" height="46" rx="6" fill="#B5694A"/><circle cx="95" cy="352" r="34" fill="#2E7D5B"/>' +
      '<rect x="470" y="380" width="60" height="42" rx="6" fill="#B5694A"/><circle cx="500" cy="358" r="28" fill="#3C9468"/>';
  } else if (kind === 'wc') {
    body =
      '<rect width="640" height="440" fill="#E4EEEB"/>' +
      '<path d="M0 110H640M0 220H640M0 330H640M107 0V440M213 0V440M320 0V440M427 0V440M533 0V440" stroke="#fff" stroke-width="3" opacity=".85"/>' +
      '<rect y="384" width="640" height="56" fill="' + p.floor + '"/>' +
      '<ellipse cx="320" cy="150" rx="92" ry="102" fill="#fff" stroke="#C9D6D2" stroke-width="10"/><ellipse cx="320" cy="150" rx="72" ry="82" fill="' + p.sky + '"/>' +
      '<rect x="200" y="296" width="240" height="28" rx="8" fill="#fff"/><rect x="220" y="324" width="200" height="70" rx="6" fill="#D8C7A8"/>' +
      '<ellipse cx="320" cy="298" rx="60" ry="11" fill="#DCE6E3"/><rect x="314" y="266" width="12" height="32" fill="#8F9FA0"/><rect x="314" y="262" width="42" height="9" rx="4" fill="#8F9FA0"/>' +
      '<rect x="500" y="170" width="84" height="12" rx="6" fill="#8F9FA0"/><rect x="510" y="182" width="64" height="116" rx="6" fill="' + p.cover + '"/>';
  } else {
    body =
      '<rect width="640" height="440" fill="' + p.wall + '"/>' +
      '<rect y="340" width="640" height="100" fill="' + p.floor + '"/>' +
      '<circle cx="150" cy="160" r="130" fill="#F2A33A" opacity=".12"/>' +
      '<rect x="64" y="64" width="172" height="192" rx="8" fill="#FFE9B8"/>' +
      '<path d="M150 64v192M64 160h172" stroke="#fff" stroke-width="8"/>' +
      '<rect x="64" y="64" width="172" height="192" rx="8" fill="none" stroke="#fff" stroke-width="10"/>' +
      '<rect x="390" y="86" width="130" height="84" rx="6" fill="#fff"/><rect x="402" y="98" width="106" height="60" rx="3" fill="' + p.cover + '" opacity=".28"/>' +
      '<rect x="296" y="196" width="16" height="160" rx="6" fill="#7A5A3A"/>' +
      '<rect x="296" y="264" width="300" height="90" rx="10" fill="#fff"/>' +
      '<rect x="296" y="296" width="300" height="60" rx="10" fill="' + p.cover + '"/>' +
      '<rect x="320" y="268" width="96" height="36" rx="14" fill="#F3EEE3" stroke="#E0D8C8" stroke-width="2"/>' +
      '<rect x="228" y="306" width="54" height="50" rx="4" fill="#7A5A3A"/>' +
      '<path d="M255 306L240 270H270Z" fill="#F2A33A"/>' +
      '<rect x="40" y="396" width="560" height="10" rx="5" fill="#000" opacity=".06"/>';
  }
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 440">' + body + '</svg>';
}

const SVG_PREFIX = 'data:image/svg+xml;base64,';
const ART_LABEL = { 'phong': 'Phòng chính', 'ban-cong': 'Ban công', 'wc': 'Nhà vệ sinh' };

function roomArt(tienNghi, idx) {
  const p = ART_PALETTES[idx % ART_PALETTES.length];
  const kinds = ['phong'];
  if (tienNghi.indexOf('Ban công') >= 0) kinds.push('ban-cong');
  if (tienNghi.indexOf('WC riêng') >= 0) kinds.push('wc');
  return kinds.map((k) => ({ src: SVG_PREFIX + btoa(artSvg(k, p)), nhan: ART_LABEL[k] }));
}

/* Đoán tên của ảnh minh họa (SVG) đã lưu từ phiên bản cũ; ảnh thật do sale tải lên thì để trống */
function guessArtLabel(src) {
  if (typeof src !== 'string' || src.indexOf(SVG_PREFIX) !== 0) return '';
  try {
    const svg = atob(src.slice(SVG_PREFIX.length));
    if (svg.indexOf('rx="92"') >= 0) return ART_LABEL.wc;
    if (svg.indexOf('r="40" fill="#F2A33A"') >= 0) return ART_LABEL['ban-cong'];
    return ART_LABEL.phong;
  } catch (e) {
    return '';
  }
}

function makeRoom(id, ten, giaThue, dienTich, khuVuc, tang, soNguoi, tienNghi, trangThai, moTa) {
  const art = roomArt(tienNghi, roomCounter++);
  const addr = SEED_ADDR[khuVuc] || '';
  return Room.fill({
    id, ten, giaThue, dienTich, khuVuc, tang, soNguoi, tienNghi, moTa,
    diaChi: addr,                            // địa chỉ chính xác của nhà trọ (ghép từ diaChiChiTiet)
    diaChiChiTiet: Room.parse(addr),         // số nhà, đường, phường, quận
    anh: art.map((a) => a.src),              // danh sách ảnh; để trống thì trang hiện ảnh giữ chỗ
    anhNhan: art.map((a) => a.nhan),         // tên từng ảnh, cùng thứ tự với anh
    trangThai,          // 'trong' hoặc 'dathue'
    phi: { dien: 3500, nuoc: 20000, wifi: 100000, rac: 30000, xeMay: 100000, xeOto: 800000, coc: giaThue }
  });
}

/* Hợp đồng và hóa đơn mẫu cho hai phòng đã thuê (P302, P120). Ngày tháng tính theo hôm nay nên lúc nào mở cũng có
   một hợp đồng sắp hết hạn và một hóa đơn chưa thu để thử. Số tiền không lưu sẵn mà tính từ các chỉ số (xem Bill trong hd-common.js). */
function seedLeases() {
  const phi = { dien: 3500, nuoc: 20000, wifi: 100000, rac: 30000, xeMay: 100000, xeOto: 800000 };
  const inv = (id, hd, rid, thang, cu, moi, nguoi, xe, tienPhong, daThu) => ({
    id, maHopDong: hd, maPhong: rid, thang, dienCu: cu, dienMoi: moi,
    soNguoi: nguoi, soXeMay: xe, soXeOto: 0, tienPhong, khac: 0, ghiChuKhac: '',
    phi: Object.assign({}, phi),
    trangThai: daThu ? 'daThu' : 'chuaThu', ngayThu: daThu ? thang + '-08' : null,
    taoLuc: thang + '-01T08:00:00'
  });
  return {
    contracts: [
      { id: 'HD-0001', maPhong: 'P302', tenKhach: 'Trần Quốc Hưng', sdt: '0911000302', soNguoi: 1, soXeMay: 1, soXeOto: 0,
        ngayBatDau: monthOf(-3) + '-05', ngayKetThuc: isoDay(20), giaThue: 2200000, tienCoc: 2200000, chiSoDienDau: 1200,
        ghiChu: 'Sinh viên năm cuối, đóng tiền đầu tháng.', trangThai: 'hieuLuc', taoLuc: monthOf(-3) + '-05T09:00:00',
        maNguoiDan: 'U4', nguon: 'facebook', maLead: null },
      { id: 'HD-0002', maPhong: 'P120', tenKhach: 'Lê Thị Mai', sdt: '0911000120', soNguoi: 3, soXeMay: 2, soXeOto: 0,
        ngayBatDau: monthOf(-2) + '-01', ngayKetThuc: isoDay(200), giaThue: 3900000, tienCoc: 3900000, chiSoDienDau: 800,
        ghiChu: 'Gia đình nhỏ, 3 người.', trangThai: 'hieuLuc', taoLuc: monthOf(-2) + '-01T09:00:00',
        maNguoiDan: 'U7', nguon: 'ctv', maLead: null }
    ],
    invoices: [
      inv('HDT-0001', 'HD-0001', 'P302', monthOf(-3), 1200, 1262, 1, 1, 2200000, true),
      inv('HDT-0002', 'HD-0001', 'P302', monthOf(-2), 1262, 1331, 1, 1, 2200000, true),
      inv('HDT-0003', 'HD-0001', 'P302', monthOf(-1), 1331, 1398, 1, 1, 2200000, true),
      inv('HDT-0004', 'HD-0002', 'P120', monthOf(-2), 800, 912, 3, 2, 3900000, true),
      inv('HDT-0005', 'HD-0002', 'P120', monthOf(-1), 912, 1041, 3, 2, 3900000, false)
    ],
    commissions: [
      { id: 'HH-0001', maHopDong: 'HD-0001', maPhong: 'P302', maNguoi: 'U4', vaiTro: 'sale', phanTram: 30, tienThue: 2200000, soTien: 660000,
        trangThai: 'daTra', ngayTra: monthOf(-3) + '-10', taoLuc: monthOf(-3) + '-05T09:00:00' },
      { id: 'HH-0002', maHopDong: 'HD-0002', maPhong: 'P120', maNguoi: 'U7', vaiTro: 'ctv', phanTram: 50, tienThue: 3900000, soTien: 1950000,
        trangThai: 'chuaTra', ngayTra: null, taoLuc: monthOf(-2) + '-01T09:00:00' }
    ]
  };
}

/* Tài khoản mẫu, mật khẩu chung 123456 (được băm, không lưu chữ gốc) */
function seedUsers() {
  const mk = (id, hoTen, sdt, vaiTro, extra) => Pw.set(Object.assign({ id, hoTen, sdt, vaiTro }, extra || {}), '123456');
  return [
    mk('U1', DEMO_NAMES.U1, '0900000001', 'khach', { nguon: 'facebook' }),
    mk('U2', DEMO_NAMES.U2,   '0900000002', 'sale'),
    mk('U3', DEMO_NAMES.U3, '0900000003', 'chu'),
    mk('U4', DEMO_NAMES.U4,     '0900000004', 'sale'),
    mk('U5', DEMO_NAMES.U5,   '0900000005', 'khach', { nguon: 'zalo' }),
    mk('U6', DEMO_NAMES.U6,  '0900000006', 'khach', { nguon: 'ctv', maCtv: 'U7' }),
    mk('U7', DEMO_NAMES.U7,   '0900000007', 'ctv',   { maGioiThieu: 'CTV7' })
  ];
}

/* Dữ liệu mẫu được dựng khi cần (lần chạy đầu), không dựng ở mỗi lần mở trang cho nhẹ */
function buildSeed() {
  roomCounter = 0;
  const rooms = [
    makeRoom('P101', 'Phòng 101', 2800000, 20, 'Gò Vấp',     1, 2, ['Máy lạnh', 'WC riêng'], 'trong',
      'Phòng tầng trệt, thoáng, gần chợ và trạm xe buýt. Giờ giấc tự do.'),
    makeRoom('P205', 'Phòng 205', 3500000, 25, 'Bình Thạnh', 2, 2, ['Ban công', 'Gác lửng', 'Máy lạnh', 'WC riêng', 'Tủ quần áo'], 'trong',
      'Phòng có ban công và gác lửng, thoáng mát, gần chợ và trạm xe buýt. Giờ giấc tự do, có chỗ phơi đồ chung ở sân thượng.'),
    makeRoom('P302', 'Phòng 302', 2200000, 16, 'Thủ Đức',    3, 1, ['Quạt trần', 'WC chung'], 'dathue',
      'Phòng nhỏ gọn cho một người, yên tĩnh, gần trường học.'),
    makeRoom('P108', 'Phòng 108', 4200000, 30, 'Quận 7',     1, 3, ['Máy lạnh', 'Bếp riêng', 'WC riêng'], 'trong',
      'Phòng rộng có bếp riêng, phù hợp nhóm bạn hoặc gia đình nhỏ.'),
    makeRoom('P210', 'Phòng 210', 3000000, 22, 'Gò Vấp',     2, 2, ['Máy lạnh', 'Gác lửng'], 'trong',
      'Phòng có gác lửng, cửa sổ lớn, đi lại thuận tiện.'),
    makeRoom('P401', 'Phòng 401', 3800000, 28, 'Thủ Đức',    4, 2, ['Ban công', 'WC riêng', 'Máy lạnh'], 'trong',
      'Phòng tầng cao, nhiều ánh sáng, có ban công nhìn ra đường lớn.'),
    makeRoom('P112', 'Phòng 112', 2900000, 20, 'Bình Thạnh', 1, 2, ['Quạt trần', 'WC riêng'], 'trong',
      'Phòng tầng trệt, gần siêu thị và khu ăn uống.'),
    makeRoom('P318', 'Phòng 318', 3300000, 24, 'Bình Thạnh', 3, 2, ['Máy lạnh', 'Ban công'], 'trong',
      'Phòng tầng 3 có ban công, gió thoáng, yên tĩnh.'),
    makeRoom('P120', 'Phòng 120', 3900000, 28, 'Bình Thạnh', 1, 3, ['Máy lạnh', 'Bếp riêng', 'WC riêng'], 'dathue',
      'Phòng rộng, có bếp riêng, chỗ để xe thuận tiện.'),
    makeRoom('P215', 'Phòng 215', 2600000, 18, 'Gò Vấp',     2, 1, ['Quạt trần', 'Gác lửng'], 'trong',
      'Phòng nhỏ có gác lửng, giá mềm, phù hợp sinh viên.')
  ];
  rooms.forEach((r) => { r.ma = Room.genCode(rooms, r); });
  /* Vài dòng lịch sử giá để xem thử */
  const hist = (id, ngay, cu, moi) => { const r = rooms.find((x) => x.id === id); r.lichSuGia.push({ luc: isoDay(ngay) + 'T09:00:00', cu: cu, moi: moi, boi: DEMO_NAMES.U3 }); };
  hist('P205', -75, 3300000, 3500000);
  hist('P101', -40, 2600000, 2800000);
  hist('P318', -20, 3500000, 3300000);

  const leases = seedLeases();
  const ap = (o) => Object.assign({ khungGio: 'chieu', ghiChu: '', maSale: null, ngayGioChot: null, nguon: 'website', maCtv: null }, o);
  const appointments = [
    ap({ id: 'LH-0002', maKhach: 'U1', dsPhong: ['P302'], ngayMongMuon: isoDay(-16), khungGio: 'toi', sdt: '0900000001',
         trangThai: 'huy', taoLuc: isoDay(-18) + 'T20:00:00', nguon: 'facebook' }),
    ap({ id: 'LH-0004', maKhach: 'U1', dsPhong: ['P210'], ngayMongMuon: isoDay(-9), khungGio: 'chieu', sdt: '0900000001',
         maSale: 'U4', ngayGioChot: isoDay(-9) + 'T15:30', trangThai: 'daDanXem', taoLuc: isoDay(-11) + 'T08:30:00', nguon: 'facebook' }),
    ap({ id: 'LH-0009', maKhach: 'U1', dsPhong: ['P205'], ngayMongMuon: isoDay(0), khungGio: 'chieu', sdt: '0900000001',
         maSale: 'U2', ngayGioChot: isoDay(0) + 'T16:00', trangThai: 'daNhan', taoLuc: isoDay(-2) + 'T09:00:00', nguon: 'facebook' }),
    ap({ id: 'LH-0011', maKhach: 'U5', dsPhong: ['P108', 'P210'], ngayMongMuon: isoDay(1), khungGio: 'sang', sdt: '0900000005',
         ghiChu: 'Tôi đi cùng người nhà, muốn xem trước 10h', trangThai: 'choNhan', taoLuc: isoDay(0) + 'T07:45:00', nguon: 'zalo' }),
    ap({ id: 'LH-0012', maKhach: 'U5', dsPhong: ['P401'], ngayMongMuon: isoDay(2), khungGio: 'chieu', sdt: '0900000005',
         trangThai: 'choNhan', taoLuc: isoDay(0) + 'T08:10:00', nguon: 'zalo' }),
    ap({ id: 'LH-0013', maKhach: 'U6', dsPhong: ['P101', 'P112'], ngayMongMuon: isoDay(1), khungGio: 'toi', sdt: '0900000006',
         ghiChu: 'Cần phòng cho 2 người', trangThai: 'choNhan', taoLuc: isoDay(0) + 'T08:30:00', nguon: 'ctv', maCtv: 'U7' })
  ];

  const now = new Date().toISOString();
  const leads = [
    { id: 'KH-0001', ten: 'Nguyễn Thị Hoa', sdt: '0912000111', nhuCau: 'Tìm phòng khoảng 3 triệu ở Gò Vấp, ở 2 người', nguon: 'facebook',
      maCtv: null, maPhuTrach: null, trangThai: 'moi', ghiChu: '', taoLuc: isoDay(-1) + 'T10:15:00', capNhat: isoDay(-1) + 'T10:15:00' },
    { id: 'KH-0002', ten: 'Trương Quốc Bảo', sdt: '0912000222', nhuCau: 'Sinh viên cần phòng gần Thủ Đức, tháng sau vào ở', nguon: 'ctv',
      maCtv: 'U7', maPhuTrach: 'U7', trangThai: 'daLienHe', ghiChu: 'Hẹn xem phòng cuối tuần', taoLuc: isoDay(-3) + 'T14:00:00', capNhat: isoDay(-2) + 'T09:00:00' },
    { id: 'KH-0003', ten: 'Lý Minh Khoa', sdt: '0912000333', nhuCau: 'Gửi tin từ trang Liên hệ: hỏi phòng có bếp riêng', nguon: 'website',
      maCtv: null, maPhuTrach: null, trangThai: 'moi', ghiChu: '', taoLuc: now, capNhat: now },
    { id: 'KH-0004', ten: DEMO_NAMES.U1, sdt: '0900000001', nhuCau: 'Đặt lịch xem phòng trên website', nguon: 'facebook', maKhach: 'U1',
      maCtv: null, maPhuTrach: null, trangThai: 'daXem', ghiChu: 'Đã đi xem Phòng 210, đang cân nhắc', taoLuc: isoDay(-10) + 'T08:00:00', capNhat: isoDay(-9) + 'T16:00:00' },
    { id: 'KH-0005', ten: DEMO_NAMES.U5, sdt: '0900000005', nhuCau: 'Đặt lịch xem phòng trên website', nguon: 'zalo', maKhach: 'U5',
      maCtv: null, maPhuTrach: null, trangThai: 'moi', ghiChu: '', taoLuc: isoDay(0) + 'T07:45:00', capNhat: isoDay(0) + 'T07:45:00' },
    { id: 'KH-0006', ten: DEMO_NAMES.U6, sdt: '0900000006', nhuCau: 'Cần phòng cho 2 người', nguon: 'ctv', maKhach: 'U6',
      maCtv: 'U7', maPhuTrach: 'U7', trangThai: 'moi', ghiChu: '', taoLuc: isoDay(0) + 'T08:30:00', capNhat: isoDay(0) + 'T08:30:00' },
    { id: 'KH-0007', ten: 'Trần Quốc Hưng', sdt: '0911000302', nhuCau: 'Phòng cho một người, gần trường', nguon: 'facebook',
      maCtv: null, maPhuTrach: 'U4', trangThai: 'daThue', maHopDong: 'HD-0001', ghiChu: '', taoLuc: monthOf(-3) + '-01T09:00:00', capNhat: monthOf(-3) + '-05T09:00:00' },
    { id: 'KH-0008', ten: 'Lê Thị Mai', sdt: '0911000120', nhuCau: 'Gia đình nhỏ 3 người, cần bếp riêng', nguon: 'ctv',
      maCtv: 'U7', maPhuTrach: 'U7', trangThai: 'daThue', maHopDong: 'HD-0002', ghiChu: '', taoLuc: monthOf(-3) + '-20T09:00:00', capNhat: monthOf(-2) + '-01T09:00:00' }
  ];

  const notifications = [];
  Notify.push(notifications, { den: ['chu'], loai: 'khach', tieuDe: 'Khách mới đăng ký', noiDung: DEMO_NAMES.U6 + ' vừa đăng ký tài khoản (nguồn: Cộng tác viên).', link: 'khach-tiem-nang.html' });
  Notify.push(notifications, { den: ['chu', 'sale'], loai: 'lichhen', tieuDe: 'Lịch hẹn mới LH-0013', noiDung: DEMO_NAMES.U6 + ' đặt lịch xem Phòng 101, Phòng 112 vào ngày mai (buổi tối).', link: 'lich-hen.html' });
  Notify.push(notifications, { den: ['chu'], loai: 'phong', tieuDe: 'Phòng 302 đã cho thuê', noiDung: 'Hợp đồng HD-0001 đang hiệu lực, phòng chuyển sang Đã thuê.', link: 'phong.html' });

  const au = (n, ngay, ma, ten, vaiTro, nhom, hanhDong, doiTuong, chiTiet) => ({
    id: 'NK-' + String(n).padStart(5, '0'), luc: isoDay(ngay) + 'T09:30:00', maNguoi: ma, ten: ten, vaiTro: vaiTro,
    nhom: nhom, hanhDong: hanhDong, doiTuong: doiTuong, chiTiet: chiTiet
  });
  const audit = [
    au(1, -75, 'U3', DEMO_NAMES.U3, 'chu', 'phong', 'Đổi giá thuê', 'Phòng 205 (BT-01-205)', 'Giá thuê: 3.300.000đ → 3.500.000đ'),
    au(2, -40, 'U3', DEMO_NAMES.U3, 'chu', 'phong', 'Đổi giá thuê', 'Phòng 101 (GV-01-101)', 'Giá thuê: 2.600.000đ → 2.800.000đ'),
    au(3, -20, 'U3', DEMO_NAMES.U3, 'chu', 'phong', 'Đổi giá thuê', 'Phòng 318 (BT-01-318)', 'Giá thuê: 3.500.000đ → 3.300.000đ'),
    au(4, -9, 'U4', DEMO_NAMES.U4, 'sale', 'lichhen', 'Đánh dấu đã dẫn xem', 'LH-0004', 'Khách ' + DEMO_NAMES.U1 + ' xem Phòng 210')
  ];

  const stats = { days: {}, rooms: { P205: 31, P108: 22, P101: 19, P401: 14, P210: 12, P318: 9 } };
  for (let i = 0; i < 14; i++) {
    const visit = 9 + ((i * 7) % 8);
    stats.days[isoDay(-i)] = { visit: visit, view: visit * 3 + (i % 4), roomView: Math.round(visit * 1.4) };
  }

  return {
    users: seedUsers(),
    rooms: rooms,
    favorites: [],
    contracts: leases.contracts.map((c) => Object.assign({}, c, { maLead: c.id === 'HD-0001' ? 'KH-0007' : (c.id === 'HD-0002' ? 'KH-0008' : null) })),
    invoices: leases.invoices,
    commissions: leases.commissions,
    appointments: appointments,
    leads: leads,
    notifications: notifications,
    audit: audit,
    stats: stats,
    settings: JSON.parse(JSON.stringify(DEFAULT_SETTINGS))
  };
}

const DB = {
  PREFIX: 'pt_',
  BAK_PREFIX: 'ptbak_',
  /* Các khóa chỉ dùng tạm (đăng nhập ghi nhớ, đếm số lần nhập sai): không đưa vào bản sao lưu */
  EPHEMERAL: ['remember', 'fail'],

  get(key, fallback) {
    try {
      const raw = localStorage.getItem(this.PREFIX + key);
      return raw === null ? fallback : JSON.parse(raw);
    } catch (e) {
      return fallback;
    }
  },
  /* Trả về true nếu lưu được, false nếu trình duyệt từ chối (thường do bộ nhớ đầy vì ảnh).
     Nếu hết chỗ mà đang có bản sao lưu tự động trong trình duyệt thì xóa các bản đó rồi thử lại một lần: dữ liệu đang dùng quan trọng hơn bản dự phòng. */
  set(key, value) {
    const json = JSON.stringify(value);
    try {
      localStorage.setItem(this.PREFIX + key, json);
      return true;
    } catch (e) {
      if (this.backups().length) {
        this.pruneBackups(0);
        try {
          localStorage.setItem(this.PREFIX + key, json);
          this.prunedBackups = true;
          return true;
        } catch (e2) { /* vẫn hết chỗ */ }
      }
      console.warn('Không lưu được "' + key + '":', e);
      return false;
    }
  },
  remove(key) {
    try { localStorage.removeItem(this.PREFIX + key); } catch (e) { /* bỏ qua */ }
  },

  /* Ghi nhiều bảng cùng lúc: hoặc tất cả cùng được lưu, hoặc không bảng nào đổi (nếu một bảng lưu lỗi thì các bảng đã ghi được trả về như cũ).
     Dùng cho mọi thao tác đụng tới nhiều bảng, ví dụ lập hợp đồng (hợp đồng + trạng thái phòng + hoa hồng). */
  setMany(map, noPrune) {
    const keys = Object.keys(map);
    const old = {};
    try {
      keys.forEach((k) => { old[k] = localStorage.getItem(this.PREFIX + k); });
      keys.forEach((k) => { localStorage.setItem(this.PREFIX + k, JSON.stringify(map[k])); });
      return true;
    } catch (e) {
      console.warn('Không lưu được nhóm bảng, đã hoàn tác:', keys.join(', '), e);
      keys.forEach((k) => {
        try {
          if (old[k] === undefined) return;
          if (old[k] === null) localStorage.removeItem(this.PREFIX + k);
          else localStorage.setItem(this.PREFIX + k, old[k]);
        } catch (e2) { /* bỏ qua */ }
      });
      if (!noPrune && this.backups().length) {          // hết chỗ: bỏ các bản sao lưu tự động rồi thử lại một lần
        this.pruneBackups(0);
        this.prunedBackups = true;
        return this.setMany(map, true);
      }
      return false;
    }
  },

  /* Trình duyệt có cho dùng localStorage không (chế độ riêng tư, chặn dữ liệu trang web...) */
  available() {
    try {
      localStorage.setItem('pt__probe', '1');
      localStorage.removeItem('pt__probe');
      return true;
    } catch (e) {
      return false;
    }
  },

  /* Nạp dữ liệu mẫu ở lần chạy đầu tiên */
  init() {
    if (!this.available()) {
      this.broken = true;
      if (!/loi\.html$/.test(location.pathname)) {
        location.replace((document.documentElement.dataset.root || '') + 'loi.html?ma=storage');
      }
      return;
    }
    if (this.get('seedVersion', 0) < SEED_VERSION) {
      /* Có dữ liệu cũ thì sao lưu trước khi nạp lại, không bao giờ ghi đè mà không có bản lưu */
      if (this.get('users', null) !== null) this.backup('truoc-nap-lai-du-lieu-mau');
      const seed = buildSeed();
      const all = Object.assign({}, seed, { seedVersion: SEED_VERSION, schemaVersion: SCHEMA_VERSION });
      this.setMany(all);
      return;
    }
    this.migrate();
  },

  /* ----- Sao lưu ----- */

  /* Toàn bộ dữ liệu hiện có dạng { tênBảng: chuỗiJSON }, bỏ các khóa tạm */
  snapshot() {
    const o = {};
    Object.keys(localStorage).forEach((k) => {
      if (k.indexOf(this.PREFIX) !== 0) return;
      const name = k.slice(this.PREFIX.length);
      if (this.EPHEMERAL.indexOf(name) >= 0 || name === 'probe' || name === '_probe') return;
      o[name] = localStorage.getItem(k);
    });
    return o;
  },

  /* Danh sách các bản sao lưu tự động trong trình duyệt, mới nhất trước */
  backups() {
    const out = [];
    Object.keys(localStorage).forEach((k) => {
      if (k.indexOf(this.BAK_PREFIX) !== 0) return;
      try {
        const raw = localStorage.getItem(k);
        const b = JSON.parse(raw);
        out.push({ key: k, luc: b.luc, lyDo: b.lyDo, schema: b.schema, slim: !!b.slim, size: raw.length });
      } catch (e) { /* bản hỏng: bỏ qua */ }
    });
    return out.sort((x, y) => String(y.luc).localeCompare(String(x.luc)) || String(y.key).localeCompare(String(x.key)));
  },
  /* Chỉ giữ lại n bản sao lưu mới nhất */
  pruneBackups(n) {
    this.backups().slice(n).forEach((b) => { try { localStorage.removeItem(b.key); } catch (e) { /* bỏ qua */ } });
  },

  /* Sao lưu toàn bộ dữ liệu vào chính trình duyệt (tối đa 2 bản mới nhất).
     Nếu hết chỗ thì thử lại bản rút gọn không có ảnh. Trả về { ok, key, slim }. */
  backup(lyDo) {
    const snap = this.snapshot();
    const make = (data, slim) => JSON.stringify({ luc: new Date().toISOString(), lyDo: lyDo || '', schema: this.get('schemaVersion', 1), slim: !!slim, data: data });
    this._seq = (this._seq || 0) + 1;
    const key = this.BAK_PREFIX + Date.now() + '_' + String(this._seq).padStart(3, '0');
    this.pruneBackups(1);
    try {
      localStorage.setItem(key, make(snap, false));
      return { ok: true, key: key, slim: false };
    } catch (e) { /* hết chỗ: thử bản rút gọn */ }
    const slimSnap = Object.assign({}, snap);
    try {
      const rooms = JSON.parse(snap.rooms || '[]');
      rooms.forEach((r) => { r.anh = []; r.anhNhan = []; });
      slimSnap.rooms = JSON.stringify(rooms);
    } catch (e) { /* giữ nguyên */ }
    try {
      localStorage.setItem(key, make(slimSnap, true));
      return { ok: true, key: key, slim: true };
    } catch (e) { /* vẫn hết chỗ */ }
    this.pruneBackups(0);
    try {
      localStorage.setItem(key, make(slimSnap, true));
      return { ok: true, key: key, slim: true };
    } catch (e) {
      return { ok: false, key: null, slim: false };
    }
  },

  /* Thay toàn bộ dữ liệu bằng newRaw ({ tênBảng: chuỗiJSON }); lỗi thì trả lại dữ liệu cũ */
  _replaceAll(newRaw) {
    const old = this.snapshot();
    const wipe = () => Object.keys(this.snapshot()).forEach((k) => localStorage.removeItem(this.PREFIX + k));
    try {
      wipe();
      Object.keys(newRaw).forEach((k) => localStorage.setItem(this.PREFIX + k, newRaw[k]));
      return true;
    } catch (e) {
      try {
        wipe();
        Object.keys(old).forEach((k) => localStorage.setItem(this.PREFIX + k, old[k]));
      } catch (e2) { /* bỏ qua */ }
      return false;
    }
  },

  restoreBackup(key) {
    let b;
    try { b = JSON.parse(localStorage.getItem(key)); } catch (e) { b = null; }
    if (!b || !b.data) return { ok: false, msg: 'Bản sao lưu này không đọc được.' };
    const pre = this.backup('truoc-khoi-phuc');
    if (!pre.ok) return { ok: false, msg: 'Không đủ bộ nhớ để lưu bản dự phòng trước khi khôi phục nên chưa làm gì cả. Hãy tải một bản sao lưu về máy trước.' };
    if (!this._replaceAll(b.data)) return { ok: false, msg: 'Khôi phục không thành công, dữ liệu hiện tại được giữ nguyên.' };
    this.migrate();
    return { ok: true, slim: !!b.slim };
  },

  /* Xuất toàn bộ dữ liệu ra một chuỗi JSON để tải về máy */
  exportJSON() {
    const data = {};
    const snap = this.snapshot();
    Object.keys(snap).forEach((k) => { try { data[k] = JSON.parse(snap[k]); } catch (e) { /* bỏ qua */ } });
    return JSON.stringify({ app: 'phongtro-backup', brand: BRAND, schema: this.get('schemaVersion', 1), luc: new Date().toISOString(), data: data });
  },

  /* Nạp lại dữ liệu từ file JSON đã xuất. Kiểm tra kỹ, tự sao lưu bản hiện tại trước, lỗi thì giữ nguyên. */
  importJSON(text) {
    let obj;
    try { obj = JSON.parse(text); } catch (e) { return { ok: false, msg: 'File không đọc được, có thể bị hỏng hoặc không phải file sao lưu.' }; }
    if (!obj || obj.app !== 'phongtro-backup' || !obj.data || typeof obj.data !== 'object') {
      return { ok: false, msg: 'Đây không phải file sao lưu của website này.' };
    }
    if (Number(obj.schema) > SCHEMA_VERSION) return { ok: false, msg: 'File sao lưu này tạo từ phiên bản web mới hơn, hãy dùng phiên bản web mới nhất để mở.' };
    const d = obj.data;
    if (!Array.isArray(d.users) || !Array.isArray(d.rooms)) return { ok: false, msg: 'File thiếu danh sách tài khoản hoặc danh sách phòng.' };
    if (!d.users.some((u) => u && u.vaiTro === 'chu')) return { ok: false, msg: 'File không có tài khoản chủ trọ nào nên không dùng được.' };
    if (d.users.some((u) => !u || !u.id || !u.sdt || !u.vaiTro) || d.rooms.some((r) => !r || !r.id || !r.ten)) {
      return { ok: false, msg: 'Dữ liệu trong file bị thiếu thông tin bắt buộc.' };
    }
    const raw = {};
    Object.keys(d).forEach((k) => {
      if (this.EPHEMERAL.indexOf(k) < 0) raw[k] = JSON.stringify(d[k]);
    });
    if (!('schemaVersion' in raw)) raw.schemaVersion = JSON.stringify(Number(obj.schema) || 1);
    if (!('seedVersion' in raw)) raw.seedVersion = JSON.stringify(SEED_VERSION);
    const pre = this.backup('truoc-khoi-phuc');
    if (!pre.ok) return { ok: false, msg: 'Không đủ bộ nhớ để lưu bản dự phòng trước khi khôi phục nên chưa làm gì cả. Hãy tải bản sao lưu hiện tại về máy trước.' };
    if (!this._replaceAll(raw)) return { ok: false, msg: 'Bộ nhớ trình duyệt không đủ chỗ cho dữ liệu trong file. Dữ liệu hiện tại được giữ nguyên.' };
    this.migrate();
    return { ok: true, rooms: d.rooms.length, users: d.users.length };
  },

  /* Dung lượng localStorage đã dùng (tính theo số ký tự) */
  usage() {
    let total = 0, images = 0, backups = 0;
    Object.keys(localStorage).forEach((k) => {
      const v = localStorage.getItem(k) || '';
      total += k.length + v.length;
      if (k.indexOf(this.BAK_PREFIX) === 0) backups += v.length;
    });
    this.get('rooms', []).forEach((r) => { (r.anh || []).forEach((s) => { images += String(s).length; }); });
    return { total: total, images: images, backups: backups, budget: 5000000 };
  },

  /* ----- Nâng cấp dữ liệu cũ, giữ nguyên mọi thứ người dùng đã nhập ----- */
  migrate() {
    const res = this._migrate();
    this.renameDemo();
    return res;
  },

  /* Đổi tên các tài khoản mẫu cũ (Nguyễn Văn A, Trần Thị B...) sang tên trong DEMO_NAMES ở mọi bảng có nhắc tới tên.
     Chỉ đổi tài khoản còn đúng tên cũ và đúng số điện thoại mẫu. Đã tự sửa tên, đã xóa dữ liệu mẫu hoặc đã đổi sang
     chế độ dữ liệu thật thì bỏ qua. Có sao lưu trước; ghi tất cả cùng lúc nên không bao giờ đổi dở dang. */
  renameDemo() {
    if (this.get('mode', '') === 'real') return false;
    const users = this.get('users', null);
    if (!Array.isArray(users)) return false;
    const pairs = [];
    users.forEach((u) => {
      const o = OLD_DEMO_NAMES[u.id];
      if (o && u.hoTen === o[0] && u.sdt === o[1] && DEMO_NAMES[u.id] && DEMO_NAMES[u.id] !== o[0]) pairs.push([o[0], DEMO_NAMES[u.id], u]);
    });
    if (!pairs.length) return false;
    const out = {};
    pairs.forEach((p) => { p[2].hoTen = p[1]; });
    out.users = users;
    /* Thay tên cũ trong văn bản, chỉ khi tên đứng riêng (không đổi "Lê Văn Cường" khi tìm "Lê Văn C") */
    const regs = pairs.map((p) => [new RegExp('(^|[^\\p{L}])' + p[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![\\p{L}])', 'gu'), p[1]]);
    ['rooms', 'leads', 'audit', 'notifications', 'commissions', 'contracts', 'appointments'].forEach((k) => {
      const cur = this.get(k, null);
      if (cur === null) return;
      const before = JSON.stringify(cur);
      let after = before;
      regs.forEach((r) => { after = after.replace(r[0], (m, pre) => pre + r[1]); });
      if (after !== before) out[k] = JSON.parse(after);
    });
    const bk = this.backup('truoc-doi-ten-tai-khoan-mau');
    if (!bk.ok) return false;
    return this.setMany(out);
  },

  _migrate() {
    const from = this.get('schemaVersion', 1);
    if (from >= SCHEMA_VERSION) return;
    const bk = this.backup('nang-cap-v' + from + '-v' + SCHEMA_VERSION);
    const out = {};

    const rooms = this.get('rooms', []);
    rooms.forEach((r) => {
      r.anh = Array.isArray(r.anh) ? r.anh : [];
      if (!Array.isArray(r.anhNhan) || r.anhNhan.length !== r.anh.length) r.anhNhan = r.anh.map(guessArtLabel);
      if (typeof r.diaChi !== 'string') r.diaChi = SEED_ADDR[r.khuVuc] || '';
      Room.fill(r);
    });
    rooms.forEach((r) => { if (!r.ma) r.ma = Room.genCode(rooms, r); });
    out.rooms = rooms;

    /* Lên bản 4: tạo bảng hợp đồng và hóa đơn. Chỉ nạp hợp đồng mẫu cho phòng mẫu nào đang ở trạng thái đã thuê */
    if (from < 4 && this.get('contracts', null) === null) {
      const rented = rooms.filter((r) => r.trangThai === 'dathue').map((r) => r.id);
      const s = seedLeases();
      const contracts = s.contracts.filter((c) => rented.indexOf(c.maPhong) >= 0);
      const ids = contracts.map((c) => c.id);
      out.contracts = contracts;
      out.invoices = s.invoices.filter((i) => ids.indexOf(i.maHopDong) >= 0);
    }

    /* Lên bản 5 */
    if (from < 5) {
      const users = this.get('users', []);
      users.forEach((u) => { if (typeof u.matKhau === 'string' && !u.mkHash) Pw.set(u, u.matKhau); });
      /* Thêm tài khoản CTV mẫu nếu đang dùng dữ liệu mẫu và chưa có CTV nào */
      if (this.get('mode', '') !== 'real' && !users.some((u) => u.vaiTro === 'ctv') &&
          !users.some((u) => u.id === 'U7' || u.sdt === '0900000007')) {
        users.push(Pw.set({ id: 'U7', hoTen: DEMO_NAMES.U7, sdt: '0900000007', vaiTro: 'ctv', maGioiThieu: 'CTV7' }, '123456'));
      }
      out.users = users;
      out.contracts = (out.contracts || this.get('contracts', [])).map((c) => Object.assign({ maNguoiDan: null, nguon: '', maLead: null }, c));
      out.appointments = this.get('appointments', []).map((a) => Object.assign({ nguon: 'website', maCtv: null }, a));
      const fresh = { leads: [], commissions: [], notifications: [], audit: [], stats: { days: {}, rooms: {} }, settings: JSON.parse(JSON.stringify(DEFAULT_SETTINGS)) };
      Object.keys(fresh).forEach((k) => { if (this.get(k, null) === null) out[k] = fresh[k]; });
    }

    const log = this.get('migrationLog', []);
    log.push({ luc: new Date().toISOString(), tu: from, den: SCHEMA_VERSION, saoLuu: bk.ok ? (bk.slim ? 'rutGon' : 'day') : 'khong' });
    out.migrationLog = log.slice(-10);
    out.schemaVersion = SCHEMA_VERSION;

    if (this.setMany(out, true)) {
      /* Phiên đăng nhập cũ (bản 6 lưu chung trong localStorage) được đổi thành "ghi nhớ đăng nhập" để không phải đăng nhập lại */
      try {
        const old = localStorage.getItem('pt_session');
        if (old) {
          localStorage.setItem('pt_remember', JSON.stringify({ id: JSON.parse(old), het: Date.now() + 30 * 86400000 }));
          localStorage.removeItem('pt_session');
        }
      } catch (e) { /* bỏ qua */ }
    } else {
      console.warn('Nâng cấp dữ liệu lên bản ' + SCHEMA_VERSION + ' chưa thực hiện được; dữ liệu cũ vẫn nguyên vẹn.');
    }
  },

  /* Bắt đầu dùng dữ liệu thật: xóa dữ liệu mẫu (phòng, hợp đồng, hóa đơn, lịch hẹn, khách, nhân viên mẫu...) nhưng giữ tài khoản chủ trọ.
     Tự sao lưu trước. Trả về { ok, msg }. */
  clearDemo() {
    const users = this.get('users', []);
    const owners = users.filter((u) => u.vaiTro === 'chu');
    if (!owners.length) return { ok: false, msg: 'Không tìm thấy tài khoản chủ trọ.' };
    const bk = this.backup('truoc-xoa-du-lieu-mau');
    if (!bk.ok) return { ok: false, msg: 'Không đủ bộ nhớ để sao lưu trước khi xóa nên chưa làm gì cả. Hãy tải bản sao lưu về máy trước.' };
    const ok = this.setMany({
      users: owners, rooms: [], favorites: [], appointments: [], contracts: [], invoices: [], leads: [], commissions: [],
      notifications: [], audit: [], stats: { days: {}, rooms: {} }, deletedRooms: {}, mode: 'real'
    });
    return ok ? { ok: true, slim: bk.slim } : { ok: false, msg: 'Không xóa được dữ liệu mẫu, dữ liệu cũ được giữ nguyên.' };
  },

  /* Xóa sạch và nạp lại dữ liệu mẫu (gõ DB.reset() trong Console của trình duyệt). Có sao lưu trước. */
  reset() {
    if (this.get('users', null) !== null) this.backup('truoc-reset');
    Object.keys(localStorage)
      .filter((k) => k.indexOf(this.PREFIX) === 0)
      .forEach((k) => localStorage.removeItem(k));
    this.init();
  }
};

/* ----- Yêu thích: mỗi dòng là { maKhach, maPhong } ----- */
const Fav = {
  all() { return DB.get('favorites', []); },
  list(uid) { return this.all().filter((f) => f.maKhach === uid).map((f) => f.maPhong); },
  has(uid, rid) { return this.all().some((f) => f.maKhach === uid && f.maPhong === rid); },
  count(uid) { return this.list(uid).length; },
  /* Trả về true nếu vừa thêm, false nếu vừa bỏ */
  toggle(uid, rid) {
    const all = this.all();
    const i = all.findIndex((f) => f.maKhach === uid && f.maPhong === rid);
    if (i >= 0) all.splice(i, 1);
    else all.push({ maKhach: uid, maPhong: rid });
    DB.set('favorites', all);
    return i < 0;
  },
  remove(uid, rid) {
    DB.set('favorites', this.all().filter((f) => !(f.maKhach === uid && f.maPhong === rid)));
  }
};

/* ----- Lịch hẹn xem phòng ----- */
const Appt = {
  all() { return DB.get('appointments', []); },
  save(list) { return DB.set('appointments', list); },
  nextId() {
    const max = this.all().reduce((m, a) => Math.max(m, parseInt(String(a.id).replace(/\D/g, ''), 10) || 0), 0);
    return 'LH-' + String(max + 1).padStart(4, '0');
  }
};

/* ----- Hàm tiện ích ----- */
const Util = {
  esc(s) {
    const map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
    return String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, (c) => map[c]);
  },
  fmt(n) { return new Intl.NumberFormat('vi-VN').format(n); },
  /* Bỏ dấu tiếng Việt, chữ thường: dùng cho ô tìm kiếm */
  norm(s) {
    return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/đ/g, 'd').replace(/Đ/g, 'd').toLowerCase();
  },
  todayISO() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  },
  /* Giờ hiện tại dạng YYYY-MM-DDTHH:mm, cùng định dạng với ô datetime-local */
  nowLocal() {
    const d = new Date();
    return Util.todayISO() + 'T' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  },
  /* Lấy HH:mm (giờ máy) từ một mốc thời gian ISO */
  fmtClock(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  },
  fmtDate(iso) {
    if (!iso) return '';
    const p = iso.slice(0, 10).split('-');
    return p[2] + '/' + p[1] + '/' + p[0];
  },
  fmtDateTime(local) {
    if (!local) return '';
    return local.slice(11, 16) + ', ' + Util.fmtDate(local);
  },
  /* '2026-11' -> 'Tháng 11/2026' */
  fmtMonth(ym) {
    if (!ym) return '';
    const p = ym.split('-');
    return 'Tháng ' + parseInt(p[1], 10) + '/' + p[0];
  },
  /* Số tiền đầy đủ: 2.200.000đ */
  money(n) { return Util.fmt(Math.round(n || 0)) + 'đ'; },
  /* Số tiền gọn cho ô số liệu: 7,1 tr hoặc 850.000đ */
  moneyShort(n) {
    const v = Math.round(n || 0);
    return v >= 1000000 ? (v / 1000000).toFixed(1).replace('.', ',') + ' tr' : Util.fmt(v) + 'đ';
  },
  /* Tên phòng theo mã; phòng đã bị chủ trọ xóa vẫn hiện được tên cũ trong lịch sử lịch hẹn */
  roomName(rid, rooms) {
    const r = (rooms || DB.get('rooms', [])).find((x) => x.id === rid);
    if (r) return r.ten;
    const gone = DB.get('deletedRooms', {});
    return gone[rid] ? gone[rid] + ' (đã xóa)' : rid;
  },
  /* Ảnh của một phòng dạng [{ src, nhan }] (nhan = tên ảnh, có thể rỗng) */
  roomImages(r) {
    const a = (r && Array.isArray(r.anh)) ? r.anh : [];
    const n = (r && Array.isArray(r.anhNhan)) ? r.anhNhan : [];
    return a.map((src, i) => ({ src: src, nhan: n[i] || '' }));
  },
  imgBox(src, label) {
    return src
      ? '<img src="' + Util.esc(src) + '" alt="' + Util.esc(label) + '" loading="lazy" decoding="async">'
      : '<div class="ph"><span>' + Util.esc(label) + '</span></div>';
  },
  heart(filled) {
    return '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">' +
      '<path d="M12 21C12 21 3 15.5 3 9.5A4.5 4.5 0 0 1 12 7.2 4.5 4.5 0 0 1 21 9.5C21 15.5 12 21 12 21Z" ' +
      'fill="' + (filled ? '#C8452F' : 'none') + '" stroke="' + (filled ? '#C8452F' : '#1E2A28') + '" ' +
      'stroke-width="1.8" stroke-linejoin="round"></path></svg>';
  }
};

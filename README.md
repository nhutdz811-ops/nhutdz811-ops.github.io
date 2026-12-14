# PhongtroYuno: web quản lý và cho thuê phòng trọ (bản 7)

Đồ án cuối kỳ môn Lập trình web. Làm bằng HTML, CSS và JavaScript thuần, không cần cài thêm gì.
Dữ liệu được lưu trong `localStorage` của trình duyệt để giả lập cơ sở dữ liệu.

Có 5 nhóm người dùng:

- **Khách vãng lai** xem trang chủ, danh sách phòng, chi tiết phòng, giới thiệu, liên hệ.
- **Khách thuê** (đã đăng nhập): xem địa chỉ chính xác và bảng phí đầy đủ, lưu yêu thích, đặt lịch xem nhiều phòng cùng lúc.
- **Sale**: nhận lịch hẹn, dẫn khách đi xem, cập nhật phòng và ảnh, xem thu nhập hoa hồng của mình.
- **Cộng tác viên (CTV)**: giới thiệu khách bằng đường dẫn riêng, theo dõi kết quả và hoa hồng.
- **Chủ trọ**: quản lý phòng, hợp đồng, hóa đơn, khách tiềm năng, hoa hồng, nhân sự, báo cáo, nhật ký, sao lưu.

## Cách chạy trên VS Code

1. Mở thư mục `phong-tro` bằng VS Code (File > Open Folder).
2. Cài extension **Live Server** (tác giả Ritwick Dey).
3. Bấm chuột phải vào `index.html`, chọn **Open with Live Server**.

Bấm đúp vào `index.html` để mở bằng trình duyệt cũng chạy được (kiểm tra cả khi mở bằng `file://`). Nếu đã cài Python, có thể chạy `python -m http.server 8000` trong thư mục `phong-tro` rồi mở `http://localhost:8000`.

## Xem trên điện thoại hoặc máy khác (Safari trên iPhone)

Web cần iOS 15 trở lên (Safari), hoặc Chrome, Edge, Firefox bản gần đây. Có hai cách mở trên điện thoại.

**Cách 1: cùng Wi-Fi với máy tính (nhanh, không cần đưa lên mạng)**

1. Máy tính và điện thoại nối cùng một Wi-Fi.
2. Bật Live Server như bình thường (cổng thường là 5500).
3. Tìm địa chỉ IP của máy tính. Windows: mở Command Prompt, gõ `ipconfig`, xem dòng *IPv4 Address* (dạng `192.168.x.x`). macOS: mở Terminal, gõ `ipconfig getifaddr en0`.
4. Trên Safari của điện thoại mở `http://<địa chỉ IP>:5500/index.html`, ví dụ `http://192.168.1.15:5500/index.html`.
5. Nếu không vào được: bấm *Allow* khi Windows hỏi về tường lửa (chọn mạng Private), tắt VPN. Wi-Fi của trường hoặc ký túc xá thường chặn các thiết bị nhìn thấy nhau; khi đó dùng cách 2, hoặc phát điểm truy cập (hotspot) từ điện thoại rồi cho máy tính nối vào.

**Cách 2: đưa lên Netlify (có đường dẫn HTTPS, mở được ở mọi nơi)**

1. Vào trang Netlify Drop (`app.netlify.com/drop`) và đăng nhập.
2. Kéo thả cả thư mục `phong-tro` vào trang (thư mục chứa `index.html` ngay bên trong, không phải file zip).
3. Netlify cấp đường dẫn dạng `https://ten-ngau-nhien.netlify.app`. Mở đường dẫn đó trên điện thoại.
4. Đổi `siteUrl` trong `js/core.js` thành đường dẫn mới (xem mục "Đưa lên mạng") rồi kéo thả lại thư mục.

**Cần nhớ khi xem trên nhiều thiết bị**

- Dữ liệu nằm trong trình duyệt của từng thiết bị. Điện thoại mở lần đầu sẽ thấy dữ liệu mẫu mới; lịch hẹn đặt trên điện thoại không hiện ở máy tính và ngược lại. Muốn chuyển dữ liệu: đăng nhập chủ trọ, vào **Hệ thống và sao lưu**, tải file sao lưu, gửi sang thiết bị kia (AirDrop, Zalo...), rồi chọn **Khôi phục**.
- Safari có thể tự xóa dữ liệu của một trang web nếu không mở lại trang đó trong khoảng 7 ngày. Trước buổi báo cáo nên mở trang lại một lần và tải file sao lưu để dự phòng.
- Cửa sổ riêng tư của Safari xóa sạch dữ liệu khi đóng thẻ, nên khi trình bày hãy dùng cửa sổ thường. Nếu Safari chặn hẳn việc lưu dữ liệu (ví dụ bật "Chặn tất cả cookie"), web chuyển tới trang "Trình duyệt đang chặn lưu dữ liệu" kèm gợi ý cách xử lý.
- Thêm ảnh phòng trên điện thoại: chọn từ Thư viện ảnh. Web tự nén ảnh trước khi lưu.
- Danh sách kiểm tra nhanh trên điện thoại: đăng ký và đăng nhập; lọc phòng và bật **Sơ đồ khu vực**; xem chi tiết phòng, phóng to ảnh; lưu yêu thích; đặt lịch xem; đăng nhập sale rồi mở menu bên trái, thêm ảnh phòng; đăng nhập chủ trọ, mở **Hợp đồng** và **Báo cáo**.

## Tài khoản thử (mật khẩu chung: 123456)

| Vai trò | Họ tên | Số điện thoại |
|---|---|---|
| Khách | Nguyễn Minh Khôi | 0900000001 |
| Khách | Phạm Thu Hà | 0900000005 |
| Khách | Đặng Quang Vinh (đăng ký qua link của CTV) | 0900000006 |
| Sale | Trần Thị Ngọc Anh | 0900000002 |
| Sale | Lê Quốc Việt | 0900000004 |
| Cộng tác viên | Võ Thị Thanh Tâm | 0900000007 |
| Chủ trọ | Hoàng Đình Nam | 0900000003 |

Khách tự đăng ký ở `dang-ky.html`. Tài khoản sale và CTV do chủ trọ tạo ở mục **Sale và CTV**.

Muốn đổi tên 7 tài khoản mẫu: sửa các tên trong `DEMO_NAMES` ở đầu `js/data.js` (số điện thoại và mật khẩu giữ nguyên), rồi gõ `DB.reset()` trong Console của trình duyệt để nạp lại dữ liệu mẫu (có sao lưu trước). Máy đang giữ dữ liệu mẫu của bản trước (tên Nguyễn Văn A, Trần Thị B...) thì khi mở bản này, web tự đổi sang tên mới ở mọi bảng, không mất hợp đồng hay hóa đơn.
Mỗi tab trình duyệt đăng nhập được một tài khoản riêng, nên có thể mở 3 tab (khách, sale, chủ trọ) để thử cả luồng cùng lúc.

## Luồng thử nhanh

1. **Khách vãng lai:** mở `index.html`, dùng ô tìm nhanh (khu vực, giá, loại phòng). Ở danh sách thử lọc theo tiện nghi, nội thất, số người, bật **Sơ đồ khu vực** và bấm vào một khu vực. Mở chi tiết phòng: địa chỉ chỉ hiện phường, quận; bảng phí đang bị khóa.
2. **Khách thuê:** đăng nhập khách A. Chi tiết phòng giờ có địa chỉ chính xác và bảng phí. Thêm vài phòng vào yêu thích, chọn phòng và **Đặt lịch xem**.
3. **Sale** (0900000002): vào **Lịch hẹn**, nhận lịch, chốt giờ, bấm **Báo chủ**, sau đó đánh dấu **Đã dẫn xem**. Vào **Quản lý phòng** để sửa trạng thái, giá, phí, ảnh. Vào **Thu nhập** xem hoa hồng của mình.
4. **Chủ trọ** (0900000003): chuông thông báo hiện lịch hẹn mới. Vào **Khách tiềm năng** xem khách vừa đặt lịch (đã được tạo tự động, nguồn Website). Vào **Hợp đồng**, bấm **Lập hợp đồng** từ khách đó, chọn người dẫn khách để ghi hoa hồng. Vào **Hóa đơn** lập và thu tiền. Vào **Hoa hồng** đánh dấu đã trả. Vào **Báo cáo** xem doanh thu, hiệu quả sale, tiếp thị.
5. **Cộng tác viên** (0900000007): sao chép link giới thiệu ở **Tổng quan**, mở link trong tab ẩn danh để đăng ký một khách mới. Quay lại thấy khách đó trong **Khách của tôi**.
6. **Hệ thống:** chủ trọ vào **Hệ thống và sao lưu** để tải bản sao lưu, khôi phục, xem nhật ký nâng cấp, xóa dữ liệu mẫu.

## Chức năng theo từng phần

### Trang công khai (không cần đăng nhập)

- **Trang chủ** (`index.html`): ô tìm nhanh, phòng nổi bật (phòng trống được xem nhiều nhất), khu vực, 4 bước thuê phòng, lời kêu gọi theo vai trò.
- **Danh sách phòng** (`khach/phong.html`): tìm theo tên, mã phòng, khu vực, tiện nghi; lọc theo khu vực, giá, diện tích, loại phòng, nội thất, số người, tiện nghi, chỉ phòng trống; sắp xếp; **sơ đồ khu vực** (chấm tròn theo số phòng trống, bấm để lọc). Bộ lọc được ghi lên địa chỉ trang nên chia sẻ hoặc tải lại vẫn giữ. Trên điện thoại, bộ lọc nâng cao thu gọn sau nút **Bộ lọc** và nút **Lọc** luôn nằm sát đáy khi mở.
- **Chi tiết phòng** (`khach/chi-tiet.html?id=...`): ảnh có tên và phóng to, mã phòng, loại phòng, nội thất, biến động giá thuê, bản đồ khu vực. Khách vãng lai thấy phường, quận; đăng nhập mới thấy số nhà, tên đường, bảng phí đầy đủ và đặt được lịch.
- **Giới thiệu, Liên hệ, Chính sách bảo mật, Điều khoản, Nội quy thuê phòng**, **404** và **trang lỗi hệ thống**.
- **Liên hệ:** biểu mẫu để lại số điện thoại tạo một khách tiềm năng nguồn Website và báo cho chủ trọ. Có ô bẫy chống tự động và giới hạn 30 giây mỗi lần gửi.

### Khách thuê

- Yêu thích, chọn nhiều phòng rồi **đặt một lịch xem chung**, xem lịch hẹn của tôi (giờ chốt, địa chỉ, sale phụ trách). Đặt lịch tự tạo (hoặc dùng lại) khách tiềm năng, khách đã có thì không bị trùng.

### Sale

- Tổng quan, **Lịch hẹn** (tự nhận lịch, chốt giờ, báo chủ, ghi kết quả), **Quản lý phòng** (trạng thái, giá có lưu lịch sử, phí, địa chỉ có cấu trúc, ảnh chi tiết tối đa 10 ảnh mỗi phòng, ảnh tự nén và đổi sang WebP nếu trình duyệt hỗ trợ), **Thu nhập** (hoa hồng đã nhận và đang chờ, kết quả làm việc: lịch nhận, dẫn xem, hợp đồng, tỷ lệ chốt), **Thông báo**.

### Cộng tác viên

- **Tổng quan:** mã giới thiệu `CTV<số>`, link `dang-ky.html?ref=<mã>`, số khách đã giới thiệu, đã xem, đã thuê, thu nhập hoa hồng.
- **Khách của tôi:** thêm khách tự tìm được, đổi trạng thái khách của mình (liên hệ, đã xem, không thuê). Chỉ thấy khách do mình giới thiệu; nếu số điện thoại đã có ở khách của người khác thì chỉ báo "đã có trong hệ thống", không lộ khách đó là ai. Không có quyền xem địa chỉ, phí hay hợp đồng.

### Chủ trọ

- **Tổng quan:** phòng trống, khách xem hôm nay, công nợ, hóa đơn tháng, biểu đồ tiền phòng 6 tháng, sơ đồ phòng theo tầng, mục **Cần chú ý** (hợp đồng sắp hết hạn, phòng thuê chưa có hợp đồng, hóa đơn chưa lập hoặc chưa thu, khách mới chưa liên hệ, hoa hồng chưa trả).
- **Quản lý phòng, Sale và CTV, Lịch hẹn:** thêm, sửa, xóa phòng; tạo, sửa, khóa, xóa tài khoản sale và CTV; xem mọi lịch hẹn.
- **Hợp đồng:** lập hợp đồng (có thể bấm từ một khách tiềm năng, tự điền tên, số điện thoại, nguồn), chọn **người dẫn khách** để ghi hoa hồng, cảnh báo hạn, trả phòng (tính tiền cọc hoàn lại = cọc trừ hóa đơn chưa thu), xóa hợp đồng lập nhầm.
- **Hóa đơn:** theo tháng; chỉ cần nhập chỉ số điện mới, hệ thống tự tính điện, nước, wifi, rác, giữ xe; đánh dấu đã thu, hủy thu; xem và in.
- **Khách tiềm năng:** mọi khách theo nguồn (Website, Facebook, Zalo, TikTok, người quen, CTV, đến trực tiếp), trạng thái (mới, đã liên hệ, đã xem, đã thuê, không thuê), giao người phụ trách. Mỗi số điện thoại chỉ có một khách đang mở. Trạng thái **Đã thuê** chỉ có được khi lập hợp đồng.
- **Hoa hồng:** tỷ lệ mặc định sale 30%, CTV 50% của **một tháng tiền thuê**; tỷ lệ được chốt vào từng khoản lúc lập hợp đồng nên đổi tỷ lệ sau này không ảnh hưởng khoản cũ. Trả từng khoản hoặc trả hết cho một người; tải CSV.
- **Báo cáo** (3 thẻ): *Doanh thu* (đã lập, đã thu, còn phải thu, công nợ, biểu đồ 12 tháng có xem dạng bảng, bảng từng phòng đã trả tiền hay chưa), *Nhân sự* (hiệu quả từng sale và CTV: khách được giao, đã xem, đã thuê, tỷ lệ, hoa hồng), *Tiếp thị* (lượt truy cập, khách liên hệ, phễu đến người thuê, hiệu quả theo nguồn, phòng được xem nhiều). Có tải CSV (mở được bằng Excel, tiếng Việt không lỗi).
- **Thông báo:** chuông ở thanh trên; khách mới, lịch hẹn mới, đổi trạng thái phòng, hợp đồng, hoa hồng. Sale và CTV chỉ nhận thông báo của mình.
- **Nhật ký thao tác:** ai làm gì lúc nào (sửa giá, đổi trạng thái phòng, khóa sale, lập hợp đồng, trả hoa hồng...), lọc theo người, nhóm, ngày, tải CSV.
- **Hệ thống và sao lưu:** tải file sao lưu `.json`, khôi phục từ file, danh sách sao lưu tự động (trước mỗi lần nâng cấp dữ liệu hay khôi phục), dung lượng bộ nhớ đã dùng, xóa dữ liệu mẫu (phải gõ `XOA` để xác nhận).

## Cấu hình nhanh (đầu file `js/core.js`)

```js
const CONFIG = {
  guestView: true,                       // true: khách vãng lai xem được phòng; false: phải đăng nhập mới xem
  siteUrl: 'https://phongtroyuno.example', // đổi thành tên miền thật (dùng cho SEO)
  hotline: '0900 000 003', zalo: '0900000003',
  email: 'lienhe@phongtroyuno.example',
  diaChi: 'Số 1 đường Mẫu, Quận Gò Vấp, TP. Hồ Chí Minh',
  gioLamViec: '8:00 – 20:00, tất cả các ngày'
};
```

Thương hiệu: hằng số `BRAND` trong `js/data.js`. Màu chủ đạo: đầu `css/style.css` (`--brand`, `--accent`).
Muốn xóa hết và nạp lại dữ liệu mẫu: F12, tab Console, gõ `DB.reset()` rồi tải lại trang (có sao lưu tự động trước khi xóa).

## Cấu trúc thư mục

```
phong-tro/
├── index.html, gioi-thieu.html, lien-he.html          Trang công khai
├── chinh-sach-bao-mat.html, dieu-khoan.html, noi-quy-thue-phong.html
├── 404.html, loi.html                                  Trang lỗi
├── dang-nhap.html, dang-ky.html                        Đăng nhập, đăng ký (hỗ trợ ?ref=CTV7)
├── robots.txt, sitemap.xml                             SEO
├── khach/    phong, chi-tiet (công khai), yeu-thich, lich-hen (cần đăng nhập)
├── sale/     tong-quan, lich-hen, phong, thu-nhap, thong-bao
├── ctv/      tong-quan, khach, thong-bao
├── chu/      tong-quan, phong, hop-dong, hoa-don, lich-hen, sale, khach-tiem-nang,
│             hoa-hong, bao-cao, nhat-ky, thong-bao, he-thong
├── css/      style.css (giao diện dùng chung), fonts.css
├── fonts/    Be Vietnam Pro (chạy được khi không có mạng)
└── js/
    ├── data.js        Dữ liệu mẫu, đọc/ghi localStorage (có ghi nguyên tử, sao lưu, nâng cấp dữ liệu)
    ├── core.js        Cấu hình, Lead, Commission, Notify, Audit, Stats, CSV, Room
    ├── auth.js        Đăng nhập, mã hóa mật khẩu, phiên theo tab, phân quyền, thanh trên, chân trang, SEO
    ├── public.js      Phần dùng chung của trang công khai (thẻ phòng, sơ đồ khu vực, bản đồ)
    ├── hd-common.js   Hợp đồng và hóa đơn: kiểm tra dữ liệu, tính tiền, luật nghiệp vụ
    ├── income-common.js, dash-common.js, sale-common.js    Phần dùng chung giữa các vai trò
    └── mỗi trang một file: trang-chu, phong, chi-tiet, lien-he, yeuthich, lichhen, sale-*, ctv-*, chu-*,
        bao-cao, hoa-hong, thong-bao, nhat-ky, he-thong...
```

## Dữ liệu lưu ở đâu

Mỗi nhóm dữ liệu là một mảng JSON trong localStorage, khóa bắt đầu bằng `pt_`: `pt_users`, `pt_rooms`, `pt_favorites`, `pt_appointments`, `pt_contracts`, `pt_invoices`, `pt_leads`, `pt_commissions`, `pt_notifications`, `pt_audit`, `pt_stats`, `pt_settings`. Phiên đăng nhập nằm ở `sessionStorage` (mỗi tab một phiên), tùy chọn "ghi nhớ" lưu 30 ngày. Sao lưu tự động có khóa `ptbak_*` (giữ tối đa 2 bản).
Xem dữ liệu: F12, tab Application, Local Storage.

## Đối chiếu 37 mục trong bảng góp ý

Ba mức: **Đã làm** (xử lý thật, có kiểm thử tự động), **Giảm nhẹ** (làm được một phần trong trình duyệt, phần còn lại cần máy chủ, xem mục tiếp theo).

| # | Mục | Mức | Đã làm gì và ở đâu |
|---|---|---|---|
| I.1 | Nâng cấp phiên bản có thể ghi đè dữ liệu | Đã làm | Tự sao lưu trước mỗi lần nâng cấp, ghi nhật ký nâng cấp, khôi phục ở `chu/he-thong.html` |
| I.2 | Đặt lịch báo thành công dù lưu lỗi | Đã làm | Mọi thao tác ghi kiểm tra kết quả, báo lỗi khi bộ nhớ đầy, không đổi dữ liệu dở dang |
| I.3 | Lập hợp đồng và đổi trạng thái phòng không đồng thời | Đã làm | Ghi cả hai cùng lúc, lỗi thì hoàn lại (`DB.setMany`) |
| I.4 | Kết thúc hợp đồng lệch trạng thái phòng | Đã làm | Trả phòng cập nhật hợp đồng, phòng và hóa đơn trong một lần ghi |
| I.5 | Khóa, mở, xóa sale không kiểm tra kết quả | Đã làm | `chu/sale.html` báo đúng kết quả, lịch của sale bị khóa quay về danh sách chờ |
| I.6 | Mật khẩu lưu thẳng | Giảm nhẹ | Mã hóa SHA-256 kèm muối riêng từng tài khoản, giới hạn đăng nhập sai 5 lần. Vẫn chạy ở trình duyệt nên chưa bảo mật thật |
| I.7 | Phân quyền chỉ ở JavaScript | Giảm nhẹ | Chặn theo vai trò ở mọi trang và mọi hàm thao tác. Người dùng rành vẫn sửa được bằng DevTools, cần máy chủ kiểm tra |
| I.8 | Dữ liệu chỉ nằm trong trình duyệt | Giảm nhẹ | Xuất, nhập file sao lưu JSON để chuyển giữa các máy. Chưa đồng bộ tự động |
| I.9 | Ảnh phòng làm đầy localStorage | Giảm nhẹ | Ảnh tự nén (tối đa 720px, WebP), tối đa 10 ảnh mỗi phòng, thanh dung lượng, báo lỗi không mất dữ liệu. Giới hạn 5 MB vẫn còn |
| I.10 | Một trình duyệt chỉ một tài khoản | Đã làm | Phiên theo từng tab (`sessionStorage`), tùy chọn ghi nhớ 30 ngày |
| II.1 | Trang chủ công khai | Đã làm | `index.html` |
| II.2 | Khách xem phòng không cần đăng nhập | Đã làm | `CONFIG.guestView`; địa chỉ chính xác và phí đầy đủ vẫn cần đăng nhập |
| II.3 | Trang giới thiệu thương hiệu | Đã làm | `gioi-thieu.html` |
| II.4 | Trang liên hệ (hotline, Zalo, địa chỉ, biểu mẫu) | Đã làm | `lien-he.html`; biểu mẫu lưu trong trình duyệt, xem lưu ý bên dưới |
| II.5 | Lọc theo loại phòng, nội thất, tiện nghi, số người, diện tích | Đã làm | `khach/phong.html` |
| II.6 | Bản đồ cho danh sách phòng | Đã làm | Sơ đồ khu vực tự vẽ trong danh sách, bản đồ OpenStreetMap nhúng ở chi tiết phòng (cần mạng) |
| II.7 | Thông báo nội bộ | Đã làm | Chuông và trang Thông báo cho chủ trọ, sale, CTV |
| II.8 | Phân loại nguồn khách | Đã làm | `chu/khach-tiem-nang.html`, 8 nguồn |
| II.9 | Module cộng tác viên hoàn chỉnh | Đã làm | Tài khoản CTV, giao khách, kết quả: thư mục `ctv/` |
| II.10 | Theo dõi hoa hồng, thu nhập nhân viên | Đã làm | `chu/hoa-hong.html`, `sale/thu-nhap.html`, `ctv/tong-quan.html` |
| II.11 | Thống kê marketing | Đã làm | `chu/bao-cao.html`, thẻ Tiếp thị. Lượt truy cập chỉ đo trong trình duyệt đang dùng |
| II.12 | Sao lưu, khôi phục dữ liệu trên máy chủ | Giảm nhẹ | Sao lưu thủ công và tự động ở trình duyệt. Sao lưu định kỳ trên máy chủ cần máy chủ |
| III.1 | Dữ liệu mẫu thực tế | Đã làm | 10 phòng, 4 khu vực, 7 tài khoản, khách tiềm năng, hợp đồng, hóa đơn, hoa hồng |
| III.2 | Địa chỉ có cấu trúc | Đã làm | Số nhà, đường, phường, quận tách riêng |
| III.3 | Ảnh mẫu phù hợp | Giảm nhẹ | Ảnh mẫu là hình vẽ minh họa, có ghi chú "Ảnh minh họa". Ảnh thật do sale tải lên |
| III.4 | Mã phòng thống nhất | Đã làm | Dạng `GV-01-101` (khu vực, tòa, số phòng) |
| III.5 | Lịch sử đổi giá | Đã làm | Lưu mỗi lần đổi giá; hiện ở Sửa phòng và ở chi tiết phòng |
| III.6 | Lịch sử thao tác nhân viên | Đã làm | `chu/nhat-ky.html` |
| III.7 | Báo cáo doanh thu, công nợ, phòng đã trả tiền | Đã làm | `chu/bao-cao.html`, thẻ Doanh thu |
| III.8 | Báo cáo hiệu quả sale | Đã làm | Thẻ Nhân sự: được giao, đã xem, đã thuê |
| IV.1 | Giao diện chủ trọ chuyên nghiệp | Đã làm | Thanh menu bên trái, thẻ số liệu, sơ đồ phòng, mục cần chú ý |
| IV.2 | Trải nghiệm thống nhất giữa các vai trò | Đã làm | Chung màu, chữ, nút, thanh trên, chuông thông báo; trang công khai có thanh trên và chân trang chung |
| IV.3 | Trang tìm kiếm ưu tiên điện thoại | Đã làm | Bộ lọc thu gọn, ô chạm từ 44px, không tràn ngang |
| IV.4 | Tối ưu ảnh (nén, WebP, tải lười) | Đã làm | Nén và WebP khi tải lên, `loading="lazy"` khi hiển thị |
| IV.5 | Trang 404 và trang lỗi hệ thống | Đã làm | `404.html`, `loi.html` (trình duyệt chặn lưu dữ liệu sẽ được chuyển tới đây) |
| IV.6 | Trang chính sách | Đã làm | Bảo mật, điều khoản, nội quy thuê phòng |
| IV.7 | SEO | Giảm nhẹ | Tiêu đề, mô tả, canonical, Open Graph, dữ liệu có cấu trúc (JSON-LD), `sitemap.xml`, `robots.txt`. Địa chỉ dạng `?id=` và sitemap tĩnh vì chưa có máy chủ |

## Những việc cần máy chủ (bản này chưa làm được)

Web chạy hoàn toàn trong trình duyệt nên có những giới hạn sau. Khi báo cáo nên nói rõ để tránh bị hiểu nhầm là web thật.

- **Dữ liệu không dùng chung.** Mỗi trình duyệt có một bộ dữ liệu riêng. Khách đặt lịch hay gửi biểu mẫu liên hệ ở máy khác thì chủ trọ **không** nhận được. Thông báo cũng chỉ hoạt động trong cùng một trình duyệt. Để dùng thật cần máy chủ và cơ sở dữ liệu (ví dụ Node.js + một CSDL), hoặc dịch vụ như Firebase.
- **Bảo mật chưa thật.** Mã hóa mật khẩu và phân quyền đều chạy ở trình duyệt, người rành kỹ thuật có thể mở DevTools để xem hoặc sửa dữ liệu, kể cả đổi vai trò. Máy chủ phải kiểm tra đăng nhập và quyền ở mỗi yêu cầu.
- **Không gửi được email, SMS, Zalo.** Mọi thông báo chỉ hiện trong web.
- **Không thanh toán trực tuyến.** "Đã thu", "Đã trả hoa hồng" chỉ là ghi nhận bằng tay.
- **Ảnh nằm trong localStorage (khoảng 5 MB).** Web thật cần nơi lưu ảnh riêng (kho lưu trữ tệp).
- **Số liệu truy cập** (lượt xem trang, phòng được xem) chỉ đo trên trình duyệt đang mở, không phải toàn bộ khách truy cập.
- **Bản đồ và sơ đồ:** bản đồ nhúng cần có mạng. Sơ đồ khu vực chỉ minh họa vị trí tương đối. Không có tìm theo bán kính hay đường đi.
- **SEO:** sitemap viết sẵn cho 10 phòng mẫu; web thật cần máy chủ tạo sitemap theo phòng hiện có, địa chỉ đẹp dạng `/phong/gv-01-101`, và trang được dựng sẵn ở máy chủ để công cụ tìm kiếm đọc được nội dung phòng.

## Đưa lên mạng (tùy chọn, để demo)

Thư mục `phong-tro` là web tĩnh nên đưa lên Netlify, GitHub Pages hay Vercel đều được.

1. Trong VS Code, dùng Find in Files (Ctrl+Shift+F) tìm `phongtroyuno.example` và thay bằng tên miền thật (có trong các thẻ `<head>`, `robots.txt`, `sitemap.xml`, và `siteUrl` trong `js/core.js`). Thay luôn hotline, email, địa chỉ ở `CONFIG`.
2. `404.html` đã tự dùng đường dẫn gốc khi chạy trên mạng. Nếu đặt web trong thư mục con (ví dụ GitHub Pages dạng `ten.github.io/ten-repo/`) thì sửa `<base href="/">` ở đầu `404.html` và `loi.html` thành `<base href="/ten-repo/">`.
3. Nhớ rằng dữ liệu vẫn nằm ở trình duyệt của từng người xem.

## Gợi ý trình bày báo cáo (khoảng 10 phút)

1. Giới thiệu bài toán và 5 nhóm người dùng (1 phút).
2. Khách vãng lai: trang chủ, lọc, sơ đồ khu vực, chi tiết phòng bị khóa phí (2 phút).
3. Đăng nhập khách, yêu thích nhiều phòng, đặt một lịch chung (1 phút).
4. Sale nhận lịch, chốt giờ, báo chủ, dẫn xem (1 phút).
5. Chủ trọ: thông báo, khách tiềm năng, lập hợp đồng kèm hoa hồng, hóa đơn (2 phút).
6. CTV: link giới thiệu, đăng ký, theo dõi kết quả (1 phút).
7. Báo cáo doanh thu, nhân sự, tiếp thị; sao lưu và khôi phục (1 phút).
8. Hạn chế và hướng phát triển (mục "Những việc cần máy chủ") (1 phút).

## Lưu ý khi dùng

- Hợp đồng mẫu có ngày tính theo hôm nay: một hợp đồng luôn sắp hết hạn (còn 20 ngày) và một hóa đơn tháng trước chưa thu, để thử ngay cảnh báo và công nợ.
- Nếu đã chạy bản trước, dữ liệu cũ được giữ và tự nâng cấp (có sao lưu trước). Muốn xem dữ liệu mẫu mới hoàn toàn, gõ `DB.reset()` trong Console.
- Địa chỉ, số điện thoại, email, tên miền trong dữ liệu mẫu và trang chính sách là giả để minh họa. Nội dung các trang chính sách mang tính tham khảo, cần điều chỉnh theo thực tế nếu vận hành thật.

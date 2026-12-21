# Hướng dẫn cài đặt từ đầu

Tài liệu này dành cho người mới: làm theo thứ tự từ bước 1 đến bước 8 là có landing page chạy thật, form gửi lead vào GoHighLevel (GHL).

```
Luồng đi api chính: Landing page (GitHub Pages) ──form──▶ Cloudflare Worker ──GHL API──▶ Contact + tag + note + opportunity
```

VỊ TRÍ ĐƯỜNG DẪN (PATH):
- **Landing page**: HTML/CSS/JS tĩnh trong `sites/`, mỗi thư mục là một link landing page riêng của brand.
- **Worker** (`worker/`): nhận form, giữ token GHL bí mật, gọi API GHL. Không bao giờ gọi API GHL trực tiếp từ trang web.

---

## 0. Cần chuẩn bị

| Thứ cần có | Dùng để |
|---|---|
| Quyền admin sub-account GHL | Tạo token, custom field, pipeline |
| Tài khoản Cloudflare (miễn phí) | Chạy Worker |
| Quyền ghi repo GitHub | Deploy landing page |
| Node.js 18+ và `git` | Chạy Worker ở máy, deploy |
| Python 3 | Chạy web server tạm ở máy để test trang |

```bash
git clone https://github.com/shanebenjamindev/renowned-ceramiccoating-ldp.git
cd renowned-ceramiccoating-ldp/worker
npm install
```

---

## 1. Chuẩn bị trong GHL

Làm trong đúng sub-account sẽ nhận lead.

### 1.1 Lấy Location ID

Mở sub-account, nhìn thanh địa chỉ: `app.gohighlevel.com/v2/location/<LOCATION_ID>/...`. Chuỗi sau `/location/` là Location ID. (mỗi sub-account có 1 LOCATION ID khác nhau)

### 1.2 Tạo token (Private Integration)

1. **Settings › Private Integrations › Create new integration**, đặt tên ví dụ `GHL-API-FORM`.

2. Chọn scope: **View Contacts**, **Edit Contacts**, **View Opportunities**, **Edit Opportunities**.
(Scope quyết định token được làm gì trong sub-account)

3. Copy token (dạng `pit-...`). Token chỉ hiện một lần. Giữ kín như mật khẩu: không gửi qua chat, không dán vào file nào trong `sites/`.

### 1.3 Tạo custom field cho contact

**Settings › Custom Fields**, tạo 3 field kiểu Contact với key đúng như sau (Worker ghi theo key):

| Tên hiển thị | Key |
|---|---|
| Year Make Model | `year_make_model` |
| Zip Code | `zip_code` |
| Preferred Date | `preferred_date` |

Sai key thì GHL bỏ qua giá trị mà không báo lỗi.

### 1.4 Cho phép một khách có nhiều opportunity

Mọi dịch vụ dùng chung một pipeline, nên phải bật cái này. Nếu không, khách đã đặt Ceramic Coating mà đặt thêm Mobile Detailing sẽ không có opportunity thứ hai.

**Settings › Objects › Opportunities** › bật **Allow Multiple Opportunities per Contact** › Save.

### 1.5 Ghi lại tên pipeline

Mở **Opportunities**, xem tên pipeline lead mới sẽ vào (vd. `Business | Lead Journey`). Chỉ cần tên: Worker tự tìm ID và đưa lead vào stage đầu tiên.

---

## 2. Điền cấu hình

### Link nào dán vào đâu

| Link | Ví dụ | Dán vào |
|---|---|---|
| Link landing page | `https://shanebenjamindev.github.io` | `ALLOWED_ORIGINS` trong `worker/wrangler.toml` (bước 2.1) |
| Link Worker (có sau bước 4) | `https://ghl-api-worker.abc.workers.dev` | `ENDPOINT` trong `sites/shared/js/quote-form.js` (bước 5) |

Link landing page chỉ lấy phần domain: có `https://`, không có `/` và đường dẫn phía sau.
Ví dụ trang là `https://shanebenjamindev.github.io/renowned-ceramiccoating-ldp/detailing/` thì chỉ điền `https://shanebenjamindev.github.io`.

### 2.1 File `worker/wrangler.toml`

Mở file, sửa các dòng sau:

| Dòng | Điền gì | Lấy ở đâu |
|---|---|---|
| `GHL_LOCATION_ID` | Location ID | Bước 1.1 |
| `ALLOWED_ORIGINS` | Domain landing page + `http://localhost:8000`, cách nhau bằng dấu phẩy | Bảng ở trên |
| `GHL_PIPELINE` | Tên pipeline, đúng như trong GHL | Bước 1.5 |
| `GHL_STAGE` | Tên stage cho lead mới. Để trống = stage đầu tiên | Tuỳ chọn |
| `SERVICE_PRICES` | Giá từng dịch vụ (tuỳ chọn) | Tên dịch vụ phải giống `data-service` trên form |

Ví dụ:

```toml
GHL_LOCATION_ID = "yH0VjT11xekklpjJVoSc"
ALLOWED_ORIGINS = "https://shanebenjamindev.github.io,http://localhost:8000"
GHL_PIPELINE = "Business | Lead Journey"
GHL_STAGE = ""
SERVICE_PRICES = '{"Ceramic Coating":900,"Mobile Detailing":150}'
```

File này không chứa token, được commit bình thường.

### 2.2 File `worker/.dev.vars` (token, chỉ dùng trên máy mình)

```bash
cd worker
cp .dev.vars.example .dev.vars
```

Mở `.dev.vars`, dán token: `GHL_TOKEN=pit-...`.

Không commit file này. Không dán token vào `.dev.vars.example`.

---

## 3. Test trên máy

1. Mở terminal thứ nhất, chạy Worker:
   ```bash
   cd worker && npm run dev
   ```
2. Mở terminal thứ hai, chạy landing page:
   ```bash
   python3 -m http.server 8000 --directory sites
   ```
3. Mở `http://localhost:8000/ceramic-coating/` và `http://localhost:8000/detailing/`, gửi mỗi form một lần.
   Tên bắt đầu bằng `dylanTestAPI`, mỗi lần dùng email và SĐT khác nhau.
4. Vào GHL kiểm tra contact mới có:
   - Tag `service:ceramic-coating` hoặc `service:mobile-detailing`
   - Một note ghi dịch vụ, xe, ngày
   - Một opportunity tên `<Dịch vụ> – <Tên> – <Ngày>` trong pipeline
5. Test xong, xoá contact và opportunity test trong GHL.

Terminal 1 in `Booking saved` là thành công. In `GHL error` hoặc `Opportunity error` thì xem bảng lỗi cuối trang.

---

## 4. Đưa Worker lên mạng (Cloudflare)

```bash
cd worker
npx wrangler login                 # đăng nhập Cloudflare trên trình duyệt
npx wrangler secret put GHL_TOKEN  # dán token khi được hỏi
npm run deploy
```

Lệnh cuối in ra **link Worker**, dạng `https://ghl-api-worker.<tai-khoan>.workers.dev`. Giữ link này cho bước 5.

Kiểm tra: mở `<link Worker>/health`, thấy `{"ok":true}` là chạy.

Sau này sửa `wrangler.toml` hoặc `src/index.js` thì chạy lại `npm run deploy`. Link không đổi.

---

## 5. Dán link Worker vào landing page

Mở `sites/shared/js/quote-form.js`, tìm dòng có `workers.dev`, thay bằng link Worker ở bước 4 và **thêm `/submit` ở cuối**:

```js
: 'https://ghl-api-worker.<tai-khoan>.workers.dev/submit';
```

Chỉ sửa một chỗ này. Mọi landing page dùng chung file này.

---

## 6. Đưa landing page lên mạng (GitHub Pages)

1. Chỉ làm lần đầu: repo GitHub › **Settings › Pages › Source** › chọn **GitHub Actions**.
2. Commit và push lên `main`.
3. Đợi tab **Actions** báo xong (khoảng 1 phút). Các link:
   - Ceramic Coating: `https://shanebenjamindev.github.io/renowned-ceramiccoating-ldp/ceramic-coating/`
   - Mobile Detailing: `https://shanebenjamindev.github.io/renowned-ceramiccoating-ldp/detailing/`
4. Gửi một form test `dylanTestAPI` trên link thật, kiểm tra trong GHL như bước 3.

---

## 7. Workflow trong GHL

Tạo workflow với trigger **Contact Tag › Tag added**, chọn tag:

- `web-lead`: mọi lead từ landing page
- `service:ceramic-coating`: chỉ lead Ceramic Coating
- `service:mobile-detailing`: chỉ lead Mobile Detailing

---

## 8. Thêm landing page mới

1. Tạo thư mục `sites/<ten-trang>/` (chữ thường, gạch nối). Tên này là đường dẫn URL.
2. Bên trong: `index.html`, `css/page.css`, `js/page.js`, `img/`.
3. Thêm vào `<head>` của `index.html`:
   ```html
   <link rel="stylesheet" href="../shared/css/quote-form.css">
   <script src="../shared/js/quote-form.js" defer></script>
   <script src="../shared/js/lazy-embed.js" defer></script>
   ```
4. Copy khối form `.ldp-qf` từ trang có sẵn, đổi tên dịch vụ: `data-service="Paint Correction"`.
5. Nếu muốn có giá: thêm dịch vụ vào `SERVICE_PRICES`, rồi `npm run deploy` trong `worker/`.
6. Push lên `main`.

Cùng domain GitHub Pages thì không cần sửa `ALLOWED_ORIGINS`. Domain mới thì thêm vào và `npm run deploy`.

---

## Bảo mật

- Token chỉ nằm ở 2 chỗ: `worker/.dev.vars` (máy mình) và Cloudflare (`wrangler secret put`).
- Repo public: trước khi commit, chạy `git status`, chắc chắn không có `.dev.vars`.
- Lộ token: vào GHL › Private Integrations, tạo lại token ngay, rồi chạy lại `npx wrangler secret put GHL_TOKEN`.

## Lỗi thường gặp

| Hiện tượng | Cách sửa |
|---|---|
| Form báo "couldn't send" | Kiểm tra link ở bước 5 (có `/submit` chưa), Worker đã deploy chưa |
| `Origin not allowed` | Thêm domain landing page vào `ALLOWED_ORIGINS`, rồi `npm run deploy` |
| `GHL error 401` | Token sai, hoặc chưa chạy `wrangler secret put GHL_TOKEN` |
| `not authorized for this scope` | Token thiếu scope, thêm ở bước 1.2 |
| Có contact, không có opportunity | Tên pipeline sai hoặc trống (bước 2.1); log ghi `Pipeline error` |
| `OPPORTUNITY_NO_DUPLICATE` | Chưa bật bước 1.4 |
| 3 custom field trống | Key sai so với bước 1.3 |

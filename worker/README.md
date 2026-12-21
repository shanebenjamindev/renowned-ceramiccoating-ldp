# GHL API Worker – nhận form từ nhiều website, lưu vào GoHighLevel (không dùng Inbound Webhook)

```
Website A ─┐
Website B ─┼─ POST /submit ─▶ Cloudflare Worker ─ API /contacts/upsert ─▶ GHL contact + tag "web-lead"
localhost ─┘                                                                   │
                                                          Workflow trigger "Contact Tag = web-lead"
                                                          (SMS, email, giao việc… tuỳ bạn)
```

Chi phí: API GHL không tính phí theo lượt (đã gồm trong gói). Cloudflare Workers miễn phí tới 100.000 request/ngày.

## Dữ liệu được lưu thế nào (khách hàng / dịch vụ)

| Cấp | Lưu ở đâu trong GHL | Ý nghĩa |
|-----|--------------------|---------|
| **Khách hàng** | 1 **Contact** duy nhất (upsert theo email/SĐT) | Cùng người đặt nhiều lần, từ nhiều site → vẫn 1 contact, không trùng |
| **Mỗi lần đặt** | 1 **Note** trên contact | Lưu đủ dịch vụ, xe, ngày, zip, ghi chú. Lần đặt cũ không bị mất |
| **Mỗi dịch vụ** | 1 **Opportunity** trong pipeline | Theo dõi riêng từng dịch vụ (trạng thái, giá trị, người phụ trách) |
| Lọc nhanh | Tag `service:full-detail`, `site:site-a.com`, `web-lead` | Lọc contact theo dịch vụ / website |
| Lần đặt gần nhất | Custom field Year Make Model / Zip Code / Preferred Date | Bị ghi đè mỗi lần đặt mới (xem lịch sử ở Note/Opportunity) |

Ví dụ: anh A đặt *Full Detail* hôm nay, tuần sau đặt *Ceramic Coating* cho xe khác →
1 contact "A", 2 note, 2 opportunity (mỗi cái đúng xe và ngày của lần đó).

---

## 1. Tạo token trong GHL

1. GHL → **Settings › Private Integrations** → **Create new integration**.
2. Đặt tên, ví dụ `Website Forms`.
3. Chọn scope: **`contacts.write`**, **`opportunities.write`**, **`opportunities.readonly`**.
4. Copy token (dạng `pit-...`). Token chỉ hiện một lần, giữ kín như mật khẩu.

## 1b. Pipeline (để mỗi dịch vụ thành 1 Opportunity)

Điền **tên** pipeline vào `GHL_PIPELINE` trong `wrangler.toml`, đúng như trong GHL › Opportunities.
Worker tự tìm ID và đưa lead vào stage đầu tiên (hoặc stage có tên trong `GHL_STAGE`).
Để trống thì Worker chỉ tạo contact + note.

## 2. Chạy ở máy (localhost)

```bash
npm install
cp .dev.vars.example .dev.vars     # rồi dán token vào .dev.vars
npm run dev                        # chạy ở http://localhost:8787
```

Mở **http://localhost:8787** → điền form demo → vào GHL › Contacts kiểm tra contact mới,
có tag `web-lead` và `site:localhost`, 3 trường Year Make Model / Zip Code / Preferred Date có dữ liệu.

Test bằng curl:

```bash
curl -X POST http://localhost:8787/submit \
  -H "Origin: http://localhost:3000" -H "Content-Type: application/json" \
  -d '{"name":"Test User","phone":"+84900000000","email":"test@example.com",
       "services":["Full Detail","Ceramic Coating"],
       "year_make_model":"2020 Toyota Camry","zip_code":"70000","preferred_date":"2026-12-25"}'
```

## 3. Deploy

```bash
npx wrangler login
npx wrangler secret put GHL_TOKEN   # dán token
npm run deploy                      # in ra https://ghl-api-worker.<tai-khoan>.workers.dev
npm run logs                        # xem log trực tiếp
```

## 4. Thêm website

1. Thêm domain vào `ALLOWED_ORIGINS` trong `wrangler.toml` (có `https://`, không có `/` cuối) → `npm run deploy`.
2. Trên website đó, copy form trong `public/form.html` và đổi:
   ```js
   const ENDPOINT = 'https://ghl-api-worker.<tai-khoan>.workers.dev/submit';
   ```

Mỗi contact được gắn `source` = domain và tag `site:<domain>` để phân biệt site.

## 5. Workflow trong GHL

Đổi trigger workflow từ **Inbound Webhook** (premium) sang **Contact Tag → Tag added → `web-lead`**.
Bước **Create contact** và **Webhook** không còn cần nữa vì Worker đã tạo contact và đã có sẵn dữ liệu.
Thay bằng các action bạn muốn GHL làm (gửi SMS/email, tạo opportunity, giao người phụ trách…).

## Các trường dữ liệu

| Ô form            | GHL                              |
|-------------------|----------------------------------|
| `name`            | First name + Last name + Full name |
| `service` (checkbox, nhiều) | Tag `service:...` + Note + 1 Opportunity/dịch vụ |
| `notes`           | Note trên contact                |
| `phone`           | Phone                            |
| `email`           | Email                            |
| `year_make_model` | `{{contact.year_make_model}}`    |
| `zip_code`        | `{{contact.zip_code}}`           |
| `preferred_date`  | `{{contact.preferred_date}}`     |
| `landing_page`    | Tag `lp:<slug>` + source `domain/<slug>` (tách nhiều landing page cùng domain) |

## Lỗi thường gặp

| Lỗi | Nguyên nhân / cách sửa |
|-----|------------------------|
| 403 `Origin not allowed` | Domain chưa có trong `ALLOWED_ORIGINS` |
| 502 + log `GHL error 401` | Token sai/hết hạn, hoặc chưa đặt `GHL_TOKEN` |
| 502 + log `GHL error 403` | Token thiếu scope `contacts.write` hoặc `opportunities.write` |
| Log `Pipeline error ... not found` | Tên `GHL_PIPELINE` / `GHL_STAGE` không khớp tên trong GHL |
| 502 + log `GHL error 422` | Dữ liệu sai định dạng (thường là số điện thoại); xem chi tiết trong log |
| Contact tạo được nhưng 3 custom field trống | GHL không nhận `key` → thay `key: '...'` bằng `id: '<field id>'` trong `src/index.js` (lấy ID ở Settings › Custom Fields) |
| 429 | Vượt giới hạn 100 request/10 giây; gần như không xảy ra với form |

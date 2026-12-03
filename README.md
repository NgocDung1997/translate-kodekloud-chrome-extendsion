# KodeKloud Dịch Song Ngữ / KodeKloud Bilingual Subtitles

> **[Tiếng Việt]** Tiện ích Chrome độc lập giúp bạn học các khóa **KodeKloud** (CKA, Kubernetes, Docker, Linux, Terraform, Ansible, DevOps, Cloud…) với **phụ đề song ngữ Anh – Việt** ngay trên khung video. Tiện ích dùng AI (**Google Gemini** mặc định miễn phí, hoặc **Claude**) kèm **bảng thuật ngữ Kubernetes/DevOps** để giữ chuẩn các thuật ngữ chuyên ngành (*Pod*, *Deployment*, *kube-apiserver*, *etcd*, *Ingress*, *RBAC*, *kubectl*, *Docker*, *systemd*…).
>
> **[English]** A standalone Chrome extension that displays **English – Vietnamese bilingual subtitles** directly on **KodeKloud** course videos (CKA, Kubernetes, Docker, Linux, Terraform, Ansible, DevOps, Cloud…). Powered by **Google Gemini** (free tier supported by default) or **Claude**, with built-in **Kubernetes & DevOps glossaries** so CLI commands and technical terms stay accurate.

---

## Phần 1: Hướng dẫn cài đặt cho người mới (Tiếng Việt)

> **Bạn KHÔNG cần biết lập trình hay gõ lệnh máy tính.** Mọi thứ đã được đóng gói sẵn — bạn chỉ cần trình duyệt **Google Chrome** (hoặc Microsoft Edge / Cốc Cốc) và làm theo 4 bước đơn giản sau (khoảng 5 phút).

### Bước 1: Lấy mã khóa API miễn phí từ Google (Gemini API Key)

*(Nếu bạn đã có sẵn Gemini API Key từ trước, bỏ qua bước này và dùng lại luôn key đó!)*

1. Mở trang **[Google AI Studio](https://aistudio.google.com/apikey)** và đăng nhập bằng tài khoản Gmail.
2. Bấm nút **Create API key** (Tạo khóa API) → chọn dự án có sẵn (hoặc tạo mới) → bấm **Create**.
3. Sao chép (Copy) đoạn mã bắt đầu bằng `AIza...` và giữ bí mật cho riêng bạn.

*(Nếu muốn dùng **Claude**, bạn lấy key `sk-ant-...` tại [console.anthropic.com](https://console.anthropic.com) rồi đổi nhà cung cấp ở Bước 3.)*

---

### Bước 2: Cài tiện ích vào Google Chrome

1. Mở trình duyệt **Google Chrome**.
2. Gõ dòng sau vào thanh địa chỉ rồi nhấn **Enter**:
   ```text
   chrome://extensions
   ```
3. Ở **góc trên bên phải**, gạt bật công tắc **Developer mode** *(Tiếng Việt: **Chế độ dành cho nhà phát triển**)*.
4. Ở **góc trên bên trái**, bấm nút **Load unpacked** *(Tiếng Việt: **Tải tiện ích đã giải nén**)*.
5. Trong cửa sổ chọn thư mục, chọn thẳng thư mục **`Translate Kodeklound`** này → bấm **Select Folder** (Chọn thư mục).
6. Khi thấy thẻ **KodeKloud Dịch Song Ngữ** hiện ra là bạn đã cài xong!

---

### Bước 3: Dán API Key vào trang Cài đặt

1. Tại trang `chrome://extensions`, trên thẻ **KodeKloud Dịch Song Ngữ**, bấm nút **Details** *(Tiếng Việt: **Chi tiết**)*.
2. Cuộn xuống, bấm dòng **Extension options** *(Tiếng Việt: **Tùy chọn tiện ích**)*.
3. Trong trang Cài đặt:
   - Mục **Nhà cung cấp AI**: giữ mặc định **Google Gemini**.
   - Ô **Gemini API Key**: dán mã `AIza...` của bạn.
   - Mục **Model dịch mặc định**: giữ mặc định **`gemini-4-hydrogen`** *(hoặc bấm **Tải danh sách model từ key** để chọn `gemini-3.8-flash` / `gemini-3.5-flash-lite` nếu muốn dịch cực nhanh)*.
4. Bấm nút **Kiểm tra key** → chờ dòng chữ xanh **"Kết nối thành công…"**.
5. Cuộn xuống cuối trang, bấm **Lưu cài đặt**.

---

### Bước 4: Mở KodeKloud và học ngay

1. Mở bài giảng video bất kỳ trên **[app.kodekloud.com](https://app.kodekloud.com)** (đã đăng nhập tài khoản học của bạn).
2. Nhấn **`F5`** tải lại trang.
3. **Tắt phụ đề gốc của video** (nút **CC** ở góc dưới video → chọn **None / Off**) để không bị hai lớp chữ đè lên nhau.
   - *Mẹo:* Nếu bài học nào tiện ích báo *"Chưa thấy phụ đề tiếng Anh"*, bạn chỉ cần bấm bật CC → chọn **English** một lần để video tải phụ đề về, rồi tắt CC gốc đi và bấm **Dịch lại bài này**.
4. Chờ vài giây để tiến độ dịch đạt `100%` — phụ đề song ngữ Anh – Việt sẽ chạy khớp video (kể cả khi tua nhanh hay xem **Toàn màn hình**).
   - Mỗi bài chỉ cần dịch **1 lần duy nhất**; lần sau mở lại sẽ hiện ngay từ bộ nhớ đệm trên máy.

### Cách dùng nhanh khi đang xem video

| Thao tác | Cách làm |
|---|---|
| **Đổi chế độ phụ đề** *(Song ngữ → Chỉ tiếng Việt → Tắt)* | Nhấn phím **`Alt + V`** hoặc bấm nút ở góc trên bên phải video |
| **Chỉnh cỡ chữ to/nhỏ, vị trí cao/thấp** | Bấm nút **Cài đặt** ở góc trên bên phải video → kéo thanh trượt (áp dụng ngay lập tức) |
| **Dịch lại bài đang xem** | Bấm nút **Dịch lại bài này** ở góc trên bên phải video |
| **Xem toàn màn hình (Fullscreen)** | Bấm nút phóng to video bình thường — phụ đề tự đi theo |

### Xử lý nhanh vài thông báo hay gặp

- **"API key không hợp lệ (401/403)"**: Kiểm tra lại key đã dán (tránh khoảng trắng thừa) và nhớ bấm **Lưu cài đặt**.
- **"Không tìm thấy model (404)"**: Mở **Cài đặt** → bấm **Tải danh sách model từ key** → chọn model hiện ra trong danh sách → **Lưu cài đặt**.
- **"Gemini đang bận (503)"**: Máy chủ Google đang quá tải tạm thời. Tiện ích sẽ **tự thử lại và tự chuyển sang model dự phòng** (`gemini-3.8-flash` / `gemini-3.5-flash-lite`). Nếu muốn không phải đợi trong giờ cao điểm, bạn có thể chọn sẵn `gemini-3.8-flash` trong **Cài đặt**.
- **"Chạm giới hạn miễn phí (429)"**: Đợi khoảng 1 phút rồi bấm **Dịch lại bài này**.

---

## Part 2: Beginner Setup Guide (English)

> **No coding or IT skills needed.** Everything is pre-built — you only need **Google Chrome** (or Microsoft Edge / Brave) and 4 easy steps (~5 minutes).

### Step 1: Get a Free Google Gemini API Key

*(Already have a Gemini API key? Skip this step and reuse the same key!)*

1. Visit **[Google AI Studio](https://aistudio.google.com/apikey)** and sign in with your Google account.
2. Click **Create API key**, pick an existing project (or create a new one), and click **Create**.
3. Copy the key starting with `AIza...` and keep it private.

*(Prefer **Claude**? Get a key at [console.anthropic.com](https://console.anthropic.com) and switch the provider in Step 3.)*

---

### Step 2: Install the Extension in Google Chrome

1. Open **Google Chrome**.
2. Type `chrome://extensions` into the address bar and press **Enter**.
3. Switch ON **Developer mode** (top-right corner).
4. Click **Load unpacked** (top-left corner).
5. Select this **`Translate Kodeklound`** folder and click **Select Folder**.
6. **KodeKloud Dịch Song Ngữ** will appear in your Chrome extensions list.

---

### Step 3: Add Your API Key in Options

1. On `chrome://extensions`, click **Details** on the **KodeKloud Dịch Song Ngữ** card.
2. Scroll down and click **Extension options**.
3. In the Settings page:
   - **AI Provider:** Keep **Google Gemini** (default).
   - **Gemini API Key:** Paste your `AIza...` key.
   - **Default Model:** Keep **`gemini-4-hydrogen`** *(or click **Tải danh sách model từ key** to load all live models available for your key)*.
4. Click **Kiểm tra key** (Test Key) until you see the green success message.
5. Scroll down and click **Lưu cài đặt** (Save Settings).

---

### Step 4: Learn on KodeKloud with Bilingual Subtitles

1. Open any video lesson on **[app.kodekloud.com](https://app.kodekloud.com)** while logged in.
2. Reload the page (**`F5`**).
3. Turn **Off** the player's built-in **CC** captions so they don't overlap with the bilingual overlay.
   - *Tip:* If a lesson says *"Chưa thấy phụ đề tiếng Anh"* (No English captions found yet), toggle **CC → English** once so the Vimeo player loads the subtitle file, then turn CC off and click **Dịch lại bài này**.
4. Wait a few seconds for translation to hit `100%`. Subtitles sync automatically across playback, seeking, and **Fullscreen**, and are cached locally in IndexedDB for instant loading next time.

### Quick Controls

- **`Alt + V`** (or top-right video pill): Cycle **Bilingual (EN + VI) → Vietnamese Only → Off**.
- **Cài đặt (Settings):** Change font size, subtitle height, glossary topics, or clear cache live.
- **Dịch lại bài này (Retranslate):** Clear cache for the current lesson and retranslate.

### Quick Troubleshooting

- **401 / 403 Invalid Key:** Check that your key has no extra spaces and click **Lưu cài đặt** (Save).
- **404 Model Not Found:** Open Options → click **Tải danh sách model từ key** → select an active model → Save.
- **503 High Demand:** Google's server is temporarily overloaded. The extension automatically retries and falls back to `gemini-3.8-flash` / `gemini-3.5-flash-lite`.
- **429 Quota Limit:** Wait ~1 minute and click **Dịch lại bài này**.

---

## Thông tin kỹ thuật / Developer Info

*(Dành cho người muốn chỉnh sửa mã nguồn hoặc bổ sung bảng thuật ngữ `glossary/*.json` — người dùng thông thường không cần chạy các lệnh này.)*

- **Bảng thuật ngữ tích hợp (`glossary/`):** `common-it.json`, `kubernetes.json`, `devops-linux.json`, `cloud.json`.
- **Cơ chế lấy phụ đề:** Hoạt động kết hợp trên trang `app.kodekloud.com/learn/*` và khung video nhúng `player.vimeo.com/video/*` (trích xuất 3 lớp: `<track>`, `text_tracks` JSON của Vimeo, và `chrome.webRequest`).
- **Build & Test (Node.js ≥ 20):**
  ```powershell
  cd "e:\Study\Tiếng Anh\Translate Kodeklound"
  npm.cmd install
  npm.cmd run build
  npm.cmd test
  ```

> **Lưu ý bản quyền & bảo mật / Privacy & Personal Use:** Chỉ dùng cho mục đích học cá nhân; không chia sẻ phụ đề hay bản dịch ra ngoài. API key chỉ lưu cục bộ trong `chrome.storage.local` trên máy tính của bạn.

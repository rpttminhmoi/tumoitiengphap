# Hướng Dẫn Sử Dụng: Vocabulaire B2 Studio Pro 🇫🇷

Ứng dụng web ôn luyện chuyên sâu **721 từ vựng và cụm từ tiếng Pháp B2** trích xuất từ file [tumoi.docx](file:///d:/tieng%20phap%20b2/tumoi.docx) và bổ sung mở rộng, tích hợp 9 chế độ học tập và hệ thống gamification tính điểm kinh nghiệm (XP), chuỗi ngày học (Streak), và Hộp ghi nhớ Leitner.

---

## 🚀 Cách Mở Ứng Dụng

1. **Cách 1 (Nhanh nhất & Chạy Offline 100%):** Nhấp đúp vào file [chay_ung_dung.bat](file:///d:/tieng%20phap%20b2/kiemtratumoi/chay_ung_dung.bat) hoặc [index.html](file:///d:/tieng%20phap%20b2/kiemtratumoi/index.html).
2. **Cách 2 (Qua máy chủ nội bộ):** Truy cập tại địa chỉ: [http://localhost:8080/kiemtratumoi/](http://localhost:8080/kiemtratumoi/)

---

## 🌟 9 Chế Độ Học Tập Toàn Diện

### 1. 📊 Tổng Quan & Phân Tích (Dashboard)
- **Vòng tròn tiến độ %** làm chủ từ vựng toàn bộ 721 từ.
- **Hệ thống Hộp Ghi Nhớ Leitner (Spaced Repetition):**
  - *Hộp 1 (Mới học/Quên):* Cần ôn mỗi ngày.
  - *Hộp 2 (Nhớ tạm thời):* Đã đúng 1 lần (Ôn sau 3 ngày).
  - *Hộp 3 (Nhớ tốt):* Đã đúng 2 lần (Ôn sau 7 ngày).
  - *Hộp 4 (Khắc cốt ghi tâm):* Thuộc tuyệt đối thành thạo.
- **Tiến độ chi tiết theo 16 chủ đề:** Nhấp vào từng chủ đề để ôn Flashcard ngay lập tức.
- **Sao lưu & Phục hồi:** Xuất và nhập dữ liệu tiến độ (JSON) bất kỳ lúc nào.

### 2. 🎴 Flashcard 3D Thông Minh (Thẻ Ghi Nhớ)
- **Lật thẻ 3D đa chiều:** Bấm vào thẻ hoặc phím **Space** để lật giữa tiếng Pháp và tiếng Việt.
- **Phát âm chuẩn tiếng Pháp (Web Speech API):** Bấm loa hoặc phím **S**.
- **Đánh giá mức độ nhớ:**
  - `1`: Cần ôn lại (❌ Chưa nhớ)
  - `2`: Đang nhớ (🤔)
  - `3`: Đã thuộc thành thạo (✅ +5 XP)
- **Chế độ tự động chạy (Auto-play):** Tự động lật và chuyển từ mỗi 3 giây rảnh tay.
- **Đổi chiều lật:** Học `Pháp ➔ Việt` hoặc `Việt ➔ Pháp`.

### 3. 🎯 Trắc Nghiệm Phản Xạ (Quiz Challenge)
- Tùy chỉnh câu hỏi: 10 câu, 20 câu, 40 câu hoặc toàn bộ chủ đề.
- Đồng hồ đếm ngược (10s, 15s hoặc không giới hạn thời gian).
- Tính chuỗi đúng liên tiếp (Streak) kèm hiệu ứng âm thanh sống động.
- Nút **"Ôn lại các câu sai"** để thi lại chỉ các câu chưa trả lời đúng.

### 4. 🎧 Luyện Nghe Phản Xạ Âm Thanh (Compréhension Orale) — *MỚI*
- Phát âm thanh từ vựng tiếng Pháp kèm hiệu ứng sóng âm nhạc (Audio waves).
- Nút nghe bình thường (1.0x) và **nút nghe chậm (0.6x)** giúp nhận biết rõ từng âm tiết tiếng Pháp.
- Chọn nghĩa tiếng Việt chính xác dựa hoàn toàn vào việc lắng nghe.

### 5. ✍️ Luyện Gõ & Chính Tả (Dictée & Spelling)
- Hiển thị nghĩa tiếng Việt, gõ chính xác từ vựng tiếng Pháp.
- **Thanh ký tự đặc biệt tiếng Pháp:** Tích hợp sẵn `é`, `è`, `ê`, `ë`, `à`, `â`, `ù`, `û`, `ç`, `î`, `ï`, `ô`, `œ`, `æ` để bấm trực tiếp mà không cần cài bàn phím tiếng Pháp.
### 5. ✍️ Luyện Gõ & Dictée Nghe Chép Chính Tả (Pro Keyboard Studio) — *NÂNG CẤP MẠNH MẼ*
- **Thao tác 100% bằng bàn phím (Zero-Mouse):** Toàn bộ thao tác kiểm tra, gợi ý, nghe lại, hiện đáp án, bỏ qua hay chuyển từ đều thực hiện tức thì trên bàn phím ngay khi con trỏ đang ở trong ô nhập!
- **2 Chế độ chuyên biệt:**
  - `✍️ Nhìn nghĩa gõ từ`: Chế độ luyện viết từ vựng tiêu chuẩn.
  - `🎧 Dictée thuần túy (Ẩn nghĩa)`: Tự động che mờ nghĩa tiếng Việt và tự động phát âm thanh khi vào câu mới. Bạn luyện nghe và chép chính tả như người bản xứ! Bấm `Ctrl + M` để hé lộ nghĩa khi cần.
- **⚡ Tự động sửa dấu thông minh (Smart Accents on Typing):** Gõ phím tiếng Anh thông thường tự biến đổi thành ký tự tiếng Pháp:
  - `e'` hoặc `e1` ➔ `é`
  - `e`` hoặc `e2` ➔ `è`
  - `e^` hoặc `e3` ➔ `ê`
  - `c,` hoặc `c5` ➔ `ç`
  - `a`` ➔ `à`, `u`` ➔ `ù`, `i^` ➔ `î`, `o^` ➔ `ô`...
- **🔤 Chấm dấu linh hoạt (Lenient Toggle):** Có thể bật tùy chọn chấp nhận từ gõ không dấu (ví dụ `vetement` thay cho `vêtement`) kèm lời nhắc nhẹ.
- **🧩 Gợi ý chữ cái tăng dần (Progressive Hints):** Mỗi lần bấm `Tab`, hệ thống sẽ hé lộ thêm 1 chữ cái kế tiếp (`b _ _ _` ➔ `b o _ _`).
- **🔁 Hàng đợi ôn lại (Mistake Queue):** Bất kỳ từ nào bị gõ sai hoặc bỏ qua sẽ tự động được đưa vào hàng đợi để xuất hiện lại cho bạn phục thù cho đến khi gõ đúng!

---

### 6. ⚡ Đua Tốc Độ 60 Giây (Speed Sprint) — *MỚI*
- Thử thách phản xạ sinh tồn trong 60 giây.
- Xuất hiện câu hỏi nhanh: *"Từ tiếng Pháp này có đúng nghĩa hiển thị không?"*
- Chọn **ĐÚNG (Vrai)** hoặc **SAI (Faux)** bằng nút bấm hoặc phím tắt `A`/`D` (hoặc `←`/`→`).
- Hệ số nhân điểm combo x1, x2, x3, x4 và lưu kỷ lục điểm cao nhất (High Score).

### 7. 🔤 Thử Thách Đảo Chữ (Scramble Anagram) — *MỚI*
- Từ tiếng Pháp được xáo trộn thành các ô chữ cái rời rạc.
- Nhấp chọn các chữ cái để xếp thành từ vựng hoàn chỉnh theo nghĩa tiếng Việt gợi ý.
- Rèn luyện trí nhớ cấu trúc chữ và chính tả sâu sắc.

### 8. 🧩 Mini-game Nối Từ (Matching Pairs)
- Bảng 12 thẻ ghép đôi (6 từ Pháp và 6 nghĩa Việt).
- Ghép các cặp tương ứng để ăn điểm và kích hoạt phản xạ thị giác.

### 9. 📖 Tra Cứu, Sổ Tay & In Ấn (Explorer & PDF Cheat Sheet)
- Tìm kiếm tức thời cả tiếng Pháp lẫn tiếng Việt.
- Lọc theo từ đã thuộc, đang học, chưa học hoặc từ gắn sao yêu thích (⭐).
- **In / Xuất PDF (Cheat Sheet):** Bấm nút **🖨️ In từ vựng (PDF)** tại tab **Tra cứu** để xem trước và in bảng từ vựng sạch đẹp theo từng chủ đề hoặc toàn bộ 721 từ.

---

## 🏆 Hệ Thống Cấp Độ & Điểm Kinh Nghiệm (XP)

- Mỗi hành động học tập đều tích lũy XP:
  - Ôn Flashcard thành công: **+5 XP**
  - Trả lời đúng Trắc nghiệm: **+10 XP**
  - Trả lời đúng Luyện nghe: **+12 XP**
  - Gõ đúng Chính tả: **+15 XP**
  - Ghép đúng Đảo chữ Scramble: **+20 XP**
  - Hoàn thành ván Nối từ: **+30 XP**
- **Cấp bậc danh hiệu:**
  - `Lv.1` (0 - 100 XP): Học viên tập sự
  - `Lv.2` (100 - 250 XP): Sơ cấp A2
  - `Lv.3` (250 - 500 XP): Trung cấp B1
  - `Lv.4` (500 - 900 XP): Bứt phá B2
  - `Lv.5` (900 - 1500 XP): Cao cấp B2+
  - `Lv.6` (1500+ XP): Bậc thầy Tiếng Pháp 👑
- **Chuỗi ngày học liên tục (🔥 Streak):** Tự động duy trì và tăng lên mỗi ngày bạn vào ôn tập.

---

## ⌨️ Bảng Phím Tắt Tốc Độ Cao (Không Cần Dùng Chuột)

### ✍️ Trong Chế Độ Luyện Gõ & Dictée:
| Phím tắt | Tác vụ | Mô tả chi tiết |
| :--- | :--- | :--- |
| <kbd>Enter</kbd> | **Kiểm tra / Sang từ tiếp** | Gõ xong bấm `Enter` để chấm. Nếu đã chấm xong/hiện đáp án, bấm tiếp `Enter` sẽ tự động nhảy sang từ tiếp theo ngay lập tức! |
| <kbd>Ctrl</kbd> + <kbd>Enter</kbd> | **Hiện đáp án ngay** | Hiện từ tiếng Pháp chính xác mà không cần gõ, tự động lưu vào hàng đợi để ôn lại sau. |
| <kbd>Tab</kbd> | **Gợi ý chữ cái (+Hint)** | Mở hé lộ thêm 1 chữ cái kế tiếp trong từ (`b _ _ _` ➔ `b o _ _`). |
| <kbd>Ctrl</kbd> + <kbd>Space</kbd> (hoặc <kbd>F3</kbd>) | **Nghe lại âm thanh** | Phát lại phát âm chuẩn tiếng Pháp tốc độ bình thường (1.0x). |
| <kbd>F4</kbd> (hoặc <kbd>Ctrl+Shift+Space</kbd>) | **Nghe chậm (0.6x)** | Phát lại phát âm chậm rãi để nhận biết rõ từng âm tiết tiếng Pháp. |
| <kbd>Esc</kbd> (hoặc <kbd>Alt+→</kbd>) | **Bỏ qua câu này** | Bỏ qua và chuyển sang từ tiếp, đưa từ vào hàng đợi ôn lại. |
| <kbd>Ctrl</kbd> + <kbd>M</kbd> | **Ẩn / Hiện nghĩa tiếng Việt** | Bật/tắt che mờ nghĩa tiếng Việt trong chế độ nghe chép Dictée. |
| <kbd>F8</kbd> (hoặc <kbd>Alt+S</kbd>) | **Xáo trộn ngẫu nhiên từ** | Xáo trộn ngẫu nhiên thứ tự các từ trong chủ đề để ôn tập phản xạ không theo thứ tự cố định. |

### 🎴 Trong Các Chế Độ Khác:
| Chế độ | Phím tắt | Tác vụ |
| :--- | :--- | :--- |
| **Flashcard** | `Space` | Lật mặt trước / mặt sau của thẻ |
| **Flashcard** | `←` / `→` | Chuyển thẻ trước / sau |
| **Flashcard** | `1` / `2` / `3` | Đánh giá nhớ: Chưa nhớ / Đang nhớ / Đã thuộc |
| **Flashcard** | `S` | Nghe phát âm tiếng Pháp |
| **Speed Sprint** | `A` hoặc `←` | Chọn **SAI (Faux)** |
| **Speed Sprint** | `D` hoặc `→` | Chọn **ĐÚNG (Vrai)** |

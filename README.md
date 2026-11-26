# Vocabulaire B2 Studio 🇫🇷

Ứng dụng web (PWA) ôn luyện **721 từ vựng và cụm từ tiếng Pháp trình độ B2** thuộc **16 chuyên đề**, hỗ trợ cả máy tính (thao tác bàn phím tốc độ cao) lẫn điện thoại iPhone/Android (cảm ứng & cài đặt offline).

Xem hướng dẫn chi tiết các chế độ học và phím tắt tại [HUONG_DAN_SU_DUNG.md](HUONG_DAN_SU_DUNG.md).

---

## ✨ Tính năng chính

- **9 chế độ học tập:** Luyện gõ & Dictée nghe chép chính tả, Flashcard 3D (lật thẻ + vuốt ngang trên mobile), Trắc nghiệm phản xạ, Luyện nghe (1.0x & 0.6x), Đua tốc độ 60 giây, Đảo chữ Scramble, Nối từ, Tra cứu & In bảng từ vựng PDF, Dashboard tiến độ.
- **Hệ thống ghi nhớ & Gamification:** Hộp ghi nhớ Leitner 4 cấp độ, tính XP, thăng cấp, chuỗi ngày học (Streak) và lưu tiến độ cục bộ (`localStorage`) kèm xuất/nhập JSON.
- **Phát âm & Gõ tiếng Pháp thông minh:** Tích hợp Web Speech API (`fr-FR`), tự sửa dấu (`e'` ➔ `é`, `c,` ➔ `ç`), chuẩn hóa dấu nháy cong trên bàn phím iOS và hỗ trợ biến thể giống đực/giống cái.
- **PWA Offline & Tối ưu iPhone:** Cài trực tiếp ra màn hình chính iOS/Android qua Safari/Chrome để mở toàn màn hình và học không cần mạng.

---

## 📁 Cấu trúc dự án

```text
.
├── index.html            # Giao diện chính của ứng dụng web
├── style.css             # Hệ thống giao diện Sáng/Tối & Responsive cho iPhone/Mobile
├── app.js                # Logic 9 chế độ học, Leitner, TTS, XP & PWA
├── vocab_data.js         # Kho dữ liệu 721 từ vựng (nạp trực tiếp cho cả chế độ offline)
├── vocab_data.json       # Dữ liệu từ vựng chuẩn JSON
├── extract_vocab.py      # Script Python trích xuất từ vựng từ file .docx nguồn
├── manifest.json         # Cấu hình Web App Manifest (PWA)
├── sw.js                 # Service Worker lưu cache để học offline
├── icon-192.png          # Biểu tượng ứng dụng 192x192
├── icon-512.png          # Biểu tượng ứng dụng 512x512
├── mo_tren_iphone.py     # Máy chủ HTTP nội bộ hiển thị mã QR kết nối iPhone qua Wi-Fi
├── mo_tren_iphone.bat    # Lối tắt Windows khởi chạy máy chủ kết nối iPhone
├── chay_ung_dung.bat     # Lối tắt mở nhanh trên trình duyệt máy tính
└── HUONG_DAN_SU_DUNG.md  # Tài liệu hướng dẫn sử dụng chi tiết
```

---

## 🚀 Cách sử dụng

### 1. Chạy trên máy tính
- Mở trực tiếp [index.html](index.html) hoặc chạy [chay_ung_dung.bat](chay_ung_dung.bat).

### 2. Chạy trên iPhone qua Wi-Fi nội bộ
Yêu cầu máy tính cài Python 3 và bắt chung mạng Wi-Fi với iPhone:
```bash
python mo_tren_iphone.py
```
Hoặc nhấp đúp `mo_tren_iphone.bat`, sau đó dùng Camera iPhone quét mã QR hiện trên màn hình và chọn **Chia sẻ ➔ Thêm vào MH chính** trong Safari.

### 3. Deploy miễn phí lên GitHub Pages (Dùng mọi lúc mọi nơi)
1. Push repository lên GitHub.
2. Vào **Settings ➔ Pages**.
3. Tại mục **Build and deployment**, chọn **Deploy from a branch** ➔ Branch `main` / `/ (root)` ➔ **Save**.
4. Mở đường dẫn `https://<username>.github.io/<repo-name>/` trên Safari iPhone và thêm vào màn hình chính.

# Đặt xuống: Cầm lâu mới nặng

Trang web cộng đồng về sức khỏe tinh thần cho người đi làm (dự án sinh viên Trường ĐH KHXH&NV, ĐHQG-HCM).

- `index.html`: trang chính. `kien-thuc.html`: sổ tay kiến thức.
- `tam-su.html`: diễn đàn Tâm sự. `duyet.html`: trang của nhóm để đọc và duyệt bài.
- `man-chieu.html`: màn chiếu kệ ly chung, mở trên máy trình bày. `ke-ly.html`: trang người xem mở sau khi quét mã QR.
- `netlify/functions/ly.mjs`: lưu các ly bằng Netlify Blobs. Kệ ly chung chỉ chạy khi web nằm trên Netlify. Không lưu tên hay chữ người dùng gõ.
- `netlify/functions/tam-su.mjs`: lưu bài và bình luận, chỉ hiện sau khi nhóm duyệt. Cần đặt biến môi trường `MA_DUYET` (ít nhất 10 ký tự) trong Netlify. Đừng ghi mã này vào repo.
- Minh họa: Open Peeps (CC0). Thang đo: WHO-5, © WHO 2024, CC BY-NC-SA 3.0 IGO. Mã QR: qrcode-generator (MIT).
- Số đường dây hỗ trợ lấy từ findahelpline.com (kiểm tra 12/2026), nên xem lại trước khi in ấn.

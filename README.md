# Rubik Keys

Trang web giải Rubik 3×3 bằng bàn phím, giao diện lấy cảm hứng từ **csTimer.net** (nền xanh lá, khung hồng, đồng hồ LCD, scramble bar, session ở cột trái), chạy hoàn toàn offline, không dependency, không gọi mạng.

## Phím mặc định — giống hệt virtual cube của csTimer.net

| Mặt | Thuận | Ngược |
|---|---|---|
| U | `J` | `F` |
| D | `S` | `L` |
| L | `D` | `E` |
| R | `I` | `K` |
| F | `H` | `G` |
| B | `W` | `O` |

- Bấm cùng phím **2 lần** = xoay 180°.
- `N` = scramble mới, `Backspace` / `Ctrl+Z` = hoàn tác, `Esc` = đóng cài đặt.

## Tính năng

- Cube 3D vẽ bằng canvas, xoay bằng phím có animation; kéo chuột để xoay mặt / quay góc nhìn / zoom.
- Thanh **Xem mặt**: `3D`, `U`, `D`, `L`, `R`, `F`, `B` để nhìn thẳng từng mặt.
- **Cài đặt phím**: gán lại bất kỳ phím nào cho 12 move, tự gỡ phím cũ nếu trùng, khôi phục mặc định csTimer, lưu trong localStorage.
- **Session** giống csTimer: current / best / mean, số lần giải, lịch sử từng lần giải; lưu localStorage.
- **Ghi data mỗi lần giải kiểu csTimer.net** (`[timeArray, scramble, comment, date, extra]`): thời gian, scramble, chuỗi nước đi, **phím đã bấm + thời điểm bấm (ms)**, puzzle `333`. Bấm vào một dòng lịch sử để xem chi tiết đầy đủ (kể cả JSON).
- **Xuất / nhập JSON tương thích csTimer.net** (session1...) để mang dữ liệu sang csTimer.net hoặc sao lưu; nút xoá lịch sử giải. Dữ liệu cũ `rubik-keyboard.solves.v1` tự động được chuyển sang định dạng mới.
- Scramble 20 move, đồng hồ LCD tự chạy khi xoay bước đầu và dừng khi giải xong (có thể tắt).
- 2 giao diện: **csTimer hồng / xanh lá** và **csTimer cổ điển xanh dương / xanh lá**.
- Chọn màu cube: Classic, csTimer Classic, Pastel, Neon, Colorblind, Ocean và **tùy chỉnh màu từng mặt**.
- Hiệu ứng nổ hạt khi giải xong.

## Chạy

Mở trực tiếp `index.html` trong trình duyệt, hoặc:

```bash
python3 -m http.server 8123
```

rồi vào <http://127.0.0.1:8123/>.

## Cấu trúc

- `index.html` — giao diện kiểu csTimer
- `css/style.css` — style + 2 theme
- `js/cube.js` — mô hình cube 3×3
- `js/renderer.js` — vẽ canvas 3D + kéo chuột
- `js/lcd.js` — đồng hồ 7 đoạn
- `js/app.js` — phím tắt, cài đặt, timer, scramble, session

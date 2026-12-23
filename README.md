# Rubik Keys

Trang web giải Rubik 3×3 bằng bàn phím, giao diện tiếng Việt, chạy hoàn toàn offline (không dependency, không gọi mạng).

- Cube 3D vẽ bằng canvas, xoay được bằng bàn phím hoặc kéo chuột.
- Bố cục phím mặc định **giống hệt virtual cube của csTimer.net**:
  - `U` = `J`, `U'` = `F`
  - `D` = `S`, `D'` = `L`
  - `L` = `D`, `L'` = `E`
  - `R` = `I`, `R'` = `K`
  - `F` = `H`, `F'` = `G`
  - `B` = `W`, `B'` = `O`
- Bấm cùng phím 2 lần = xoay 180°.
- Cài đặt phím: đổi bất kỳ phím nào cho 12 move, cảnh báo trùng phím, lưu localStorage, khôi phục mặc định csTimer.
- Scramble 20 move (phím `N`), hoàn tác (`Backspace` / `Ctrl+Z`), đồng hồ tự chạy/dừng, hiệu ứng khi giải xong, 5 bộ màu cube.

## Chạy

Mở trực tiếp `index.html` trong trình duyệt, hoặc:

```bash
python3 -m http.server 8123
```

rồi vào <http://127.0.0.1:8123/>.

## Cấu trúc

- `index.html` — giao diện
- `css/style.css` — style
- `js/cube.js` — mô hình cube 3×3
- `js/renderer.js` — vẽ canvas 3D + kéo chuột
- `js/lcd.js` — đồng hồ 7 đoạn
- `js/app.js` — phím tắt, cài đặt, timer, scramble

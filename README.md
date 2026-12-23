# Stockfish Game Review (Chrome extension)

Phân tích ván đã đấu trên chess.com theo kiểu Game Review, dùng Stockfish 19 local (thư mục `stockfish/`).
Chỉ hỗ trợ **Linux x86-64 + Google Chrome**.

## Cài đặt
1. Đăng ký native host cho Chrome, không cần script: copy `host/com.chessreview.stockfish.json` vào `~/.config/google-chrome/NativeMessagingHosts/` (tạo thư mục nếu chưa có). Nếu repo nằm ở chỗ khác, sửa `path` trong file đó thành đường dẫn tuyệt đối tới `host/host.js` và `chmod +x host/host.js`.
2. Chrome → `chrome://extensions` → bật Developer mode → **Load unpacked** → chọn thư mục `extension/`.
   Extension ID cố định là `hpihonfpekjfimkgmoiplehoncckkkfg` (từ `manifest.json` `"key"`); nếu đổi key, sửa `allowed_origins` trong file host manifest.
3. Muốn dùng binary khác: sửa `host/config.json` (đường dẫn tuyệt đối, hoặc tương đối so với `host/`), rồi bấm **Phân tích lại** cho ván đã lưu.

## Dùng
Một trang duy nhất (bấm biểu tượng extension, hoặc bấm thông báo): bàn cờ, nhãn nước đi, accuracy, đồ thị, key moments, Coach, Retry, Explore.
- Nhập **tên chess.com** ở góc trên trái. Extension kiểm tra archive công khai của bạn mỗi 30 giây; khi có ván mới kết thúc,
  Chrome hiện thông báo ("Thắng · vs …"), bấm vào là mở phân tích. Tick **tự mở** để mở thẳng phân tích, không cần thông báo.
  (Chỉ ván đã vào archive mới được thấy, nên ván đang chơi không bao giờ bị đọc.)
- Nút **↻** cạnh ô tên: tải lại danh sách ván mới nhất.
- Tab **Ván đấu**: chọn một ván cũ, hoặc dán PGN.
- Tab **Tham số**: toàn bộ option UCI của binary + giới hạn tìm kiếm, MultiPV, ngưỡng phân loại, nguồn win%, hệ số accuracy; preset Fast / Balanced / Deep.
  `Threads` là tổng số luồng CPU: khi phân tích ván theo `depth`/`nodes`, mỗi luồng chạy một Stockfish riêng cho một thế cờ (Hash chia đều); `movetime` dùng một engine với tất cả luồng.
- Kết quả được lưu 20 ván gần nhất (cùng ván + cùng tham số thì mở lại ngay); **Phân tích lại** luôn tính lại từ đầu.

## Giới hạn (có chủ đích)
- Không khớp số liệu chess.com 100%: accuracy theo công thức lichess; Brilliant/Great là heuristic; Coach là văn bản theo mẫu; rating ván chỉ là ước tính.
- Không hỗ trợ ván đang diễn ra; không hỗ trợ biến thể (chess960...).
- Chỉ Chrome trên Linux (binary Stockfish đi kèm là Linux).

## Phát triển
- `npm test` — test logic thuần + host với binary thật.
- `node scripts/e2e.mjs <scenario.mjs>` — chạy Chrome headless nạp extension qua CDP (công cụ kiểm tay, không nằm trong `npm test`).
  Kịch bản có sẵn: `node scripts/e2e.mjs scripts/e2e-engine.mjs` (Explore, Retry, preset, Phân tích lại dùng chung engine).
- `node scripts/build-openings.js` — tải lại dữ liệu khai cuộc từ lichess-org/chess-openings (CC0).
# ChessAnalyzer
# ChessAnalyzer

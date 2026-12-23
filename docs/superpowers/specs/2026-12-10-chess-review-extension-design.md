# Thiết kế: Extension "Stockfish Game Review" cho chess.com

Ngày: 2026-12-10 · Trạng thái: chờ duyệt

## 1. Mục đích
Sau khi đánh xong một ván trên chess.com, người dùng bấm một nút để mở trang **Game Review** giống chức năng của chess.com (bàn cờ, nhãn từng nước, accuracy, đồ thị đánh giá, key moments, Coach, Retry), nhưng engine là **Stockfish 19 trong `/home/quocdai210/chess/stockfish`** chạy trên máy, và **mọi tham số của engine và của thuật toán phân loại đều chỉnh được**.

Lý do (theo lời người dùng): xem lại lỗi và nước đi sau ván; "càng giống chess.com càng tốt"; cần đầy đủ tham số cho mô hình phân tích.

## 2. Mục tiêu / Không phải mục tiêu / Điều phải tránh
**Mục tiêu**
- Review đầy đủ một ván: bàn cờ + danh sách nước + nhãn + accuracy 2 bên + đồ thị + key moments + khai cuộc/Book + Coach + Retry + ước lượng rating ván.
- Panel tham số: toàn bộ option UCI của binary (sinh động từ lệnh `uci`, nên luôn đủ) + tham số chế độ phân tích + tham số phân loại.
- Chạy được cả khi dán PGN thủ công (không phụ thuộc chess.com để dùng).

**Không phải mục tiêu (v1)**
- Không khớp số liệu chess.com 100% (CAPS2, Expected Points của họ, văn bản Coach là độc quyền). Mình làm bản tương đương, có ghi chú trong UI.
- Không Firefox, không macOS/Windows (binary là Linux x86-64), không WASM, không đóng gói Chrome Web Store.

**Điều phải tránh (anti-goal)**
- Không hỗ trợ ván đang diễn ra. Nút Review chỉ hiện khi ván đã kết thúc; extension không đọc bàn cờ trực tiếp trong ván đang chơi (vi phạm fair play của chess.com).

## 3. Phương án đã cân nhắc
| | Mô tả | Đánh đổi |
|---|---|---|
| **A (chọn)** | Trang review riêng của extension, bàn cờ `chessground` của lichess, engine local | Kiểm soát toàn bộ, đủ tham số; phải tự dựng UI |
| B | Dùng lichess.org/analysis làm giao diện, chèn kết quả local | Lichess không cho cắm engine ngoài, phải chèn DOM, dễ gãy, panel tham số của họ hạn chế. Loại. |

Cầu nối engine: **Native Messaging** (chọn) với binary có sẵn, đầy đủ thread/hash/Syzygy. Loại WASM vì chậm hơn, giới hạn bộ nhớ, máy chưa có `emcc`. Ghi nhận: đây là lựa chọn của người thiết kế, không phải của người dùng.

## 4. Kiến trúc
```
chess/
  extension/            MV3, không bundler, ES modules
    manifest.json       "key" cố định => extension ID cố định; nativeMessaging, storage, unlimitedStorage
    content.js          chạy trên chess.com/game/*, /analysis/game/*: thêm nút Review khi ván đã xong
    background.js       giữ Port tới native host, chuyển lệnh UCI <-> trang review
    review.html/js/css  trang Game Review
    lib/                module thuần (test được bằng node): winpct, classify, accuracy, uci-parse, coach, openings
    vendor/             chess.js (luật/SAN), chessground (bàn cờ)
    data/openings.json  từ bộ dữ liệu khai cuộc công khai của lichess (CC0)
  host/
    host.js             Node: khung Native Messaging (4 byte độ dài + JSON), spawn binary stockfish
    install.sh          ghi ~/.config/google-chrome/NativeMessagingHosts/<name>.json (allowed_origins = ID cố định)
  test/                 node:test
```
Chrome stable đã có sẵn trên máy (`/usr/bin/google-chrome-stable`), Node 26 có sẵn cho host.

**Host (an toàn)**: chỉ spawn đúng binary cấu hình sẵn; chỉ chuyển các lệnh UCI trong whitelist (`uci isready setoption ucinewgame position go stop`); từ chối `setoption` cho `Debug Log File` (ghi file tuỳ ý). `allowed_origins` chỉ gồm ID extension này.

## 5. Luồng chính
1. **Lấy ván.** Ưu tiên: (a) API công khai `api.chess.com/pub/player/{user}/games/{yyyy}/{mm}`, khớp ván theo URL/ID; (b) đọc danh sách nước từ DOM; (c) dán/tải PGN. Builder phải spike thứ tự này trên một ván thật vì DOM/endpoint của chess.com có thể đổi.
2. **Phân tích.** Với N nước có N+1 vị trí: mỗi vị trí chạy một `go` theo giới hạn người dùng chọn (depth / movetime / nodes), MultiPV = k (mặc định 3, tối thiểu 2 nếu bật Great/Brilliant). Tiến độ hiển thị theo từng vị trí; có Huỷ.
3. **Quy đổi điểm.** cp → win% bằng công thức logistic kiểu lichess (hệ số chỉnh được) *hoặc* dùng WDL của engine (`UCI_ShowWDL`). Mate → 100%/0%.
4. **Phân loại** theo mức mất expected points của bên vừa đi (ngưỡng mặc định theo mô tả công khai của chess.com, chỉnh được):
   Best 0 · Excellent ≤0.02 · Good ≤0.05 · Inaccuracy ≤0.10 · Mistake ≤0.20 · Blunder >0.20.
   - **Book**: vị trí nằm trong `openings.json` (độ sâu tối đa chỉnh được).
   - **Forced**: chỉ có 1 nước hợp lệ.
   - **Miss**: nước ngay trước là sai lầm/blunder của đối phương và nước này bỏ lỡ phần lớn lợi thế (≥ ngưỡng Inaccuracy).
   - **Great**: nước tốt nhất, nước thứ hai kém hơn ≥ ngưỡng chỉnh được (nước duy nhất), hoặc chuyển thế từ thua → hoà/hơn.
   - **Brilliant**: nước best/excellent có hy sinh quân (nhận xét tĩnh theo giá trị quân, không phải recapture), vị thế sau đó không đang thắng áp đảo. Đây là heuristic, sẽ không khớp chess.com hoàn toàn.
5. **Accuracy** từng bên: công thức theo win% của lichess (hệ số chỉnh được), trung bình có trọng số theo độ biến động. **Game rating** là ước lượng thô từ accuracy, gắn nhãn "ước tính".
6. **Coach**: văn bản theo mẫu cho mỗi nước (nhãn, điều đã bỏ lỡ, nước tốt nhất, chiếu hết/mất quân nếu phát hiện từ PV), không phải văn bản của chess.com.
7. **Retry**: với nước sai của người chơi, cho thử nước khác trên bàn cờ; đúng nếu loss ≤ ngưỡng Good; có Hint (mũi tên) và Show solution.
8. **Key moments**: danh sách các nước Blunder/Mistake/Miss/Great/Brilliant, có nút nhảy; đồ thị đánh giá bấm được; chế độ Explore: tự đi thử, engine phân tích tiếp (infinite) với MultiPV.

## 6. Tham số (đều lưu vào `chrome.storage.local`, có preset Fast / Balanced / Deep)
- **UCI**: sinh từ lệnh `uci` (hiện có: NumaPolicy, Threads, Hash, Clear Hash, Ponder, MultiPV, Skill Level, Move Overhead, nodestime, UCI_Chess960, UCI_LimitStrength, UCI_Elo, UCI_ShowWDL, SyzygyPath, SyzygyProbeDepth, Syzygy50MoveRule, SyzygyProbeLimit, EvalFile). Kiểu spin→slider/ô số, check→công tắc, string→ô chữ, button→nút.
- **Phân tích**: kiểu giới hạn, giá trị, MultiPV khi review, MultiPV khi Explore.
- **Phân loại**: các ngưỡng ở mục 5.4, bật/tắt Great/Brilliant/Book/Miss, độ sâu Book.
- **Điểm số**: nguồn win% (logistic/WDL), hệ số logistic, hệ số accuracy.

## 7. Lưu trữ
Cache kết quả review (khoá = hash PGN + hash tham số) trong IndexedDB, giữ 20 ván gần nhất, để mở lại không phải chạy lại.

## 8. Kiểm thử
- `node:test` cho module thuần: win%, phân loại (có bảng ca biên: mate, Forced, Miss), accuracy, parse `info`/`option`, khung Native Messaging.
- Một test tích hợp chạy host với binary thật (`uci` → `uciok`, `go depth 8` → `bestmove`).
- Kiểm tay trên Chrome với một ván thật + một ván dán PGN.

## 9. Mốc thực hiện
M1 host + cầu nối + panel tham số · M2 pipeline PGN→phân tích→phân loại→accuracy · M3 UI review (bàn cờ, nước đi, đồ thị) · M4 nút trên chess.com + lấy ván · M5 Coach, Retry, key moments, Book, Great/Brilliant · M6 cache + preset.

## 10. Để builder quyết
Cấu trúc file chi tiết, cách vendor `chessground`/`chess.js` (npm vào thư mục tạm rồi chép bản dựng sẵn), giao diện cụ thể (bố cục theo chess.com), hệ số mặc định của hàm ước lượng rating.

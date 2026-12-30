# Việc còn lại và quy trình làm việc

Cập nhật: 2026-12-30. File này để phiên làm việc sau, hoặc máy khác vừa clone về, nắm được dự án đang ở đâu
và làm tiếp thế nào.

## Trạng thái

- Game chạy tại <https://dev-pmthang.github.io/JP-Game/>, tự triển khai khi đẩy lên `main`.
- 22 nhân vật chơi được.
  - Momo và Yuki dùng rig khớp.
  - **12 nhân vật dùng khung vẽ từng tư thế:** Hana (22 khung, có khung chịu đòn), và Akane, Amaya, Enma,
    Fumi, Hibiki, Hotaru, Kagura, Kai, Kasumi, Kodama, Kuri (mỗi nhân vật 15 khung: ra đòn, kỹ năng, tối
    thượng; chưa có khung chịu đòn).
  - **8 nhân vật còn là tranh một mảnh bị bẻ cong, chưa có bảng ảnh:** ren, tsuru, nami, shizuku, ryujin,
    take, raika, sora.
- Màn "Đấu sĩ & chiêu thức": đấu trường ở trên, bốn chiêu là một hàng nút ngay dưới, mô tả chiêu nằm trong
  khung "Thuộc tính", danh sách đấu sĩ ở dưới cùng.

## Cài đặt trên máy mới

```
git clone https://github.com/Dev-pmthang/JP-Game.git
cd JP-Game
npm install
npm run dev
```

Kiểm thử trình duyệt dùng Microsoft Edge có sẵn trên máy (Playwright, kênh `msedge`).

Công cụ dựng nhân vật cần Python 3.12 với ba thư viện. Thư mục `.venv-assets/` không nằm trong kho, tạo lại:

```
py -3.12 -m venv .venv-assets
.venv-assets\Scripts\python.exe -m pip install numpy pillow scipy
```

## Quy trình dựng một nhân vật từ bảng ảnh

1. **Tạo bảng tư thế trong ứng dụng Gemini**, kèm tranh gốc `public/characters/<id>/full.webp`. Yêu cầu:
   - nền tối, phẳng, **cùng một màu cho cả bảng**, không vẽ nền riêng cho từng khung;
   - mỗi hàng một chiêu, 5 hình, các hình không chạm nhau và không chạm hàng trên dưới;
   - hình cuối mỗi hàng là dáng đứng (công cụ lấy nó làm mặt đất và cỡ chuẩn);
   - hàng 1 đòn thường, hàng 2 kỹ năng, hàng 3 tối thượng;
   - **hàng 4 phải vẽ chính nhân vật đó bị trúng đòn** (giật lùi, khuỵu, đứng lại). Các bảng đã làm đều vẽ
     đối thủ ở hàng này nên phải bỏ, vì vậy 11 nhân vật chưa có khung chịu đòn.

   Có thể lấy prompt gợi ý bằng `assets-production/tools/gemini_sheets.py --dry-run <id>`.
2. **Đặt bảng vào** `assets/characters/<id>/sprites/<id>_sheet_1_attack_skill_ultimate.png`.
3. **Viết** `assets/characters/<id>/sprites/rows.json`. Mẫu đầy đủ nhất là của `kagura` và `kuri`:
   - `sheets[].rows`: tên các hàng từ trên xuống (`attack`, `skill`, `ultimate`, `hit`); `null` bỏ một hàng.
   - `sheets[].cut`: `[y]` chiều cao (điểm ảnh của bảng) mà hình hàng trên không được dính hình hàng dưới.
     Dùng khi công cụ báo sai số hàng hoặc khung cao bất thường.
   - `darkClothes: true`: quần áo hoặc tóc gần trùng màu nền. Hầu hết các bảng cần bật; thiếu nó thì thân
     nhân vật bị trong suốt.
   - `flatBelow: 14`: xóa nền mờ bị vòng sáng bao kín (Hotaru).
   - `thinGaps: true`: xóa khe nền hẹp bị dây bao kín (Kuri).
   - `shift`: dời ngang từng khung theo điểm ảnh của bảng; số âm đưa hình sang phải. Dùng khi thân nhân vật
     lệch khỏi vạch giữa, hoặc để đặt một khung chỉ có hiệu ứng về phía đối thủ (khoảng -170).
   - `durationsMs`: thời lượng từng khung của mỗi hàng.
4. **Xem thử, chưa đụng game:**
   `.venv-assets\Scripts\python.exe -I assets-production\tools\build_character.py <id> --no-game`
   rồi mở `assets/characters/<id>/previews/<id>_frames.png`. Kiểm tra: đủ 5 khung mỗi hàng, thân không bị
   trong suốt, không có mảng nền tối lọt vào, thân đứng trên vạch giữa. `--look` chỉ in số hàng và số hình.
5. **Đưa vào game:** chạy lại lệnh trên không có `--no-game`. Công cụ ghi
   `public/characters/<id>/frames.webp` và mục `frames` của nhân vật trong `public/data/characters.json`.
6. **Thử trong game:** `npm run dev`, mở màn "Đấu sĩ & chiêu thức", chọn nhân vật, bấm từng chiêu.
7. **Kiểm tra rồi mới commit:** `npm run typecheck`, `npm run lint`, `npx vitest run`.
8. Commit các file: `assets/characters/<id>/sprites/`, `public/characters/<id>/frames.webp`,
   `public/data/characters.json`. Các thư mục `frames/`, `export/`, `previews/`, `animations/` là sản phẩm
   trung gian, đã bị `.gitignore` bỏ qua.

Game chọn khung theo chiêu: đòn thường dùng `attack`; kỹ năng dùng `skill`, thiếu thì `attack`; tối thượng
và kết liễu dùng `ultimate`, thiếu thì lùi dần; `hit` không bắt buộc.

## Cần sửa ở khung vẽ

- [ ] **Khung chịu đòn cho 11 nhân vật:** cần thêm một bảng (hoặc một hàng) vẽ chính nhân vật bị đánh, rồi
      thêm một mục vào `sheets` với các hàng khác để `null` (xem `rows.json` của Hana, dùng hai bảng).
- [ ] **Bảng ảnh cho 8 nhân vật còn lại** (xem danh sách ở trên).
- [ ] Viền tối quanh hiệu ứng phát sáng, do nền tối của ảnh gốc; rõ nhất ở Hotaru, Fumi và hoa sen của Hana.
- [ ] Nền vẽ sẵn hình chữ nhật trong một, hai khung tối thượng của Amaya, Kagura, Kasumi, Kai: mép đã được
      làm mờ nhưng mảng nền vẫn đi theo nhân vật.
- [ ] Kuri: khe giữa hai dây ná bị tô tối ở vài khung đòn thường. Hotaru: còn một mảng tối nhỏ trong vòng
      xoáy ở một khung kỹ năng.
- [ ] Enma trong bảng ảnh mặc giáp đỏ, cầm kiếm lửa; tranh chân dung và tranh cắt cảnh vẫn là giáp đen, đao
      cán dài. Hana cũng lệch thiết kế giữa khung vẽ và tranh chân dung.
- [ ] Khung tối thượng của Hana hơi mờ: bảng thứ hai vẽ nhỏ hơn, phải phóng 1,28 lần.
- [ ] Thời lượng từng khung là ước lượng, chưa chỉnh theo cảm giác khi chơi.
- [ ] Hiệu ứng bị chồng: hiệu ứng vẽ sẵn trong khung và hiệu ứng của đấu trường cùng hiện.
- [ ] Chưa chạy một trận đấu thật từ đầu đến cuối với các nhân vật khung vẽ; mới thử ở màn Đấu sĩ.

## Việc khác còn mở

- [ ] Màn Đấu sĩ trên điện thoại xoay ngang còn chật: bốn nút chiêu hẹp, tên chiêu xuống nhiều dòng.
- [ ] Nhạc nền: cần bản nhạc tự làm hoặc có giấy phép; chưa quyết định.
- [ ] Nhân vật Băng và Hỏa: bản thiết kế nháp chưa đưa lên kho, còn bốn câu hỏi chưa trả lời: clip có phải
      nguồn chính, dáng cao hay chibi, "Amaya" có phải nhân vật Băng, ai vẽ tranh chuẩn.
- [ ] Bốn nhân vật mới (ice_onmyoji, fire_samurai, lightning_mage, wind_tengu) chưa có trong
      `characters.json`: cần chỉ số, chiêu, tên trước khi gắn khung.
- [ ] Kiểm thử chập chờn khi máy tải nặng: `sound.test.tsx` thỉnh thoảng hỏng một bài trong lần chạy cả bộ
      rồi qua khi chạy lại; kiểm thử trình duyệt chạy ổn hơn với `--workers=2`.

## Tạo bảng ảnh tự động (chưa dùng được)

`assets-production/tools/gemini_sheets.py` gọi API Gemini theo hàng đợi và đọc khóa từ biến môi trường
`GEMINI_API_KEY`. Lời gọi thử đã tới máy chủ nhưng bị từ chối vì dự án của khóa ở gói miễn phí, không được
tạo ảnh. Muốn dùng phải bật thanh toán. Chưa có ảnh nào tạo qua đường này. Không ghi khóa vào bất kỳ file
nào trong kho: kho này công khai.

Stable Diffusion 1.5 chạy trên máy đã thử với Hana, không đạt.

## Chỉ có trên máy gốc, không nằm trong kho

- Hai tài liệu kế hoạch ở thư mục gốc, bản kiểm kê công cụ, báo cáo sprite cũ.
- `assets-production/` ngoài hai công cụ `build_character.py` và `gemini_sheets.py`: ảnh tham chiếu, thử
  nghiệm Stable Diffusion.
- Bộ sprite bẻ tranh cũ của 22 nhân vật trong `assets/characters/` và `scripts/bake-sprites.mjs`.
- `.venv-assets/` (tạo lại theo mục Cài đặt).

Không thứ nào trong số này cần cho việc chạy game hay dựng nhân vật.

## Lệnh thường dùng

```
npm run dev          chạy thử
npm run typecheck    kiểm tra kiểu
npm run lint         kiểm tra mã
npx vitest run       kiểm thử đơn vị
npx playwright test --workers=2    kiểm thử trình duyệt
npm run build        dựng bản phát hành
```

Đẩy lên `main` là triển khai công khai; xem kết quả bằng `gh run list --limit 1`.

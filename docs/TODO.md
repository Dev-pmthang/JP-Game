# Việc còn lại

Cập nhật: 2026-12-30. File này để phiên làm việc sau nắm được dự án đang ở đâu.

## Trạng thái

- Game chạy tại <https://dev-pmthang.github.io/JP-Game/>, tự triển khai khi đẩy lên `main`.
- 22 nhân vật chơi được. Momo và Yuki dùng rig khớp; 20 nhân vật còn lại là tranh một mảnh được bẻ cong.
- **Hana** là nhân vật đầu tiên dùng khung vẽ từng tư thế (22 khung: ra đòn, kỹ năng, tối thượng, chịu đòn).
- **Akane** là nhân vật thứ hai (15 khung: ra đòn, kỹ năng, tối thượng; chưa có khung chịu đòn vì bảng ảnh vẽ đối thủ ở hàng đó). Quần áo trùng màu nền nên `rows.json` của cô dùng `"darkClothes": true` và `"shift"`.
- **Dựng nhân vật làm theo từng bảng ảnh** bạn tạo tay trong Gemini; đã dựng thêm Amaya, Enma, Fumi, Hibiki, Hotaru, Kagura, Kai, Kasumi, Kodama, Kuri (mỗi nhân vật 15 khung, chưa có khung chịu đòn). Còn 8 nhân vật chưa có bảng: ren, tsuru, nami, shizuku, ryujin, take, raika, sora.

## Đang tạm dừng: khung vẽ cho 19 nhân vật

Còn thiếu: ren, tsuru, kagura, nami, kai, shizuku, ryujin, kuri, take, hotaru, kodama, hibiki, raika,
enma, sora, fumi, kasumi, amaya.

Quy trình đã có sẵn:

1. Có bảng tư thế của nhân vật: nền tối đồng màu, mỗi hàng một chiêu, các hình không chạm nhau, hình cuối
   mỗi hàng là dáng đứng.
2. Đặt bảng vào `assets/characters/<id>/sprites/` và đặt tên các hàng trong `rows.json`
   (`attack`, `skill`, `ultimate`, `hit`; `null` để bỏ một hàng). Xem mẫu của Hana.
3. Chạy `.venv-assets\Scripts\python.exe -I assets-production\tools\build_character.py <id>`.
   Công cụ cắt khung, xóa nền, đóng atlas, ghi `public/characters/<id>/frames.webp` và mục `frames` trong
   `public/data/characters.json`.
4. Xem `assets/characters/<id>/previews/<id>_frames.png` rồi thử trong game ở màn Nhân vật.

Điểm nghẽn là **bước 1, lấy bảng ảnh**. Cần chọn một trong ba đường:

- [ ] **API Gemini** (`assets-production/tools/gemini_sheets.py`): tự động, chạy theo hàng đợi. Lời gọi đã tới
      được máy chủ nhưng bị từ chối vì dự án của khóa ở gói miễn phí, không được tạo ảnh. Cần bật thanh toán,
      rồi đặt biến môi trường `GEMINI_API_KEY`. Ước tính 1–3 USD cho 19 nhân vật. Chưa có ảnh nào tạo qua
      đường này, nên chất lượng chưa được kiểm chứng.
- [ ] **Tạo tay trong ứng dụng Gemini** như đã làm với Hana, kèm tranh gốc `public/characters/<id>/full.webp`.
      Lấy prompt cho từng nhân vật bằng `gemini_sheets.py --dry-run <id>`.
- [ ] **Mô hình chạy trên máy**: Stable Diffusion 1.5 đã thử trên Hana, không đạt. Mô hình sửa ảnh theo tham
      chiếu đời mới cần nhiều bộ nhớ đồ họa hơn máy hiện có; chưa thử.

## Cần sửa ở khung vẽ

- [ ] Viền tối quanh hiệu ứng phát sáng (rõ ở hoa sen của Hana trên nền sáng), do nền tối của ảnh gốc.
- [ ] Khung tối thượng của Hana hơi mờ: bảng thứ hai vẽ nhỏ hơn, phải phóng 1,28 lần.
- [ ] Thời lượng từng khung là ước lượng, chưa chỉnh theo cảm giác khi chơi.
- [ ] Hiệu ứng bị chồng: hiệu ứng vẽ sẵn trong khung và hiệu ứng của đấu trường cùng hiện.
- [ ] Tranh chân dung và tranh cắt cảnh của Hana vẫn là thiết kế cũ (giày bốt, hở vai), khác bộ khung mới.
- [ ] Chưa chạy một trận đấu thật từ đầu đến cuối với Hana mới; mới thử ở màn Nhân vật.

## Việc khác còn mở

- [ ] Nhạc nền: cần bản nhạc tự làm hoặc có giấy phép; chưa quyết định.
- [ ] Nhân vật Băng và Hỏa: bản thiết kế nháp ở `assets-production/docs/CHARACTER_DESIGN_BIBLE.md` (chưa đưa
      lên kho), còn bốn câu hỏi chưa trả lời: clip có phải nguồn chính, dáng cao hay chibi, "Amaya" có phải
      nhân vật Băng, ai vẽ tranh chuẩn.
- [ ] Bốn nhân vật mới (ice_onmyoji, fire_samurai, lightning_mage, wind_tengu) chưa có trong
      `characters.json`: cần chỉ số, chiêu, tên trước khi gắn khung.
- [ ] Vũ khí của các nhân vật tranh một mảnh bị cong khi ra đòn; khung vẽ sẽ thay thế dần.
- [ ] Kiểm thử chập chờn: `sound.test.tsx`, và `fighters.spec.ts:101` hết giờ khi chạy song song.

## Chưa đưa lên kho (chỉ có trên máy)

- Hai tài liệu kế hoạch ở thư mục gốc, bản kiểm kê công cụ, báo cáo sprite cũ.
- `assets-production/` ngoài hai công cụ `build_character.py` và `gemini_sheets.py`: ảnh tham chiếu, thử nghiệm
  Stable Diffusion.
- Bộ sprite bẻ tranh cũ của 22 nhân vật trong `assets/characters/` và `scripts/bake-sprites.mjs`.

## Lệnh thường dùng

```
npm run dev          chạy thử
npm run typecheck    kiểm tra kiểu
npm run lint         kiểm tra mã
npx vitest run       kiểm thử đơn vị
npm run build        dựng bản phát hành
```

# Bổ sung oracle cho AC-11 (sản xuất và hậu kỳ), chờ anh ký

File dữ liệu: `topics/<film>/oracle.additions.json` (dữ liệu của phim, không phải core). Không sửa `oracle.signed.json` (bản anh đã ký 13/12); file này chỉ thêm vào.
"Oracle" = file số liệu chuẩn mà mọi cổng (check tự động chặn render) đọc. "WARN" = chỉ in cảnh báo lên trang, không đánh trượt, cho đến khi anh ký số.

## 1. Danh sách chỉ cảnh báo (WARN) cho đến khi anh ký: 11 số, chưa có nguồn nào đỡ

| Mã | Số | Hàng | Đo cái gì |
|---|---|---|---|
| POSE_HOLD | 1.5 s | G8 | nhân vật đứng im quá lâu |
| CONTACT_GAP | 2 cm | G10 | chân hoặc vật lơ lửng |
| CONTACT_GAP_PX | 3 px ở camera shot | G10 | chỉ chỗ hở người xem thấy |
| COLOUR_DIFF | dE 10 | G12 | màu shot lệch kịch bản màu |
| FACE_ABOVE_RING | mặt sáng hơn vòng quanh | G12 | mặt không chìm vào nền |
| CUT_LUMA_JUMP | 8 % | G12 | cắt cảnh chớp sáng tối |
| LOOP_LUMA_JUMP | 8 % | G14 | khung cuối sang khung đầu giật |
| SILENT_GAP | 0.5 s | G13 | khoảng câm lạ |
| STEM_NULL | -60 dB | G15 | 3 stem (giọng, nhạc, hiệu ứng) cộng lại khác bản mix |
| SHORT_TERM_MAX | -9 LUFS | G15 | một tiếng nổ quá to |
| SAFE_ZONE | 12, 22, 12 % | G16 | chữ bị nút app che |

## 2. Khối xám phải thay: 94 khối trong camera và 5 người nền

Đếm bằng chạy runner khoá không màn hình, mỗi 15 khung. 185 khối tên `filler-block`; 75 khối thấy ở khung 0 (đúng số 75 anh nói 13/12); thêm 19 vạch đường mới chỉ hiện sau khung 0; 91 khối camera không bao giờ thấy, không cần thay. Cột shot là cận trên: đo không tính tường che, nên S1 và S9 (trong phòng) có thể không thấy thật.

| Nhóm | Số khối | Là gì | Shot | Asset đích | Ai làm |
|---|---|---|---|---|---|
| ground | 2 | mặt đất nền 400 m | S1 đến S10 | cần làm | props builder |
| street-house | 18 | nhà phố 5-6 tầng nối north-street | S2, S4, S5, S10 | `world-pv/places/town-houses/` (dùng lại, kiểm cỡ) | props builder |
| far-block-north | 36 | khối nhà xa bờ bắc | S2 đến S5, S10 | cần làm | props builder |
| far-block-south | 19 | dãy nhà xa hai bên công viên | S1 đến S10 | cần làm | props builder |
| new-road-dash | 17 | vạch giữa đường mới | S3 đến S8, S10 | thêm vạch vào `world-pv/places/new-road/` | props builder |
| fork-stop-line | 2 | vạch dừng ở ngã rẽ | S3 đến S8, S10 | thêm vạch vào `world-pv/places/new-road/` | props builder |
| người nền | 5 | người đi bộ và khách cafe, đang mượn cast chung (archetype-adult, archetype-elder, farmhand, archetype-child, dutch) | nền | cần làm | character-creator |

Thêm: `swap.json` vẫn ghi worker-c, d, e là "todo" dù cast-map đã dùng cast anh duyệt. Chỉ cần sửa dữ liệu.

## 3. Ngưỡng mới cho G8, G10 đến G16, G18 đến G23: 54 số

Nguồn: 9 số có nguồn thật (file đo, Netflix, YouTube, EBU R128); 43 số "ước tính", gồm 11 số WARN ở mục 1 (gốc ghi trong JSON); 2 số đo lần đầu rồi anh ký. Các số đã ký (BLIND 80 %, 6 lựa chọn, 3 seed, SESSION, APPROVALS, EXT_FILES, EXT_TIME) dùng lại, không chép.

| Hàng | Số chính | Nguồn |
|---|---|---|
| G8 chuyển động | flow ≥ sàn đo trên previs khoá, cửa sổ 1.5 s, r ≥ 0.5, 0 chồng hình, 0 NaN | sàn: đo lần đầu; còn lại ước tính |
| G10 thay khối | 100 % khối, khác pixel ≥ sàn | sàn: đo lần đầu; 100 % ước tính |
| G11 đọc mù | khung 0 sáng > 5 %, bản bỏ đạo cụ < 80 % | ước tính |
| G12 ánh sáng | 100 % shot khớp preset | ước tính |
| G13 khớp tiếng | mặt ≤ 2 khung, lệch tiếng hình < 1 khung, tiếng động 0.1 s, tương quan 0.6, 5 nhấn nhạc | ước tính |
| G14 render | 3034 khung, 101.133 s | đo `world-clean.mp4` 13/12 |
| G14 render | dưới 180 s | YouTube Help 10059070 |
| G14 render | 0 khung đen hoặc đơ, cắt ±1 khung, định dạng H.264 yuv420p | ước tính |
| G15 mix | -14 ±1 LUFS | YouTube (Wikipedia Audio normalization) |
| G15 mix | true peak ≤ -1 dBTP | EBU R128 |
| G15 mix | nhạc dưới giọng 10 dB, ASR 95 %, 3 stem | ước tính |
| G16 điện thoại | ≤ 20 ký tự/giây, ≤ 42 ký tự/dòng, ≤ 2 dòng | Netflix English Timed Text |
| G16 điện thoại | 0.83 đến 7 s mỗi phụ đề | Netflix Timed Text General |
| G16 điện thoại | tương phản 4.5, 360 px, OCR 5 khung | ước tính |
| G18 reel thô | dài bằng lock ±0.1 s, biên 25 % lần đầu | ước tính |
| G19 bậc chất lượng | hàng khác không giảm biên | ước tính |
| G20 chủ đề 2 | rút bằng `int(commit_sha[0:8], 16) % 7` | ước tính |
| G21 mở rộng | 2 lần chạy, mỗi lần 4/4 | ước tính |
| G22 phiên | 0 shingle chung với phim này | ước tính |

## 4. Bể chủ đề thứ 2: 7 chủ đề "Why ...", không về đường hay giao thông

| Mã | Chủ đề | Nghịch lý |
|---|---|---|
| wildfire | Why does putting out every forest fire make the fires bigger? | Dập mọi đám cháy nhỏ thì cành khô dồn lại, rồi cháy khổng lồ. |
| antibiotics | Why do more antibiotics breed stronger germs? | Thuốc giết vi khuẩn yếu, chừa con khoẻ sinh sôi. |
| cobra-bounty | Why did paying for dead cobras create more cobras? | Treo thưởng diệt rắn, dân nuôi rắn lấy thưởng. |
| choice-overload | Why do more choices make shoppers buy less? | Quầy 24 loại mứt hút người xem, quầy 6 loại bán nhiều hơn. |
| overfishing | Why does a bigger fishing fleet catch fewer fish? | Thêm thuyền mỗi năm, cá ít đi. |
| safer-helmets | Why can safer helmets lead to more head injuries? | Mũ chắc hơn, cầu thủ lao đầu mạnh hơn. |
| efficient-lamps | Why do cheaper, efficient lights make us use more power? | Đèn tốn ít điện, người ta thắp nhiều hơn, tổng điện tăng. |

Sàn chủ đề: ≥ 8 shot, ≥ 3 nhân vật, ≥ 1 nơi mới, 0 từ của phim 1, ≥ 1 loại đạo cụ mới, ≤ 4 shingle chung (2 số cuối ước tính), cấm các từ road, traffic, đường, giao thông.

## 5. Tham số sản xuất và hậu kỳ

| Mã | Giá trị | Nguồn |
|---|---|---|
| PROXY_TIME | 2 h | plan 13/12 |
| RES_FINAL | 480 x 854 | anh 13/12 "Open 2 ... B nhé" |
| RES_REVIEW | 480 x 854, 30 fps | đo `world-clean.mp4` |
| FILM2_TIME | đo lần đầu | anh 13/12 "3. ok" |

Anh ký: trả lời 'ký bổ sung oracle' hoặc 'sửa <mục>'

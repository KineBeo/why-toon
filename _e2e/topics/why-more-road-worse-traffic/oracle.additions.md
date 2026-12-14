# Bảng đáp án AC-11, bản 2: anh đã ký (13/12, "1. ký bảng đáp án bản 2")

Bản 2 (13/12) đổi 5 chỗ theo lời anh: chủ đề 2, phụ đề, âm thanh, chuyển động, model. Bản 1 nằm trong git.

File dữ liệu: `topics/<film>/oracle.additions.json` (dữ liệu của phim, không phải core). Không sửa `oracle.signed.json` (bản anh đã ký 13/12); file này chỉ thêm vào.
"Oracle" = file số liệu chuẩn mà mọi cổng (check tự động chặn render) đọc. "WARN" = chỉ in cảnh báo lên trang, không đánh trượt, cho đến khi anh ký số.

## 1. Danh sách chỉ cảnh báo (WARN) cho đến khi anh ký: 10 số, chưa có nguồn nào đỡ

| Mã | Số | Hàng | Đo cái gì |
|---|---|---|---|
| POSE_HOLD | 1.5 s | G8 | đứng im như tượng quá lâu; giữ dáng mà vẫn nhúc nhích nhẹ thì không tính |
| CONTACT_GAP | 2 cm | G10 | chân hoặc vật lơ lửng |
| CONTACT_GAP_PX | 3 px ở camera shot | G10 | chỉ chỗ hở người xem thấy |
| COLOUR_DIFF | dE 10 | G12 | màu shot lệch kịch bản màu |
| FACE_ABOVE_RING | mặt sáng hơn vòng quanh | G12 | mặt không chìm vào nền |
| CUT_LUMA_JUMP | 8 % | G12 | cắt cảnh chớp sáng tối |
| LOOP_LUMA_JUMP | 8 % | G14 | khung cuối sang khung đầu giật |
| SILENT_GAP | 0.5 s | G13 | khoảng câm lạ |
| STEM_NULL | -60 dB | G15 | 3 stem (giọng, nhạc, hiệu ứng) cộng lại khác bản mix |
| SHORT_TERM_MAX | -9 LUFS | G15 | một tiếng nổ quá to |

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
| người nền | 5 | người đi bộ và khách cafe | nền | đã làm bản 2 (passer-1..5), chờ soát lại và anh duyệt | character-creator |

Thêm: `swap.json` vẫn ghi worker-c, d, e là "todo" dù cast-map đã dùng cast anh duyệt. Chỉ cần sửa dữ liệu.

## 3. Ngưỡng mới cho G8, G10 đến G16, G18 đến G23: 54 số

Bản 2 thêm 16 số có lời anh, bỏ 5 số cũ (4 số Netflix, vùng an toàn 12/22/12 %) và công thức rút chủ đề. Nguồn bản 1: 9 số có nguồn thật (file đo, Netflix, YouTube, EBU R128); 43 số "ước tính", gồm 11 số WARN ở mục 1 (gốc ghi trong JSON); 2 số đo lần đầu rồi anh ký. Các số đã ký (BLIND 80 %, 6 lựa chọn, 3 seed, SESSION, APPROVALS, EXT_FILES, EXT_TIME) dùng lại, không chép.

| Hàng | Số chính | Nguồn |
|---|---|---|
| G8 chuyển động | 0 chồng hình, 0 NaN; chân trượt ≤ 2 cm/khung, khung trượt ≤ 2 %; đứng đơ = ≥ 15 khung mọi khớp < 5 cm/s; giật ≤ 6 m/s trong 1 khung | anh 13/12 "duyệt cái đồ mới luôn nhá" |
| G8 chuyển động | **7 luật**: chậm đầu chậm cuối; lệch nhịp 2-4 khung; giữ dáng rồi chuyển nhanh; thân cong C/S; co giãn giữ thể tích; lấy đà, bật, vượt rồi dừng; quỹ đạo cong | anh 13/12 "follow theo các law này nhé" |
| G8 chuyển động | **cấm**: giống người thật quá, tay mềm như bún, đứng im như tượng, kiểu 12 hình/giây | anh 13/12; "Spider-Verse, anh nghĩ là không nhé" |
| G8 chuyển động | 70 % hoạt hình, 30 % vật lý; nhìn bóng đen vẫn đọc ra dáng | anh 13/12, bảng luật |
| G9 model | vật mới: MacBook Air 13 inch xanh; xe chuẩn: bản hết xoáy | anh 13/12 "Macbook air M5 ... Cho phép hết", "ok cho pass đi" |
| G9 model | thành công = vật mới làm nhanh hơn Aventador, cùng ngưỡng chất lượng | anh 13/12 |
| G10 thay khối | 100 % khối, khác pixel ≥ sàn | sàn: đo lần đầu; 100 % ước tính |
| G11 đọc mù | khung 0 sáng > 5 %, bản bỏ đạo cụ < 80 % | ước tính |
| G12 ánh sáng | 100 % shot khớp preset | ước tính |
| G13 khớp tiếng | mặt ≤ 2 khung, lệch tiếng hình < 1 khung, tiếng động 0.1 s, tương quan 0.6, 5 nhấn nhạc | ước tính |
| G14 render | 3034 khung, 101.133 s | đo `world-clean.mp4` 13/12 |
| G14 render | dưới 180 s | YouTube Help 10059070 |
| G14 render | 0 khung đen hoặc đơ, cắt ±1 khung, định dạng H.264 yuv420p | ước tính |
| G15 mix | -14 ±1 LUFS | YouTube (Wikipedia Audio normalization) |
| G15 mix | true peak ≤ -1 dBTP | EBU R128 |
| G15 mix | **đỉnh từng tiếng**: giọng −6 đến −3 dB; hiệu ứng −12 đến −6 dB; nhạc −24 đến −18 dB | anh 13/12 "âm thanh follow theo cái này" |
| G15 mix | nhạc dưới giọng 10 dB, ASR 95 %, 3 stem | ước tính |
| G16 phụ đề | **theo video mẫu**: nằm ở 67-73 % chiều cao, không bao giờ giữa màn hình; 1 dòng, 1-3 từ, tối đa 15 ký tự; chữ cao 3,5 %; trắng đậm viền đen, không hộp | đo 18 khung video mẫu; anh 13/12 "theo hẳn video mẫu" |
| G16 điện thoại | tương phản 4.5, 360 px, OCR 5 khung | ước tính |
| G18 reel thô | dài bằng lock ±0.1 s, biên 25 % lần đầu | ước tính |
| G19 bậc chất lượng | hàng khác không giảm biên | ước tính |
| G20 chủ đề 2 | anh chọn, không rút ngẫu nhiên | anh 13/12 |
| G21 mở rộng | 2 lần chạy, mỗi lần 4/4 | ước tính |
| G22 phiên | 0 shingle chung với phim này | ước tính |

## 4. Chủ đề 2: chỉ 1 chủ đề

| Mã | Chủ đề | Nghịch lý |
|---|---|---|
| being-poor | Why Being Poor Is So Expensive | Ít tiền thì phải mua lẻ, vay nóng, trả phí, nên cuối cùng trả nhiều hơn người giàu. |

Lý do: cùng mạch nội dung với phim 1 để đăng có chiến lược (anh 13/12 "liên quan đến cả cái content strategy"). Bỏ 7 chủ đề cũ ("làm nhiều thì có làm đâu").
Sàn chủ đề giữ nguyên: ≥ 8 shot, ≥ 3 nhân vật, ≥ 1 nơi mới, ≥ 1 loại đạo cụ mới, 0 từ của phim 1 (road, traffic, đường, giao thông, kẹt xe).

## 5. Tham số sản xuất và hậu kỳ

| Mã | Giá trị | Nguồn |
|---|---|---|
| PROXY_TIME | 2 h | plan 13/12 |
| RES_FINAL | 480 x 854 | anh 13/12 "Open 2 ... B nhé" |
| RES_REVIEW | 480 x 854, 30 fps | đo `world-clean.mp4` |
| FILM2_TIME | đo lần đầu | anh 13/12 "3. ok" |

Anh ký: trả lời 'ký bổ sung oracle' hoặc 'sửa <mục>'

## Sửa sau khi ký (bản 2.1, 13/12)

Mỗi dòng có lời anh và khoá trong sổ quyết định (review/decisions.json).

| Sửa | Lời anh | Khoá |
|---|---|---|
| G8: bỏ 4 số đo flow cũ; thêm chân trượt, khung trượt, đứng đơ, giật | "duyệt cái đồ mới luôn nhá" | g8-new-measure-ok |
| G11: qua, không cần đối chứng giấu đạo cụ | "cho pass on G11 đi" | g11-pass |
| G15: giọng nghe được | "ok, nghe được, đấy, chấp nhận được" | g15-voice-ok |
| G16: duyệt; nhãn lướt sau phụ đề là bình thường | "G16 không có vấn đề gì nhá" | g16-ok |
| G12: tạm duyệt, làm đẹp ở Màn 2 | "anh tạm duyệt bởi vì chúng ta có màn 2" | g12-provisional-ok |
| G17: bỏ khỏi Màn 1, xem lại sau | "bỏ còn 17 nhá" | g17-dropped |
| G3 sang Màn 4; G14 sang Màn 3 | "cho cái 3 với cả 14 nó lùi về đi" | g3-g14-deferred |

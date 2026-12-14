# KIT-INVENTORY: mảnh nào thành lego, mảnh nào giữ trong cảnh

Bây giờ (09/12/2026): cây cam đã là lego (world/kit/trees/orange-tree.js, 1 nguồn cho orchard và characters/props/orange-tree.js). Các mảnh khác **chưa chuyển**; bảng này là danh sách bước tiếp.

## Kết luận: 8 nhóm lego (48 dòng), 538 dòng giữ trong cảnh, 0 dòng thiếu quyết định

- **Lego** = export vào `world/kit/`, mỗi cảnh import qua `env.kit` (lint cấm cảnh import kit trực tiếp). Chỉ tách mảnh đang bị chép ở ≥ 2 cảnh hoặc đã có nơi thứ hai cần.
- **Giữ trong cảnh** = chỉ cảnh đó dùng, hoặc là dữ liệu sắp đặt (toạ độ, bảng kích thước, vật riêng).
- Thứ tự ưu tiên: 1 cây cam (xong) → 2 cây sồi (medieval, war) → 3 texture blot (4 cảnh) → 4 tấm ván `board` (3 cảnh, đã lệch nhau) → 5 texture cỏ và đất → 6 khung shader mặt đất → 7 helper đặt vật (`put`, `at`/`place`, `V`, `VKC`) → 8 texture sọc.

## Cách đếm

- Nguồn: mọi khai báo `const`/`let`/`function` ở cấp module và trong thân `build(env)` của `world/places/*/place.js` (kể cả trong khối `{}` và vòng lặp ở cấp đó; không tính biến bên trong một hàm con, vì chúng là ruột của hàm đó). Đọc bằng acorn.
- Loại: function (hàm), object (mesh, vật liệu, texture, nhóm, mảng dựng), table (mảng số hay màu viết tay). Giá trị vô hướng (số, kích thước `m(S.x.cm)`, cờ) không phải "hàm hay vật thể" nên không liệt kê, trừ khi nó là mảnh lego.
- "Đang dùng" = số lần tên xuất hiện lại trong cảnh của nó (không tính dòng khai báo), và số cảnh có bản chép (so thân hàm đã chuẩn hoá khoảng trắng, cộng đọc tay các bản lệch).

## Lego (theo thứ tự ưu tiên)

| Ưu tiên | Cảnh | Tên | Loại | Dòng | Đang dùng | Quyết định | Tham số dự kiến / lý do |
|---|---|---|---|---|---|---|---|
| 1 | orchard | `FROST` | value | 57 | 1 lần trong cảnh; 2 nơi (orchard, characters/props/orange-tree.js) | lego, ĐÃ XONG (P2) | K.makeOrangeTree(K, {seed, rng, height, crown, wood, palette}) + K.treeMesh(K, tree, mesh) + K.leafMaterial(K, {rng, toon, triplanar}); FROST = K.ORANGE_TREE.palette.frost (world/kit/trees/orange-tree.js + .json) |
| 1 | orchard | `treeMat` | object | 59 | 1 lần trong cảnh; 2 nơi (orchard, characters/props/orange-tree.js) | lego, ĐÃ XONG (P2) | K.makeOrangeTree(K, {seed, rng, height, crown, wood, palette}) + K.treeMesh(K, tree, mesh) + K.leafMaterial(K, {rng, toon, triplanar}); FROST = K.ORANGE_TREE.palette.frost (world/kit/trees/orange-tree.js + .json) |
| 1 | orchard | `TREES` | object | 60 | 6 lần trong cảnh; 2 nơi (orchard, characters/props/orange-tree.js) | lego, ĐÃ XONG (P2) | K.makeOrangeTree(K, {seed, rng, height, crown, wood, palette}) + K.treeMesh(K, tree, mesh) + K.leafMaterial(K, {rng, toon, triplanar}); FROST = K.ORANGE_TREE.palette.frost (world/kit/trees/orange-tree.js + .json) |
| 2 | medieval | `oakField` | function | 198 | 1 lần trong cảnh; 1 cảnh | lego | makeOakTree(K, {seed, rng, height, crown: {clumps, radius}, palette}) → kit/trees/oak-tree.js; 2 cảnh (medieval, war) mỗi cảnh tự chép 1 bản sculpt cây sồi |
| 2 | medieval | `leafTex` | object | 207 | 1 lần trong cảnh; 1 cảnh | lego | makeOakTree(K, {seed, rng, height, crown: {clumps, radius}, palette}) → kit/trees/oak-tree.js; 2 cảnh (medieval, war) mỗi cảnh tự chép 1 bản sculpt cây sồi |
| 2 | medieval | `oakM` | object | 212 | 1 lần trong cảnh; 1 cảnh | lego | makeOakTree(K, {seed, rng, height, crown: {clumps, radius}, palette}) → kit/trees/oak-tree.js; 2 cảnh (medieval, war) mỗi cảnh tự chép 1 bản sculpt cây sồi |
| 2 | medieval | `OAKS` | object | 213 | 1 lần trong cảnh; 1 cảnh | lego | makeOakTree(K, {seed, rng, height, crown: {clumps, radius}, palette}) → kit/trees/oak-tree.js; 2 cảnh (medieval, war) mỗi cảnh tự chép 1 bản sculpt cây sồi |
| 2 | war | `oakField` | function | 382 | 1 lần trong cảnh; 1 cảnh | lego | như dòng medieval oakField: makeOakTree(K, {seed, rng, height, crown, palette}) |
| 2 | war | `oakGeos` | object | 386 | 1 lần trong cảnh; 1 cảnh | lego | như dòng medieval oakField: makeOakTree(K, {seed, rng, height, crown, palette}) |
| 2 | war | `leafTex` | object | 388 | 1 lần trong cảnh; 1 cảnh | lego | như dòng medieval oakField: makeOakTree(K, {seed, rng, height, crown, palette}) |
| 2 | war | `oakM` | object | 389 | 1 lần trong cảnh; 1 cảnh | lego | như dòng medieval oakField: makeOakTree(K, {seed, rng, height, crown, palette}) |
| 3 | city | `blotTex` | object | 30 | 1 lần trong cảnh; bản chép ở 4 cảnh (city, medieval, orchard, war) | lego | blotTexture(K, {rng, seed, size, spots, dark}) → kit/craft/textures.js; 4 cảnh chép y hệt (city khác 1 số: dark 10 thay 0) |
| 3 | medieval | `blotTex` | object | 43 | 1 lần trong cảnh; bản chép ở 4 cảnh (city, medieval, orchard, war) | lego | blotTexture(K, {rng, seed, size, spots, dark}) → kit/craft/textures.js; 4 cảnh chép y hệt (city khác 1 số: dark 10 thay 0) |
| 3 | orchard | `blotTex` | object | 36 | 1 lần trong cảnh; bản chép ở 4 cảnh (city, medieval, orchard, war) | lego | blotTexture(K, {rng, seed, size, spots, dark}) → kit/craft/textures.js; 4 cảnh chép y hệt (city khác 1 số: dark 10 thay 0) |
| 3 | war | `blotTex` | object | 164 | 1 lần trong cảnh; bản chép ở 4 cảnh (city, medieval, orchard, war) | lego | blotTexture(K, {rng, seed, size, spots, dark}) → kit/craft/textures.js; 4 cảnh chép y hệt (city khác 1 số: dark 10 thay 0) |
| 4 | medieval | `board` | function | 86 | 25 lần trong cảnh; bản chép ở 3 cảnh (medieval, orchard, war) | lego | plankBoard(K, w, h, d, {plank, chip, seed, dark, topTint, uvMode}) → kit/craft/mesh.js; 3 bản chép lệch nhau (medieval có dark, orchard đổi uv 2 lượt, war bỏ topTint) |
| 4 | orchard | `board` | function | 271 | 13 lần trong cảnh; bản chép ở 3 cảnh (medieval, orchard, war) | lego | plankBoard(K, w, h, d, {plank, chip, seed, dark, topTint, uvMode}) → kit/craft/mesh.js; 3 bản chép lệch nhau (medieval có dark, orchard đổi uv 2 lượt, war bỏ topTint) |
| 4 | war | `board` | function | 225 | 14 lần trong cảnh; bản chép ở 3 cảnh (medieval, orchard, war) | lego | plankBoard(K, w, h, d, {plank, chip, seed, dark, topTint, uvMode}) → kit/craft/mesh.js; 3 bản chép lệch nhau (medieval có dark, orchard đổi uv 2 lượt, war bỏ topTint) |
| 5 | medieval | `grassTex` | object | 31 | 2 lần trong cảnh; bản chép ở 3 cảnh (medieval, orchard, war) | lego | grassTexture(K, {rng, seed, base, blades, frost}) → kit/craft/textures.js; 3 cảnh, cùng khung vẽ, khác màu và số nét |
| 5 | orchard | `grassTex` | object | 24 | 1 lần trong cảnh; bản chép ở 3 cảnh (medieval, orchard, war) | lego | grassTexture(K, {rng, seed, base, blades, frost}) → kit/craft/textures.js; 3 cảnh, cùng khung vẽ, khác màu và số nét |
| 5 | orchard | `soilTex` | object | 29 | 1 lần trong cảnh; bản chép ở 2 cảnh (orchard, war) | lego | soilTexture(K, {rng, seed, base, clods, ice}) → kit/craft/textures.js; orchard và war |
| 5 | war | `grassTex` | object | 158 | 1 lần trong cảnh; bản chép ở 3 cảnh (medieval, orchard, war) | lego | grassTexture(K, {rng, seed, base, blades, frost}) → kit/craft/textures.js; 3 cảnh, cùng khung vẽ, khác màu và số nét |
| 5 | war | `soilTex` | object | 161 | 1 lần trong cảnh; bản chép ở 2 cảnh (orchard, war) | lego | soilTexture(K, {rng, seed, base, clods, ice}) → kit/craft/textures.js; orchard và war |
| 6 | medieval | `groundU` | object | 44 | 1 lần trong cảnh; bản chép ở 3 cảnh (medieval, orchard, war) | lego | blotGround(K, look, {layers:[{tex, scale}], blot, uniforms}) → kit/ground.js; 3 cảnh cùng khung shader (toon trắng + vWP + blot) khác lớp trộn |
| 6 | medieval | `groundM` | object | 45 | 1 lần trong cảnh; bản chép ở 3 cảnh (medieval, orchard, war) | lego | blotGround(K, look, {layers:[{tex, scale}], blot, uniforms}) → kit/ground.js; 3 cảnh cùng khung shader (toon trắng + vWP + blot) khác lớp trộn |
| 6 | medieval | `ground` | object | 63 | 5 lần trong cảnh; bản chép ở 3 cảnh (medieval, orchard, war) | lego | blotGround(K, look, {layers:[{tex, scale}], blot, uniforms}) → kit/ground.js; 3 cảnh cùng khung shader (toon trắng + vWP + blot) khác lớp trộn |
| 6 | orchard | `groundU` | object | 37 | 2 lần trong cảnh; bản chép ở 3 cảnh (medieval, orchard, war) | lego | blotGround(K, look, {layers:[{tex, scale}], blot, uniforms}) → kit/ground.js; 3 cảnh cùng khung shader (toon trắng + vWP + blot) khác lớp trộn |
| 6 | orchard | `groundM` | object | 38 | 1 lần trong cảnh; bản chép ở 3 cảnh (medieval, orchard, war) | lego | blotGround(K, look, {layers:[{tex, scale}], blot, uniforms}) → kit/ground.js; 3 cảnh cùng khung shader (toon trắng + vWP + blot) khác lớp trộn |
| 6 | orchard | `ground` | object | 54 | 6 lần trong cảnh; bản chép ở 3 cảnh (medieval, orchard, war) | lego | blotGround(K, look, {layers:[{tex, scale}], blot, uniforms}) → kit/ground.js; 3 cảnh cùng khung shader (toon trắng + vWP + blot) khác lớp trộn |
| 6 | war | `groundU` | object | 166 | 2 lần trong cảnh; bản chép ở 3 cảnh (medieval, orchard, war) | lego | blotGround(K, look, {layers:[{tex, scale}], blot, uniforms}) → kit/ground.js; 3 cảnh cùng khung shader (toon trắng + vWP + blot) khác lớp trộn |
| 6 | war | `groundM` | object | 167 | 1 lần trong cảnh; bản chép ở 3 cảnh (medieval, orchard, war) | lego | blotGround(K, look, {layers:[{tex, scale}], blot, uniforms}) → kit/ground.js; 3 cảnh cùng khung shader (toon trắng + vWP + blot) khác lớp trộn |
| 6 | war | `ground` | object | 181 | 7 lần trong cảnh; bản chép ở 3 cảnh (medieval, orchard, war) | lego | blotGround(K, look, {layers:[{tex, scale}], blot, uniforms}) → kit/ground.js; 3 cảnh cùng khung shader (toon trắng + vWP + blot) khác lớp trộn |
| 7 | city | `V` | function | 12 | 15 lần trong cảnh; bản chép ở 4 cảnh (city, medieval, orchard, war) | lego | đã có K.v3 trong kit/craft/math.js: thay V bằng K.v3 (4 cảnh chép) |
| 7 | city | `VKC` | object | 14 | 2 lần trong cảnh; bản chép ở 4 cảnh (city, medieval, orchard, war) | lego | VK_COLOR (THREE.Color của VK) export cạnh VK trong kit/craft/material.js; 4 cảnh tự dựng lại cùng 1 màu |
| 7 | medieval | `V` | function | 13 | 24 lần trong cảnh; bản chép ở 4 cảnh (city, medieval, orchard, war) | lego | đã có K.v3 trong kit/craft/math.js: thay V bằng K.v3 (4 cảnh chép) |
| 7 | medieval | `put` | function | 15 | 19 lần trong cảnh; bản chép ở 3 cảnh (medieval, orchard, war) | lego | put(o, xyz, parent) và placeAt(g, xyz, rot) → kit/craft/mesh.js; 3 cảnh chép y hệt (medieval gọi là at, orchard/war gọi là place) |
| 7 | medieval | `VKC` | object | 16 | 16 lần trong cảnh; bản chép ở 4 cảnh (city, medieval, orchard, war) | lego | VK_COLOR (THREE.Color của VK) export cạnh VK trong kit/craft/material.js; 4 cảnh tự dựng lại cùng 1 màu |
| 7 | medieval | `at` | function | 99 | 30 lần trong cảnh; 1 cảnh | lego | put(o, xyz, parent) và placeAt(g, xyz, rot) → kit/craft/mesh.js; 3 cảnh chép y hệt (medieval gọi là at, orchard/war gọi là place) |
| 7 | orchard | `V` | function | 11 | 28 lần trong cảnh; bản chép ở 4 cảnh (city, medieval, orchard, war) | lego | đã có K.v3 trong kit/craft/math.js: thay V bằng K.v3 (4 cảnh chép) |
| 7 | orchard | `put` | function | 13 | 8 lần trong cảnh; bản chép ở 3 cảnh (medieval, orchard, war) | lego | put(o, xyz, parent) và placeAt(g, xyz, rot) → kit/craft/mesh.js; 3 cảnh chép y hệt (medieval gọi là at, orchard/war gọi là place) |
| 7 | orchard | `VKC` | object | 58 | 1 lần trong cảnh; bản chép ở 4 cảnh (city, medieval, orchard, war) | lego | VK_COLOR (THREE.Color của VK) export cạnh VK trong kit/craft/material.js; 4 cảnh tự dựng lại cùng 1 màu |
| 7 | orchard | `place` | function | 286 | 12 lần trong cảnh; bản chép ở 2 cảnh (orchard, war) | lego | put(o, xyz, parent) và placeAt(g, xyz, rot) → kit/craft/mesh.js; 3 cảnh chép y hệt (medieval gọi là at, orchard/war gọi là place) |
| 7 | war | `V` | function | 11 | 24 lần trong cảnh; bản chép ở 4 cảnh (city, medieval, orchard, war) | lego | đã có K.v3 trong kit/craft/math.js: thay V bằng K.v3 (4 cảnh chép) |
| 7 | war | `VKC` | object | 12 | 3 lần trong cảnh; bản chép ở 4 cảnh (city, medieval, orchard, war) | lego | VK_COLOR (THREE.Color của VK) export cạnh VK trong kit/craft/material.js; 4 cảnh tự dựng lại cùng 1 màu |
| 7 | war | `put` | function | 14 | 15 lần trong cảnh; bản chép ở 3 cảnh (medieval, orchard, war) | lego | put(o, xyz, parent) và placeAt(g, xyz, rot) → kit/craft/mesh.js; 3 cảnh chép y hệt (medieval gọi là at, orchard/war gọi là place) |
| 7 | war | `place` | function | 231 | 16 lần trong cảnh; bản chép ở 2 cảnh (orchard, war) | lego | put(o, xyz, parent) và placeAt(g, xyz, rot) → kit/craft/mesh.js; 3 cảnh chép y hệt (medieval gọi là at, orchard/war gọi là place) |
| 8 | city | `stripes` | function | 149 | 2 lần trong cảnh; bản chép ở 2 cảnh (city, war) | lego | stripeTexture(K, {colors, n, w, h}) → kit/craft/textures.js; city và war, 2 cách vẽ khác nhau (gộp sau cùng) |
| 8 | war | `stripes` | object | 348 | 1 lần trong cảnh; bản chép ở 2 cảnh (city, war) | lego | stripeTexture(K, {colors, n, w, h}) → kit/craft/textures.js; city và war, 2 cách vẽ khác nhau (gộp sau cùng) |

## Giữ trong cảnh

| Ưu tiên | Cảnh | Tên | Loại | Dòng | Đang dùng | Quyết định | Tham số dự kiến / lý do |
|---|---|---|---|---|---|---|---|
| - | city | `B` | function | 15 | 46 lần trong cảnh; 1 cảnh | giữ trong cảnh | chỉ riêng cảnh này: dựng 1 vật của city, không cảnh nào khác có bản tương tự |
| - | city | `merge` | function | 16 | 10 lần trong cảnh; 1 cảnh | giữ trong cảnh | chỉ riêng cảnh này: dựng 1 vật của city, không cảnh nào khác có bản tương tự |
| - | city | `solid` | function | 17 | 23 lần trong cảnh; 1 cảnh | giữ trong cảnh | chỉ riêng cảnh này: dựng 1 vật của city, không cảnh nào khác có bản tương tự |
| - | city | `asphaltTex` | object | 24 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | texture riêng của cảnh (chỉ cảnh này vẽ hình này) |
| - | city | `roadU` | object | 31 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | dữ liệu sắp đặt của cảnh (vị trí, danh sách, tham số riêng) |
| - | city | `roadM` | object | 32 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | vật liệu riêng của cảnh |
| - | city | `road` | object | 48 | 7 lần trong cảnh; 1 cảnh | giữ trong cảnh | hình khối riêng của cảnh (chỉ cảnh này dựng) |
| - | city | `flagTex` | object | 49 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | texture riêng của cảnh (chỉ cảnh này vẽ hình này) |
| - | city | `flagM` | object | 58 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | vật liệu riêng của cảnh |
| - | city | `GRAN` | object | 59 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | vật thể riêng của cảnh (mesh, nhóm hay vật được đặt chỉ trong cảnh này) |
| - | city | `curbM` | object | 60 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | vật liệu riêng của cảnh |
| - | city | `walk` | object | 63 | 6 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | city | `curb` | object | 64 | 9 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | city | `mt` | object | 69 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | city | `mg` | object | 72 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | city | `o` | object | 73 | 27 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | city | `brickMaps` | function | 77 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | chỉ riêng cảnh này: dựng 1 vật của city, không cảnh nào khác có bản tương tự |
| - | city | `BRICKS` | object | 89 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | dữ liệu sắp đặt của cảnh (vị trí, danh sách, tham số riêng) |
| - | city | `brickM` | object | 90 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | vật liệu riêng của cảnh |
| - | city | `stoneM` | object | 91 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | vật liệu riêng của cảnh |
| - | city | `trimM` | table | 92 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | dữ liệu sắp đặt của cảnh (bảng toạ độ, kích thước, màu riêng) |
| - | city | `WOOD` | object | 93 | 4 lần trong cảnh; 1 cảnh | giữ trong cảnh | texture riêng của cảnh (chỉ cảnh này vẽ hình này) |
| - | city | `woodM` | object | 94 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | vật liệu riêng của cảnh |
| - | city | `glassM` | object | 95 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | vật liệu riêng của cảnh |
| - | city | `litM` | object | 96 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | vật liệu riêng của cảnh |
| - | city | `shopGlassM` | object | 97 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | vật liệu riêng của cảnh |
| - | city | `blindM` | object | 98 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | vật liệu riêng của cảnh |
| - | city | `ironM` | object | 99 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | vật liệu riêng của cảnh |
| - | city | `WIN_X` | table | 102 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | dữ liệu sắp đặt của cảnh (bảng toạ độ, kích thước, màu riêng) |
| - | city | `facade` | function | 103 | 3 lần trong cảnh; 1 cảnh | giữ trong cảnh | chỉ riêng cảnh này: dựng 1 vật của city, không cảnh nào khác có bản tương tự |
| - | city | `FAC` | object | 123 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | dữ liệu sắp đặt của cảnh (vị trí, danh sách, tham số riêng) |
| - | city | `corF` | function | 126 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | chỉ riêng cảnh này: dựng 1 vật của city, không cảnh nào khác có bản tương tự |
| - | city | `corGeo` | object | 135 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | hình khối riêng của cảnh (chỉ cảnh này dựng) |
| - | city | `corM` | object | 136 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | vật liệu riêng của cảnh |
| - | city | `seg2` | function | 139 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | chỉ riêng cảnh này: dựng 1 vật của city, không cảnh nào khác có bản tương tự |
| - | city | `awnF` | function | 140 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | chỉ riêng cảnh này: dựng 1 vật của city, không cảnh nào khác có bản tương tự |
| - | city | `awnGeo` | object | 148 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | hình khối riêng của cảnh (chỉ cảnh này dựng) |
| - | city | `TRADES` | table | 153 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | dữ liệu sắp đặt của cảnh (bảng toạ độ, kích thước, màu riêng) |
| - | city | `signM` | object | 155 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | texture riêng của cảnh (chỉ cảnh này vẽ hình này) |
| - | city | `signGeo` | object | 160 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | hình khối riêng của cảnh (chỉ cảnh này dựng) |
| - | city | `fireEscape` | function | 163 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | chỉ riêng cảnh này: dựng 1 vật của city, không cảnh nào khác có bản tương tự |
| - | city | `FIRE` | object | 181 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | dữ liệu sắp đặt của cảnh (vị trí, danh sách, tham số riêng) |
| - | city | `lots` | table | 184 | 4 lần trong cảnh; 1 cảnh | giữ trong cảnh | dữ liệu sắp đặt của cảnh (bảng toạ độ, kích thước, màu riêng) |
| - | city | `winLit` | table | 184 | 3 lần trong cảnh; 1 cảnh | giữ trong cảnh | dữ liệu sắp đặt của cảnh (bảng toạ độ, kích thước, màu riêng) |
| - | city | `winDark` | table | 184 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | dữ liệu sắp đặt của cảnh (bảng toạ độ, kích thước, màu riêng) |
| - | city | `blinds` | table | 184 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | dữ liệu sắp đặt của cảnh (bảng toạ độ, kích thước, màu riêng) |
| - | city | `tapeHooks` | table | 184 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | dữ liệu sắp đặt của cảnh (bảng toạ độ, kích thước, màu riêng) |
| - | city | `paneGeo` | object | 185 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | hình khối riêng của cảnh (chỉ cảnh này dựng) |
| - | city | `blindGeo` | object | 185 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | hình khối riêng của cảnh (chỉ cảnh này dựng) |
| - | city | `g` | object | 190 | 85 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | city | `sg` | object | 194 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | city | `cor` | object | 195 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | city | `sign` | object | 196 | 8 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | city | `a` | object | 197 | 70 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | city | `im` | object | 211 | 19 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | city | `tex` | object | 218 | 7 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | city | `staveM` | object | 219 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | city | `body` | object | 220 | 5 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | city | `cap` | object | 220 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | city | `hoop` | object | 221 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | city | `capM` | object | 222 | 3 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | city | `steelM` | object | 222 | 3 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | city | `t` | object | 226 | 28 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | city | `carF` | function | 239 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | chỉ riêng cảnh này: dựng 1 vật của city, không cảnh nào khác có bản tương tự |
| - | city | `carPaint` | function | 252 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | chỉ riêng cảnh này: dựng 1 vật của city, không cảnh nào khác có bản tương tự |
| - | city | `carM` | object | 268 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | vật liệu riêng của cảnh |
| - | city | `CAR_AT` | table | 269 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | dữ liệu sắp đặt của cảnh (bảng toạ độ, kích thước, màu riêng) |
| - | city | `lanternM` | object | 277 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | vật liệu riêng của cảnh |
| - | city | `postGeo` | object | 279 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | hình khối riêng của cảnh (chỉ cảnh này dựng) |
| - | city | `lanternGeo` | object | 283 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | hình khối riêng của cảnh (chỉ cảnh này dựng) |
| - | city | `LAMPS` | table | 284 | 3 lần trong cảnh; 1 cảnh | giữ trong cảnh | dữ liệu sắp đặt của cảnh (bảng toạ độ, kích thước, màu riêng) |
| - | city | `g` | object | 286 | 85 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | city | `ln` | object | 288 | 3 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | city | `body` | object | 297 | 5 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | city | `noz` | object | 298 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | city | `hydM` | object | 299 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | city | `capM` | object | 299 | 3 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | city | `g` | object | 301 | 85 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | city | `canProf` | table | 311 | 3 lần trong cảnh; 1 cảnh | giữ trong cảnh | dữ liệu sắp đặt của cảnh (bảng toạ độ, kích thước, màu riêng) |
| - | city | `canGeo` | object | 313 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | hình khối riêng của cảnh (chỉ cảnh này dựng) |
| - | city | `lidGeo` | object | 313 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | hình khối riêng của cảnh (chỉ cảnh này dựng) |
| - | city | `canM` | object | 314 | 4 lần trong cảnh; 1 cảnh | giữ trong cảnh | vật liệu riêng của cảnh |
| - | city | `up` | table | 316 | 4 lần trong cảnh; 1 cảnh | giữ trong cảnh | dữ liệu sắp đặt của cảnh (bảng toạ độ, kích thước, màu riêng) |
| - | city | `c` | object | 317 | 255 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | city | `l` | object | 317 | 6 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | city | `c` | object | 318 | 255 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | city | `l` | object | 319 | 6 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | city | `NS` | object | 325 | 5 lần trong cảnh; 1 cảnh | giữ trong cảnh | dữ liệu sắp đặt của cảnh (vị trí, danh sách, tham số riêng) |
| - | city | `g` | object | 327 | 85 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | city | `greenM` | object | 328 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | city | `parts` | table | 329 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | dữ liệu sắp đặt của cảnh (bảng toạ độ, kích thước, màu riêng) |
| - | city | `sh` | table | 332 | 6 lần trong cảnh; 1 cảnh | giữ trong cảnh | dữ liệu sắp đặt của cảnh (bảng toạ độ, kích thước, màu riêng) |
| - | city | `sign` | object | 334 | 8 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | city | `t` | object | 337 | 28 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | city | `geo` | object | 347 | 19 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | city | `mats` | table | 348 | 10 lần trong cảnh; 1 cảnh | giữ trong cảnh | dữ liệu sắp đặt của cảnh (bảng toạ độ, kích thước, màu riêng) |
| - | city | `d` | object | 348 | 50 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | city | `spots` | table | 349 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | dữ liệu sắp đặt của cảnh (bảng toạ độ, kích thước, màu riêng) |
| - | city | `im` | object | 355 | 19 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | city | `shapes` | object | 361 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | city | `confM` | object | 362 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | city | `TINTS` | table | 363 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | dữ liệu sắp đặt của cảnh (bảng toạ độ, kích thước, màu riêng) |
| - | city | `d` | object | 364 | 50 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | city | `per` | table | 364 | 4 lần trong cảnh; 1 cảnh | giữ trong cảnh | dữ liệu sắp đặt của cảnh (bảng toạ độ, kích thước, màu riêng) |
| - | city | `cols` | table | 364 | 10 lần trong cảnh; 1 cảnh | giữ trong cảnh | dữ liệu sắp đặt của cảnh (bảng toạ độ, kích thước, màu riêng) |
| - | city | `pos` | table | 382 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | dữ liệu sắp đặt của cảnh (bảng toạ độ, kích thước, màu riêng) |
| - | city | `nor` | table | 382 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | dữ liệu sắp đặt của cảnh (bảng toạ độ, kích thước, màu riêng) |
| - | city | `col` | table | 382 | 20 lần trong cảnh; 1 cảnh | giữ trong cảnh | dữ liệu sắp đặt của cảnh (bảng toạ độ, kích thước, màu riêng) |
| - | city | `idx` | table | 382 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | dữ liệu sắp đặt của cảnh (bảng toạ độ, kích thước, màu riêng) |
| - | city | `strip` | function | 383 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | chỉ riêng cảnh này: dựng 1 vật của city, không cảnh nào khác có bản tương tự |
| - | city | `tintOf` | function | 393 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | chỉ riêng cảnh này: dựng 1 vật của city, không cảnh nào khác có bản tương tự |
| - | city | `hang` | function | 394 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | chỉ riêng cảnh này: dựng 1 vật của city, không cảnh nào khác có bản tương tự |
| - | city | `pts` | table | 400 | 10 lần trong cảnh; 1 cảnh | giữ trong cảnh | dữ liệu sắp đặt của cảnh (bảng toạ độ, kích thước, màu riêng) |
| - | city | `geo` | object | 405 | 19 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | city | `o` | object | 406 | 27 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | city | `newsprint` | function | 411 | 4 lần trong cảnh; 1 cảnh | giữ trong cảnh | chỉ riêng cảnh này: dựng 1 vật của city, không cảnh nào khác có bản tương tự |
| - | city | `tex` | table | 418 | 7 lần trong cảnh; 1 cảnh | giữ trong cảnh | dữ liệu sắp đặt của cảnh (bảng toạ độ, kích thước, màu riêng) |
| - | city | `mats` | object | 419 | 10 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | city | `SPOTS` | table | 421 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | dữ liệu sắp đặt của cảnh (bảng toạ độ, kích thước, màu riêng) |
| - | city | `g` | object | 423 | 85 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | city | `o` | object | 426 | 27 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | city | `tex` | object | 434 | 7 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | city | `g` | object | 442 | 85 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | city | `o` | object | 445 | 27 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | city | `flag` | object | 451 | 3 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | city | `mats` | table | 452 | 10 lần trong cảnh; 1 cảnh | giữ trong cảnh | dữ liệu sắp đặt của cảnh (bảng toạ độ, kích thước, màu riêng) |
| - | city | `cols` | table | 452 | 10 lần trong cảnh; 1 cảnh | giữ trong cảnh | dữ liệu sắp đặt của cảnh (bảng toạ độ, kích thước, màu riêng) |
| - | city | `d` | object | 452 | 50 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | city | `C3` | table | 452 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | dữ liệu sắp đặt của cảnh (bảng toạ độ, kích thước, màu riêng) |
| - | city | `im` | object | 454 | 19 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | city | `towerM` | object | 458 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | vật liệu riêng của cảnh |
| - | city | `g` | object | 460 | 85 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | city | `add` | function | 461 | 6 lần trong cảnh; 1 cảnh | giữ trong cảnh | chỉ riêng cảnh này: dựng 1 vật của city, không cảnh nào khác có bản tương tự |
| - | city | `dome` | object | 463 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | city | `hero` | object | 473 | 9 lần trong cảnh; 1 cảnh | giữ trong cảnh | vật thể riêng của cảnh (mesh, nhóm hay vật được đặt chỉ trong cảnh này) |
| - | city | `rr2` | function | 476 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | chỉ riêng cảnh này: dựng 1 vật của city, không cảnh nào khác có bản tương tự |
| - | city | `loopA` | function | 478 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | chỉ riêng cảnh này: dựng 1 vật của city, không cảnh nào khác có bản tương tự |
| - | city | `loopB` | function | 479 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | chỉ riêng cảnh này: dựng 1 vật của city, không cảnh nào khác có bản tương tự |
| - | city | `paper` | function | 480 | 4 lần trong cảnh; 1 cảnh | giữ trong cảnh | chỉ riêng cảnh này: dựng 1 vật của city, không cảnh nào khác có bản tương tự |
| - | city | `bundleF` | function | 481 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | chỉ riêng cảnh này: dựng 1 vật của city, không cảnh nào khác có bản tương tự |
| - | city | `geo` | object | 482 | 19 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | city | `b` | object | 488 | 20 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | city | `page` | object | 490 | 5 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | city | `pg` | object | 507 | 3 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | city | `pm` | object | 508 | 3 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | city | `ppos` | table | 510 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | dữ liệu sắp đặt của cảnh (bảng toạ độ, kích thước, màu riêng) |
| - | city | `puv` | table | 510 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | dữ liệu sắp đặt của cảnh (bảng toạ độ, kích thước, màu riêng) |
| - | city | `pid` | table | 510 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | dữ liệu sắp đặt của cảnh (bảng toạ độ, kích thước, màu riêng) |
| - | city | `at` | function | 511 | 3 lần trong cảnh; 1 cảnh | giữ trong cảnh | chỉ riêng cảnh này: dựng 1 vật của city, không cảnh nào khác có bản tương tự |
| - | city | `c` | object | 515 | 255 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | city | `pgeo` | object | 517 | 5 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | city | `ptex` | object | 518 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | city | `pen` | object | 525 | 3 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | medieval | `SMITHY` | object | 24 | 22 lần trong cảnh; 1 cảnh | giữ trong cảnh | dữ liệu sắp đặt của cảnh (vị trí, danh sách, tham số riêng) |
| - | medieval | `houses` | table | 25 | 10 lần trong cảnh; 1 cảnh | giữ trong cảnh | dữ liệu sắp đặt của cảnh (bảng toạ độ, kích thước, màu riêng) |
| - | medieval | `mudTex` | object | 36 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | texture riêng của cảnh (chỉ cảnh này vẽ hình này) |
| - | medieval | `daubTex` | object | 66 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | texture riêng của cảnh (chỉ cảnh này vẽ hình này) |
| - | medieval | `strawTex` | object | 73 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | texture riêng của cảnh (chỉ cảnh này vẽ hình này) |
| - | medieval | `WOOD` | object | 78 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | texture riêng của cảnh (chỉ cảnh này vẽ hình này) |
| - | medieval | `woodVM` | object | 79 | 7 lần trong cảnh; 1 cảnh | giữ trong cảnh | vật liệu riêng của cảnh |
| - | medieval | `STONE` | object | 80 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | vật thể riêng của cảnh (mesh, nhóm hay vật được đặt chỉ trong cảnh này) |
| - | medieval | `stoneM` | object | 81 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | vật liệu riêng của cảnh |
| - | medieval | `daubM` | object | 82 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | vật liệu riêng của cảnh |
| - | medieval | `ironM` | object | 83 | 3 lần trong cảnh; 1 cảnh | giữ trong cảnh | vật liệu riêng của cảnh |
| - | medieval | `roofField` | function | 102 | 3 lần trong cảnh; 1 cảnh | giữ trong cảnh | chỉ riêng cảnh này: dựng 1 vật của medieval, không cảnh nào khác có bản tương tự |
| - | medieval | `buildRoof` | function | 114 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | chỉ riêng cảnh này: dựng 1 vật của medieval, không cảnh nào khác có bản tương tự |
| - | medieval | `thatchM` | object | 129 | 3 lần trong cảnh; 1 cảnh | giữ trong cảnh | vật liệu riêng của cảnh |
| - | medieval | `HOUSE_ROOFS` | object | 130 | 3 lần trong cảnh; 1 cảnh | giữ trong cảnh | dữ liệu sắp đặt của cảnh (vị trí, danh sách, tham số riêng) |
| - | medieval | `frameGeo` | function | 134 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | chỉ riêng cảnh này: dựng 1 vật của medieval, không cảnh nào khác có bản tương tự |
| - | medieval | `FRAMES` | object | 151 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | dữ liệu sắp đặt của cảnh (vị trí, danh sách, tham số riêng) |
| - | medieval | `houseMat` | function | 152 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | chỉ riêng cảnh này: dựng 1 vật của medieval, không cảnh nào khác có bản tương tự |
| - | medieval | `dm` | object | 154 | 5 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | medieval | `rf` | object | 158 | 5 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | medieval | `fr` | object | 158 | 5 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | medieval | `far` | function | 162 | 3 lần trong cảnh; 1 cảnh | giữ trong cảnh | chỉ riêng cảnh này: dựng 1 vật của medieval, không cảnh nào khác có bản tương tự |
| - | medieval | `parts` | table | 175 | 37 lần trong cảnh; 1 cảnh | giữ trong cảnh | dữ liệu sắp đặt của cảnh (bảng toạ độ, kích thước, màu riêng) |
| - | medieval | `g` | object | 176 | 72 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | medieval | `pts` | table | 178 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | dữ liệu sắp đặt của cảnh (bảng toạ độ, kích thước, màu riêng) |
| - | medieval | `tg` | object | 180 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | medieval | `hg` | object | 183 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | medieval | `hurdleM` | object | 184 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | medieval | `mats` | table | 185 | 4 lần trong cảnh; 1 cảnh | giữ trong cảnh | dữ liệu sắp đặt của cảnh (bảng toạ độ, kích thước, màu riêng) |
| - | medieval | `cols` | table | 185 | 3 lần trong cảnh; 1 cảnh | giữ trong cảnh | dữ liệu sắp đặt của cảnh (bảng toạ độ, kích thước, màu riêng) |
| - | medieval | `im` | object | 192 | 17 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | medieval | `oaks` | table | 216 | 8 lần trong cảnh; 1 cảnh | giữ trong cảnh | dữ liệu sắp đặt của cảnh (bảng toạ độ, kích thước, màu riêng) |
| - | medieval | `g` | object | 227 | 72 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | medieval | `parts` | table | 228 | 37 lần trong cảnh; 1 cảnh | giữ trong cảnh | dữ liệu sắp đặt của cảnh (bảng toạ độ, kích thước, màu riêng) |
| - | medieval | `tower` | object | 232 | 8 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | medieval | `ng` | object | 233 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | medieval | `nm` | object | 235 | 5 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | medieval | `slit` | object | 236 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | medieval | `g` | object | 243 | 72 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | medieval | `moundF` | function | 244 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | chỉ riêng cảnh này: dựng 1 vật của medieval, không cảnh nào khác có bản tương tự |
| - | medieval | `mg` | object | 245 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | medieval | `mound` | object | 246 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | medieval | `parts` | table | 247 | 37 lần trong cảnh; 1 cảnh | giữ trong cảnh | dữ liệu sắp đặt của cảnh (bảng toạ độ, kích thước, màu riêng) |
| - | medieval | `roofG` | object | 252 | 9 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | medieval | `mill` | object | 255 | 8 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | medieval | `sp` | table | 257 | 8 lần trong cảnh; 1 cảnh | giữ trong cảnh | dữ liệu sắp đặt của cảnh (bảng toạ độ, kích thước, màu riêng) |
| - | medieval | `sails` | object | 262 | 4 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | medieval | `g` | object | 268 | 72 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | medieval | `roof` | object | 270 | 8 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | medieval | `walls` | table | 271 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | dữ liệu sắp đặt của cảnh (bảng toạ độ, kích thước, màu riêng) |
| - | medieval | `wm` | object | 273 | 4 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | medieval | `fp` | table | 274 | 4 lần trong cảnh; 1 cảnh | giữ trong cảnh | dữ liệu sắp đặt của cảnh (bảng toạ độ, kích thước, màu riêng) |
| - | medieval | `fm` | object | 278 | 4 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | medieval | `hearth` | object | 283 | 5 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | medieval | `coalF` | function | 284 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | chỉ riêng cảnh này: dựng 1 vật của medieval, không cảnh nào khác có bản tương tự |
| - | medieval | `coals` | object | 285 | 3 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | medieval | `hood` | object | 288 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | medieval | `bellowsF` | function | 289 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | chỉ riêng cảnh này: dựng 1 vật của medieval, không cảnh nào khác có bản tương tự |
| - | medieval | `bel` | object | 290 | 3 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | medieval | `rail` | object | 295 | 11 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | medieval | `shoeF` | function | 301 | 3 lần trong cảnh; 1 cảnh | giữ trong cảnh | chỉ riêng cảnh này: dựng 1 vật của medieval, không cảnh nào khác có bản tương tự |
| - | medieval | `shoeGeo` | object | 311 | 3 lần trong cảnh; 1 cảnh | giữ trong cảnh | hình khối riêng của cảnh (chỉ cảnh này dựng) |
| - | medieval | `im` | object | 314 | 17 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | medieval | `d` | object | 314 | 93 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | medieval | `stumpF` | function | 322 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | chỉ riêng cảnh này: dựng 1 vật của medieval, không cảnh nào khác có bản tương tự |
| - | medieval | `sg` | object | 323 | 5 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | medieval | `stump` | object | 324 | 5 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | medieval | `anvilF` | function | 325 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | chỉ riêng cảnh này: dựng 1 vật của medieval, không cảnh nào khác có bản tương tự |
| - | medieval | `ag` | object | 326 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | medieval | `anvil` | object | 327 | 8 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | medieval | `QS` | object | 332 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | medieval | `tp` | table | 334 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | dữ liệu sắp đặt của cảnh (bảng toạ độ, kích thước, màu riêng) |
| - | medieval | `c` | object | 336 | 84 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | medieval | `tongs` | object | 339 | 8 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | medieval | `rivet` | object | 340 | 3 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | medieval | `ham` | object | 341 | 5 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | medieval | `handle` | object | 342 | 5 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | medieval | `headF` | function | 343 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | chỉ riêng cảnh này: dựng 1 vật của medieval, không cảnh nào khác có bản tương tự |
| - | medieval | `head` | object | 344 | 5 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | medieval | `hero` | object | 349 | 6 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | medieval | `hotGeo` | object | 350 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | medieval | `shoe` | object | 352 | 11 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | medieval | `staveTex` | object | 361 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | medieval | `tub` | object | 362 | 6 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | medieval | `hoop` | object | 364 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | medieval | `water` | object | 365 | 3 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | medieval | `parts` | table | 371 | 37 lần trong cảnh; 1 cảnh | giữ trong cảnh | dữ liệu sắp đặt của cảnh (bảng toạ độ, kích thước, màu riêng) |
| - | medieval | `hr` | object | 374 | 4 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | medieval | `saddleF` | function | 376 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | chỉ riêng cảnh này: dựng 1 vật của medieval, không cảnh nào khác có bản tương tự |
| - | medieval | `sg` | object | 385 | 5 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | medieval | `saddle` | object | 389 | 6 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | medieval | `g` | object | 395 | 72 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | medieval | `cap` | object | 396 | 4 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | medieval | `base` | object | 397 | 15 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | medieval | `b` | object | 398 | 24 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | medieval | `ring` | object | 399 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | medieval | `hook` | object | 400 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | medieval | `lumps` | object | 406 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | medieval | `cf` | function | 407 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | chỉ riêng cảnh này: dựng 1 vật của medieval, không cảnh nào khác có bản tương tự |
| - | medieval | `cg` | object | 408 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | medieval | `heap` | object | 409 | 5 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | medieval | `sackF` | function | 410 | 5 lần trong cảnh; 1 cảnh | giữ trong cảnh | chỉ riêng cảnh này: dựng 1 vật của medieval, không cảnh nào khác có bản tương tự |
| - | medieval | `skg` | object | 411 | 3 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | medieval | `sack` | object | 412 | 3 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | medieval | `g` | object | 418 | 72 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | medieval | `parts` | table | 419 | 37 lần trong cảnh; 1 cảnh | giữ trong cảnh | dữ liệu sắp đặt của cảnh (bảng toạ độ, kích thước, màu riêng) |
| - | medieval | `bed` | object | 422 | 4 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | medieval | `w` | object | 424 | 48 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | medieval | `rim` | object | 425 | 14 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | medieval | `hub` | object | 426 | 3 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | medieval | `sp` | object | 427 | 8 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | medieval | `sackF` | function | 429 | 5 lần trong cảnh; 1 cảnh | giữ trong cảnh | chỉ riêng cảnh này: dựng 1 vật của medieval, không cảnh nào khác có bản tương tự |
| - | medieval | `skg` | object | 430 | 3 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | medieval | `sk` | object | 431 | 3 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | medieval | `g` | object | 438 | 72 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | medieval | `pole` | object | 439 | 3 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | medieval | `tw` | object | 440 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | medieval | `bushF` | function | 441 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | chỉ riêng cảnh này: dựng 1 vật của medieval, không cảnh nào khác có bản tương tự |
| - | medieval | `bg` | object | 442 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | medieval | `bush` | object | 443 | 3 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | medieval | `staves` | object | 445 | 3 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | medieval | `brl` | object | 446 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | medieval | `bm` | object | 447 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | medieval | `b` | object | 448 | 24 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | medieval | `h` | object | 449 | 58 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | medieval | `logG` | object | 451 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | medieval | `logs` | object | 452 | 6 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | medieval | `d` | object | 452 | 93 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | medieval | `stoneF` | function | 461 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | chỉ riêng cảnh này: dựng 1 vật của medieval, không cảnh nào khác có bản tương tự |
| - | medieval | `sg` | object | 462 | 5 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | medieval | `st` | object | 463 | 5 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | medieval | `d` | object | 463 | 93 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | medieval | `wisp` | object | 466 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | medieval | `ws` | object | 467 | 3 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | orchard | `lin` | function | 14 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | chỉ riêng cảnh này: dựng 1 vật của orchard, không cảnh nào khác có bản tương tự |
| - | orchard | `ROW_X` | object | 18 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | dữ liệu sắp đặt của cảnh (vị trí, danh sách, tham số riêng) |
| - | orchard | `TREE_Z` | object | 19 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | dữ liệu sắp đặt của cảnh (vị trí, danh sách, tham số riêng) |
| - | orchard | `HERO_TREE` | object | 20 | 5 lần trong cảnh; 1 cảnh | giữ trong cảnh | dữ liệu sắp đặt của cảnh (vị trí, danh sách, tham số riêng) |
| - | orchard | `treeList` | table | 61 | 12 lần trong cảnh; 1 cảnh | giữ trong cảnh | dữ liệu sắp đặt của cảnh (bảng toạ độ, kích thước, màu riêng) |
| - | orchard | `fit` | function | 72 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | chỉ riêng cảnh này: dựng 1 vật của orchard, không cảnh nào khác có bản tương tự |
| - | orchard | `toL` | function | 78 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | chỉ riêng cảnh này: dựng 1 vật của orchard, không cảnh nào khác có bản tương tự |
| - | orchard | `PATH` | object | 79 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | orchard | `segs` | object | 79 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | orchard | `treeMats` | object | 82 | 3 lần trong cảnh; 1 cảnh | giữ trong cảnh | vật thể riêng của cảnh (mesh, nhóm hay vật được đặt chỉ trong cảnh này) |
| - | orchard | `far` | function | 90 | 4 lần trong cảnh; 1 cảnh | giữ trong cảnh | chỉ riêng cảnh này: dựng 1 vật của orchard, không cảnh nào khác có bản tương tự |
| - | orchard | `sprigTex` | object | 99 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | texture riêng của cảnh (chỉ cảnh này vẽ hình này) |
| - | orchard | `sprigGeo` | object | 109 | 3 lần trong cảnh; 1 cảnh | giữ trong cảnh | hình khối riêng của cảnh (chỉ cảnh này dựng) |
| - | orchard | `sprigMat` | object | 110 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | vật liệu riêng của cảnh |
| - | orchard | `surf` | object | 111 | 3 lần trong cảnh; 1 cảnh | giữ trong cảnh | vật thể riêng của cảnh (mesh, nhóm hay vật được đặt chỉ trong cảnh này) |
| - | orchard | `camLane` | function | 116 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | chỉ riêng cảnh này: dựng 1 vật của orchard, không cảnh nào khác có bản tương tự |
| - | orchard | `mats` | table | 118 | 13 lần trong cảnh; 1 cảnh | giữ trong cảnh | dữ liệu sắp đặt của cảnh (bảng toạ độ, kích thước, màu riêng) |
| - | orchard | `cols` | table | 118 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | dữ liệu sắp đặt của cảnh (bảng toạ độ, kích thước, màu riêng) |
| - | orchard | `d` | object | 118 | 75 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | orchard | `qq` | object | 118 | 5 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | orchard | `im` | object | 129 | 30 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | orchard | `peel` | function | 136 | 4 lần trong cảnh; 1 cảnh | giữ trong cảnh | chỉ riêng cảnh này: dựng 1 vật của orchard, không cảnh nào khác có bản tương tự |
| - | orchard | `orangeMat` | object | 151 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | vật liệu riêng của cảnh |
| - | orchard | `orangeGeo` | object | 153 | 3 lần trong cảnh; 1 cảnh | giữ trong cảnh | hình khối riêng của cảnh (chỉ cảnh này dựng) |
| - | orchard | `FRUIT` | table | 154 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | dữ liệu sắp đặt của cảnh (bảng toạ độ, kích thước, màu riêng) |
| - | orchard | `mats` | table | 156 | 13 lần trong cảnh; 1 cảnh | giữ trong cảnh | dữ liệu sắp đặt của cảnh (bảng toạ độ, kích thước, màu riêng) |
| - | orchard | `d` | object | 156 | 75 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | orchard | `im` | object | 167 | 30 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | orchard | `iceMat` | object | 173 | 4 lần trong cảnh; 1 cảnh | giữ trong cảnh | vật liệu riêng của cảnh |
| - | orchard | `iceMesh` | function | 199 | 5 lần trong cảnh; 1 cảnh | giữ trong cảnh | chỉ riêng cảnh này: dựng 1 vật của orchard, không cảnh nào khác có bản tương tự |
| - | orchard | `shellF` | function | 202 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | chỉ riêng cảnh này: dựng 1 vật của orchard, không cảnh nào khác có bản tương tự |
| - | orchard | `geo` | object | 205 | 5 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | orchard | `im` | object | 207 | 30 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | orchard | `d` | object | 207 | 75 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | orchard | `icG` | object | 213 | 3 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | orchard | `im` | object | 214 | 30 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | orchard | `d` | object | 214 | 75 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | orchard | `hero` | object | 221 | 22 lần trong cảnh; 1 cảnh | giữ trong cảnh | vật thể riêng của cảnh (mesh, nhóm hay vật được đặt chỉ trong cảnh này) |
| - | orchard | `o` | object | 224 | 20 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | orchard | `stem` | object | 226 | 6 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | orchard | `twig` | object | 227 | 5 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | orchard | `cal` | object | 228 | 3 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | orchard | `bladeF` | function | 229 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | chỉ riêng cảnh này: dựng 1 vật của orchard, không cảnh nào khác có bản tương tự |
| - | orchard | `bg` | object | 230 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | orchard | `leafM` | object | 231 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | orchard | `l` | object | 232 | 13 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | orchard | `caseF` | function | 234 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | chỉ riêng cảnh này: dựng 1 vật của orchard, không cảnh nào khác có bản tương tự |
| - | orchard | `cg` | object | 240 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | orchard | `glass` | object | 243 | 7 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | orchard | `ice` | object | 256 | 14 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | orchard | `DRIPS` | object | 264 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | dữ liệu sắp đặt của cảnh (vị trí, danh sách, tham số riêng) |
| - | orchard | `WOOD` | object | 268 | 4 lần trong cảnh; 1 cảnh | giữ trong cảnh | texture riêng của cảnh (chỉ cảnh này vẽ hình này) |
| - | orchard | `CRATE` | object | 269 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | texture riêng của cảnh (chỉ cảnh này vẽ hình này) |
| - | orchard | `woodM` | object | 270 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | vật liệu riêng của cảnh |
| - | orchard | `woodVM` | object | 284 | 3 lần trong cảnh; 1 cảnh | giữ trong cảnh | vật liệu riêng của cảnh |
| - | orchard | `crateVM` | object | 285 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | vật liệu riêng của cảnh |
| - | orchard | `parts` | table | 290 | 10 lần trong cảnh; 1 cảnh | giữ trong cảnh | dữ liệu sắp đặt của cảnh (bảng toạ độ, kích thước, màu riêng) |
| - | orchard | `fence` | object | 299 | 7 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | orchard | `gp` | table | 301 | 4 lần trong cảnh; 1 cảnh | giữ trong cảnh | dữ liệu sắp đặt của cảnh (bảng toạ độ, kích thước, màu riêng) |
| - | orchard | `gate` | object | 303 | 9 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | orchard | `stencil` | object | 307 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | texture riêng của cảnh (chỉ cảnh này vẽ hình này) |
| - | orchard | `fieldBox` | function | 310 | 3 lần trong cảnh; 1 cảnh | giữ trong cảnh | chỉ riêng cảnh này: dựng 1 vật của orchard, không cảnh nào khác có bản tương tự |
| - | orchard | `PROPS` | object | 320 | 4 lần trong cảnh; 1 cảnh | giữ trong cảnh | vật thể riêng của cảnh (mesh, nhóm hay vật được đặt chỉ trong cảnh này) |
| - | orchard | `om` | object | 323 | 5 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | orchard | `d` | object | 323 | 75 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | orchard | `pts` | table | 333 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | dữ liệu sắp đặt của cảnh (bảng toạ độ, kích thước, màu riêng) |
| - | orchard | `tail` | table | 335 | 0 lần trong cảnh; 1 cảnh | giữ trong cảnh | dữ liệu sắp đặt của cảnh (bảng toạ độ, kích thước, màu riêng) |
| - | orchard | `crv` | object | 336 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | orchard | `hoseTex` | object | 337 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | orchard | `hose` | object | 338 | 4 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | orchard | `nz` | object | 339 | 3 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | orchard | `pipe` | object | 341 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | orchard | `valve` | object | 342 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | orchard | `iceFoot` | object | 343 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | orchard | `THERMO` | object | 348 | 9 lần trong cảnh; 1 cảnh | giữ trong cảnh | vật thể riêng của cảnh (mesh, nhóm hay vật được đặt chỉ trong cảnh này) |
| - | orchard | `post` | object | 350 | 9 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | orchard | `scaleC` | object | 351 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | orchard | `plate` | object | 359 | 5 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | orchard | `col` | object | 362 | 14 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | orchard | `bulb` | object | 364 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | orchard | `tube` | object | 365 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | orchard | `f` | object | 366 | 15 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | orchard | `stakeG` | object | 373 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | orchard | `mound` | object | 374 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | orchard | `sm` | object | 378 | 3 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | orchard | `ic` | object | 378 | 3 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | orchard | `d` | object | 378 | 75 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | orchard | `poleM` | object | 385 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | orchard | `arm` | object | 386 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | orchard | `shade` | object | 387 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | orchard | `FANS` | table | 390 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | dữ liệu sắp đặt của cảnh (bảng toạ độ, kích thước, màu riêng) |
| - | orchard | `g` | object | 392 | 43 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | orchard | `mm` | object | 392 | 17 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | orchard | `leg` | object | 393 | 4 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | orchard | `b` | object | 394 | 20 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | orchard | `hub` | object | 395 | 4 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | orchard | `blade` | object | 396 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | orchard | `motor` | object | 397 | 3 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | orchard | `mats` | table | 404 | 13 lần trong cảnh; 1 cảnh | giữ trong cảnh | dữ liệu sắp đặt của cảnh (bảng toạ độ, kích thước, màu riêng) |
| - | orchard | `d` | object | 404 | 75 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | orchard | `im` | object | 407 | 30 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | orchard | `twig` | object | 408 | 5 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | war | `vcMat` | function | 13 | 5 lần trong cảnh; 1 cảnh | giữ trong cảnh | chỉ riêng cảnh này: dựng 1 vật của war, không cảnh nào khác có bản tương tự |
| - | war | `ST` | table | 21 | 12 lần trong cảnh; 1 cảnh | giữ trong cảnh | dữ liệu sắp đặt của cảnh (bảng toạ độ, kích thước, màu riêng) |
| - | war | `cr` | function | 23 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | chỉ riêng cảnh này: dựng 1 vật của war, không cảnh nào khác có bản tương tự |
| - | war | `prof` | function | 24 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | chỉ riêng cảnh này: dựng 1 vật của war, không cảnh nào khác có bản tương tự |
| - | war | `COCKPIT` | table | 27 | 3 lần trong cảnh; 1 cảnh | giữ trong cảnh | dữ liệu sắp đặt của cảnh (bảng toạ độ, kích thước, màu riêng) |
| - | war | `COCK_H` | table | 27 | 4 lần trong cảnh; 1 cảnh | giữ trong cảnh | dữ liệu sắp đặt của cảnh (bảng toạ độ, kích thước, màu riêng) |
| - | war | `fusF` | function | 28 | 6 lần trong cảnh; 1 cảnh | giữ trong cảnh | chỉ riêng cảnh này: dựng 1 vật của war, không cảnh nào khác có bản tương tự |
| - | war | `thick` | function | 33 | 4 lần trong cảnh; 1 cảnh | giữ trong cảnh | chỉ riêng cảnh này: dựng 1 vật của war, không cảnh nào khác có bản tương tự |
| - | war | `wingY` | function | 35 | 6 lần trong cảnh; 1 cảnh | giữ trong cảnh | chỉ riêng cảnh này: dựng 1 vật của war, không cảnh nào khác có bản tương tự |
| - | war | `chordAt` | function | 36 | 4 lần trong cảnh; 1 cảnh | giữ trong cảnh | chỉ riêng cảnh này: dựng 1 vật của war, không cảnh nào khác có bản tương tự |
| - | war | `wingF` | function | 38 | 3 lần trong cảnh; 1 cảnh | giữ trong cảnh | chỉ riêng cảnh này: dựng 1 vật của war, không cảnh nào khác có bản tương tự |
| - | war | `tailF` | function | 42 | 3 lần trong cảnh; 1 cảnh | giữ trong cảnh | chỉ riêng cảnh này: dựng 1 vật của war, không cảnh nào khác có bản tương tự |
| - | war | `finF` | function | 45 | 3 lần trong cảnh; 1 cảnh | giữ trong cảnh | chỉ riêng cảnh này: dựng 1 vật của war, không cảnh nào khác có bản tương tự |
| - | war | `DE` | table | 49 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | dữ liệu sắp đặt của cảnh (bảng toạ độ, kích thước, màu riêng) |
| - | war | `DG` | table | 49 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | dữ liệu sắp đặt của cảnh (bảng toạ độ, kích thước, màu riêng) |
| - | war | `SKY` | table | 49 | 3 lần trong cảnh; 1 cảnh | giữ trong cảnh | dữ liệu sắp đặt của cảnh (bảng toạ độ, kích thước, màu riêng) |
| - | war | `camo` | function | 50 | 6 lần trong cảnh; 1 cảnh | giữ trong cảnh | chỉ riêng cảnh này: dựng 1 vật của war, không cảnh nào khác có bản tương tự |
| - | war | `panel` | function | 51 | 6 lần trong cảnh; 1 cảnh | giữ trong cảnh | chỉ riêng cảnh này: dựng 1 vật của war, không cảnh nào khác có bản tương tự |
| - | war | `fusPaint` | function | 52 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | chỉ riêng cảnh này: dựng 1 vật của war, không cảnh nào khác có bản tương tự |
| - | war | `wingPaint` | function | 56 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | chỉ riêng cảnh này: dựng 1 vật của war, không cảnh nào khác có bản tương tự |
| - | war | `finPaint` | function | 62 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | chỉ riêng cảnh này: dựng 1 vật của war, không cảnh nào khác có bản tương tự |
| - | war | `fusGeo` | object | 66 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | hình khối riêng của cảnh (chỉ cảnh này dựng) |
| - | war | `wingGeo` | object | 67 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | hình khối riêng của cảnh (chỉ cảnh này dựng) |
| - | war | `tailGeo` | object | 68 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | hình khối riêng của cảnh (chỉ cảnh này dựng) |
| - | war | `finGeo` | object | 69 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | hình khối riêng của cảnh (chỉ cảnh này dựng) |
| - | war | `spinGeo` | object | 71 | 3 lần trong cảnh; 1 cảnh | giữ trong cảnh | hình khối riêng của cảnh (chỉ cảnh này dựng) |
| - | war | `bladeF` | function | 72 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | chỉ riêng cảnh này: dựng 1 vật của war, không cảnh nào khác có bản tương tự |
| - | war | `bladeGeo` | object | 75 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | hình khối riêng của cảnh (chỉ cảnh này dựng) |
| - | war | `gearF` | function | 78 | 3 lần trong cảnh; 1 cảnh | giữ trong cảnh | chỉ riêng cảnh này: dựng 1 vật của war, không cảnh nào khác có bản tương tự |
| - | war | `gearGeo` | object | 79 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | hình khối riêng của cảnh (chỉ cảnh này dựng) |
| - | war | `tireGeo` | object | 80 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | hình khối riêng của cảnh (chỉ cảnh này dựng) |
| - | war | `hubGeo` | object | 81 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | hình khối riêng của cảnh (chỉ cảnh này dựng) |
| - | war | `twF` | function | 83 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | chỉ riêng cảnh này: dựng 1 vật của war, không cảnh nào khác có bản tương tự |
| - | war | `twGeo` | object | 84 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | hình khối riêng của cảnh (chỉ cảnh này dựng) |
| - | war | `twTire` | object | 85 | 3 lần trong cảnh; 1 cảnh | giữ trong cảnh | hình khối riêng của cảnh (chỉ cảnh này dựng) |
| - | war | `glassM` | object | 87 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | vật liệu riêng của cảnh |
| - | war | `hoodF` | function | 88 | 5 lần trong cảnh; 1 cảnh | giữ trong cảnh | chỉ riêng cảnh này: dựng 1 vật của war, không cảnh nào khác có bản tương tự |
| - | war | `screenF` | function | 89 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | chỉ riêng cảnh này: dựng 1 vật của war, không cảnh nào khác có bản tương tự |
| - | war | `hoodGeo` | object | 90 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | hình khối riêng của cảnh (chỉ cảnh này dựng) |
| - | war | `screenGeo` | object | 90 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | hình khối riêng của cảnh (chỉ cảnh này dựng) |
| - | war | `frameF` | function | 91 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | chỉ riêng cảnh này: dựng 1 vật của war, không cảnh nào khác có bản tương tự |
| - | war | `frameGeo` | object | 92 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | hình khối riêng của cảnh (chỉ cảnh này dựng) |
| - | war | `fusX` | function | 94 | 3 lần trong cảnh; 1 cảnh | giữ trong cảnh | chỉ riêng cảnh này: dựng 1 vật của war, không cảnh nào khác có bản tương tự |
| - | war | `fusN` | function | 96 | 3 lần trong cảnh; 1 cảnh | giữ trong cảnh | chỉ riêng cảnh này: dựng 1 vật của war, không cảnh nào khác có bản tương tự |
| - | war | `decal` | function | 99 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | chỉ riêng cảnh này: dựng 1 vật của war, không cảnh nào khác có bản tương tự |
| - | war | `redM` | object | 107 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | vật liệu riêng của cảnh |
| - | war | `RINGS` | table | 108 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | dữ liệu sắp đặt của cảnh (bảng toạ độ, kích thước, màu riêng) |
| - | war | `codeTex` | object | 109 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | texture riêng của cảnh (chỉ cảnh này vẽ hình này) |
| - | war | `codeTexB` | object | 110 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | texture riêng của cảnh (chỉ cảnh này vẽ hình này) |
| - | war | `codePatch` | function | 111 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | chỉ riêng cảnh này: dựng 1 vật của war, không cảnh nào khác có bản tương tự |
| - | war | `paintM` | object | 119 | 6 lần trong cảnh; 1 cảnh | giữ trong cảnh | vật liệu riêng của cảnh |
| - | war | `metalM` | object | 119 | 3 lần trong cảnh; 1 cảnh | giữ trong cảnh | vật liệu riêng của cảnh |
| - | war | `tireM` | object | 120 | 3 lần trong cảnh; 1 cảnh | giữ trong cảnh | vật liệu riêng của cảnh |
| - | war | `hubM` | object | 120 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | vật liệu riêng của cảnh |
| - | war | `PATCH` | object | 121 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | hình khối riêng của cảnh (chỉ cảnh này dựng) |
| - | war | `GUNS` | table | 122 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | dữ liệu sắp đặt của cảnh (bảng toạ độ, kích thước, màu riêng) |
| - | war | `spitfire` | function | 125 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | chỉ riêng cảnh này: dựng 1 vật của war, không cảnh nào khác có bản tương tự |
| - | war | `rotX` | object | 146 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | vật thể riêng của cảnh (mesh, nhóm hay vật được đặt chỉ trong cảnh này) |
| - | war | `hl` | object | 146 | 6 lần trong cảnh; 1 cảnh | giữ trong cảnh | vật thể riêng của cảnh (mesh, nhóm hay vật được đặt chỉ trong cảnh này) |
| - | war | `toLocal` | function | 150 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | chỉ riêng cảnh này: dựng 1 vật của war, không cảnh nào khác có bản tương tự |
| - | war | `propDisc` | function | 152 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | chỉ riêng cảnh này: dựng 1 vật của war, không cảnh nào khác có bản tương tự |
| - | war | `spitDist` | function | 153 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | chỉ riêng cảnh này: dựng 1 vật của war, không cảnh nào khác có bản tương tự |
| - | war | `bodyW` | object | 155 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | vật thể riêng của cảnh (mesh, nhóm hay vật được đặt chỉ trong cảnh này) |
| - | war | `W` | function | 155 | 16 lần trong cảnh; 1 cảnh | giữ trong cảnh | chỉ riêng cảnh này: dựng 1 vật của war, không cảnh nào khác có bản tương tự |
| - | war | `hessian` | object | 185 | 3 lần trong cảnh; 1 cảnh | giữ trong cảnh | texture riêng của cảnh (chỉ cảnh này vẽ hình này) |
| - | war | `bagGeos` | object | 188 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | dữ liệu sắp đặt của cảnh (vị trí, danh sách, tham số riêng) |
| - | war | `bagM` | object | 192 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | vật liệu riêng của cảnh |
| - | war | `BAGS` | table | 193 | 3 lần trong cảnh; 1 cảnh | giữ trong cảnh | dữ liệu sắp đặt của cảnh (bảng toạ độ, kích thước, màu riêng) |
| - | war | `wall` | function | 194 | 5 lần trong cảnh; 1 cảnh | giữ trong cảnh | chỉ riêng cảnh này: dựng 1 vật của war, không cảnh nào khác có bản tương tự |
| - | war | `pen` | function | 208 | 10 lần trong cảnh; 1 cảnh | giữ trong cảnh | chỉ riêng cảnh này: dựng 1 vật của war, không cảnh nào khác có bản tương tự |
| - | war | `DISP` | table | 214 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | dữ liệu sắp đặt của cảnh (bảng toạ độ, kích thước, màu riêng) |
| - | war | `WOOD` | object | 224 | 3 lần trong cảnh; 1 cảnh | giữ trong cảnh | texture riêng của cảnh (chỉ cảnh này vẽ hình này) |
| - | war | `PINE` | object | 224 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | texture riêng của cảnh (chỉ cảnh này vẽ hình này) |
| - | war | `TAR` | object | 224 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | texture riêng của cảnh (chỉ cảnh này vẽ hình này) |
| - | war | `woodM` | object | 232 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | vật liệu riêng của cảnh |
| - | war | `pineM` | object | 233 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | vật liệu riêng của cảnh |
| - | war | `tarM` | object | 234 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | vật liệu riêng của cảnh |
| - | war | `stencil` | object | 238 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | texture riêng của cảnh (chỉ cảnh này vẽ hình này) |
| - | war | `ammoBox` | function | 240 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | chỉ riêng cảnh này: dựng 1 vật của war, không cảnh nào khác có bản tương tự |
| - | war | `caseGeo` | object | 249 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | hình khối riêng của cảnh (chỉ cảnh này dựng) |
| - | war | `brassM` | object | 250 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | vật liệu riêng của cảnh |
| - | war | `BOXES` | object | 251 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | vật thể riêng của cảnh (mesh, nhóm hay vật được đặt chỉ trong cảnh này) |
| - | war | `cartM` | table | 251 | 4 lần trong cảnh; 1 cảnh | giữ trong cảnh | dữ liệu sắp đặt của cảnh (bảng toạ độ, kích thước, màu riêng) |
| - | war | `spots` | table | 253 | 9 lần trong cảnh; 1 cảnh | giữ trong cảnh | dữ liệu sắp đặt của cảnh (bảng toạ độ, kích thước, màu riêng) |
| - | war | `bay` | function | 258 | 6 lần trong cảnh; 1 cảnh | giữ trong cảnh | chỉ riêng cảnh này: dựng 1 vật của war, không cảnh nào khác có bản tương tự |
| - | war | `crv` | object | 261 | 3 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | war | `d` | object | 262 | 86 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | war | `im` | object | 266 | 22 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | war | `panelF` | function | 268 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | chỉ riêng cảnh này: dựng 1 vật của war, không cảnh nào khác có bản tương tự |
| - | war | `pg` | object | 269 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | war | `pm` | object | 270 | 6 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | war | `f` | function | 277 | 22 lần trong cảnh; 1 cảnh | giữ trong cảnh | chỉ riêng cảnh này: dựng 1 vật của war, không cảnh nào khác có bản tương tự |
| - | war | `geo` | object | 280 | 11 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | war | `g` | object | 281 | 60 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | war | `body` | object | 282 | 17 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | war | `wg` | object | 283 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | war | `w` | object | 284 | 79 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | war | `plate` | object | 285 | 3 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | war | `cab` | object | 289 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | war | `cable` | object | 290 | 3 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | war | `shp` | object | 296 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | war | `cg` | object | 297 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | war | `c` | object | 298 | 153 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | war | `f` | function | 307 | 22 lần trong cảnh; 1 cảnh | giữ trong cảnh | chỉ riêng cảnh này: dựng 1 vật của war, không cảnh nào khác có bản tương tự |
| - | war | `geo` | object | 308 | 11 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | war | `pk` | object | 309 | 6 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | war | `strapM` | object | 310 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | war | `c` | object | 311 | 153 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | war | `st` | object | 312 | 4 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | war | `buckle` | object | 313 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | war | `dg` | object | 320 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | war | `drumTex` | object | 321 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | war | `d` | object | 322 | 86 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | war | `stand` | object | 326 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | war | `arm` | object | 327 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | war | `hood` | object | 328 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | war | `leg` | object | 329 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | war | `parts` | table | 336 | 9 lần trong cảnh; 1 cảnh | giữ trong cảnh | dữ liệu sắp đặt của cảnh (bảng toạ độ, kích thước, màu riêng) |
| - | war | `hut` | object | 339 | 8 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | war | `roofTex` | object | 340 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | war | `rf` | object | 341 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | war | `door` | object | 342 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | war | `win` | object | 343 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | war | `sign` | object | 344 | 5 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | war | `sling` | object | 349 | 5 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | war | `bell` | object | 359 | 5 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | war | `gal` | object | 360 | 5 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | war | `tf` | function | 368 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | chỉ riêng cảnh này: dựng 1 vật của war, không cảnh nào khác có bản tương tự |
| - | war | `geo` | object | 370 | 11 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | war | `tm` | object | 371 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | war | `mats` | table | 371 | 7 lần trong cảnh; 1 cảnh | giữ trong cảnh | dữ liệu sắp đặt của cảnh (bảng toạ độ, kích thước, màu riêng) |
| - | war | `cols` | table | 371 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | dữ liệu sắp đặt của cảnh (bảng toạ độ, kích thước, màu riêng) |
| - | war | `d` | object | 371 | 86 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | war | `inPen` | function | 372 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | chỉ riêng cảnh này: dựng 1 vật của war, không cảnh nào khác có bản tương tự |
| - | war | `im` | object | 375 | 22 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | war | `LEAF` | table | 381 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | dữ liệu sắp đặt của cảnh (bảng toạ độ, kích thước, màu riêng) |
| - | war | `LEAF_LT` | table | 381 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | dữ liệu sắp đặt của cảnh (bảng toạ độ, kích thước, màu riêng) |
| - | war | `BARK` | table | 381 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | dữ liệu sắp đặt của cảnh (bảng toạ độ, kích thước, màu riêng) |
| - | war | `spots` | table | 390 | 9 lần trong cảnh; 1 cảnh | giữ trong cảnh | dữ liệu sắp đặt của cảnh (bảng toạ độ, kích thước, màu riêng) |
| - | war | `corr` | object | 398 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | war | `hs` | object | 399 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | war | `hg` | object | 400 | 1 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | war | `h` | object | 401 | 68 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | war | `doorM` | object | 402 | 3 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | war | `SOCK` | object | 405 | 5 lần trong cảnh; 1 cảnh | giữ trong cảnh | vật thể riêng của cảnh (mesh, nhóm hay vật được đặt chỉ trong cảnh này) |
| - | war | `ring` | object | 408 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | war | `sg` | object | 409 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | war | `st` | object | 410 | 4 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |
| - | war | `sm` | object | 411 | 2 lần trong cảnh; 1 cảnh | giữ trong cảnh | biến tạm trong 1 khối dựng của cảnh |

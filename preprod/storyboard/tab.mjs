// tab.html: the fragment for the review page (section 1: the 12 plan rows; section 2: the panel cards). Written by check.mjs after a plain run.
// Images: sb/v2/<id>.jpg (card, with the grid overlay) and sb/v2/full/<id>.jpg (clean still), both written by board.mjs into review/sb/v2/.
import fs from 'fs'; import path from 'path';
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const VI = {   // Vietnamese reading of each row's machine value: what the machine measured, in plain words
  'CAMERA ANGLE': 'góc máy: tỉ lệ ngang mắt / thấp / từ trên xuống, không ba ô liền một góc',
  'OTS / 3/4 VIEW': 'ô hai người: qua vai hoặc 3/4, thấy mặt người nói, không ai nhìn thẳng máy cả hai',
  'RULE OF THIRDS': 'chủ thể gần đường 1/3, trên vùng phụ đề, còn chỗ trên đầu, người còn ≥80% điểm ảnh, không vật nào che >30% khung',
  'DEPTH STAGING': 'mỗi ô toàn có đủ trước / giữa / sau',
  'CAMERA MOVEMENT': 'mỗi ô một kiểu máy, ≥50% đứng yên, câu "You see" và ô cuối đứng yên',
  'PANEL': 'một lệnh ra 22 ô từ script, đủ 24 trường, đủ ảnh',
  'SHOT LIST': 'CSV dựng lại từ ô, khớp 100%',
  'TRANSITIONS': 'cách cắt: không dissolve/fade/wipe, một cú cắt cứng ở chỗ lật, ô cuối khớp ô hook',
  'CONTINUITY / 180° RULE': 'không vượt trục, đạo cụ không đổi tay/màu, một ánh sáng trong một câu',
  'ACTION NOTE / ACTING BEAT': 'mỗi ô có ghi chú hành động và tư thế, lệch từ nhấn ≤0,3 s',
  'SHOT SIZES': 'cỡ cảnh đo được mỗi ô, mỗi câu có ô đúng cỡ script',
  'INSERT SHOT': 'ô cận vật anh hùng: tỉ lệ ô, vật được gọi tên lấp ≥40% khung (đo trong ảnh)' };
export function writeTab(C, rows) {
  const FIELDS = C.fields, panels = C.D.panels, keys = Object.keys(FIELDS[0]);
  const vo = (p, f) => { let t = esc(p.lineRow.text); for (const w of p.lineRow.emphasis) t = t.replace(new RegExp(`\\b${esc(w)}\\b`, 'i'), m => `<mark>${m}</mark>`); return t; };
  const rowHtml = rows.map(r => `<tr><td><b data-kw="${esc(r.key)}">${esc(r.key)}</b><span class="kw">${esc(r.gloss)}</span></td><td>${esc(VI[r.key])}<br><small>${esc(r.parts.map(p => `${p.id}: ${p.value}`).join(' | '))}</small></td><td>Chờ đo</td><td>${r.ok ? '<span class="y">Đạt</span>' : '<span class="n">Chưa đạt</span>'}</td></tr>`).join('\n');
  const cards = panels.map((p, i) => `<div class="slot" data-asset="panel-${p.id}" data-round="v2" data-status="ok"><div class="sbcard"><a href="sb/v2/full/${p.id}.jpg" target="_blank"><img src="sb/v2/${p.id}.jpg" data-src="storyboard/out/panels/${p.id}-grid.png" data-full="sb/v2/full/${p.id}.jpg" width="480" alt="${p.id}" loading="lazy"></a>
<div class="sbfields">${keys.map(k => k === 'MISSING' && FIELDS[i][k] ? `<div class="sbrow sbmiss"><b class="sblab" data-kw="${esc(k)}">${esc(k)}</b> <span class="sbval"><b>Engine chưa có, ô đang vẽ hình thay:</b> ${esc(FIELDS[i][k])}</span></div>` : `<div class="sbrow"><b class="sblab" data-kw="${esc(k)}">${esc(k)}</b> <span class="sbval">${k === 'VO' ? vo(p) : esc(FIELDS[i][k])}</span></div>`).join('\n')}</div></div></div>`).join('\n');
  const miss = new Map(); panels.forEach((p, i) => { const m = FIELDS[i].MISSING; if (!m) return; for (const one of m.split('; ')) { const what = one.split(':')[0]; if (!miss.has(what)) miss.set(what, { why: one.slice(what.length + 1).trim(), ids: [] }); miss.get(what).ids.push(p.id); } });
  const missHtml = miss.size ? `<div class="sbmissbox"><h3>MISSING: ${miss.size} chuyển động hoặc vật engine chưa có, ${[...miss.values()].reduce((a, m) => a + m.ids.length, 0)} ô đang vẽ hình thay</h3>
<p>MISSING nghĩa là phim cần chuyển động hoặc vật này, nhưng engine chưa làm được. Storyboard không thiếu ô: ô vẫn có, chỉ vẽ tư thế đứng yên gần nhất. Việc này phải làm trước animatic.</p>
<table><tr><th>Thiếu gì</th><th>Ô</th><th>Ô đang vẽ thay bằng</th></tr>
${[...miss].map(([what, m]) => `<tr><td><b>${esc(what)}</b></td><td>${m.ids.join(', ')}</td><td>${esc(m.why)}</td></tr>`).join('\n')}
</table></div>` : '';
  const html = `<section class="sb2">
<style>.sb2 table{border-collapse:collapse;width:100%}.sb2 th,.sb2 td{border:1px solid #ccc;padding:6px 8px;vertical-align:top;text-align:left}.sb2 .kw{display:block;font-size:12px;color:#777}.sb2 .y{color:#1a7f37;font-weight:700}.sb2 .n{color:#c62828;font-weight:700}.sb2 .sbmiss{background:#fdecea;border:2px solid #c62828;border-radius:6px;padding:4px 6px}.sb2 .sbmiss .sblab{color:#c62828}.sb2 .sbmissbox{border:2px solid #c62828;background:#fff5f4;border-radius:8px;padding:10px 14px;margin:14px 0}.sb2 .sbmissbox h3{color:#c62828;margin-top:0}.sb2 .sbcard{display:flex;gap:14px;margin:0 0 18px;padding:10px;border:1px solid #ddd;border-radius:8px}.sb2 .sbcard img{display:block;width:240px;height:auto;border-radius:4px}.sb2 .sbfields{flex:1;min-width:0;font-size:12px}.sb2 .sblab{display:inline-block;min-width:130px;font:600 11px ui-monospace,Menlo,monospace;color:#555}.sb2 mark{background:none;color:#b8860b;font-weight:700}.sb2 .cards{display:block}</style>
<h3>1. Máy kiểm 12 việc của Storyboard: ${rows.filter(r => r.ok).length}/12 đạt</h3>
<table><tr><th>Việc</th><th>Máy kiểm</th><th>Taste</th><th>Kết quả</th></tr>
${rowHtml}
</table>
${missHtml}
<h3>2. 22 ô storyboard v2: tư thế thật, taxi, đạo cụ</h3>
<div class="cards">
${cards}
</div>
</section>
`;
  fs.writeFileSync(path.join(C.outDir, 'tab.html'), html);
}

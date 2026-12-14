"""tools/regress.py — the orchard regression test: the engine's orchard must match the approved v2 film.
python regress.py <new.mp4> <v2.mp4>   mean luma (BT.601) at 1.5 / 5 / 6.5 / 9.5 s within ±5 % of v2, 300 frames, 480x854."""
import sys, subprocess, json, numpy as np
new, ref = sys.argv[1:3]
def info(v): return json.loads(subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'v:0', '-count_frames', '-show_entries', 'stream=width,height,nb_read_frames,r_frame_rate', '-of', 'json', v], capture_output=True, text=True).stdout)['streams'][0]
def luma(v, t):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', v, '-vf', f"select=eq(n\\,{round(t * 30)})", '-vsync', '0', '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], capture_output=True).stdout
    return (np.frombuffer(raw, np.uint8).reshape(-1, 3).astype(float) @ [.299, .587, .114]).mean()
ok = True; I = info(new)
fmt = (I['width'], I['height'], int(I['nb_read_frames']), I['r_frame_rate'])
ok &= fmt == (480, 854, 300, '30/1'); print(f'format {fmt[0]}x{fmt[1]}, {fmt[2]} frames, {fmt[3]} fps: {"PASS" if ok else "FAIL (need 480x854, 300 frames, 30 fps)"}')
for t in (1.5, 5, 6.5, 9.5):
    a, b = luma(ref, t), luma(new, t); d = b / a - 1; good = abs(d) <= .05; ok &= good
    print(f'{t:>4} s  v2 {a:5.1f}  engine {b:5.1f}  {d * 100:+5.1f} %  {"PASS" if good else "FAIL (need within ±5 %)"}')
print('RESULT:', 'PASS' if ok else 'FAIL'); sys.exit(0 if ok else 1)

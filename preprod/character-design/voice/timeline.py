# Whisper pads short clips and gives no syllables, so the marks come from the take's own loudness.
import json, numpy as np, soundfile as sf
TAKE, OFF = "die1", 4.0
a, sr = sf.read(f"{TAKE}.wav"); a = a if a.ndim == 1 else a.mean(1); h = int(sr * .02)
r = np.array([np.sqrt((a[k:k + h] ** 2).mean()) for k in range(0, len(a) - h, h)]); r /= r.max()
on = np.where(r > .08)[0]; t0, t1 = on[0] * .02, (on[-1] + 1) * .02
g = 15 + int(np.argmin(r[15:25])); gap = g * .02
p2 = g + 1 + int(np.argmax(r[g + 1:g + 8])); dip = p2 + 1 + int(np.argmin(r[p2 + 1:p2 + 8]))
M = {"Die": t0, "ie": t0 + .22, "b": gap, "bitch": gap, "bi": gap + .04, "tch": dip * .02, "end": t1}
words = {k: round(OFF + v, 3) for k, v in M.items()}
json.dump({"take": TAKE, "offset": OFF, "marks": words, "words": [{"word": "Die,", "t0": words["Die"], "t1": words["b"]}, {"word": "bitch!", "t0": words["bitch"], "t1": words["end"]}]}, open("words.json", "w"), indent=1)
print(words)

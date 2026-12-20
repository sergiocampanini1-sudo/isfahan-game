"""Straighten parts of photographs into textures. Run inside Blender (for its numpy and image I/O):
  Blender -b --python tools/warp.py -- jobs.json
Each job: {"src","out","w","h", and one of
  "pts": [[x,y] TL, TR, BR, BL]            perspective-correct that quadrilateral to w x h
  "dome": {"cx","prof":[[y,halfWidth],..],"deg"}   unwrap a dome/drum seen side-on: u = angle (-deg..deg), v = height
  optional "alphaArch": {...} is not handled here.}
Pixel coordinates are in the source image, y down. Output is PNG."""
import bpy, json, sys
import numpy as np

def load(path):
    im = bpy.data.images.load(path); w, h = im.size
    a = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(a)
    bpy.data.images.remove(im)
    return a.reshape(h, w, 4)[::-1]            # row 0 = top

def save(a, path):
    h, w = a.shape[:2]
    im = bpy.data.images.new('o', w, h, alpha=True)
    im.pixels.foreach_set(np.ascontiguousarray(a[::-1], dtype=np.float32).ravel())
    im.filepath_raw = path; im.file_format = 'PNG'; im.save(); bpy.data.images.remove(im)

def sample(a, x, y):
    h, w = a.shape[:2]
    x = np.clip(x, 0, w - 1.001); y = np.clip(y, 0, h - 1.001)
    x0 = x.astype(np.int32); y0 = y.astype(np.int32); fx = (x - x0)[..., None]; fy = (y - y0)[..., None]
    return (a[y0, x0] * (1 - fx) + a[y0, x0 + 1] * fx) * (1 - fy) + (a[y0 + 1, x0] * (1 - fx) + a[y0 + 1, x0 + 1] * fx) * fy

def homography(dst, src):
    A, b = [], []
    for (u, v), (x, y) in zip(dst, src):
        A.append([u, v, 1, 0, 0, 0, -u * x, -v * x]); b.append(x)
        A.append([0, 0, 0, u, v, 1, -u * y, -v * y]); b.append(y)
    return np.append(np.linalg.solve(np.array(A, float), np.array(b, float)), 1).reshape(3, 3)

cache = {}
for j in json.load(open(sys.argv[sys.argv.index('--') + 1])):
    a = cache.get(j['src'])
    if a is None: a = cache[j['src']] = load(j['src'])
    w, h = j['w'], j['h']
    hh = int(round(h * (1 + j.get('extB', 0))))
    u, v = np.meshgrid(np.arange(w) + 0.5, np.arange(hh) + 0.5)
    if 'pts' in j:
        H = homography([(0, 0), (w, 0), (w, h), (0, h)], j['pts'])
        d = H[2, 0] * u + H[2, 1] * v + 1
        x = (H[0, 0] * u + H[0, 1] * v + H[0, 2]) / d; y = (H[1, 0] * u + H[1, 1] * v + H[1, 2]) / d
    else:
        D = j['dome']; prof = np.array(D['prof'], float)       # rows of [y, halfWidth], top to bottom
        y = prof[0, 0] + (prof[-1, 0] - prof[0, 0]) * v / h
        r = np.interp(y, prof[:, 0], prof[:, 1])
        ang = np.radians(D['deg']) * (2 * u / w - 1)
        x = D['cx'] + r * np.sin(ang); y = y + D.get('sag', 0) * r * (1 - np.cos(ang))
    out = sample(a, x - 0.5, y - 0.5); out[..., 3] = 1
    for op in j.get('ops', []):
        n = out.shape[0]
        if op[0] == 'mirrorBottom': k = int(n * op[1]); m = n - k; out[k:] = out[k - m:k][::-1]
        if op[0] == 'padMirror': m = int(n * op[1]); out = np.concatenate([out, out[n - m:][::-1]], 0)
        if op[0] == 'mirrorRect': c = int(out.shape[1] * op[1]); k = int(n * op[2]); m = n - k; out[k:, :c] = out[k - m:k, :c][::-1]
        if op[0] == 'mirrorLR': k = int(n * op[1]); hw = out.shape[1] // 2; out[k:, -hw:] = out[k:, :hw][:, ::-1]
        if op[0] == 'dado':
            m = int(n * op[1]); rng = np.random.default_rng(3)
            out[n - m:, :, :3] = np.array(op[2]) * (0.93 + 0.07 * rng.random((m, out.shape[1], 1))); out[n - m:n - m + 3, :, :3] *= 0.55
    save(out, j['out']); print('wrote', j['out'], w, h)

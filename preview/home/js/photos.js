export const LAYER = 512;

// Stream thumbs travel in a handful of JPEG atlases. Each photograph is cropped back out and
// stretched into its own 512×512 layer; the curtain shader restores the real aspect, so every
// thread is still PHOTO_W wide and PHOTO_W/aspect tall.
export function createPhotoArray(gl, count) {
  const limit = gl.getParameter(gl.MAX_ARRAY_TEXTURE_LAYERS);
  if (count > limit) throw new Error(`This device supports at most ${limit} photos; the catalog has ${count}.`);
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, tex);
  gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1 + Math.log2(LAYER), gl.RGBA8, LAYER, LAYER, count);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return tex;
}

// fetch follows a cross-origin redirect (raw.githack.com → raw.githubusercontent.com)
// and createImageBitmap reads the bytes, so a wrong Content-Type does not blank the photo.
async function fetchBlob(src, priority) {
  const res = await fetch(src, priority ? { priority } : undefined);
  if (!res.ok) throw new Error(`Could not load ${src}`);
  return res.blob();
}

// Bytes are fetched in parallel; only one atlas is decoded at a time, so a phone does not
// hold every sheet expanded in memory.
async function decodeBlob(blob) {
  try {
    return { image: await createImageBitmap(blob), release() {} };
  } catch (err) {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const url = URL.createObjectURL(blob);
    await new Promise((resolve, reject) => { img.onload = resolve; img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Could not decode a photo atlas')); }; img.src = url; });
    return { image: img, release() { URL.revokeObjectURL(url); } };
  }
}

async function layerOf(atlas, frame) {
  const [x, y, w, h] = frame;
  try {
    return await createImageBitmap(atlas, x, y, w, h, { resizeWidth: LAYER, resizeHeight: LAYER, resizeQuality: 'high' });
  } catch (err) {
    const canvas = document.createElement('canvas');
    canvas.width = LAYER; canvas.height = LAYER;
    canvas.getContext('2d').drawImage(atlas, x, y, w, h, 0, 0, LAYER, LAYER);
    return canvas;
  }
}

function upload(gl, tex, layer, img) {
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, tex);
  gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, layer, LAYER, LAYER, 1, gl.RGBA, gl.UNSIGNED_BYTE, img);
  img.close?.();
}

function mip(gl, tex) {
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, tex);
  gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
}

// Priority atlas downloads alone at high priority so first visible photos appear as soon as
// it decodes. Remaining atlases are lazy: streamTextures resolves after the priority atlas and
// returns { loadRest }, which the caller invokes when the camera moves in toward the photographs.
export async function streamTextures(gl, tex, photos, atlases, onProgress, preferredOrder = null) {
  const groups = new Map();
  photos.forEach((p, i) => {
    if (p.atlas == null || !atlases?.[p.atlas]) return;
    if (!groups.has(p.atlas)) groups.set(p.atlas, []);
    groups.get(p.atlas).push(i);
  });
  const keys = [...groups.keys()].sort((a, b) => a - b);
  let order = keys;
  if (Array.isArray(preferredOrder) && preferredOrder.length) {
    const seen = new Set();
    const ranked = [];
    for (const id of preferredOrder) {
      if (groups.has(id) && !seen.has(id)) { seen.add(id); ranked.push(id); }
    }
    for (const id of keys) {
      if (!seen.has(id)) ranked.push(id);
    }
    order = ranked;
  }
  let done = 0;
  const total = Math.max(photos.length, 1);
  const report = () => onProgress(done / total);
  let sinceMip = 0;
  let firstMipDone = false;
  const note = async () => {
    const stride = firstMipDone ? 8 : 4;
    if (++sinceMip < stride) return;
    mip(gl, tex); sinceMip = 0; firstMipDone = true;
    await new Promise(resolve => setTimeout(resolve, 0));
  };

  if (!order.length) {
    report();
    return { priority: null, restCount: 0, loadRest: () => Promise.resolve() };
  }

  // Fetch the opening-view priority atlas first without competing for bandwidth.
  const blobs = new Array(order.length);
  blobs[0] = fetchBlob(atlases[order[0]].src, 'high');
  let restStarted = false;
  const startRestFetches = () => {
    if (restStarted) return;
    restStarted = true;
    for (let k = 1; k < order.length; k++) {
      blobs[k] = fetchBlob(atlases[order[k]].src, 'low');
    }
  };

  async function loadAtlas(n) {
    const id = order[n];
    const mark = done;
    let decoded = null;
    try {
      const blob = await blobs[n];
      decoded = await decodeBlob(blob);
      for (const i of groups.get(id)) {
        const img = await layerOf(decoded.image, photos[i].frame);
        upload(gl, tex, i, img);
        done++; report();
        await note();
      }
    } catch (err) {
      console.warn(err);
      done += groups.get(id).length - (done - mark);
      report();
    } finally {
      decoded?.image.close?.();
      decoded?.release();
    }
    mip(gl, tex); sinceMip = 0;
    await new Promise(resolve => setTimeout(resolve, 0));
  }

  // Phase 1: only the opening-view priority atlas loads now. The remaining atlases are not
  // requested until the caller asks for them (the camera moves in toward the photographs,
  // or a thread is pointed at), so they no longer compete with the first screen.
  await loadAtlas(0);
  let restPromise = null;
  const loadRest = () => {
    if (!restPromise) {
      restPromise = (async () => {
        startRestFetches();
        for (let n = 1; n < order.length; n++) await loadAtlas(n);
        mip(gl, tex);
      })();
    }
    return restPromise;
  };
  return { priority: order[0], restCount: Math.max(0, order.length - 1), loadRest };
}

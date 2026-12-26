// D8 drainage. Resolve depressions as local basins, never route uphill.
export function drain(r) {
  const { n, heights: h, green, step } = r;
  const flow = new Float32Array(h.length);
  const next = (r.downstream = new Int32Array(h.length).fill(-1));
  const incoming = new Uint8Array(h.length);
  const queue = new Int32Array(h.length);
  const river = (r.river = new Float32Array(h.length));
  let end = 0;
  for (let z = 1; z < n - 1; z++)
    for (let x = 1; x < n - 1; x++) {
      const k = z * n + x;
      if (h[k] <= 0) continue;
      flow[k] = step * step * (0.08 + green[k] ** 2);
      let best = 0;
      for (let dz = -1; dz <= 1; dz++)
        for (let dx = -1; dx <= 1; dx++) {
          const j = k + dx + n * dz;
          const slope = (h[k] - h[j]) * (dx && dz ? Math.SQRT1_2 : 1);
          if (slope > best) {
            best = slope;
            next[k] = j;
          }
        }
      if (next[k] >= 0) incoming[next[k]]++;
    }
  for (let i = 0; i < h.length; i++) if (!incoming[i]) queue[end++] = i;
  for (let i = 0; i < end; i++) {
    const k = queue[i],
      j = next[k];
    if (j < 0) continue;
    flow[j] += flow[k];
    if (!--incoming[j]) queue[end++] = j;
  }
  for (let k = 0; k < h.length; k++) {
    if (h[k] <= 0 || flow[k] < 16) continue;
    river[k] = Math.min(1, Math.sqrt((flow[k] - 16) / 95));
    green[k] = Math.min(1, green[k] + 0.32 * river[k]);
  }
}

// Rasterize the drainage network at a higher resolution than the height mesh.
// The map and ground share this mask, including diagonal tributaries.
export function channels(r) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = r.n > 300 ? 2048 : 1536;
  const ctx = canvas.getContext('2d'),
    scale = canvas.width / (r.n - 1);
  ctx.fillStyle = 'black';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.lineCap = 'round';
  for (let k = 0; k < r.river.length; k++) {
    const dst = r.downstream[k],
      flow = r.river[k];
    if (flow < 0.24 || dst < 0 || r.heat[dst] > 0.18) continue;
    ctx.strokeStyle = 'white';
    ctx.lineWidth = ((0.094 + 0.36 * flow) * canvas.width) / r.size;
    ctx.beginPath();
    ctx.moveTo((k % r.n) * scale, Math.floor(k / r.n) * scale);
    const u = k % r.n,
      v = Math.floor(k / r.n);
    const dx = (dst % r.n) - u,
      dz = Math.floor(dst / r.n) - v;
    const swing = 0.25 * Math.sin((u + r.x / r.step) * 47 + (v + r.z / r.step) * 29);
    ctx.quadraticCurveTo(
      (u + 0.5 * dx + dz * swing) * scale,
      (v + 0.5 * dz - dx * swing) * scale,
      (u + dx) * scale,
      (v + dz) * scale,
    );
    ctx.stroke();
  }
  return canvas;
}

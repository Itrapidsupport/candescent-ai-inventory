/* Photo compression off the main thread: max 2048 px JPEG q0.82 with a time stamp burned in, plus a 640 px thumbnail for the PDF. */
self.onmessage = async (e) => {
  const { id, file, stamp } = e.data;
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
    const full = await render(bmp, 2048, 0.82, stamp);
    const thumb = await render(bmp, 640, 0.72, stamp);
    bmp.close && bmp.close();
    self.postMessage({ id, full, thumb });
  } catch (err) {
    self.postMessage({ id, error: String(err) });
  }
};
async function render(bmp, max, q, stamp) {
  const s = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * s), h = Math.round(bmp.height * s);
  const c = new OffscreenCanvas(w, h);
  const g = c.getContext("2d");
  g.drawImage(bmp, 0, 0, w, h);
  if (stamp) {
    const fs = Math.max(12, Math.round(w / 48));
    g.font = `600 ${fs}px -apple-system, Helvetica, Arial, sans-serif`;
    const tw = g.measureText(stamp).width;
    const pad = Math.round(fs * 0.55);
    g.fillStyle = "rgba(20,38,45,0.72)";
    g.fillRect(w - tw - pad * 3, h - fs - pad * 3, tw + pad * 2, fs + pad * 2);
    g.fillStyle = "#fff";
    g.textBaseline = "top";
    g.fillText(stamp, w - tw - pad * 2, h - fs - pad * 2 + fs * 0.05);
  }
  return await c.convertToBlob({ type: "image/jpeg", quality: q });
}

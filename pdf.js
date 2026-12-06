/* PDF builder (jsPDF + autotable). Letter portrait, Helvetica, Candescent palette. */
(() => {
"use strict";
const TZ = "America/Edmonton";
const DEEP = [32, 64, 76], TEAL = [40, 128, 132], INK = [20, 38, 45], MUTED = [91, 107, 115], LINE = [220, 228, 229], WARM = [253, 240, 226];
const fmt = (t, o) => new Date(t).toLocaleString("en-CA", { timeZone: TZ, ...o }).replace(/\./g, "");
const when = (t) => fmt(t, { year: "numeric", month: "long", day: "numeric", hour: "numeric", minute: "2-digit" }) + " MT";
const toDataURL = (b) => new Promise((res) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.readAsDataURL(b); });
const loadAsset = async (u) => toDataURL(await (await fetch(u)).blob());
const dims = (src) => new Promise((res) => { const i = new Image(); i.onload = () => res({ w: i.naturalWidth, h: i.naturalHeight }); i.onerror = () => res({ w: 4, h: 3 }); i.src = src; });

window.buildInventoryPDF = async (inv, { compare, getPhoto }) => {
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: "pt", format: "letter", compress: true });
  const W = 612, H = 792, M = 48, CW = W - M * 2;
  const logo = await loadAsset("assets/logo.png"); const ld = await dims(logo);
  const itrs = await loadAsset("assets/itrs.png"); const id = await dims(itrs);
  const ref = inv.serverId || "";
  doc.setProperties({ title: `${inv.type} inventory - ${inv.property}`, subject: "Room inventory", author: "Candescent Property Management", creator: "Candescent Room Inventory" });

  // masthead
  const lh = 64, lw = lh * ld.w / ld.h;
  doc.addImage(logo, "PNG", M, M - 6, lw, lh);
  doc.setFont("helvetica", "bold"); doc.setFontSize(22); doc.setTextColor(...DEEP);
  doc.text(`${inv.type} inventory`, W - M, M + 18, { align: "right" });
  doc.setFont("helvetica", "normal"); doc.setFontSize(10.5); doc.setTextColor(...MUTED);
  doc.text(ref ? `Reference ${ref}` : "", W - M, M + 36, { align: "right" });
  doc.text(fmt(inv.finishedAt || Date.now(), { year: "numeric", month: "long", day: "numeric" }), W - M, M + 51, { align: "right" });
  let y = M + lh + 14;
  doc.setDrawColor(...LINE); doc.setLineWidth(0.8); doc.line(M, y, W - M, y); y += 18;

  // details grid
  const totalItems = inv.rooms.reduce((a, r) => a + r.items.reduce((x, i) => x + (+i.quantity || 0), 0), 0);
  const totalPhotos = inv.rooms.reduce((a, r) => a + r.photos.length, 0);
  const cells = [["Property", inv.property], ["Unit", inv.unit || "-"], ["Inspector", inv.inspector], ["Started", when(inv.startedAt)], ["Completed", when(inv.finishedAt || Date.now())], ["Totals", `${inv.rooms.length} rooms, ${totalItems} items, ${totalPhotos} photos`]];
  if (inv.compareTo) cells.push(["Compared with", `Move-in ${inv.compareTo}`]);
  const colW = CW / 2;
  cells.forEach((c, i) => {
    const cx = M + (i % 2) * colW, cy = y + Math.floor(i / 2) * 34;
    doc.setFontSize(8.5); doc.setTextColor(...MUTED); doc.setFont("helvetica", "normal"); doc.text(c[0], cx, cy);
    doc.setFontSize(11); doc.setTextColor(...INK); doc.text(doc.splitTextToSize(String(c[1]), colW - 14)[0], cx, cy + 14);
  });
  y += Math.ceil(cells.length / 2) * 34 + 4;
  // page-1 summary: big total + one line per room
  doc.setFillColor(243, 246, 246); const sumH = 40 + Math.ceil(inv.rooms.length / 2) * 15;
  doc.roundedRect(M, y, CW, sumH, 6, 6, "F");
  doc.setFont("helvetica", "bold"); doc.setFontSize(22); doc.setTextColor(...DEEP); doc.text(String(totalItems), M + 14, y + 28);
  const tw0 = doc.getTextWidth(String(totalItems));
  doc.setFont("helvetica", "normal"); doc.setFontSize(10); doc.setTextColor(...MUTED); doc.text(`items in ${inv.rooms.length} room${inv.rooms.length === 1 ? "" : "s"}`, M + 20 + tw0, y + 27);
  doc.setFontSize(9.5); doc.setTextColor(...INK);
  inv.rooms.forEach((r, i) => { const k = r.items.reduce((a, it) => a + (+it.quantity || 0), 0); doc.text(`${r.name}: ${k} item${k === 1 ? "" : "s"}`, M + 14 + (i % 2) * (CW / 2), y + 46 + Math.floor(i / 2) * 15); });
  y += sumH + 10;

  const ensure = (need) => { if (y + need > H - 60) { doc.addPage(); y = M; } };
  const alignAll = (cols) => (d) => { if (cols.includes(d.column.index)) d.cell.styles.halign = "center"; };
  const condColor = (c) => (c === "Damaged" || c === "Poor") ? [179, 64, 47] : c === "New" ? [47, 122, 78] : INK;

  // rooms
  for (const r of inv.rooms) {
    const thumbs = [];
    for (const p of r.photos) { const rec = await getPhoto(p.id); if (rec) { const src = await toDataURL(rec.thumb); thumbs.push({ src, d: await dims(src), at: p.takenAt }); } }
    const tw = (CW - 3 * 8) / 4;
    const th = thumbs.length ? Math.max(...thumbs.map((t) => Math.min(tw * 1.34, tw * t.d.h / t.d.w))) : 0;
    // keep a room together: header + photos + the whole table move to a new page if they don't fit (only split when longer than a page)
    const rowsH = 26 + Math.max(1, r.items.length) * 23 + r.items.filter((i) => (i.note || "").length > 38).length * 11;
    const blockH = 36 + 16 + (thumbs.length ? th + 10 : 0) + rowsH;
    const avail = H - 60 - y;
    if (blockH > avail) {
      // split only when a good chunk fits here AND no 1-2 row orphan lands on the next page; otherwise move the whole room
      const rowsFit = Math.floor((avail - (blockH - rowsH) - 26) / 23);
      const left = Math.max(1, r.items.length) - rowsFit;
      const canSplit = avail > 300 && rowsFit >= 4 && left >= 3;
      if (!canSplit) { doc.addPage(); y = M; }
    }
    y += 8;
    doc.setFillColor(244, 181, 122); doc.roundedRect(M, y, 5, 18, 2, 2, "F");
    doc.setFont("helvetica", "bold"); doc.setFontSize(14); doc.setTextColor(...DEEP); doc.text(r.name, M + 14, y + 13.5);
    const n = r.items.reduce((a, i) => a + (+i.quantity || 0), 0);
    doc.setFont("helvetica", "normal"); doc.setFontSize(9.5); doc.setTextColor(...MUTED);
    doc.text(`${n} item${n === 1 ? "" : "s"}${r.mode === "manual" ? ", picked from list" : r.ai ? ", AI draft reviewed" : ""}`, W - M, y + 13.5, { align: "right" });
    y += 24;
    const cc = {}; r.items.forEach((i) => { cc[i.condition] = (cc[i.condition] || 0) + (+i.quantity || 0); });
    const condTxt = Object.entries(cc).map(([c, k]) => `${k} ${c}`).join(", ");
    doc.setFontSize(9); doc.setTextColor(...MUTED);
    doc.text(r.items.length ? `${r.items.length} line items, ${n} pieces${condTxt ? ` (${condTxt})` : ""}, ${r.photos.length} photo${r.photos.length === 1 ? "" : "s"}` : "No items recorded", M + 14, y + 2);
    y += 14;
    if (thumbs.length) {
      thumbs.forEach((t, i) => {
        const x = M + i * (tw + 8); const h = Math.min(tw * 1.34, tw * t.d.h / t.d.w);
        doc.addImage(t.src, "JPEG", x, y, tw, h, undefined, "FAST");
        doc.setFillColor(20, 38, 45); doc.roundedRect(x + 4, y + 4, 14, 12, 3, 3, "F"); doc.setFontSize(8); doc.setTextColor(255, 255, 255); doc.text(String(i + 1), x + 11, y + 12.6, { align: "center" });
      });
      y += th + 10;
    }
    doc.autoTable({
      startY: y, margin: { left: M, right: M, top: M, bottom: 60 },
      head: [["Item", "Qty", "Condition", "Note", "Photo"]],
      body: r.items.length ? r.items.map((i) => [i.name, String(+i.quantity || 0), i.condition, i.note || "", i.source === "ai" ? (i.photos && i.photos.length ? i.photos.join(", ") : "AI") : "Added"]) : [["No items recorded", "", "", "", ""]],
      theme: "plain",
      styles: { font: "helvetica", fontSize: 9.5, textColor: INK, cellPadding: { top: 5.5, bottom: 5.5, left: 6, right: 6 }, lineColor: LINE, lineWidth: { bottom: 0.6 }, overflow: "linebreak", valign: "middle" },
      headStyles: { fontStyle: "bold", fontSize: 8.5, textColor: MUTED, fillColor: [243, 246, 246], lineWidth: 0 },
      columnStyles: { 0: { cellWidth: 150, fontStyle: "bold" }, 1: { cellWidth: 36, halign: "center" }, 2: { cellWidth: 70 }, 3: { cellWidth: "auto", textColor: MUTED }, 4: { cellWidth: 48, halign: "center", textColor: MUTED } },
      didParseCell: (d) => { alignAll([1, 4])(d); if (d.section === "body" && d.column.index === 2) d.cell.styles.textColor = condColor(d.cell.raw); },
    });
    y = doc.lastAutoTable.finalY + 14;
  }

  // compare
  if (compare) {
    ensure(120); y += 6;
    doc.setFont("helvetica", "bold"); doc.setFontSize(14); doc.setTextColor(...DEEP); doc.text(`Compared with move-in ${inv.compareTo}`, M, y + 10); y += 20;
    const rows = [
      ...compare.missing.map((m) => ["Missing or fewer", m.room, m.name, `${m.was} to ${m.now}`]),
      ...compare.worse.map((m) => ["Condition worse", m.room, m.name, `${m.was} to ${m.now}`]),
      ...compare.added.map((m) => ["New item", m.room, m.name, `${m.now}`]),
    ];
    doc.autoTable({ startY: y, margin: { left: M, right: M, top: M, bottom: 60 }, head: [["Change", "Room", "Item", "Move-in to now"]], body: rows.length ? rows : [["No differences", "", "", ""]], theme: "plain",
      styles: { font: "helvetica", fontSize: 9.5, textColor: INK, cellPadding: 5.5, lineColor: LINE, lineWidth: { bottom: 0.6 } }, headStyles: { fontStyle: "bold", fontSize: 8.5, textColor: MUTED, fillColor: [243, 246, 246], lineWidth: 0 } });
    y = doc.lastAutoTable.finalY + 14;
  }

  // totals
  ensure(60 + inv.rooms.length * 20 + 170);
  y += 6; doc.setFont("helvetica", "bold"); doc.setFontSize(14); doc.setTextColor(...DEEP); doc.text("Totals", M, y + 10); y += 20;
  doc.autoTable({ startY: y, margin: { left: M, right: M, top: M, bottom: 60 }, head: [["Room", "Line items", "Total quantity", "Photos"]],
    body: inv.rooms.map((r) => [r.name, String(r.items.length), String(r.items.reduce((a, i) => a + (+i.quantity || 0), 0)), String(r.photos.length)]),
    foot: [["All rooms", String(inv.rooms.reduce((a, r) => a + r.items.length, 0)), String(totalItems), String(totalPhotos)]], theme: "plain",
    styles: { font: "helvetica", fontSize: 9.5, textColor: INK, cellPadding: 5.5, lineColor: LINE, lineWidth: { bottom: 0.6 } }, headStyles: { fontStyle: "bold", fontSize: 8.5, textColor: MUTED, fillColor: [243, 246, 246], lineWidth: 0 },
    footStyles: { fontStyle: "bold", textColor: DEEP, fillColor: [255, 255, 255], lineWidth: 0 }, columnStyles: { 0: { cellWidth: 200 } }, didParseCell: alignAll([1, 2, 3]) });
  y = doc.lastAutoTable.finalY + 24;

  // sign-off
  ensure(150);
  doc.setFont("helvetica", "normal"); doc.setFontSize(10); doc.setTextColor(...MUTED);
  doc.text(doc.splitTextToSize(`Items identified with AI assistance and reviewed by ${inv.inspector}. Quantities, conditions and notes reflect the inspector's review on the date shown.`, CW), M, y); y += 34;
  if (inv.signature) { const sd = await dims(inv.signature); const sw = 190, sh = sw * sd.h / sd.w; doc.addImage(inv.signature, "PNG", M, y, sw, Math.min(sh, 70)); y += Math.min(sh, 70) + 4; }
  doc.setDrawColor(...INK); doc.setLineWidth(0.6); doc.line(M, y, M + 230, y); y += 14;
  doc.setFontSize(10.5); doc.setTextColor(...INK); doc.text(inv.inspector, M, y);
  doc.setFontSize(9.5); doc.setTextColor(...MUTED); doc.text(`Inspector, signed ${when(inv.finishedAt || Date.now())}`, M, y + 14);

  // footers
  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setDrawColor(...LINE); doc.setLineWidth(0.6); doc.line(M, H - 40, W - M, H - 40);
    doc.setFont("helvetica", "normal"); doc.setFontSize(8.5); doc.setTextColor(...MUTED);
    doc.text(`Candescent Property Management${ref ? `   ${ref}` : ""}`, M, H - 26);
    doc.text(`Page ${i} of ${pages}`, W - M, H - 26, { align: "right" });
    const ih = 11, iw = ih * id.w / id.h;
    const pt = `Page ${i} of ${pages}`; const pw = doc.getTextWidth(pt);
    const lx = W - M - pw - 18 - iw;
    doc.addImage(itrs, "PNG", lx, H - 34.5, iw, ih);
    doc.text("Powered by", lx - 4, H - 26, { align: "right" });
  }
  const blob = doc.output("blob");
  const name = `${ref || "Inventory"} ${inv.property.replace(/[^\w .,-]+/g, "").slice(0, 50)} ${inv.type}.pdf`;
  return { blob, name, pages };
};
})();

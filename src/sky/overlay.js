import { direction, rad } from "./catalog";
const art = {};
for (const [id, file] of Object.entries({
  Ori: "orion",
  UMa: "ursa_major",
  Cas: "cassiopeia",
})) {
  if (!__ART__.includes(file)) continue;
  const img = new Image();
  img.onload = () => (art[id] = img);
  img.src = `${import.meta.env.BASE_URL}assets/constellations/art_${file}.svg`;
}
export function paint(ctx, sky, now) {
  const { w, h, project, catalog, view, meteors, camera } = sky;
  ctx.clearRect(0, 0, w, h);
  const busy = [];
  function label(
    str,
    p,
    color,
    font = "500 13px system-ui",
    dx = 11,
    dy = 0,
    center = false,
  ) {
    if (
      !p?.visible ||
      p.y < 65 ||
      (p.y > h - 182 && Math.abs(p.x - w / 2) < 265)
    )
      return;
    ctx.font = font;
    const width = ctx.measureText(str).width,
      x = p.x + dx - (center ? width / 2 : 0),
      y = p.y + dy;
    if (
      x < 5 ||
      x + width > w - 5 ||
      y < 6 ||
      y > h - 6 ||
      busy.some(
        ([a, b, c]) => a < x + width + 8 && b > x - 8 && Math.abs(y - c) < 20,
      )
    )
      return;
    busy.push([x, x + width, y]);
    ctx.textBaseline = "middle";
    ctx.shadowBlur = 5;
    ctx.shadowColor = "black";
    ctx.fillStyle = color;
    ctx.fillText(str, x, y);
    ctx.shadowBlur = 0;
  }
  function line(seg, color, width = 1) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    let prev;
    for (let v of seg) {
      const p = project(v);
      if (p.front && prev?.front) {
        ctx.moveTo(prev.x, prev.y);
        ctx.lineTo(p.x, p.y);
      }
      prev = p;
    }
    ctx.stroke();
  }
  function glow(p, r, color) {
    const gradient = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
    gradient.addColorStop(0, "white");
    gradient.addColorStop(0.11, color);
    gradient.addColorStop(0.27, color + "55");
    gradient.addColorStop(1, color + "00");
    ctx.fillStyle = gradient;
    ctx.fillRect(p.x - r, p.y - r, 2 * r, 2 * r);
  }
  if (view.lines) {
    for (const { id, rank, segments } of catalog.paths) {
      const bright = [
        "Lyr",
        "Aql",
        "Cyg",
        "Ori",
        "UMa",
        "Cas",
        "Sco",
        "Leo",
        "Gem",
        "Tau",
      ].includes(id);
      const color = bright
        ? "rgba(143,194,255,.78)"
        : rank === 1
          ? "rgba(145,180,247,.46)"
          : "rgba(145,180,247,.24)";
      for (let seg of segments) line(seg, color, bright ? 1.22 : 0.9);
      if (art[id]) {
        const pts = segments.flat().map(project);
        if (pts.every((p) => p.front) && pts.some((p) => p.visible)) {
          const xs = pts.map((p) => p.x),
            ys = pts.map((p) => p.y);
          ctx.globalAlpha = 0.13;
          ctx.drawImage(
            art[id],
            Math.min(...xs),
            Math.min(...ys),
            Math.max(...xs) - Math.min(...xs),
            Math.max(...ys) - Math.min(...ys),
          );
          ctx.globalAlpha = 1;
        }
      }
    }
  }
  const draw = view.ids
    .map(sky.find)
    .filter(Boolean)
    .map((o) => o.v);
  ctx.shadowColor = "#89ffff";
  ctx.shadowBlur = 9;
  line(draw, "#86faff", 2);
  for (let v of draw) {
    const p = project(v);
    if (p.visible) glow(p, 14, "#64fff9");
  }
  ctx.shadowBlur = 0;
  if (draw.length && view.name)
    label(
      view.name,
      project(draw[0]),
      "#91ffff",
      "600 16px system-ui",
      10,
      -18,
    );
  sky.hits = [];
  for (const o of catalog.objects) {
    const p = project(o.v);
    if (!p.visible) continue;
    sky.hits.push({ ...p, o });
    if (o.type !== "Star") {
      const r =
        o.name === "Moon" ? Math.max(8, (sky.focal * 1737) / o.range) : 5;
      if (o.name !== "Moon")
        glow(
          p,
          26,
          { Mars: "#ff9063", Neptune: "#72baff", Uranus: "#7ae7ff" }[o.name] ||
            "#ffdb92",
        );
      if (view.labels) label(o.name, p, "#ffe7b9", "500 14px system-ui", r + 7);
    } else {
      if (o.mag < 3.9)
        glow(p, 34 - o.mag * 6.5, +o.bv > 1 ? "#ffc689" : "#bdddff");
      if (
        view.labels &&
        o.named &&
        o.mag < (w < 600 ? 1.7 : 2.25) + Math.max(0, 1 - camera.fov / 45) * 3
      )
        label(
          o.name,
          p,
          "#f2f7ff",
          w < 600 ? "12px system-ui" : "14px system-ui",
          11,
          -9,
        );
    }
  }
  if (view.sats)
    for (const o of sky.sats) {
      if (o.invalid) continue;
      const p = project(o.v);
      if (!p.visible) continue;
      sky.hits.push({ ...p, o });
      line(o.trail, "#81f8e9aa", 1.5);
      glow(p, 14, "#52f9de");
      if (view.labels) label(o.name, p, "#92fff0", "11px system-ui");
    }
  if (view.lines && view.labels && camera.fov > 14)
    for (const t of catalog.titles) {
      const p = project(t.v);
      if (!p.visible) continue;
      const major = [
        "Lyr",
        "Cyg",
        "Aql",
        "Ori",
        "UMa",
        "Sco",
        "Cas",
        "Gem",
      ].includes(t.id);
      const rank = catalog.paths.find((x) => x.id === t.id)?.rank;
      if (!major && rank >= (w < 650 ? 2 : 3)) continue;
      ctx.letterSpacing = w < 650 ? "2px" : "3px";
      label(
        t.name.toUpperCase(),
        p,
        major ? "#c1d5ff" : "#a0b5da",
        (major ? (w < 650 ? 11 : 14) : 11) + "px system-ui",
        0,
        0,
        true,
      );
      ctx.letterSpacing = "0px";
    }
  sky.meteors = meteors.filter((m) => now - m.time < 1700);
  for (let m of sky.meteors) {
    let progress = (now - m.time) / 1300;
    if (progress < 0) continue;
    const sample = (t) =>
      project(direction(m.ra + (t - 0.5) * 32, m.dec - (t - 0.5) * 14));
    let p = sample(progress),
      q = sample(progress - 0.38);
    if (!p.front || !q.front) continue;
    ctx.globalAlpha = Math.max(
      0,
      Math.min(1, progress * 6, (1.25 - progress) * 4),
    );
    let g = ctx.createLinearGradient(q.x, q.y, p.x, p.y);
    g.addColorStop(0, "#80acff00");
    g.addColorStop(1, "white");
    ctx.strokeStyle = g;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(q.x, q.y);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    glow(p, 23, "#94dfff");
    ctx.globalAlpha = 1;
  }
}

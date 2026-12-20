import * as T from "three";
import * as A from "astronomy-engine";
import {
  twoline2satrec,
  propagate,
  eciToEcf,
  gstime,
  ecfToLookAngles,
} from "satellite.js";
export const rad = Math.PI / 180;
export function direction(ra, dec) {
  const a = ra * rad,
    d = dec * rad;
  return new T.Vector3(
    -Math.sin(a) * Math.cos(d),
    Math.sin(d),
    -Math.cos(a) * Math.cos(d),
  );
}
export const angles = (v) => [
  Math.atan2(-v.x, -v.z) / rad,
  Math.asin(T.MathUtils.clamp(v.y, -1, 1)) / rad,
];
export function spectrum(bv) {
  const index = Number(bv) || 0;
  const palette = [
    "#94baff",
    "#bcd8ff",
    "#e6f3ff",
    "#fff7eb",
    "#ffe1b6",
    "#ffb77b",
    "#ff9463",
  ];
  let t = T.MathUtils.clamp((index + 0.4) * 3, 0, 5.99);
  return new T.Color(palette[Math.floor(t)]).lerp(
    new T.Color(palette[Math.ceil(t)]),
    t % 1,
  );
}
export async function catalog() {
  const [stars, lines, labels] = await Promise.all(
    ["stars", "constellations.lines", "labels"].map((n) =>
      fetch(`${import.meta.env.BASE_URL}data/${n}.json`).then((r) => r.json()),
    ),
  );
  const objects = stars.features
    .map(({ properties: p, geometry, id }) => ({
      ...p,
      id: "s" + id,
      named: !!p.name,
      name: p.name || "HIP " + id,
      type: "Star",
      v: direction(...geometry.coordinates),
    }))
    .sort((a, b) => a.mag - b.mag);
  const bodies = [
    "Moon",
    "Mercury",
    "Venus",
    "Mars",
    "Jupiter",
    "Saturn",
    "Uranus",
    "Neptune",
  ].map((name) => ({
    name,
    id: name,
    type: name === "Moon" ? "Moon" : "Planet",
    v: new T.Vector3(),
  }));
  objects.unshift(...bodies);
  const paths = lines.features.map((f) => ({
    id: f.id,
    rank: +f.properties.rank,
    segments: f.geometry.coordinates.map((seg) =>
      seg.map((p) => direction(...p)),
    ),
  }));
  const titles = labels.map(([id, name, a, d]) => ({
    id,
    name,
    v: direction(
      ...({
        Cyg: [-58, 42.8],
        Lyr: [-81, 34],
        Aql: [-70, 10.4],
        Del: [-51, 13],
      }[id] || [a, d]),
    ),
  }));
  return { objects, bodies, paths, titles };
}
export function localFrame(date, loc) {
  const observer = new A.Observer(loc.lat, loc.lon, 0);
  // Astronomy Engine uses north, west, up. Convert each axis to the scene's J2000 basis.
  const axes = A.Rotation_HOR_EQJ(date, observer).rot.map(
    ([x, y, z]) => new T.Vector3(-y, z, -x),
  );
  const [north, west, up] = axes;
  return {
    observer,
    north,
    west,
    up,
    horizontal(v) {
      return {
        az: (360 + Math.atan2(-v.dot(west), v.dot(north)) / rad) % 360,
        alt: Math.asin(T.MathUtils.clamp(v.dot(up), -1, 1)) / rad,
      };
    },
  };
}
export function planets(bodies, date, frame) {
  for (let b of bodies) {
    let eq = A.Equator(b.name, date, frame.observer, false, true);
    b.v.copy(direction(eq.ra * 15, eq.dec));
    b.mag = A.Illumination(b.name, date).mag;
    b.range = eq.dist * 149597870.7;
  }
}
export async function satellites(signal, saved = false) {
  let text;
  if (saved) {
    text = await fetch(`${import.meta.env.BASE_URL}data/visual.txt`, {
      signal,
    }).then((r) => r.text());
  } else
    try {
      const r = await fetch(
        "https://celestrak.org/NORAD/elements/gp.php?GROUP=visual&FORMAT=tle",
        { signal: AbortSignal.any([signal, AbortSignal.timeout(6500)]) },
      );
      text = await r.text();
      if (!r.ok || !text.includes("1 25544")) throw Error();
    } catch {
      return [];
    }
  const rows = text.trim().split(/\r?\n/),
    results = [];
  for (let i = 0; i + 2 < rows.length; i += 3) {
    let record = twoline2satrec(rows[i + 1], rows[i + 2]);
    if (record.error) continue;
    let id = record.satnum;
    results.push({
      record,
      id: "t" + id,
      type: "Satellite",
      name:
        { 25544: "ISS", 20580: "Hubble", 48274: "Tiangong" }[id] ||
        rows[i].trim(),
      offline: saved,
      v: new T.Vector3(),
      trail: [],
    });
  }
  return results.sort(
    (a, b) =>
      Number(!["ISS", "Hubble", "Tiangong"].includes(a.name)) -
      Number(!["ISS", "Hubble", "Tiangong"].includes(b.name)),
  );
}
export function track(list, date, frame, loc) {
  const time = gstime(date),
    site = { latitude: loc.lat * rad, longitude: loc.lon * rad, height: 0 };
  for (let o of list) {
    const state = propagate(o.record, date);
    if (!state?.position) {
      o.invalid = true;
      continue;
    }
    o.invalid = false;
    const {
      azimuth: a,
      elevation: e,
      rangeSat,
    } = ecfToLookAngles(site, eciToEcf(state.position, time));
    o.v
      .copy(frame.up)
      .multiplyScalar(Math.sin(e))
      .addScaledVector(frame.north, Math.cos(e) * Math.cos(a))
      .addScaledVector(frame.west, -Math.cos(e) * Math.sin(a));
    o.speed = Math.hypot(...Object.values(state.velocity));
    o.range = rangeSat;
    o.trail.push(o.v.clone());
    if (o.trail.length > 22) o.trail.shift();
  }
}

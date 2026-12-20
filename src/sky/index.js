import * as T from "three";
import {
  angles,
  rad,
  direction,
  catalog,
  localFrame,
  planets,
  satellites,
  track,
} from "./catalog";
import { makeScene } from "./scene";
import { paint } from "./overlay";
export async function start(canvas, overlay, view, callbacks) {
  const data = await catalog(),
    scene = makeScene(canvas, data.objects);
  const { camera, renderer } = scene,
    ctx = overlay.getContext("2d");
  const abort = new AbortController(),
    options = { signal: abort.signal };
  const homeFov = () => (innerWidth < 600 ? 70 : 57);
  let offset = 0,
    ra = -65,
    dec = 24,
    fov = homeFov(),
    frame,
    follow,
    reading,
    raf,
    last = 0,
    lastPoll = 0,
    lastUI = 0,
    lastDraw = 0;
  const matrix = new T.Matrix4(),
    vector = new T.Vector3(),
    target = new T.Quaternion();
  const sky = {
    catalog: data,
    camera,
    view,
    sats: [],
    meteors: [],
    hits: [],
    find: (id) =>
      data.objects.find((o) => o.id === id) ||
      sky.sats.find((o) => o.id === id),
    project(v) {
      vector.copy(v).applyMatrix4(matrix);
      const front = vector.z < 1 && vector.z > 0,
        x = ((vector.x + 1) * sky.w) / 2,
        y = ((1 - vector.y) * sky.h) / 2;
      return {
        front,
        x,
        y,
        visible: front && x > 0 && x < sky.w && y > 0 && y < sky.h,
      };
    },
    reset() {
      manual();
      ra = -65;
      dec = 24;
      fov = homeFov();
    },
    focus(o, zoom) {
      if (!o) return;
      manual();
      follow = o;
      fov = zoom ?? (o.type === "Moon" ? 1.8 : 12);
    },
    zoom(mult) {
      fov = T.MathUtils.clamp(fov * mult, 0.65, 100);
    },
    aim(x = sky.w / 2, y = sky.h / 2) {
      return angles(
        new T.Vector3((2 * x) / sky.w - 1, 1 - (2 * y) / sky.h, 0.5)
          .unproject(camera)
          .normalize(),
      );
    },
    export(name) {
      const output = document.createElement("canvas");
      output.width = canvas.width;
      output.height = canvas.height;
      const c = output.getContext("2d");
      c.fillStyle = "#060c19";
      c.fillRect(0, 0, output.width, output.height);
      c.drawImage(canvas, 0, 0);
      c.drawImage(overlay, 0, 0);
      c.scale(renderer.getPixelRatio(), renderer.getPixelRatio());
      c.fillStyle = "white";
      c.font = "18px system-ui";
      c.fillText("Co-Stargaze  /  " + name, 20, sky.h - 24);
      const a = document.createElement("a");
      a.download = "Co-Stargaze.png";
      a.href = output.toDataURL();
      a.click();
    },
  };
  function manual() {
    if (view.sensor) {
      [ra, dec] = sky.aim();
      callbacks.manual();
    }
    follow = null;
  }
  function resize() {
    sky.w = canvas.clientWidth;
    sky.h = canvas.clientHeight;
    const dpr = Math.min(devicePixelRatio, 2);
    renderer.setPixelRatio(dpr);
    renderer.setSize(sky.w, sky.h, false);
    overlay.width = canvas.width;
    overlay.height = canvas.height;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    camera.aspect = sky.w / sky.h;
  }
  resize();
  camera.fov = fov;
  camera.rotation.set(dec * rad, ra * rad, 0, "YXZ");
  window.addEventListener("resize", resize, options);
  function sensor(e) {
    if (e.alpha === null || (!e.absolute && reading?.absolute)) return;
    reading = e;
  }
  window.addEventListener("deviceorientationabsolute", sensor, options);
  window.addEventListener("deviceorientation", sensor, options);
  function orient() {
    const { alpha, beta, gamma, webkitCompassHeading } = reading;
    const basis = new T.Matrix4().makeBasis(
      frame.west.clone().negate(),
      frame.up,
      frame.north.clone().negate(),
    );
    target.setFromRotationMatrix(basis);
    target.multiply(
      new T.Quaternion().setFromEuler(
        new T.Euler(
          beta * rad,
          (webkitCompassHeading != null ? -webkitCompassHeading : alpha) * rad,
          -gamma * rad,
          "YXZ",
        ),
      ),
    );
    target.multiply(
      new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), -Math.PI / 2),
    );
    target.multiply(
      new T.Quaternion().setFromAxisAngle(
        new T.Vector3(0, 0, 1),
        -(screen.orientation?.angle || window.orientation || 0) * rad,
      ),
    );
  }
  async function load(saved = false) {
    const list = await satellites(abort.signal, saved).catch((e) => {
      console.warn(e);
      return [];
    });
    if (!abort.signal.aborted && list.length) {
      sky.sats = list.map((o) => {
        const old = sky.sats.find((s) => s.id === o.id);
        return old
          ? Object.assign(old, {
              record: o.record,
              offline: o.offline,
              invalid: false,
            })
          : o;
      });
      lastPoll = 0;
      callbacks.loaded();
    }
  }
  load(true).then(() => load());
  const refresh = setInterval(load, 3600000);
  function meteorsActive() {
    return sky.meteors.length > 0;
  }
  // Keep the GPU quiet while the camera is stationary.
  function loop(t) {
    raf = requestAnimationFrame(loop);
    if (t - lastDraw < 15) return;
    if (
      !view.sensor &&
      !view.sats &&
      !meteorsActive() &&
      camera.quaternion.angleTo(target) < 0.00001 &&
      Math.abs(camera.fov - fov) < 0.001 &&
      t - lastDraw < 85
    )
      return;
    lastDraw = t;
    const now = Date.now();
    if (now - lastPoll > 250 || !frame) {
      frame = localFrame(new Date(now), view.loc);
      planets(data.bodies, new Date(now), frame);
      if (view.sats || view.selected?.record || view.partner?.record)
        track(sky.sats, new Date(now), frame, view.loc);
      lastPoll = now;
    }
    if (view.sensor && reading) {
      follow = null;
      orient();
    } else {
      if (follow) [ra, dec] = angles(follow.v);
      target.setFromEuler(new T.Euler(dec * rad, ra * rad, 0, "YXZ"));
    }
    const ease =
      1 - Math.exp(-Math.min(42, t - last) * (follow ? 0.006 : 0.014));
    last = t;
    camera.quaternion.slerp(target, ease);
    camera.fov += (fov - camera.fov) * ease;
    const lift =
      follow && view.selected && sky.h > 530 ? Math.min(115, sky.h * 0.155) : 0;
    offset += (lift - offset) * ease;
    camera.setViewOffset(sky.w, sky.h, 0, offset, sky.w, sky.h);
    camera.updateMatrixWorld();
    matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    sky.focal = sky.h / 2 / Math.tan((camera.fov * rad) / 2);
    scene.dome.visible = !view.camera;
    scene.render(data.bodies[0]);
    paint(ctx, sky, now);
    for (const [el, obj, arrow] of [
      [callbacks.self, view.selected, false],
      [callbacks.other, view.partner, true],
    ]) {
      const p = obj && sky.project(obj.v);
      el.hidden = !p || (!p.visible && !arrow);
      if (!p) continue;
      let x = p.x - sky.w / 2,
        y = p.y - sky.h / 2;
      if (!p.front) {
        x = -x;
        y = -y;
      }
      if (arrow) {
        const off =
          !p.visible ||
          Math.abs(x) > sky.w / 2 - 24 ||
          Math.abs(y) > sky.h / 2 - 24;
        el.classList.toggle("off", off);
        if (off) {
          const scale = Math.min(
            (sky.w / 2 - 30) / (Math.abs(x) || 0.01),
            (sky.h / 2 - 100) / (Math.abs(y) || 0.01),
          );
          x *= scale;
          y *= scale;
          el.style.setProperty("--angle", Math.atan2(x, -y) + "rad");
        }
      }
      el.style.transform = "translate(" + x + "px," + y + "px)";
    }
    if (t - lastUI > 160) {
      callbacks.status({
        ...frame.horizontal(camera.getWorldDirection(vector)),
        altitude: view.selected ? frame.horizontal(view.selected.v).alt : null,
        fov: camera.fov,
        reading: !!reading,
      });
      lastUI = t;
    }
  }
  const pointers = new Map();
  let moved, dist, origin, tap, prior;
  const span = () => {
    let [a, b] = [...pointers.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };
  canvas.addEventListener(
    "pointerdown",
    (e) => {
      canvas.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, e);
      origin = e;
      moved = pointers.size > 1;
      if (moved) dist = span();
    },
    options,
  );
  canvas.addEventListener(
    "pointermove",
    (e) => {
      const old = pointers.get(e.pointerId);
      if (!old) return;
      pointers.set(e.pointerId, e);
      if (pointers.size > 1) {
        const next = span();
        if (next && dist) sky.zoom(dist / next);
        dist = next;
        return;
      }
      if (Math.hypot(e.x - origin.x, e.y - origin.y) > 4) moved = true;
      if (!moved) return;
      manual();
      ra +=
        (e.x - old.x) / sky.focal / rad / Math.max(0.2, Math.cos(dec * rad));
      dec = T.MathUtils.clamp(
        dec + (e.y - old.y) / sky.focal / rad,
        -89.99,
        89.99,
      );
    },
    options,
  );
  canvas.addEventListener(
    "pointercancel",
    (e) => pointers.delete(e.pointerId),
    options,
  );
  canvas.addEventListener(
    "pointerup",
    (e) => {
      pointers.delete(e.pointerId);
      if (moved) return;
      if (
        prior &&
        e.timeStamp - prior.timeStamp < 310 &&
        Math.hypot(e.x - prior.x, e.y - prior.y) < 26
      ) {
        clearTimeout(tap);
        prior = null;
        callbacks.meteor(sky.aim(e.x, e.y));
        return;
      }
      prior = e;
      let hit,
        best = 24;
      for (let { x, y, o } of sky.hits) {
        if (view.draw && o.type !== "Star") continue;
        let score =
          Math.hypot(e.x - x, e.y - y) + Math.max(0, o.mag || 0) * 1.6;
        if (o.type === "Moon")
          score = Math.max(0, score - (sky.focal * 1737) / o.range);
        if (score < best) {
          best = score;
          hit = o;
        }
      }
      tap = setTimeout(() => callbacks.tap(hit), 280);
    },
    options,
  );
  canvas.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      sky.zoom(Math.exp(T.MathUtils.clamp(e.deltaY, -240, 240) * 0.0018));
    },
    { ...options, passive: false },
  );
  sky.destroy = () => {
    abort.abort();
    cancelAnimationFrame(raf);
    clearInterval(refresh);
    clearTimeout(tap);
    scene.dispose();
  };
  raf = requestAnimationFrame(loop);
  return sky;
}

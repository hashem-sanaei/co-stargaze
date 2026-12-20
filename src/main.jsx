import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Search,
  Plus,
  Minus,
  LocateFixed,
  MapPin,
  Layers,
  Download,
  Undo2,
  X,
  Check,
  Users,
  Navigation,
} from "lucide-react";
import { Icon, Logo } from "./utils/icons";
import {
  getInitialRoomCode,
  initTelegram,
  isTelegramWebApp,
  openInBrowser,
} from "./utils/telegram";
import { direction } from "./sky/catalog";
import { start } from "./sky";
import { room } from "./multiplayer/room";
import { Panel, Rooms, Finder, Inspection } from "./components/Panels";
import "./style.css";
const tools = [
  ["ar", "AR Mode"],
  ["satellite", "Satellites"],
  ["meteor", "Meteor"],
  ["constellation", "Draw"],
  ["night_vision", "Night Vision"],
];
function Compass({ az }) {
  const n = Math.round(az / 45);
  return (
    <div className="compass">
      <div className="needle" />
      {Array.from({ length: 55 }, (_, i) => {
        let a = (n * 9 + i - 27) * 5;
        return (
          <i key={a} style={{ left: "calc(50% + " + (a - az) * 1.47 + "px)" }}>
            {a % 45 === 0 && (
              <b>
                {["N", "NE", "E", "SE", "S", "SW", "W", "NW"][(a / 45 + 8) % 8]}
              </b>
            )}
          </i>
        );
      })}
    </div>
  );
}
function App() {
  const canvas = useRef(),
    overlay = useRef(),
    self = useRef(),
    other = useRef(),
    video = useRef();
  const [v] = useState(() => ({
    loc: { lat: 51.4779, lon: 0, name: "Greenwich" },
    lines: true,
    labels: true,
    ids: [],
    name: "",
    sats: false,
  }));
  const [, refresh] = useState(0);
  function change(patch) {
    Object.assign(v, patch);
    refresh((n) => n + 1);
  }
  const [initial, setInitial] = useState(getInitialRoomCode);
  const [ui, status] = useState({ az: 0, fov: 54 }),
    [modal, show] = useState(/^\d{4}$/.test(initial) ? "Invite a friend" : ""),
    [note, setNote] = useState(null),
    [ready, setReady] = useState(false);
  function toast(content) {
    clearTimeout(v.timer);
    if (!content) {
      setNote(null);
      return;
    }
    const next = typeof content === "string" ? { text: content } : content;
    setNote(next);
    v.timer = setTimeout(() => setNote(null), next.duration ?? 3000);
  }
  function notifyHardwareUnavailable(message) {
    if (isTelegramWebApp()) {
      toast({
        text: message,
        actionLabel: "Open in Browser",
        action: () => openInBrowser(window.location.href),
        duration: 7000,
      });
    } else {
      toast(message);
    }
  }
  function send(m) {
    v.room?.send(m);
  }
  function select(o, local = true) {
    change({ selected: o });
    if (local) send({ kind: "ping", id: o?.id });
  }
  function draw(action, value, remote = false) {
    // The room creator orders simultaneous edits and broadcasts the resulting path.
    if (v.state?.status === "connected" && !v.state.host && !remote) {
      send({ kind: "edit", action, value });
      return;
    }
    const ids = v.ids;
    if (
      action === "add" &&
      ids.length < 200 &&
      ids.at(-1) !== value &&
      v.sky.find(value)?.type === "Star"
    )
      change({ ids: [...ids, value] });
    if (action === "undo") change({ ids: ids.slice(0, -1) });
    if (action === "clear") change({ ids: [], name: "" });
    if (action === "name" && typeof value === "string")
      change({ name: value.slice(0, 40) });
    send({ kind: "drawing", ids: v.ids, name: v.name });
  }
  function tap(o) {
    if (v.draw) {
      if (o) draw("add", o.id);
      else toast("Tap a star to add a point");
      return;
    }
    select(o);
  }
  function meteor([ra, dec]) {
    const m = { kind: "meteor", ra, dec, time: Date.now() + 180 };
    v.sky.meteors.push(m);
    send(m);
  }
  function receive(m) {
    const sky = v.sky;
    if (
      !sky ||
      (typeof m.id === "string" && m.id.startsWith("t") && !sky.sats.length)
    ) {
      if ((v.pending ??= []).length < 100) v.pending.push(m);
      return;
    }
    if (
      m.kind === "meteor" &&
      sky.meteors.length < 10 &&
      [m.ra, m.dec, m.time].every(Number.isFinite)
    ) {
      sky.meteors.push({
        ...m,
        time: Math.max(Date.now() - 300, Math.min(Date.now() + 300, m.time)),
      });
      if (!sky.project(direction(m.ra, m.dec)).visible)
        toast("Your friend sent a meteor");
    }
    if (m.kind === "edit" && v.state.host) draw(m.action, m.value, true);
    if (
      m.kind === "drawing" &&
      !v.state.host &&
      Array.isArray(m.ids) &&
      typeof m.name === "string"
    )
      change({
        ids: m.ids.slice(0, 200).filter((id) => sky.find(id)?.type === "Star"),
        name: m.name.slice(0, 40),
      });
    if (["ping", "sync"].includes(m.kind)) {
      const o = sky.find(m.id);
      if (o?.type === "Satellite") change({ sats: true });
      change({ partner: o });
      if (!o) return;
      toast("Friend • " + o.name);
      if (m.kind === "sync") {
        change({ draw: false });
        select(o, false);
        sky.focus(o);
        show("");
      }
    }
  }
  function connect(code) {
    v.room?.close();
    v.room = room(
      code,
      (state) => {
        change({ state, partner: null, pending: [] });
        if (state.status === "connected") {
          show("");
          toast("Friend connected");
          if (state.host) draw("share");
        }
        if (state.error) show("Invite a friend");
      },
      receive,
    );
  }
  function leave() {
    v.room?.close();
    change({ room: null, state: null, partner: null });
    setInitial("");
    const url = new URL(location.href);
    url.searchParams.delete("room");
    history.replaceState(null, "", url.pathname + url.search + url.hash);
    show("");
  }
  function stop() {
    video.current?.srcObject?.getTracks().forEach((t) => t.stop());
    if (video.current) video.current.srcObject = null;
    change({ sensor: false, camera: false });
  }
  async function sensor() {
    if (v.sensor) {
      stop();
      return;
    }
    try {
      if (!window.DeviceOrientationEvent) throw Error();
      if (
        DeviceOrientationEvent.requestPermission &&
        (await DeviceOrientationEvent.requestPermission()) !== "granted"
      )
        throw Error();
      change({ sensor: true });
      show("");
      setTimeout(() => {
        if (v.sensor && !v.ui?.reading) {
          stop();
          notifyHardwareUnavailable(
            isTelegramWebApp()
              ? "No orientation signal in Telegram."
              : "No orientation signal. Drag to explore.",
          );
        }
      }, 3500);
    } catch {
      notifyHardwareUnavailable(
        isTelegramWebApp()
          ? "Motion sensors blocked in Telegram."
          : "Sensors unavailable. Use HTTPS and allow motion access.",
      );
    }
  }
  async function camera() {
    if (v.camera) {
      video.current?.srcObject?.getTracks().forEach((t) => t.stop());
      if (video.current) video.current.srcObject = null;
      change({ camera: false });
      return;
    }
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw Error("Unavailable");
      video.current.srcObject = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false,
      });
      change({ camera: true });
      show("");
    } catch {
      notifyHardwareUnavailable(
        isTelegramWebApp()
          ? "Camera blocked in Telegram."
          : "Camera unavailable. Check HTTPS and camera permissions.",
      );
    }
  }
  function locate() {
    if (!navigator.geolocation) return toast("Location unavailable");
    navigator.geolocation.getCurrentPosition(
      ({ coords: c }) => {
        change({
          loc: {
            lat: c.latitude,
            lon: c.longitude,
            name: c.latitude.toFixed(2) + "°, " + c.longitude.toFixed(2) + "°",
          },
        });
        show("");
      },
      () => toast("Location unavailable. Check browser permissions."),
      { timeout: 10000 },
    );
  }
  useEffect(() => {
    initTelegram();
    if (/^\d{4}$/.test(initial)) connect(initial);
    let cancelled = false;
    const loaded = () => {
      const queue = v.pending || [];
      v.pending = [];
      queue.forEach(receive);
      refresh((n) => n + 1);
    };
    start(canvas.current, overlay.current, v, {
      loaded,
      self: self.current,
      other: other.current,
      status: (s) => {
        v.ui = s;
        status(s);
      },
      tap,
      meteor,
      manual: stop,
    })
      .then((s) => {
        if (cancelled) return s.destroy();
        v.sky = s;
        loaded();
        setReady(true);
      })
      .catch((e) => {
        console.error(e);
        change({ failure: true });
      });
    function escape(e) {
      if (e.key === "Escape") {
        show("");
        select(null);
        change({ draw: false });
      }
    }
    window.addEventListener("keydown", escape);
    return () => {
      cancelled = true;
      clearTimeout(v.timer);
      v.sky?.destroy();
      v.room?.close();
      window.removeEventListener("keydown", escape);
    };
  }, []);
  const sky = v.sky,
    connected = v.state?.status === "connected";
  const actions = {
    ar: () => show("AR Mode"),
    satellite: () => {
      change({ sats: !v.sats });
      toast(
        v.sats
          ? sky?.sats[0]?.offline
            ? "Satellite estimates • saved orbits"
            : "Satellite tracking on"
          : "Satellites hidden",
      );
    },
    meteor: () => sky && meteor(sky.aim()),
    constellation: () => {
      select(null);
      change({ draw: !v.draw });
    },
    night_vision: () => change({ red: !v.red }),
  };
  const active = {
    ar: v.sensor || v.camera,
    satellite: v.sats,
    constellation: v.draw,
    night_vision: v.red,
  };
  function sync() {
    if (!connected) return show("Invite a friend");
    sky.focus(v.selected);
    send({ kind: "sync", id: v.selected.id });
    toast("View synced");
  }
  return (
    <main className={v.red ? "red" : ""}>
      <svg width="0" height="0" style={{ position: "absolute" }}>
        <filter id="night" colorInterpolationFilters="sRGB">
          <feColorMatrix
            type="matrix"
            values=".3 .59 .11 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0"
          />
        </filter>
      </svg>
      <video hidden={!v.camera} ref={video} autoPlay muted playsInline />
      <canvas ref={canvas} aria-label="Interactive night sky" />
      <canvas ref={overlay} className="overlay" />
      <div className="shade" />
      <div ref={self} hidden className="marker">
        <Icon name="reticle" />
      </div>
      <div
        ref={other}
        hidden
        className="marker partner"
        onClick={() => sky.focus(v.partner)}
      >
        <Icon name="reticle" />
        <Icon name="pointer_arrow" />
      </div>
      <header>
        <div className="brand">
          <Logo />
          Co-Stargaze
        </div>
        <div className="live">
          <i />
          Live
        </div>
        <div className="spacer" />
        <button
          className="circle glass"
          aria-label="Search sky"
          onClick={() => show("Search sky")}
        >
          <Search />
        </button>
        <button
          className="primary invite"
          onClick={() => show("Invite a friend")}
        >
          <Icon name="icon_invite" />
          {connected ? (
            "2 / 2"
          ) : v.state && !v.state.error ? (
            v.state.code
          ) : (
            <>
              Invite<span> friend</span>
            </>
          )}
        </button>
      </header>
      <aside>
        <button
          title="Sky layers"
          className="glass circle"
          onClick={() => show("Sky layers")}
        >
          <Layers />
        </button>
        <button
          title="Reset view"
          className="glass circle"
          onClick={() => sky?.reset()}
        >
          <LocateFixed />
        </button>
        <div className="glass zoom">
          <button title="Zoom in" onClick={() => sky?.zoom(0.68)}>
            <Plus />
          </button>
          <button title="Zoom out" onClick={() => sky?.zoom(1.47)}>
            <Minus />
          </button>
        </div>
      </aside>
      <button className="location" onClick={() => show("Observer location")}>
        <MapPin />
        <span>
          {v.loc.name}
          <small>
            {new Date().toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
            })}{" "}
            ·{" "}
            {new Date().toLocaleDateString("en", {
              month: "short",
              day: "numeric",
            })}
          </small>
        </span>
      </button>
      <div className="dock">
        {v.selected ? (
          <Inspection
            object={v.selected}
            alt={ui.altitude}
            close={() => select(null)}
            focus={() => sky.focus(v.selected)}
            sync={sync}
          />
        ) : v.draw ? (
          <section className="glass draw">
            <div className="row">
              <input
                placeholder="Name constellation"
                maxLength={40}
                value={v.name}
                onChange={(e) => draw("name", e.target.value)}
              />
              <button aria-label="Undo" onClick={() => draw("undo")}>
                <Undo2 />
              </button>
              <button
                aria-label="Save snapshot"
                disabled={!v.ids.length}
                onClick={() => sky.export(v.name || "My constellation")}
              >
                <Download />
              </button>
              <button
                aria-label="Finish drawing"
                onClick={() => change({ draw: false })}
              >
                <Check />
              </button>
            </div>
            <div className="row">
              <small>
                {v.ids.length
                  ? v.ids.length + (v.ids.length === 1 ? " point" : " points")
                  : "Tap stars to connect them"}
              </small>
              <button onClick={() => draw("clear")}>Clear</button>
            </div>
          </section>
        ) : (
          <Compass az={ui.az} />
        )}
        <nav className="glass">
          {tools.map(([key, label]) => (
            <button
              key={key}
              className={active[key] ? "active" : ""}
              onClick={actions[key]}
            >
              <Icon name={"icon_" + key} />
              {label}
            </button>
          ))}
        </nav>
      </div>
      {!ready && (
        <div className="loading">
          {v.failure
            ? "Sky unavailable. Check WebGL 2 and reload."
            : "Mapping the stars…"}
        </div>
      )}
      {modal && (
        <Panel title={modal} close={() => show("")}>
          {modal === "Invite a friend" && (
            <Rooms
              state={v.state}
              initial={initial}
              connect={connect}
              leave={leave}
              notify={toast}
            />
          )}
          {modal === "Search sky" && (
            <Finder
              sky={sky}
              choose={(o) => {
                show("");
                change({ draw: false, sats: v.sats || o.type === "Satellite" });
                select(o);
                sky.focus(o, o.type === "Moon" ? 1.8 : 17);
              }}
            />
          )}
          {modal === "Sky layers" &&
            [
              ["lines", "Constellation lines"],
              ["labels", "Sky labels"],
              ["sats", "Satellite trails"],
            ].map(([k, l]) => (
              <button key={k} onClick={() => change({ [k]: !v[k] })}>
                {l}
                <span className="spacer" />
                {v[k] ? "On" : "Off"}
              </button>
            ))}
          {modal === "AR Mode" && (
            <>
              <p>
                Point your phone at the sky. Use your current location for local
                alignment. Drag to return to manual controls.
              </p>
              <button onClick={locate}>
                <Navigation />
                Use my location
              </button>
              <button onClick={camera}>
                {v.camera ? "Hide" : "Show"} rear camera
              </button>
              <button className="primary" onClick={sensor}>
                {v.sensor ? "Stop sensors" : "Enable motion & compass"}
              </button>
            </>
          )}
          {modal === "Observer location" && (
            <>
              <p>
                {v.loc.name} · {v.loc.lat.toFixed(2)}°, {v.loc.lon.toFixed(2)}°
              </p>
              <p>
                Location sets the compass, altitudes and satellite positions.
                Your coordinates stay on this device. The clock uses your device
                time.
              </p>
              <button className="primary" onClick={locate}>
                <Navigation />
                Use my location
              </button>
            </>
          )}
        </Panel>
      )}
      {note && (
        <div
          className={"glass toast" + (note.action ? " actionable" : "")}
          role="status"
        >
          <span>{note.text}</span>
          {note.action && (
            <button
              className="toast-action"
              onClick={() => {
                const action = note.action;
                clearTimeout(v.timer);
                setNote(null);
                action();
              }}
            >
              {note.actionLabel}
            </button>
          )}
        </div>
      )}
    </main>
  );
}
createRoot(document.querySelector("#root")).render(<App />);

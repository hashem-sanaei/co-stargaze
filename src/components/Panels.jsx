import React, { useRef, useState } from "react";
import {
  X,
  Copy,
  Check,
  Search,
  Users,
  ArrowUpRight,
  Focus,
  Share2,
} from "lucide-react";
import { copyText, getRoomInviteUrl, invitePartner } from "../utils/telegram";
export function Panel({ title, close, children }) {
  return (
    <div
      className="scrim"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <section className="glass modal" role="dialog" aria-label={title}>
        <button className="close" aria-label="Close" onClick={close}>
          <X />
        </button>
        <h2>{title}</h2>
        {children}
      </section>
    </div>
  );
}
export function Rooms({ state, initial, connect, leave, notify }) {
  const [code, input] = useState(initial),
    [copied, set] = useState(false);
  const linkRef = useRef();
  const link = getRoomInviteUrl(state?.code);
  async function copy() {
    const ok = await copyText(link, linkRef.current);
    set(ok);
    if (!ok) notify?.("Could not copy link. Select it above.");
  }
  async function invite() {
    const result = await invitePartner(state.code, linkRef.current);
    if (result === "copied") set(true);
    if (result === "failed") notify?.("Could not share or copy link.");
  }
  return state && !state.error ? (
    <>
      <p>
        {
          {
            waiting: "Waiting for your friend…",
            connected: "Connected • 2 of 2 stargazers",
            connecting: "Connecting…",
          }[state.status]
        }
      </p>
      <div className="code">{state.code}</div>
      {state.status !== "connecting" && (
        <>
          <input
            ref={linkRef}
            readOnly
            id="link"
            value={link}
            onFocus={(e) => e.target.select()}
          />
          <button className="primary" onClick={invite}>
            <Share2 />
            Invite Partner
          </button>
          <button onClick={copy}>
            {copied ? <Check /> : <Copy />}
            {copied ? "Link copied" : "Copy invite link"}
          </button>
        </>
      )}
      <button onClick={leave}>Leave room</button>
    </>
  ) : (
    <>
      <p>
        Explore the same sky with one friend. Share a room code or send them an
        invite link.
      </p>
      {state?.error && <p className="warning">{state.error}</p>}
      <button className="primary" onClick={() => connect()}>
        <Users />
        Create Room
      </button>
      <div className="separator">or enter a room code</div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (code.length === 4) connect(code);
        }}
      >
        <input
          inputMode="numeric"
          aria-label="Room code"
          placeholder="0000"
          value={code}
          onChange={(e) => input(e.target.value.replace(/\D/g, "").slice(0, 4))}
        />
        <button disabled={code.length !== 4}>
          Join Room <ArrowUpRight />
        </button>
      </form>
    </>
  );
}
export function Finder({ sky, choose }) {
  const [q, set] = useState("");
  let list = sky
    ? [
        ...sky.catalog.bodies,
        ...sky.sats.slice(0, 3),
        ...sky.catalog.objects.slice(8),
        ...sky.sats.slice(3),
      ]
    : [];
  return (
    <>
      <div className="field">
        <Search />
        <input
          autoFocus
          placeholder="Star, planet, Moon or satellite"
          value={q}
          onChange={(e) => set(e.target.value)}
        />
      </div>
      <div className="results">
        {list
          .filter((o) => o.name.toLowerCase().includes(q.trim().toLowerCase()))
          .slice(0, 40)
          .map((o) => (
            <button key={o.id} onClick={() => choose(o)}>
              {o.name}
              <small>{o.type}</small>
            </button>
          ))}
      </div>
    </>
  );
}
export function Inspection({ object: o, alt, close, focus, sync }) {
  return (
    <section className="glass inspection">
      <button className="close" aria-label="Close inspection" onClick={close}>
        <X />
      </button>
      <small>
        {o.type}
        {o.offline ? " • Estimated orbit" : ""}
      </small>
      <h2>{o.name}</h2>
      <p>
        Altitude {alt?.toFixed(1) ?? "…"}°{" "}
        {o.mag != null && " · Mag " + o.mag.toFixed(2)}{" "}
        {o.speed && " · " + o.speed.toFixed(2) + " km/s"}{" "}
        {o.range && " · " + Math.round(o.range).toLocaleString() + " km"}
      </p>
      <div className="row">
        <button onClick={focus} aria-label="Focus object">
          <Focus />
        </button>
        <button className="primary" onClick={sync}>
          <Users />
          Sync View with Partner
        </button>
      </div>
    </section>
  );
}

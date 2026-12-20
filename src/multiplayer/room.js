import Peer from "peerjs";
const prefix = "co-stargaze-v1-";
export function room(join, onState, onMessage) {
  const code = join || String(1000 + Math.floor(Math.random() * 9000));
  let peer,
    connection,
    closed = false;
  const update = (s, error) => {
    if (!closed) onState({ code, host: !join, status: s, error });
  };
  const fail = (message) => {
    update("error", message);
    close();
  };
  function close() {
    closed = true;
    clearTimeout(timeout);
    peer?.destroy();
  }
  const timeout = setTimeout(
    () => fail("Connection timed out. Check your network and try again."),
    20000,
  );
  function attach(c) {
    if (connection) {
      c.on("open", () => {
        c.send({ kind: "full" });
        setTimeout(() => c.close(), 500);
      });
      return;
    }
    connection = c;
    c.on("open", () => {
      if (join) return;
      clearTimeout(timeout);
      c.send({ kind: "ready" });
      update("connected");
    });
    c.on("data", (m) => {
      if (closed || !m || typeof m !== "object") return;
      if (join && m.kind === "full")
        return fail("This room already has two people.");
      if (join && m.kind === "ready") {
        clearTimeout(timeout);
        update("connected");
        return;
      }
      onMessage(m);
    });
    const disconnected = () => {
      if (closed || connection !== c) return;
      connection = null;
      if (join) fail("Your friend left the room.");
      else update("waiting");
    };
    c.on("close", disconnected);
    c.on("error", disconnected);
  }
  update("connecting");
  peer = new Peer(join ? undefined : prefix + code);
  peer.on("open", () => {
    if (join) attach(peer.connect(prefix + code, { reliable: true }));
    else {
      clearTimeout(timeout);
      update("waiting");
    }
  });
  peer.on("connection", (c) => (join ? c.close() : attach(c)));
  peer.on("error", (e) =>
    fail(
      {
        "peer-unavailable": "Room not found. Check the code.",
        "unavailable-id": "Code in use. Create another room.",
      }[e.type] || "Unable to connect to PeerJS. Check your network.",
    ),
  );
  return {
    close,
    send: (m) => {
      if (connection?.open) connection.send(m);
    },
  };
}

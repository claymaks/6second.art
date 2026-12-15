import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, WebSocket } from 'ws';
import type { ClientMsg, ServerMsg } from '../shared/protocol.js';
import { GameError, Room, type RoomHooks } from './room.js';

const PORT = Number(process.env.PORT ?? 8787);
const here = fileURLToPath(new URL('.', import.meta.url));
// dist/ sits at the repo root, both when run from source (server/) and when built (dist-server/server/)
const STATIC = resolve(process.env.STATIC_DIR ?? join(here, here.includes('dist-server') ? '../../dist' : '../dist'));
const ROOM_TTL_MS = 15 * 60_000;
const MAX_ROOMS = 2000;

const rooms = new Map<string, Room>();
const sockets = new Map<string, WebSocket>(); // playerId -> socket

const send = (ws: WebSocket | undefined, m: ServerMsg) => {
  if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(m));
};

const hooks: RoomHooks = {
  changed(room) {
    const now = Date.now();
    for (const p of room.players.values()) if (p.connected) send(sockets.get(p.id), { t: 'state', view: room.view(p.id), now });
  },
  pushPics(room, id) {
    const ws = sockets.get(id);
    for (const owner of room.picsFor(id)) send(ws, { t: 'pics', owner, pics: room.players.get(owner)!.pics });
  },
};

const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
function newCode() {
  for (;;) {
    let c = '';
    for (let i = 0; i < 4; i++) c += ALPHA[Math.floor(Math.random() * ALPHA.length)];
    c += String(Math.floor(Math.random() * 90) + 10);
    if (!rooms.has(c)) return c;
  }
}

// ---------- static files ----------
const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json',
};
const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', 'http://x');
  if (url.pathname === '/healthz') {
    res.writeHead(200, { 'content-type': 'text/plain' }).end(`ok ${rooms.size} rooms`);
    return;
  }
  let file = normalize(join(STATIC, decodeURIComponent(url.pathname)));
  if (!file.startsWith(STATIC)) return void res.writeHead(400).end();
  try {
    if ((await stat(file)).isDirectory()) file = join(file, 'index.html');
  } catch {
    file = join(STATIC, 'index.html');
  }
  try {
    const body = await readFile(file);
    const hashed = file.includes(`${STATIC}/assets/`);
    res.writeHead(200, {
      'content-type': MIME[extname(file)] ?? 'application/octet-stream',
      'cache-control': hashed ? 'public, max-age=31536000, immutable' : 'no-cache',
    }).end(body);
  } catch {
    res.writeHead(404, { 'content-type': 'text/plain' }).end('Not built yet: run npm run build');
  }
});

// ---------- sockets ----------
const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 1_000_000 });
wss.on('connection', (ws) => {
  let room: Room | null = null;
  let me = '';
  let alive = true;
  ws.on('pong', () => (alive = true));
  const ping = setInterval(() => {
    if (!alive) return ws.terminate();
    alive = false;
    ws.ping();
  }, 25_000);

  const bind = (r: Room, id: string, token: string) => {
    const old = sockets.get(id);
    if (old && old !== ws) old.close(4000, 'replaced');
    room = r;
    me = id;
    sockets.set(id, ws);
    send(ws, { t: 'joined', code: r.code, playerId: id, token });
  };

  ws.on('message', (raw) => {
    let m: ClientMsg;
    try {
      m = JSON.parse(String(raw));
    } catch {
      return;
    }
    try {
      if (m.t === 'create' || m.t === 'join' || m.t === 'rejoin') {
        if (room) room.leave(me);
        let r: Room | undefined;
        if (m.t === 'create') {
          if (rooms.size >= MAX_ROOMS) throw new GameError('Too many rooms open, try again soon');
          r = new Room(newCode(), hooks);
          rooms.set(r.code, r);
        } else {
          r = rooms.get(String(m.code).toUpperCase().trim());
          if (!r) throw new GameError(m.t === 'rejoin' ? 'That room has closed' : 'No room with that code', m.t === 'rejoin');
        }
        // bind first so the join broadcast reaches this socket
        if (m.t === 'rejoin') {
          const p = r.players.get(m.playerId);
          if (!p || p.gone || p.token !== m.token) throw new GameError('That seat is gone', true);
          bind(r, p.id, p.token);
          r.rejoin(p.id, p.token);
        } else {
          const id = randomUUID().slice(0, 8);
          sockets.set(id, ws);
          try {
            const p = r.add(String(m.name ?? ''), id);
            room = r;
            me = id;
            send(ws, { t: 'joined', code: r.code, playerId: p.id, token: p.token });
            hooks.changed(r);
          } catch (e) {
            sockets.delete(id);
            if (m.t === 'create') rooms.delete(r.code);
            throw e;
          }
        }
        return;
      }
      if (!room) throw new GameError('Join a room first');
      const r: Room = room;
      switch (m.t) {
        case 'leave':
          r.leave(me);
          sockets.delete(me);
          room = null;
          me = '';
          break;
        case 'settings': r.setSettings(me, { secs: m.secs, cats: m.cats }); break;
        case 'start': r.start(me); break;
        case 'ready': r.ready(me); break;
        case 'drawing': r.drawing(me, m.n, m.png); break;
        case 'done': r.done(me); break;
        case 'guess': r.guess(me, m.n, m.text); break;
        case 'vote': r.vote(me, m.owner, m.n, m.v); break;
        case 'finish': r.finish(me); break;
      }
    } catch (e) {
      if (e instanceof GameError) send(ws, { t: 'error', msg: e.message, fatal: e.fatal });
      else console.error(e);
    }
  });

  ws.on('close', () => {
    clearInterval(ping);
    if (room && sockets.get(me) === ws) {
      sockets.delete(me);
      room.disconnect(me);
    }
  });
});

setInterval(() => {
  const now = Date.now();
  for (const [code, r] of rooms)
    if (!r.connected().length && r.emptySince !== null && now - r.emptySince > ROOM_TTL_MS) {
      r.dispose();
      rooms.delete(code);
    }
}, 60_000).unref();

server.listen(PORT, () => console.log(`6second.art on http://localhost:${PORT}`));

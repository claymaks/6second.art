import { useCallback, useEffect, useRef, useState } from 'react';
import type { ClientMsg, Pics, ServerMsg, View } from '../shared/protocol';

const KEY = 'sixsecond.session';
interface Session { code: string; playerId: string; token: string }
const load = (): Session | null => {
  try { return JSON.parse(localStorage.getItem(KEY) ?? 'null'); } catch { return null; }
};
const save = (s: Session | null) => (s ? localStorage.setItem(KEY, JSON.stringify(s)) : localStorage.removeItem(KEY));

const setRoomInUrl = (code: string | null) => {
  const u = new URL(location.href);
  if (code) u.searchParams.set('room', code); else u.searchParams.delete('room');
  history.replaceState(null, '', u);
};
export const roomFromUrl = () => (new URL(location.href).searchParams.get('room') ?? '').toUpperCase().slice(0, 6);

export type Status = 'connecting' | 'open' | 'offline';

export interface Net {
  view: View | null;
  pics: Record<string, Pics>;
  status: Status;
  error: string | null;
  clearError(): void;
  send(m: ClientMsg): void;
  leave(): void;
  /** server clock, ms */
  now(): number;
}

export function useNet(): Net {
  const [view, setView] = useState<View | null>(null);
  const [pics, setPics] = useState<Record<string, Pics>>({});
  const [status, setStatus] = useState<Status>('connecting');
  const [error, setError] = useState<string | null>(null);
  const ws = useRef<WebSocket | null>(null);
  const queue = useRef<ClientMsg[]>([]);
  const offset = useRef(0);
  const round = useRef(0);
  const retry = useRef(0);

  useEffect(() => {
    let dead = false;
    let timer = 0;
    const connect = () => {
      setStatus('connecting');
      const sock = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
      ws.current = sock;
      sock.onopen = () => {
        retry.current = 0;
        setStatus('open');
        const s = load();
        if (s) sock.send(JSON.stringify({ t: 'rejoin', ...s } satisfies ClientMsg));
        for (const m of queue.current.splice(0)) sock.send(JSON.stringify(m));
      };
      sock.onmessage = (e) => {
        const m = JSON.parse(e.data) as ServerMsg;
        if (m.t === 'joined') {
          save({ code: m.code, playerId: m.playerId, token: m.token });
          setRoomInUrl(m.code);
          setError(null);
        } else if (m.t === 'state') {
          offset.current = m.now - Date.now();
          if (m.view.round !== round.current) {
            round.current = m.view.round;
            setPics({});
          }
          setView(m.view);
        } else if (m.t === 'pics') {
          setPics((p) => ({ ...p, [m.owner]: m.pics }));
        } else if (m.t === 'error') {
          if (m.fatal) {
            save(null);
            setView(null);
            setRoomInUrl(null);
          }
          setError(m.msg);
        }
      };
      sock.onclose = () => {
        if (dead) return;
        setStatus('offline');
        timer = window.setTimeout(connect, Math.min(8000, 500 * 2 ** retry.current++));
      };
    };
    connect();
    const wake = () => {
      if (document.visibilityState === 'visible' && ws.current?.readyState === WebSocket.CLOSED) {
        clearTimeout(timer);
        connect();
      }
    };
    document.addEventListener('visibilitychange', wake);
    return () => {
      dead = true;
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', wake);
      ws.current?.close();
    };
  }, []);

  const send = useCallback((m: ClientMsg) => {
    const s = ws.current;
    if (s && s.readyState === WebSocket.OPEN) s.send(JSON.stringify(m));
    else queue.current.push(m);
  }, []);
  const leave = useCallback(() => {
    send({ t: 'leave' });
    save(null);
    setRoomInUrl(null);
    setView(null);
    setPics({});
  }, [send]);
  const now = useCallback(() => Date.now() + offset.current, []);
  const clearError = useCallback(() => setError(null), []);
  return { view, pics, status, error, clearError, send, leave, now };
}

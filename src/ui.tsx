import { forwardRef, useEffect, useImperativeHandle, useRef, useState, type ButtonHTMLAttributes, type CSSProperties, type ReactNode } from 'react';
import { C, HAND } from './theme';
import type { Category } from '../shared/categories';

export function Lettering({ text, size = 100, ring, line, fill = '#fff', style }: { text: string; size?: number; ring?: number; line?: number; fill?: string; style?: CSSProperties }) {
  ring = ring ?? Math.max(6, size * 0.2);
  line = line ?? Math.max(3, size * 0.08);
  const base: CSSProperties = { position: 'absolute', inset: 0, whiteSpace: 'pre-line' };
  return (
    <span style={{ position: 'relative', display: 'inline-block', fontFamily: HAND, fontSize: size, lineHeight: 1.12, whiteSpace: 'pre-line', ...style }}>
      <span aria-hidden="true" style={{ ...base, color: C.deep, WebkitTextStroke: `${ring}px ${C.deep}` }}>{text}</span>
      <span aria-hidden="true" style={{ ...base, color: C.ink, WebkitTextStroke: `${line}px ${C.ink}` }}>{text}</span>
      <span style={{ position: 'relative', color: fill }}>{text}</span>
    </span>
  );
}

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { bg?: string; color?: string; big?: boolean };
export function Btn({ children, bg = C.blue, color = C.ink, big, style, ...p }: BtnProps) {
  const [down, setDown] = useState(false);
  return (
    <button
      {...p}
      onPointerDown={() => setDown(true)} onPointerUp={() => setDown(false)} onPointerLeave={() => setDown(false)}
      style={{
        fontFamily: HAND, fontSize: big ? 34 : 24, padding: big ? '10px 40px' : '6px 22px', background: bg, color,
        border: `2px solid ${C.ink}`, whiteSpace: 'nowrap', borderRadius: big ? 16 : 10, cursor: p.disabled ? 'default' : 'pointer',
        opacity: p.disabled ? 0.45 : 1, boxShadow: down && !p.disabled ? '0 0 0 #141414' : `0 ${big ? 5 : 3}px 0 ${C.ink}`,
        transform: down && !p.disabled ? `translateY(${big ? 5 : 3}px)` : 'none', transition: 'transform .06s', ...style,
      }}
    >{children}</button>
  );
}

export function TimerBar({ left, total, width = 315 }: { left: number; total: number; width?: number }) {
  const f = total ? left / total : 0;
  const bar = (w: number) => (
    <div style={{ flex: 1, height: 8, borderRadius: 8, background: C.lred, overflow: 'hidden', transform: 'skewX(-20deg)' }}>
      <div style={{ height: '100%', width: `${w * 100}%`, background: C.red }} />
    </div>
  );
  return (
    <div role="timer" aria-label={`${Math.ceil(left)} seconds left`} style={{ display: 'flex', alignItems: 'center', gap: 6, width }}>
      {bar(Math.min(1, f * 2))}
      <span style={{ fontFamily: HAND, fontSize: 22, minWidth: 42, textAlign: 'center' }}>{Math.ceil(left)}s</span>
      {bar(Math.max(0, f * 2 - 1))}
    </div>
  );
}

/** Seconds left until a deadline, re-rendering every frame while it runs. */
export function useLeft(deadline: number | null, now: () => number) {
  const [, force] = useState(0);
  useEffect(() => {
    if (deadline === null) return;
    let raf = 0;
    const tick = () => {
      force((x) => x + 1);
      if (deadline - now() > 0) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [deadline, now]);
  return deadline === null ? 0 : Math.max(0, (deadline - now()) / 1000);
}

const perfNow = () => performance.now();

/** Local countdown, for practice. */
export function useCountdown(total: number, onDone: () => void) {
  const [end, setEnd] = useState<number | null>(null);
  const [over, setOver] = useState(false);
  const done = useRef(onDone);
  done.current = onDone;
  const raw = useLeft(end, perfNow);
  useEffect(() => {
    if (end !== null && raw === 0) {
      setEnd(null);
      setOver(true);
      done.current();
    }
  }, [raw, end]);
  return {
    left: end !== null ? raw : over ? 0 : total,
    running: end !== null,
    start: () => { setOver(false); setEnd(perfNow() + total * 1000); },
    reset: () => { setEnd(null); setOver(false); },
  };
}

export interface SketchHandle {
  clear(): void;
  /** the user drew on it since the last load/clear/markSaved */
  touched(): boolean;
  markSaved(): void;
  load(src: string | null): void;
  snap(): string | null;
}

export const Sketch = forwardRef<SketchHandle, { w: number; h: number; locked?: boolean; style?: CSSProperties; label?: string }>(function Sketch({ w, h, locked, style, label }, ref) {
  const cv = useRef<HTMLCanvasElement>(null);
  const last = useRef<[number, number] | null>(null);
  const state = useRef({ touched: false, empty: true });
  const loadId = useRef(0);
  const ctx = () => cv.current!.getContext('2d')!;
  useImperativeHandle(ref, () => ({
    clear() {
      loadId.current++;
      ctx().clearRect(0, 0, w, h);
      state.current = { touched: true, empty: true };
    },
    touched: () => state.current.touched,
    markSaved: () => void (state.current.touched = false),
    load(src) {
      const g = ctx();
      const id = ++loadId.current;
      g.clearRect(0, 0, w, h);
      state.current = { touched: false, empty: !src };
      if (src) {
        const im = new Image();
        im.onload = () => { if (loadId.current === id) g.drawImage(im, 0, 0, w, h); };
        im.src = src;
      }
    },
    snap: () => (state.current.empty ? null : cv.current!.toDataURL('image/png')),
  }), [w, h]);
  const pos = (e: React.PointerEvent): [number, number] => {
    const r = cv.current!.getBoundingClientRect();
    return [((e.clientX - r.left) * w) / r.width, ((e.clientY - r.top) * h) / r.height];
  };
  const line = (a: [number, number], b: [number, number]) => {
    const g = ctx();
    g.strokeStyle = C.ink;
    g.lineWidth = 5;
    g.lineCap = g.lineJoin = 'round';
    g.beginPath();
    g.moveTo(...a);
    g.lineTo(...b);
    g.stroke();
    state.current = { touched: true, empty: false };
  };
  const down = (e: React.PointerEvent) => {
    if (locked) return;
    cv.current!.setPointerCapture(e.pointerId);
    last.current = pos(e);
    line(last.current, last.current);
  };
  const move = (e: React.PointerEvent) => {
    if (!last.current || locked) return;
    const p = pos(e);
    line(last.current, p);
    last.current = p;
  };
  const up = () => (last.current = null);
  return (
    <canvas
      ref={cv} width={w} height={h} aria-label={label ?? 'Drawing canvas'}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
      style={{ width: w, height: h, display: 'block', touchAction: 'none', cursor: locked ? 'not-allowed' : 'crosshair', background: '#fff', ...style }}
    />
  );
});

export function ItemCard({ cat, done = [], width = 353, onItem, style }: { cat: Category; done?: number[]; width?: number; onItem?: ((n: number) => void) | null; style?: CSSProperties }) {
  const col = (a: string[], o: number) => (
    <div>
      {a.map((it, i) => {
        const n = i + o, d = done.includes(n);
        const s: CSSProperties = { textDecoration: d ? 'line-through' : 'none', opacity: d ? 0.5 : 1 };
        return onItem
          ? <button key={n} onClick={() => onItem(n)} style={{ ...s, display: 'block', font: 'inherit', background: 'none', border: 0, padding: 0, color: C.ink, cursor: 'pointer', textAlign: 'left' }}>{n + 1}. {it}</button>
          : <div key={n} style={s}>{n + 1}. {it}</div>;
      })}
    </div>
  );
  return (
    <div style={{ width, background: C.yellow, border: `2px solid ${C.ink}`, borderRadius: 12, padding: '6px 0 12px', fontFamily: HAND, fontSize: 21, lineHeight: 1.2, ...style }}>
      <div style={{ textAlign: 'center' }}><span style={{ borderBottom: `2px solid ${C.ink}`, padding: '0 22px' }}>{cat.t}</span></div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 24, padding: '10px 0 0 22%' }}>{col(cat.items.slice(0, 5), 0)}{col(cat.items.slice(5), 5)}</div>
    </div>
  );
}

export function Avatar({ p, size = 36, tick, dim }: { p: { name: string; color: string }; size?: number; tick?: boolean; dim?: boolean }) {
  return (
    <div style={{ position: 'relative', width: size, height: size, borderRadius: '50%', background: p.color, border: `2px solid ${C.ink}`, display: 'grid', placeItems: 'center', fontFamily: HAND, fontSize: size * 0.55, flex: 'none', opacity: dim ? 0.45 : 1 }}>
      {p.name[0]?.toUpperCase()}
      {tick && <span style={{ position: 'absolute', right: -6, bottom: -4, width: 18, height: 18, borderRadius: '50%', background: C.red, color: '#fff', fontSize: 12, display: 'grid', placeItems: 'center', border: `2px solid ${C.ink}` }}>✓</span>}
    </div>
  );
}

export const PageHead = ({ kicker, title, right }: { kicker: ReactNode; title: ReactNode; right?: ReactNode }) => (
  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 12, marginBottom: 14 }}>
    <div><div style={{ fontSize: 18, color: '#555' }}>{kicker}</div><div style={{ fontFamily: HAND, fontSize: 38, lineHeight: 1 }}>{title}</div></div>
    {right}
  </div>
);

export const Pic = ({ src, size, empty = 'blank' }: { src: string | null | undefined; size: number; empty?: string }) => (
  <div style={{ height: size, display: 'grid', placeItems: 'center' }}>
    {src ? <img src={src} alt="" style={{ maxHeight: size, maxWidth: '100%', display: 'block' }} /> : <span style={{ fontSize: Math.max(14, size / 6), color: '#aaa' }}>{empty}</span>}
  </div>
);

export const LinkBtn = ({ children, onClick, style }: { children: ReactNode; onClick: () => void; style?: CSSProperties }) => (
  <button onClick={onClick} style={{ fontFamily: '"Patrick Hand", system-ui, sans-serif', fontSize: 18, background: 'none', border: 0, padding: 0, textDecoration: 'underline', cursor: 'pointer', color: C.ink, ...style }}>{children}</button>
);

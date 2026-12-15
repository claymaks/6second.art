import { useEffect, useLayoutEffect, useState, type ReactNode } from 'react';
import type { Phase } from '../shared/protocol';
import { DealLeft, DealRight, DrawLeft, DrawRight, EndLeft, EndRight, GuessLeft, GuessRight, RevealLeft, RevealRight, SitOut, useReveal, useRound, type Round } from './Game';
import { Cover, JoinPage, PracticePage } from './Home';
import { useNet, roomFromUrl, type Net } from './net';
import { C, HAND, PH, PW, TEXT, dots } from './theme';
import { Btn, TimerBar } from './ui';

const PHASES: [Phase, string][] = [['deal', 'Deal'], ['draw', 'Draw'], ['guess', 'Guess'], ['reveal', 'Compare & vote'], ['end', 'Scores']];
const NARROW_W = PW + 20;

/** Fit a fixed-size stage into the window: the full 1280x800 spread, or one page wide on a phone. */
function useStage() {
  const get = () => {
    const w = window.innerWidth, h = window.innerHeight;
    const narrow = w < h && w < 900;
    return { narrow, s: narrow ? Math.min(1, w / NARROW_W) : Math.min(w / 1280, h / 800) };
  };
  const [st, setSt] = useState(get);
  useLayoutEffect(() => {
    const f = () => setSt(get());
    window.addEventListener('resize', f);
    return () => window.removeEventListener('resize', f);
  }, []);
  return st;
}

export default function App() {
  const net = useNet();
  const { narrow, s } = useStage();
  const [open, setOpen] = useState(() => !!roomFromUrl());
  const v = net.view;
  const route: Phase | 'home' = v && v.phase !== 'lobby' ? v.phase : 'home';
  useEffect(() => { if (v) setOpen(true); }, [!!v]); // eslint-disable-line react-hooks/exhaustive-deps

  const focusName = () => {
    setOpen(true);
    setTimeout(() => document.getElementById('home-name')?.focus({ preventScroll: true }), narrow ? 50 : 950);
  };

  const bar = <TopBar net={net} route={route} open={open} close={() => setOpen(false)} narrow={narrow} />;
  const cover = <Cover onPlay={() => setOpen(true)} onFriends={focusName} />;
  const body = route !== 'home'
    ? <InGame net={net} narrow={narrow} />
    : narrow
      ? <NarrowBook open={open} cover={cover} bar={bar} pages={[<JoinPage net={net} />, <PracticePage />]} />
      : <WideBook open={open} route={route} cover={cover} L={<JoinPage net={net} />} R={<PracticePage />} bar={bar} />;

  return (
    <div style={{ position: 'fixed', inset: 0, overflow: narrow ? 'auto' : 'hidden', ...dots(240 * s, 21 * s, C.pink) }}>
      {narrow
        ? <div style={{ width: NARROW_W, margin: '0 auto', zoom: s, fontFamily: TEXT, color: C.ink }}>{body}</div>
        : <div style={{ width: 1280 * s, height: 800 * s, margin: '0 auto', position: 'relative', overflow: 'hidden' }}>
            <div style={{ position: 'absolute', left: 0, top: 0, width: 1280, height: 800, transform: `scale(${s})`, transformOrigin: '0 0', fontFamily: TEXT, color: C.ink }}>{body}</div>
          </div>}
      <Toast net={net} />
    </div>
  );
}

function InGame({ net, narrow }: { net: Net; narrow: boolean }) {
  const r = useRound(net);
  const rv = useReveal(net.view!);
  const v = net.view!;
  const seatedMe = v.players.find((p) => p.id === v.me)?.active;
  let L: ReactNode, R: ReactNode;
  let first: 'L' | 'R' = 'L';
  if (!seatedMe && v.phase !== 'reveal' && v.phase !== 'end') { L = <SitOut v={v} side="L" />; R = <SitOut v={v} side="R" />; }
  else if (v.phase === 'deal') { L = <DealLeft v={v} />; R = <DealRight v={v} net={net} />; first = 'R'; }
  else if (v.phase === 'draw') { L = <DrawLeft r={r} />; R = <DrawRight r={r} />; first = 'R'; }
  else if (v.phase === 'guess') { L = <GuessLeft r={r} />; R = <GuessRight r={r} />; first = 'R'; }
  else if (v.phase === 'reveal') { L = <RevealLeft v={v} net={net} s={rv} />; R = <RevealRight v={v} net={net} s={rv} />; }
  else { L = <EndLeft v={v} />; R = <EndRight v={v} net={net} />; }
  const bar = <TopBar net={net} route={v.phase} open r={r} narrow={narrow} />;
  if (narrow) return <NarrowBook open bar={bar} pages={first === 'L' ? [L, R] : [R, L]} />;
  return <WideBook open route={v.phase} L={L} R={R} bar={bar} />;
}

function TopBar({ net, route, open, close, r, narrow }: { net: Net; route: Phase | 'home'; open: boolean; close?: () => void; r?: Round; narrow?: boolean }) {
  const v = net.view;
  const inGame = route !== 'home';
  const timed = r && (route === 'draw' || route === 'guess') && v?.deadline;
  const me = v?.players.find((p) => p.id === v.me);
  return (
    <div style={{ display: 'flex', gap: 12, alignItems: 'center', minHeight: 36, flexWrap: 'wrap', justifyContent: 'center' }}>
      {inGame && <div style={{ display: 'flex', gap: 6, ...(narrow ? { width: '100%', justifyContent: 'center' } : {}) }}>
        {PHASES.map(([k, l]) => <span key={k} style={{ fontFamily: HAND, fontSize: 19, padding: '1px 12px', borderRadius: 999, border: `2px solid ${C.ink}`, background: k === route ? C.red : '#fff', color: k === route ? '#fff' : C.ink }}>{l}</span>)}
      </div>}
      <div style={{ flex: 1, display: 'flex', justifyContent: 'center', minWidth: 0 }}>
        {timed && <div style={{ background: '#fff', border: `2px solid ${C.ink}`, borderRadius: 999, padding: '2px 16px' }}><TimerBar left={r.left} total={v!.settings.secs} width={narrow ? 260 : 300} /></div>}
      </div>
      {timed && me?.active && (me.done
        ? <span style={{ fontFamily: HAND, fontSize: 19, background: '#fff', border: `2px solid ${C.ink}`, borderRadius: 999, padding: '1px 12px' }}>Done · waiting</span>
        : <Btn style={{ fontSize: 18, padding: '2px 12px' }} disabled={r.timeUp} onClick={r.done}>I'm done</Btn>)}
      {net.status !== 'open' && (v || net.status === 'offline') && <span style={{ fontFamily: HAND, fontSize: 18, background: C.lred, border: `2px solid ${C.ink}`, borderRadius: 999, padding: '1px 12px' }}>Reconnecting…</span>}
      {v && <span style={{ fontFamily: HAND, fontSize: 19, background: '#fff', border: `2px solid ${C.ink}`, borderRadius: 999, padding: '1px 12px', letterSpacing: '.06em' }}>{v.code}</span>}
      {!inGame && open && close && <Btn bg="#fff" style={{ fontSize: 20, padding: '2px 14px' }} onClick={close}>Close book</Btn>}
      {!inGame && <Nav />}
    </div>
  );
}

const Nav = () => (
  <nav style={{ display: 'flex', gap: 14, fontFamily: HAND, fontSize: 22 }}>
    <a href="https://boardgamegeek.com/boardgame/317311/6-second-scribbles" target="_blank" rel="noreferrer" style={{ color: C.ink, textDecoration: 'none', background: '#fff', padding: '2px 10px', borderRadius: 8 }}>About the card game</a>
  </nav>
);

function WideBook({ open, route, cover, L, R, bar }: { open: boolean; route: string; cover?: ReactNode; L: ReactNode; R: ReactNode; bar: ReactNode }) {
  const face = { position: 'absolute', inset: 0, backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden' } as const;
  return (
    <div style={{ position: 'absolute', inset: 0, overflow: 'hidden' }}>
      <div style={{ position: 'absolute', top: 16, left: 40, right: 30, zIndex: 5 }}>{bar}</div>
      <div style={{ position: 'absolute', left: 40, top: 66, width: PW * 2, height: PH, perspective: 2600, transform: `translateX(${open ? 0 : -PW / 2}px)`, transition: 'transform .9s cubic-bezier(.5,0,.2,1)' }}>
        <div style={{ position: 'absolute', left: PW + 10, top: 10, width: PW, height: PH, background: C.ink, borderRadius: '6px 18px 18px 6px' }} />
        <div style={{ position: 'absolute', left: PW, top: 0, width: PW, height: PH }} key={'R' + route}>{R}</div>
        <div style={{ position: 'absolute', left: PW, top: 0, width: PW, height: PH, transformOrigin: '0 50%', transformStyle: 'preserve-3d', transform: `rotateY(${open ? -180 : 0}deg)`, transition: 'transform .9s cubic-bezier(.5,0,.2,1)', zIndex: 2, pointerEvents: open ? 'none' : 'auto' }}>
          <div style={{ ...face, visibility: open && !cover ? 'hidden' : 'visible' }} aria-hidden={open}>{cover}</div>
          <div style={{ ...face, transform: 'rotateY(180deg)', pointerEvents: open ? 'auto' : 'none' }} key={'L' + route} aria-hidden={!open}>{L}</div>
        </div>
        <Rings left={PW - 17} />
      </div>
      <style>{'@keyframes flipcard{from{transform:rotateX(90deg)}to{transform:none}}'}</style>
    </div>
  );
}

const Rings = ({ left }: { left: number }) => (
  <div aria-hidden="true" style={{ position: 'absolute', left, top: 26, bottom: 26, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', zIndex: 3, pointerEvents: 'none' }}>
    {Array.from({ length: 17 }, (_, k) => <div key={k} style={{ width: 34, height: 12, border: `2px solid ${C.ink}`, borderRadius: 8, background: '#fff' }} />)}
  </div>
);

/** Phone: one page wide, pages stacked, the bar stuck to the top. */
function NarrowBook({ open, cover, pages, bar }: { open: boolean; cover?: ReactNode; pages: ReactNode[]; bar: ReactNode }) {
  return (
    <div style={{ padding: '10px 10px 40px' }}>
      <div style={{ position: 'sticky', top: 0, zIndex: 5, padding: '6px 0 10px', background: 'rgba(255,255,255,.92)' }}>{bar}</div>
      {!open && cover
        ? <div style={{ position: 'relative', width: PW, height: PH }}>{cover}</div>
        : pages.map((p, k) => <div key={k} style={{ position: 'relative', width: PW, height: PH, marginBottom: 16 }}>{p}</div>)}
      <style>{'@keyframes flipcard{from{transform:rotateX(90deg)}to{transform:none}}'}</style>
    </div>
  );
}

function Toast({ net }: { net: Net }) {
  const show = net.error && net.view; // join errors show in the form instead
  useEffect(() => {
    if (!show) return;
    const id = setTimeout(net.clearError, 3500);
    return () => clearTimeout(id);
  }, [show, net.error, net.clearError]);
  if (!show) return null;
  return <div role="alert" style={{ position: 'fixed', left: '50%', bottom: 20, transform: 'translateX(-50%)', background: C.ink, color: '#fff', fontFamily: HAND, fontSize: 20, padding: '6px 18px', borderRadius: 12, zIndex: 20 }}>{net.error}</div>;
}

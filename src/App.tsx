import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { VOTE_SECS, type Phase } from '../shared/protocol';
import { isMuted, ringAlarm, setMuted, unlockAudio } from './alarm';
import { BANNER_MS, Scoreboard } from './Scoreboard';
import { DealLeft, DealRight, DrawLeft, DrawRight, EndRight, GuessLeft, GuessRight, RevealLeft, RevealRight, SitOut, useReveal, useRound, type Round } from './Game';
import { Cover, JoinPage, PracticePage } from './Home';
import { useNet, roomFromUrl, type Net } from './net';
import { C, HAND, PH, PW, TEXT, dots } from './theme';
import { Btn, Lettering, TimerBar, useLeft } from './ui';

unlockAudio();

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
      <TimesUp net={net} scale={s} />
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
  else { L = <Scoreboard v={v} />; R = <EndRight v={v} net={net} />; }
  const bar = <TopBar net={net} route={v.phase} open r={r} narrow={narrow} />;
  if (narrow) return <NarrowBook open bar={bar} pages={first === 'L' ? [L, R] : [R, L]} />;
  return <WideBook open route={v.phase} L={L} R={R} bar={bar} />;
}

function TopBar({ net, route, open, close, r, narrow }: { net: Net; route: Phase | 'home'; open: boolean; close?: () => void; r?: Round; narrow?: boolean }) {
  const v = net.view;
  const inGame = route !== 'home';
  const timed = r && (route === 'draw' || route === 'guess' || route === 'reveal') && v?.deadline;
  const me = v?.players.find((p) => p.id === v.me);
  return (
    <div style={{ display: 'flex', gap: 12, alignItems: 'center', minHeight: 36, flexWrap: 'wrap', justifyContent: 'center' }}>
      {inGame && <div style={{ display: 'flex', gap: 6, ...(narrow ? { width: '100%', justifyContent: 'center' } : {}) }}>
        {PHASES.map(([k, l]) => <span key={k} style={{ fontFamily: HAND, fontSize: 19, padding: '1px 12px', borderRadius: 999, border: `2px solid ${C.ink}`, background: k === route ? C.red : '#fff', color: k === route ? '#fff' : C.ink }}>{l}</span>)}
      </div>}
      <div style={{ flex: 1, display: 'flex', justifyContent: 'center', minWidth: 0 }}>
        {timed && <div style={{ background: '#fff', border: `2px solid ${C.ink}`, borderRadius: 999, padding: '2px 16px' }}><TimerBar left={r.left} total={route === 'reveal' ? VOTE_SECS : v!.settings.secs} width={narrow ? 260 : 300} /></div>}
      </div>
      {timed && me?.active && (me.done
        ? <span style={{ fontFamily: HAND, fontSize: 19, background: '#fff', border: `2px solid ${C.ink}`, borderRadius: 999, padding: '1px 12px' }}>Done · waiting</span>
        : <Btn style={{ fontSize: 18, padding: '2px 12px' }} disabled={r.timeUp} onClick={r.done}>{route === 'reveal' ? 'Done voting' : "I'm done"}</Btn>)}
      {net.status !== 'open' && (v || net.status === 'offline') && <span style={{ fontFamily: HAND, fontSize: 18, background: C.lred, border: `2px solid ${C.ink}`, borderRadius: 999, padding: '1px 12px' }}>Reconnecting…</span>}
      {v && inGame && <span style={{ fontFamily: HAND, fontSize: 19, background: '#fff', border: `2px solid ${C.ink}`, borderRadius: 999, padding: '1px 12px' }}>Round {v.round}/{v.settings.rounds}</span>}
      {v && <span style={{ fontFamily: HAND, fontSize: 19, background: '#fff', border: `2px solid ${C.ink}`, borderRadius: 999, padding: '1px 12px', letterSpacing: '.06em' }}>{v.code}</span>}
      {v && <MuteBtn />}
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

function MuteBtn() {
  const [m, setM] = useState(isMuted);
  return (
    <button aria-label={m ? 'Turn sound on' : 'Turn sound off'} aria-pressed={m} onClick={() => { setMuted(!m); setM(!m); }}
      style={{ width: 34, height: 30, border: `2px solid ${C.ink}`, borderRadius: 999, background: '#fff', cursor: 'pointer', padding: 0, display: 'grid', placeItems: 'center' }}>
      <svg width="18" height="16" viewBox="0 0 18 16" aria-hidden="true"><path d="M1 5h4l5-4v14l-5-4H1z" fill={C.ink} />{m ? <path d="M12 5l5 6M17 5l-5 6" stroke={C.ink} strokeWidth="2" /> : <path d="M12.5 4.5q3 3.5 0 7M14.5 2.5q5 5.5 0 11" fill="none" stroke={C.ink} strokeWidth="1.8" />}</svg>
    </button>
  );
}

const TIMED: Phase[] = ['draw', 'guess', 'reveal'];

/** A big "Time's up!" card drops in with an alarm when a timer runs out, or when everyone finishes early. */
function TimesUp({ net, scale }: { net: Net; scale: number }) {
  const v = net.view;
  const [show, setShow] = useState<{ text: string; id: number } | null>(null);
  const fired = useRef('');
  const prev = useRef<{ key: string; phase: Phase } | null>(null);
  const timed = v && TIMED.includes(v.phase) ? v.deadline : null;
  const left = useLeft(timed, net.now);
  const key = v ? `${v.code}:${v.round}:${v.phase}` : '';
  const fire = (k: string, text: string) => {
    if (fired.current === k) return;
    fired.current = k;
    setShow({ text, id: Date.now() });
    ringAlarm();
  };
  useEffect(() => {
    if (timed !== null && left === 0) fire(key, "Time's up!");
  }, [timed !== null && left === 0, key]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const p = prev.current;
    prev.current = v ? { key, phase: v.phase } : null;
    if (p && v && p.key !== key && TIMED.includes(p.phase) && v.phase !== 'lobby') fire(p.key, 'Pencils down!');
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!show) return;
    const id = setTimeout(() => setShow(null), BANNER_MS - 200);
    return () => clearTimeout(id);
  }, [show]);
  if (!show) return null;
  return (
    <div role="alert" style={{ position: 'fixed', inset: 0, zIndex: 30, pointerEvents: 'none', display: 'flex', justifyContent: 'center', alignItems: 'flex-start', background: 'rgba(20,20,20,.12)', animation: `tu-fade ${BANNER_MS - 200}ms both` }}>
      <div key={show.id} style={{ marginTop: 120 * scale, background: C.red, border: `${Math.max(2, 3 * scale)}px solid ${C.ink}`, borderRadius: 28 * scale, padding: `${16 * scale}px ${48 * scale}px ${24 * scale}px`, boxShadow: `${10 * scale}px ${10 * scale}px 0 ${C.ink}`, animation: `tu-drop ${BANNER_MS - 200}ms both`, textAlign: 'center' }}>
        <div style={{ fontSize: 70 * scale, lineHeight: 1, animation: 'tu-ring .09s linear 14 alternate' }} aria-hidden="true">⏰</div>
        <Lettering text={show.text} size={110 * scale} />
      </div>
      <style>{`
        @keyframes tu-drop{0%{transform:translateY(-140%) rotate(-4deg)}14%{transform:translateY(10%) rotate(2deg)}22%{transform:translateY(-3%) rotate(-1deg)}28%,84%{transform:none}100%{transform:translateY(-140%) rotate(3deg)}}
        @keyframes tu-fade{0%,100%{opacity:0}10%,86%{opacity:1}}
        @keyframes tu-ring{from{transform:rotate(-14deg)}to{transform:rotate(14deg)}}
      `}</style>
    </div>
  );
}

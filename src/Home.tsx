import { useEffect, useRef, useState, type ReactNode } from 'react';
import { CATS } from '../shared/categories';
import { MAX_PLAYERS, ROUNDS, SECS, type View } from '../shared/protocol';
import type { Net } from './net';
import { roomFromUrl } from './net';
import { C, HAND, dots, field, leftPaper, paper, rightPaper } from './theme';
import { Avatar, Btn, ItemCard, Lettering, LinkBtn, Sketch, TimerBar, useCountdown, type SketchHandle } from './ui';

export function Cover({ onPlay, onFriends }: { onPlay: () => void; onFriends: () => void }) {
  return (
    <div style={{ ...paper, background: C.yellow, borderRadius: '6px 18px 18px 6px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
      <div style={{ position: 'absolute', top: 0, bottom: 0, right: 70, width: 18, background: C.red, borderLeft: `2px solid ${C.ink}`, borderRight: `2px solid ${C.ink}` }} />
      <div style={{ position: 'relative', background: '#fff', border: `2px solid ${C.ink}`, borderRadius: 12, width: 440, padding: '18px 22px 20px' }}>
        <div style={{ fontSize: 16, color: '#666' }}>NAME</div>
        <h1 style={{ margin: 0, fontWeight: 400, borderBottom: '1.5px solid #bbb', marginBottom: 10 }}><Lettering text="6Second.Art" size={66} /></h1>
        <div style={{ fontSize: 16, color: '#666' }}>SUBJECT</div>
        <div style={{ fontFamily: HAND, fontSize: 24, lineHeight: 1.2, borderBottom: '1.5px solid #bbb', paddingBottom: 4 }}>The card game 6 Second Scribbles, online and unofficial</div>
      </div>
      <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', gap: 16, marginTop: 30, width: 320 }}>
        <Btn big bg={C.red} color="#fff" onClick={onPlay}>Play</Btn>
        <Btn big bg="#fff" onClick={onFriends}>Play with friends</Btn>
      </div>
    </div>
  );
}

const STEPS = [
  { t: 'Get a card', d: 'Everyone gets one, face down', c: C.blue },
  { t: 'Draw 10 things', d: 'One timer for the whole card', c: C.yellow },
  { t: 'Swap and guess', d: "Same time to guess a friend's drawings", c: C.lred },
  { t: 'Compare and vote', d: 'Close calls get a vote. Points to guesser and drawer', c: C.blue },
];

const NAME_KEY = 'sixsecond.name';

function JoinForm({ net }: { net: Net }) {
  const [name, setName] = useState(() => localStorage.getItem(NAME_KEY) ?? '');
  const [code, setCode] = useState(roomFromUrl);
  const go = (m: 'join' | 'create') => {
    localStorage.setItem(NAME_KEY, name.trim());
    net.clearError();
    net.send(m === 'join' ? { t: 'join', code, name } : { t: 'create', name });
  };
  return (
    <div>
      <label htmlFor="home-name" style={{ fontSize: 18 }}>Your name</label>
      <input id="home-name" value={name} maxLength={16} onChange={(e) => setName(e.target.value)} placeholder="Clay" autoComplete="nickname" style={{ ...field, marginBottom: 12 }} />
      <form onSubmit={(e) => { e.preventDefault(); if (code.length >= 4) go('join'); }} style={{ display: 'flex', gap: 10, alignItems: 'end' }}>
        <div style={{ flex: 1 }}>
          <label htmlFor="home-code" style={{ fontSize: 18 }}>Room code</label>
          <input id="home-code" value={code} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))} placeholder="DOTS42" autoComplete="off" autoCapitalize="characters" style={{ ...field, letterSpacing: '.1em' }} />
        </div>
        <Btn type="submit" style={{ height: 46 }} disabled={code.length < 4}>Join</Btn>
      </form>
      {net.error && <div role="alert" style={{ marginTop: 10, fontFamily: HAND, fontSize: 20, color: C.red }}>{net.error}</div>}
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, margin: '14px 0', color: '#777' }}><div style={{ flex: 1, height: 2, background: '#ddd' }} />or<div style={{ flex: 1, height: 2, background: '#ddd' }} /></div>
      <Btn bg={C.red} color="#fff" style={{ width: '100%', fontSize: 28 }} onClick={() => go('create')}>Start a new room</Btn>
    </div>
  );
}

function RoomCard({ v, net }: { v: View; net: Net }) {
  const host = v.hostId === v.me;
  const live = v.players.filter((p) => !p.gone);
  const hostName = live.find((p) => p.id === v.hostId)?.name ?? 'the host';
  const [copied, setCopied] = useState(false);
  const share = async () => {
    const url = `${location.origin}/?room=${v.code}`;
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches) await navigator.share({ title: '6Second.Art', text: `Join my room ${v.code}`, url });
      else { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 1600); }
    } catch { /* dismissed */ }
  };
  const seg = (on: boolean, last: boolean, label: string, pick: () => void) => (
    <button key={label} disabled={!host} aria-pressed={on} onClick={pick}
      style={{ fontFamily: HAND, fontSize: 21, padding: '3px 12px', border: 0, borderRight: last ? 0 : `2px solid ${C.ink}`, background: on ? C.red : '#fff', color: on ? '#fff' : C.ink, cursor: host ? 'pointer' : 'default' }}>{label}</button>
  );
  const segs = (children: ReactNode) => <div style={{ display: 'flex', border: `2px solid ${C.ink}`, borderRadius: 10, overflow: 'hidden' }}>{children}</div>;
  const togg = (t: string) => net.send({ t: 'settings', cats: v.settings.cats.includes(t) ? v.settings.cats.filter((x) => x !== t) : [...v.settings.cats, t] });
  return (
    <div style={{ background: C.yellow, border: `2px solid ${C.ink}`, borderRadius: 18, padding: '14px 16px', boxShadow: '5px 5px 0 #141414' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 10 }}>
        <div style={{ fontFamily: HAND, fontSize: 24 }}>Room <span style={{ fontSize: 38, letterSpacing: '.08em' }}>{v.code}</span></div>
        <LinkBtn onClick={share} style={{ fontSize: 17 }}>{copied ? 'Link copied!' : 'Share the link'}</LinkBtn>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 8, margin: '8px 0 12px' }}>
        {live.map((p) => (
          <div key={p.id} style={{ background: '#fff', border: `2px solid ${C.ink}`, borderRadius: 12, padding: '4px 4px', textAlign: 'center', opacity: p.connected ? 1 : 0.5 }}>
            <div style={{ display: 'flex', justifyContent: 'center' }}><Avatar p={p} size={38} /></div>
            <div style={{ fontFamily: HAND, fontSize: 18, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.name}{p.id === v.me ? ' (you)' : ''}</div>
          </div>
        ))}
        {live.length < 4 && <div style={{ border: '2px dashed #9a8a60', borderRadius: 12, display: 'grid', placeItems: 'center', fontFamily: HAND, fontSize: 19, color: '#6b5d36', minHeight: 70 }}>waiting…</div>}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
        <span style={{ fontFamily: HAND, fontSize: 21 }}>Timer</span>
        {segs(SECS.map((x, k) => seg(v.settings.secs === x, k === SECS.length - 1, `${x}s`, () => net.send({ t: 'settings', secs: x }))))}
        <span style={{ fontFamily: HAND, fontSize: 21, marginLeft: 6 }}>Rounds</span>
        {segs(ROUNDS.map((x, k) => seg(v.settings.rounds === x, k === ROUNDS.length - 1, String(x), () => net.send({ t: 'settings', rounds: x }))))}
      </div>
      <div style={{ fontFamily: HAND, fontSize: 21, marginBottom: 4 }}>Categories</div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginBottom: 12 }}>
        {CATS.map((c) => (
          <button key={c.t} disabled={!host} aria-pressed={v.settings.cats.includes(c.t)} onClick={() => togg(c.t)}
            style={{ fontFamily: HAND, fontSize: 17, padding: '0 10px', borderRadius: 999, border: `2px solid ${C.ink}`, background: v.settings.cats.includes(c.t) ? C.blue : '#fff', color: C.ink, cursor: host ? 'pointer' : 'default' }}>{c.t}</button>
        ))}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
        {host
          ? <Btn bg={C.red} color="#fff" style={{ fontSize: 28 }} disabled={live.filter((p) => p.connected).length < 2} onClick={() => net.send({ t: 'start' })}>Start game</Btn>
          : <span style={{ fontFamily: HAND, fontSize: 22 }}>Waiting for {hostName} to start…</span>}
        <span style={{ fontFamily: HAND, fontSize: 20 }}>
          {live.length < 2 ? 'Need 2+ players' : host ? `${live.length}/${MAX_PLAYERS} players · ${v.settings.cats.length || 'all'} categories` : `${hostName} picks the settings`}
        </span>
      </div>
    </div>
  );
}

export function JoinPage({ net }: { net: Net }) {
  const v = net.view;
  return (
    <div style={{ ...leftPaper, display: 'flex', flexDirection: 'column' }}>
      <h2 style={{ fontFamily: HAND, fontWeight: 400, fontSize: 40, lineHeight: 1, margin: '0 0 16px' }}>Play with friends</h2>
      {v ? <>
        <RoomCard v={v} net={net} />
        <LinkBtn onClick={net.leave} style={{ alignSelf: 'flex-start', marginTop: 14 }}>Leave room</LinkBtn>
      </> : <JoinForm net={net} />}
      <div style={{ marginTop: 'auto', borderTop: '2px dashed #ddd', paddingTop: 14 }}>
        <div style={{ fontFamily: HAND, fontSize: 24, marginBottom: 6 }}>How a round works</div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px 18px' }}>
          {STEPS.map((s, i) => (
            <div key={s.t} style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
              <div style={{ flex: 'none', width: 30, height: 30, borderRadius: 8, background: s.c, border: `2px solid ${C.ink}`, display: 'grid', placeItems: 'center', fontFamily: HAND, fontSize: 19 }}>{i + 1}</div>
              <div style={{ fontSize: 16, lineHeight: 1.2 }}><span style={{ fontFamily: HAND, fontSize: 19 }}>{s.t}.</span> {s.d}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function PracticePage() {
  const sk = useRef<SketchHandle>(null);
  const [cat, setCat] = useState(() => CATS[Math.floor(Math.random() * CATS.length)]);
  const [phase, setPhase] = useState<'facedown' | 'drawing' | 'done'>('facedown');
  const [i, setI] = useState(0);
  const pics = useRef<(string | null)[]>(Array(10).fill(null));
  const [drawn, setDrawn] = useState<number[]>([]);
  const save = () => {
    if (sk.current?.touched()) pics.current[i] = sk.current.snap();
    setDrawn(pics.current.flatMap((p, n) => (p ? [n] : [])));
  };
  const t = useCountdown(60, () => { save(); setPhase('done'); });
  const goTo = (n: number) => {
    if (n < 0 || n > 9) return;
    save();
    setI(n);
    sk.current?.load(pics.current[n]);
  };
  const reset = () => { pics.current = Array(10).fill(null); setDrawn([]); setI(0); sk.current?.load(null); };
  const flip = () => { reset(); setPhase('drawing'); t.start(); };
  const again = () => { setCat(CATS[(CATS.indexOf(cat) + 1) % CATS.length]); t.reset(); reset(); setPhase('facedown'); };
  useEffect(() => () => t.reset(), []); // eslint-disable-line react-hooks/exhaustive-deps
  const live = phase === 'drawing';
  return (
    <div style={{ ...rightPaper, padding: '26px 34px 22px 50px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', height: 44 }}>
        <div style={{ fontFamily: HAND, fontSize: live ? 32 : 40, lineHeight: 1 }}>{live ? <>{i + 1}. <span style={{ background: C.yellow, padding: '0 10px', borderRadius: 8 }}>{cat.items[i]}</span></> : 'Practice'}</div>
        <TimerBar left={t.left} total={60} width={230} />
      </div>
      <div style={{ position: 'relative', marginTop: 10 }}>
        <Sketch ref={sk} w={512} h={322} locked={!live} style={{ border: `2px solid ${C.ink}`, borderRadius: 12 }} />
        {!live && (
          <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', textAlign: 'center', padding: 20 }}>
            {phase === 'facedown'
              ? <div style={{ fontSize: 20, color: '#444' }}>Warm up on a practice card before a real game.</div>
              : <div>
                  <div style={{ fontFamily: HAND, fontSize: 34 }}>Time! {drawn.length}/10 drawn</div>
                  <div style={{ fontSize: 18, margin: '2px 0 12px' }}>In a real game a friend now gets 60s to guess these.</div>
                  <Btn onClick={again}>Practice another card</Btn>
                </div>}
          </div>
        )}
      </div>
      <ItemNav i={i} drawn={drawn} disabled={!live} goTo={goTo} small />
      <div style={{ marginTop: 14, height: 214, position: 'relative' }}>
        {phase === 'facedown'
          ? <div style={{ position: 'absolute', inset: 0, borderRadius: 12, border: `2px solid ${C.ink}`, ...dots(56, 6), display: 'grid', placeItems: 'center' }}>
              <div style={{ textAlign: 'center' }}><Lettering text="?" size={54} /><div style={{ marginTop: 6 }}><Btn big bg={C.red} color="#fff" onClick={flip}>Flip card · 60s</Btn></div></div>
            </div>
          : <div key={cat.t} style={{ animation: 'flipcard .5s ease-out' }}><ItemCard cat={cat} width={512} done={drawn} onItem={live ? goTo : null} style={{ fontSize: 22, padding: '10px 0 16px' }} /></div>}
      </div>
    </div>
  );
}

/** Previous · 1..10 tabs · Next */
export function ItemNav({ i, drawn, disabled, goTo, small }: { i: number; drawn: number[]; disabled?: boolean; goTo: (n: number) => void; small?: boolean }) {
  const fs = small ? 20 : 22;
  return (
    <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: small ? 12 : 14 }}>
      <Btn disabled={disabled || i === 0} onClick={() => goTo(i - 1)} style={{ fontSize: fs, padding: '4px 14px' }}>Previous</Btn>
      <div style={{ flex: 1, display: 'flex', gap: 4, justifyContent: 'center' }}>
        {Array.from({ length: 10 }, (_, n) => (
          <button key={n} aria-label={`Item ${n + 1}`} aria-current={n === i && !disabled} disabled={disabled} onClick={() => goTo(n)}
            style={{ width: 26, height: 28, borderRadius: 7, border: `2px solid ${C.ink}`, fontFamily: HAND, fontSize: 15, padding: 0, cursor: disabled ? 'default' : 'pointer', background: n === i && !disabled ? C.red : drawn.includes(n) ? C.yellow : '#fff', color: n === i && !disabled ? '#fff' : C.ink }}>{n + 1}</button>
        ))}
      </div>
      <Btn disabled={disabled || i === 9} onClick={() => goTo(i + 1)} style={{ fontSize: fs, padding: '4px 14px' }}>Next</Btn>
    </div>
  );
}


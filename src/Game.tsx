import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { PublicPlayer, Result, View } from '../shared/protocol';
import { verdict } from '../shared/scoring';
import type { Net } from './net';
import { ItemNav } from './Home';
import { C, HAND, dots, field, leftPaper, rightPaper } from './theme';
import { Avatar, Btn, ItemCard, Lettering, LinkBtn, PageHead, Pic, Sketch, useLeft, type SketchHandle } from './ui';

const who = (v: View, id: string) => v.players.find((p) => p.id === id) ?? { id, name: '?', color: '#ddd' } as PublicPlayer;
const nameOf = (v: View, id: string, you = 'You') => (id === v.me ? you : who(v, id).name);
const seated = (v: View) => v.players.filter((p) => p.active);

/** Client-side state for one round: the drawing pad, guesses and which item is open. */
export function useRound(net: Net) {
  const v = net.view!;
  const left = useLeft(v.deadline, net.now);
  const timeUp = v.deadline !== null && left === 0;

  // ----- draw -----
  const sk = useRef<SketchHandle>(null);
  const myPics = useRef<(string | null)[]>(Array(10).fill(null));
  const [drawn, setDrawn] = useState<number[]>([]);
  const [di, setDi] = useState(0);
  const diRef = useRef(0);
  diRef.current = di;
  const restored = useRef(-1);
  const mine = net.pics[v.me];
  useEffect(() => {
    if (v.phase !== 'draw') return;
    if (restored.current !== v.round) {
      // fresh round
      restored.current = v.round;
      myPics.current = Array(10).fill(null);
      setDi(0);
      sk.current?.load(null);
    }
    if (mine) {
      // the server gave back our drawings after a reload or reconnect: fill in anything we don't have locally
      myPics.current = myPics.current.map((p, n) => p ?? mine[n] ?? null);
      if (!sk.current?.touched()) sk.current?.load(myPics.current[diRef.current]);
    }
    setDrawn(myPics.current.flatMap((p, n) => (p ? [n] : [])));
  }, [v.phase, v.round, mine]);
  const saveDraw = useCallback(() => {
    const s = sk.current;
    if (!s || !s.touched()) return;
    const png = s.snap();
    myPics.current[di] = png;
    s.markSaved();
    setDrawn(myPics.current.flatMap((p, n) => (p ? [n] : [])));
    net.send({ t: 'drawing', n: di, png });
  }, [di, net]);
  const goDraw = (n: number) => {
    if (n < 0 || n > 9 || timeUp) return;
    saveDraw();
    setDi(n);
    sk.current?.load(myPics.current[n]);
  };
  const clearDraw = () => sk.current?.clear();

  // ----- guess -----
  const [guesses, setGuesses] = useState<string[]>(Array(10).fill(''));
  const [gi, setGi] = useState(0);
  const guessRound = useRef(-1);
  const pending = useRef(new Map<number, string>());
  useEffect(() => {
    if (v.phase === 'guess' && guessRound.current !== v.round) {
      guessRound.current = v.round;
      setGuesses(v.myGuesses ? v.myGuesses.slice() : Array(10).fill(''));
      setGi(0);
    }
  }, [v.phase, v.round, v.myGuesses]);
  const flushGuesses = useCallback(() => {
    for (const [n, text] of pending.current) net.send({ t: 'guess', n, text });
    pending.current.clear();
  }, [net]);
  useEffect(() => {
    if (!pending.current.size) return;
    const id = setTimeout(flushGuesses, 400);
    return () => clearTimeout(id);
  }, [guesses, flushGuesses]);
  const setGuess = (n: number, text: string) => {
    if (timeUp) return;
    pending.current.set(n, text);
    setGuesses((g) => g.map((x, k) => (k === n ? text : x)));
  };

  // flush on the buzzer
  useEffect(() => {
    if (!timeUp) return;
    if (v.phase === 'draw') saveDraw();
    if (v.phase === 'guess') flushGuesses();
  }, [timeUp]); // eslint-disable-line react-hooks/exhaustive-deps

  const done = () => {
    if (v.phase === 'draw') saveDraw();
    if (v.phase === 'guess') flushGuesses();
    net.send({ t: 'done' });
  };

  return { v, net, left, timeUp, sk, drawn, di, goDraw, clearDraw, guesses, gi, setGi, setGuess, flushGuesses, done };
}
export type Round = ReturnType<typeof useRound>;

// ---------- sitting out ----------
export function SitOut({ v, side }: { v: View; side: 'L' | 'R' }) {
  if (side === 'R') return <div style={{ ...rightPaper, display: 'grid', placeItems: 'center', ...dots(64, 7) }}><Lettering text={'Next\nround!'} size={80} style={{ textAlign: 'center' }} /></div>;
  return (
    <div style={leftPaper}>
      <PageHead kicker={`Round ${v.round}`} title="You're in next round" />
      <p style={{ fontSize: 20 }}>This round started before you joined. Hang tight: you'll get a card when {nameOf(v, v.hostId)} starts the next one.</p>
      <PlayerList v={v} status={(p) => (p.active ? 'Playing' : 'Next round')} />
    </div>
  );
}

function PlayerList({ v, status, tick }: { v: View; status: (p: PublicPlayer) => string; tick?: (p: PublicPlayer) => boolean }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {v.players.filter((p) => !p.gone).map((p) => {
        const ok = tick ? tick(p) : false;
        return (
          <div key={p.id} style={{ display: 'flex', alignItems: 'center', gap: 14, border: `2px solid ${C.ink}`, borderRadius: 12, padding: '6px 14px', background: ok || !tick ? '#fff' : '#f6f6f6' }}>
            <Avatar p={p} tick={ok} dim={!p.connected} />
            <span style={{ fontFamily: HAND, fontSize: 24, flex: 1 }}>{p.name}{p.id === v.me ? ' (you)' : ''}</span>
            <span style={{ fontSize: 18, color: ok ? C.ink : '#888' }}>{p.connected ? status(p) : 'Offline'}</span>
          </div>
        );
      })}
    </div>
  );
}

// ---------- deal ----------
export function DealLeft({ v }: { v: View }) {
  return (
    <div style={leftPaper}>
      <PageHead kicker={`Round ${v.round}`} title="Cards are dealt" />
      <p style={{ fontSize: 20, margin: '0 0 20px' }}>Everyone has a card, face down. The {v.settings.secs} seconds start for everybody at once when the last player is ready.</p>
      <PlayerList v={v} tick={(p) => p.ready} status={(p) => (!p.active ? 'Next round' : p.ready ? 'Ready' : 'Getting ready…')} />
    </div>
  );
}
export function DealRight({ v, net }: { v: View; net: Net }) {
  const me = who(v, v.me);
  const waiting = seated(v).filter((p) => !p.ready && p.connected).map((p) => p.name);
  return (
    <div style={{ ...rightPaper, padding: '34px 34px 30px 50px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 22 }}>
      <div style={{ width: 380, height: 440, borderRadius: 18, border: `2px solid ${C.ink}`, ...dots(64, 7), display: 'grid', placeItems: 'center', boxShadow: '8px 8px 0 #141414', transform: me.ready ? 'rotate(-2deg)' : 'none', transition: 'transform .3s' }}>
        <div style={{ textAlign: 'center' }}><Lettering text="6s" size={96} /><div style={{ marginTop: 8 }}><Lettering text="your card" size={30} ring={10} line={4} /></div></div>
      </div>
      {me.ready
        ? <div style={{ fontFamily: HAND, fontSize: 26, textAlign: 'center' }}>Waiting for {waiting.join(', ') || 'everyone'}… flips in a moment</div>
        : <Btn big bg={C.red} color="#fff" onClick={() => net.send({ t: 'ready' })}>I'm ready</Btn>}
    </div>
  );
}

// ---------- draw ----------
export function DrawLeft({ r }: { r: Round }) {
  const { v } = r;
  const cat = { t: v.myCard!.cat, items: v.myCard!.items };
  const others = seated(v).filter((p) => p.id !== v.me);
  return (
    <div style={leftPaper}>
      <PageHead kicker={`Draw all 10 · ${v.settings.secs}s`} title="Your card" />
      <ItemCard cat={cat} width={512} done={r.drawn} onItem={r.timeUp ? null : r.goDraw} style={{ fontSize: 25, padding: '12px 0 18px' }} />
      <div style={{ fontSize: 18, margin: '8px 0 22px' }}>Tap a word to jump to it. Crossed out = drawn. You're on {r.di + 1}.</div>
      <div style={{ fontFamily: HAND, fontSize: 24, marginBottom: 8 }}>Everyone else</div>
      {others.map((p) => (
        <div key={p.id} style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 10 }}>
          <Avatar p={p} size={32} tick={p.done} dim={!p.connected} />
          <span style={{ fontFamily: HAND, fontSize: 21, width: 90, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.name}</span>
          <div style={{ flex: 1, height: 12, borderRadius: 8, border: `2px solid ${C.ink}`, overflow: 'hidden' }}><div style={{ height: '100%', width: `${p.drawn * 10}%`, background: p.color, transition: 'width .3s' }} /></div>
          <span style={{ width: 46, textAlign: 'right', fontSize: 18 }}>{p.drawn}/10</span>
        </div>
      ))}
    </div>
  );
}
export function DrawRight({ r }: { r: Round }) {
  const { v } = r;
  return (
    <div style={rightPaper}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', height: 48 }}>
        <div style={{ fontFamily: HAND, fontSize: 36 }}>{r.di + 1}. <span style={{ background: C.yellow, padding: '0 12px', borderRadius: 8 }}>{v.myCard!.items[r.di]}</span></div>
        {!r.timeUp && <LinkBtn onClick={r.clearDraw}>Clear</LinkBtn>}
      </div>
      <div style={{ position: 'relative' }}>
        <Sketch ref={r.sk} w={512} h={500} locked={r.timeUp} label={`Draw: ${v.myCard!.items[r.di]}`} style={{ border: `2px solid ${C.ink}`, borderRadius: 12 }} />
        {r.timeUp && <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', background: 'rgba(255,255,255,.6)', borderRadius: 12 }}><Lettering text="Time!" size={80} /></div>}
      </div>
      <ItemNav i={r.di} drawn={r.drawn} disabled={r.timeUp} goTo={r.goDraw} />
    </div>
  );
}

// ---------- guess ----------
export function GuessLeft({ r }: { r: Round }) {
  const { v } = r;
  const t = v.target!;
  const pics = r.net.pics[t.owner] ?? [];
  return (
    <div style={leftPaper}>
      <PageHead kicker="Swap! You got" title={<span style={{ display: 'flex', alignItems: 'center', gap: 10 }}><Avatar p={who(v, t.owner)} size={40} />{who(v, t.owner).name}'s drawings</span>} />
      <div style={{ fontSize: 18, marginBottom: 12 }}>Card: <b style={{ fontFamily: HAND, fontWeight: 400, fontSize: 21, background: C.yellow, padding: '0 8px', borderRadius: 6 }}>{t.cat}</b></div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5,1fr)', gap: 8 }}>
        {Array.from({ length: 10 }, (_, n) => (
          <button key={n} onClick={() => { r.flushGuesses(); r.setGi(n); }} aria-label={`Drawing ${n + 1}`}
            style={{ position: 'relative', padding: '16px 2px 4px', background: '#fff', border: `2px solid ${n === r.gi ? C.red : C.ink}`, outline: n === r.gi ? `2px solid ${C.red}` : 'none', borderRadius: 10, cursor: 'pointer', color: C.ink }}>
            <span style={{ position: 'absolute', left: 5, top: 1, fontFamily: HAND, fontSize: 15 }}>{n + 1}</span>
            <Pic src={pics[n]} size={70} />
            <div style={{ fontFamily: HAND, fontSize: 16, height: 20, overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis', color: r.guesses[n] ? C.ink : '#aaa' }}>{r.guesses[n] || '…'}</div>
          </button>
        ))}
      </div>
      <div style={{ fontSize: 18, marginTop: 16, color: '#555' }}>
        {r.guesses.filter((g) => g.trim()).length}/10 guessed. Someone else is guessing yours right now.
      </div>
    </div>
  );
}
export function GuessRight({ r }: { r: Round }) {
  const { v } = r;
  const inp = useRef<HTMLInputElement>(null);
  const pics = r.net.pics[v.target!.owner] ?? [];
  useEffect(() => { if (matchMedia('(pointer: fine)').matches) inp.current?.focus({ preventScroll: true }); }, [r.gi]);
  const move = (n: number) => { r.flushGuesses(); r.setGi(Math.max(0, Math.min(9, n))); };
  return (
    <div style={rightPaper}>
      <div style={{ fontFamily: HAND, fontSize: 36, height: 48 }}>Drawing {r.gi + 1}</div>
      <div style={{ border: `2px solid ${C.ink}`, borderRadius: 12, height: 400, display: 'grid', placeItems: 'center', overflow: 'hidden' }}>
        <Pic src={pics[r.gi]} size={396} empty="Left blank" />
      </div>
      <form onSubmit={(e) => { e.preventDefault(); move(r.gi + 1); }} style={{ display: 'flex', gap: 10, marginTop: 16 }}>
        <label htmlFor="guess-in" style={{ position: 'absolute', left: -9999 }}>Your guess for drawing {r.gi + 1}</label>
        <input id="guess-in" ref={inp} value={r.guesses[r.gi]} disabled={r.timeUp} maxLength={40} onChange={(e) => r.setGuess(r.gi, e.target.value)} placeholder="What is it?" autoComplete="off" style={{ ...field, marginTop: 0, flex: 1, fontSize: 26 }} />
        <Btn type="submit" bg={C.red} color="#fff" style={{ fontSize: 24 }} disabled={r.timeUp}>Enter</Btn>
      </form>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 16 }}>
        <Btn disabled={r.gi === 0} onClick={() => move(r.gi - 1)} style={{ fontSize: 22 }}>Previous</Btn>
        <span style={{ alignSelf: 'center', fontSize: 18 }}>Enter saves and moves on</span>
        <Btn disabled={r.gi === 9} onClick={() => move(r.gi + 1)} style={{ fontSize: 22 }}>Next</Btn>
      </div>
    </div>
  );
}

// ---------- reveal + vote ----------
export function useReveal(v: View) {
  const results = v.results ?? [];
  const def = results.find((x) => x.guesser === v.me)?.owner ?? results[0]?.owner ?? '';
  const [which, setWhich] = useState(def);
  const [sel, setSel] = useState(0);
  const showing = v.phase === 'reveal' || v.phase === 'end';
  useEffect(() => { if (showing) { setWhich(def); setSel(0); } }, [v.round, showing]); // eslint-disable-line react-hooks/exhaustive-deps
  const res = results.find((x) => x.owner === which) ?? results[0];
  return { results, res, which, setWhich: (o: string) => { setWhich(o); setSel(0); }, sel, setSel };
}
export type RevealState = ReturnType<typeof useReveal>;

const cardLabel = (v: View, x: Result) =>
  x.owner === v.me ? `Your card · ${nameOf(v, x.guesser)} guessed`
  : x.guesser === v.me ? `${nameOf(v, x.owner)}'s card · you guessed`
  : `${nameOf(v, x.owner)}'s card · ${nameOf(v, x.guesser)} guessed`;

export function RevealLeft({ v, net, s }: { v: View; net: Net; s: RevealState }) {
  const x = s.res;
  if (!x) return <div style={leftPaper} />;
  const pic = net.pics[x.owner]?.[s.sel];
  return (
    <div style={leftPaper}>
      <PageHead kicker="Side by side" title="Compare and vote" />
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 14 }}>
        {s.results.map((y) => (
          <button key={y.owner} onClick={() => s.setWhich(y.owner)} aria-pressed={y.owner === x.owner}
            style={{ flex: s.results.length <= 2 ? 1 : 'none', fontFamily: HAND, fontSize: 18, padding: '3px 12px', border: `2px solid ${C.ink}`, borderRadius: 10, background: y.owner === x.owner ? C.yellow : '#fff', cursor: 'pointer', color: C.ink }}>
            {s.results.length <= 2 ? cardLabel(v, y) : `${nameOf(v, y.owner, 'Your')}${y.owner === v.me ? '' : "'s"} card`}
          </button>
        ))}
      </div>
      {s.results.length > 2 && <div style={{ fontSize: 17, marginTop: -6, marginBottom: 8, color: '#555' }}>{cardLabel(v, x)}</div>}
      <div style={{ border: `2px solid ${C.ink}`, borderRadius: 12, height: s.results.length > 2 ? 340 : 370, display: 'grid', placeItems: 'center', position: 'relative', overflow: 'hidden' }}>
        <Pic src={pic} size={s.results.length > 2 ? 336 : 366} empty={x.owner === v.me ? "You didn't draw this one" : 'Left blank'} />
        <span style={{ position: 'absolute', left: 10, top: 4, fontFamily: HAND, fontSize: 22 }}>{s.sel + 1}</span>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginTop: 14 }}>
        <div style={{ background: C.yellow, border: `2px solid ${C.ink}`, borderRadius: 10, padding: '6px 12px' }}><div style={{ fontSize: 16 }}>It was</div><div style={{ fontFamily: HAND, fontSize: 28 }}>{x.items[s.sel]}</div></div>
        <div style={{ background: C.blue, border: `2px solid ${C.ink}`, borderRadius: 10, padding: '6px 12px', overflow: 'hidden' }}><div style={{ fontSize: 16 }}>{nameOf(v, x.guesser)} guessed</div><div style={{ fontFamily: HAND, fontSize: 28, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{x.guesses[s.sel] || '(nothing)'}</div></div>
      </div>
    </div>
  );
}

export function RevealRight({ v, net, s }: { v: View; net: Net; s: RevealState }) {
  const x = s.res;
  if (!x) return <div style={rightPaper} />;
  const vs = x.items.map((ans, n) => verdict(x.guesses[n] ?? '', ans, x.votes[n]));
  const total = vs.filter((y) => y.point).length;
  const canVote = x.guesser !== v.me && who(v, v.me).active;
  const open = canVote ? vs.filter((y, n) => y.kind === 'vote' && x.votes[n]?.[v.me] === undefined).length : 0;
  const vote = (n: number, val: boolean | null) => net.send({ t: 'vote', owner: x.owner, n, v: val });
  const host = v.hostId === v.me;
  const chip = (bg: string, children: ReactNode, onClick?: () => void) => (
    <span role={onClick ? 'button' : undefined} tabIndex={onClick ? 0 : undefined} onClick={onClick ? (e) => { e.stopPropagation(); onClick(); } : undefined}
      title={onClick ? 'Change your vote' : undefined}
      style={{ fontFamily: HAND, fontSize: 18, border: `2px solid ${C.ink}`, borderRadius: 999, padding: '0 10px', background: bg, cursor: onClick ? 'pointer' : 'default', whiteSpace: 'nowrap' }}>{children}</span>
  );
  return (
    <div style={{ ...rightPaper, padding: '30px 34px 24px 50px', display: 'flex', flexDirection: 'column' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <div style={{ fontFamily: HAND, fontSize: 32 }}>{nameOf(v, x.guesser)}: {total} point{total === 1 ? '' : 's'}</div>
        <span style={{ fontSize: 18 }}>{!canVote ? (x.guesser === v.me ? 'Others vote on your guesses' : '') : open ? `${open} close call${open === 1 ? '' : 's'} to vote on` : 'Your votes are in'}</span>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 2, marginTop: 8 }}>
        {x.items.map((ans, n) => {
          const y = vs[n];
          const mine = x.votes[n]?.[v.me];
          return (
            <div key={n} onClick={() => s.setSel(n)} style={{ display: 'grid', gridTemplateColumns: '26px 1fr 1fr 150px', alignItems: 'center', gap: 8, padding: '2px 8px', minHeight: 46, borderRadius: 10, border: `2px solid ${n === s.sel ? C.ink : 'transparent'}`, background: n === s.sel ? '#fafafa' : 'transparent', cursor: 'pointer' }}>
              <span style={{ fontFamily: HAND, fontSize: 18 }}>{n + 1}</span>
              <span style={{ fontFamily: HAND, fontSize: 21 }}>{ans}</span>
              <span style={{ fontFamily: HAND, fontSize: 21, color: y.kind === 'exact' ? C.ink : '#444', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{x.guesses[n] || '—'}</span>
              <span style={{ justifySelf: 'end' }}>
                {y.kind === 'exact' && chip(C.yellow, 'Exact +1')}
                {y.kind === 'blank' && <span style={{ fontSize: 17, color: '#888' }}>No guess</span>}
                {y.kind === 'vote' && (canVote && mine === undefined
                  ? <span style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                      <span style={{ fontSize: 15 }}>Close?</span>
                      <button onClick={(e) => { e.stopPropagation(); vote(n, true); s.setSel(n); }} style={{ fontFamily: HAND, fontSize: 17, border: `2px solid ${C.ink}`, borderRadius: 8, background: C.blue, padding: '0 8px', cursor: 'pointer', color: C.ink }}>Yes</button>
                      <button onClick={(e) => { e.stopPropagation(); vote(n, false); s.setSel(n); }} style={{ fontFamily: HAND, fontSize: 17, border: `2px solid ${C.ink}`, borderRadius: 8, background: '#fff', padding: '0 8px', cursor: 'pointer', color: C.ink }}>No</button>
                    </span>
                  : chip(y.point ? C.yellow : C.lred, `${y.yes}/${y.cast} yes ${y.point ? '+1' : '· 0'}`, canVote ? () => vote(n, null) : undefined))}
              </span>
            </div>
          );
        })}
      </div>
      <div style={{ marginTop: 'auto', display: 'flex', justifyContent: 'flex-end', gap: 12, alignItems: 'center' }}>
        {host
          ? <>{open > 0 && <span style={{ fontSize: 17, color: '#555' }}>Vote on the close calls, or</span>}<Btn big bg={C.red} color="#fff" onClick={() => net.send({ t: 'finish' })}>See scores</Btn></>
          : <span style={{ fontFamily: HAND, fontSize: 22 }}>{nameOf(v, v.hostId)} opens the scores when everyone's voted</span>}
      </div>
    </div>
  );
}

// ---------- end ----------
export function EndLeft({ v }: { v: View }) {
  const list = seated(v).slice().sort((a, b) => b.score - a.score || b.total - a.total);
  const top = list[0]?.score ?? 0;
  const podium = [list[1], list[0], list[2]];
  const hs = [170, 230, 130];
  const rest = list.slice(3);
  return (
    <div style={{ ...leftPaper, display: 'flex', flexDirection: 'column' }}>
      <PageHead kicker={`Round ${v.round} · scores`} title={list.filter((x) => x.score === top).map((x) => (x.id === v.me ? 'You win!' : `${x.name} wins!`)).join(' ')} />
      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'center', gap: 14, height: rest.length > 2 ? 320 : 360, marginTop: 10 }}>
        {podium.map((x, k) => x && (
          <div key={x.id} style={{ textAlign: 'center', width: 140 }}>
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 8 }}><Avatar p={x} size={k === 1 ? 70 : 56} /></div>
            <div style={{ fontFamily: HAND, fontSize: 22, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{x.id === v.me ? 'You' : x.name}</div>
            <div style={{ height: hs[k], background: [C.lred, C.yellow, C.blue][k], border: `2px solid ${C.ink}`, borderRadius: '12px 12px 0 0', display: 'grid', placeItems: 'center' }}><Lettering text={String(x.score)} size={k === 1 ? 66 : 50} /></div>
          </div>
        ))}
      </div>
      <div style={{ borderTop: `2px solid ${C.ink}` }} />
      <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 6 }}>
        {rest.map((x, k) => (
          <div key={x.id} style={{ display: 'flex', alignItems: 'center', gap: 12, fontFamily: HAND, fontSize: 22 }}>
            {k + 4}th <Avatar p={x} size={30} /> {x.id === v.me ? 'You' : x.name} · {x.score}
          </div>
        ))}
      </div>
      <div style={{ fontSize: 17, color: '#555', marginTop: 'auto' }}>
        {v.round > 1 && <>Running totals: {list.slice().sort((a, b) => b.total - a.total).map((x) => `${x.id === v.me ? 'You' : x.name} ${x.total}`).join(' · ')}<br /></>}
        One point per exact guess, or per close guess most players voted yes on.
      </div>
    </div>
  );
}

export function EndRight({ v, net }: { v: View; net: Net }) {
  const results = v.results ?? [];
  const fav = useMemo(() => {
    // the closest calls first: most split votes, then any voted-close guess, then exact hits
    const all = results.flatMap((x) => x.items.map((ans, n) => ({ x, n, ans, y: verdict(x.guesses[n] ?? '', ans, x.votes[n]) })))
      .filter((c) => net.pics[c.x.owner]?.[c.n]);
    const rank = (c: (typeof all)[number]) => (c.y.kind === 'vote' ? (c.y.cast ? 10 - Math.abs(c.y.yes * 2 - c.y.cast) : 2) : c.y.kind === 'exact' ? 1 : 0);
    return all.sort((a, b) => rank(b) - rank(a)).slice(0, 3);
  }, [results, net.pics]);
  const mine = results.find((x) => x.owner === v.me);
  const host = v.hostId === v.me;
  return (
    <div style={{ ...rightPaper, display: 'flex', flexDirection: 'column' }}>
      <div style={{ fontFamily: HAND, fontSize: 34 }}>Best scribbles</div>
      <div style={{ fontSize: 18, marginBottom: 12 }}>The close calls everyone argued about</div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 12, minHeight: 150 }}>
        {fav.map((c, k) => (
          <div key={`${c.x.owner}${c.n}`} style={{ border: `2px solid ${C.ink}`, borderRadius: 12, padding: '8px 6px', textAlign: 'center', transform: `rotate(${[-2, 1.5, -1][k]}deg)`, background: '#fff' }}>
            <Pic src={net.pics[c.x.owner]?.[c.n]} size={100} />
            <div style={{ fontFamily: HAND, fontSize: 20 }}>{c.ans}</div>
            <div style={{ fontSize: 16, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>guessed "{c.x.guesses[c.n] || '…'}"</div>
          </div>
        ))}
        {!fav.length && <div style={{ gridColumn: '1/-1', color: '#888', fontSize: 18 }}>No drawings this round. Next time, scribble faster!</div>}
      </div>
      {mine && <>
        <div style={{ fontFamily: HAND, fontSize: 26, margin: '18px 0 8px' }}>Your card, as {nameOf(v, mine.guesser)} saw it</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5,1fr)', gap: 6 }}>
          {mine.items.map((it, n) => (
            <div key={n} style={{ border: `2px solid ${C.ink}`, borderRadius: 10, textAlign: 'center', padding: '3px 2px', background: '#fff', overflow: 'hidden' }}>
              <Pic src={net.pics[v.me]?.[n]} size={44} />
              <div style={{ fontFamily: HAND, fontSize: 15, lineHeight: 1.1 }}>{it}</div>
              <div style={{ fontSize: 13, color: '#555', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>"{mine.guesses[n] || '—'}"</div>
            </div>
          ))}
        </div>
      </>}
      <div style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: 14 }}>
        {host
          ? <Btn big bg={C.red} color="#fff" onClick={() => net.send({ t: 'start' })}>Play again, same room</Btn>
          : <div style={{ fontFamily: HAND, fontSize: 22, textAlign: 'center' }}>Waiting for {nameOf(v, v.hostId)} to deal again…</div>}
        <Btn big bg="#fff" onClick={net.leave}>Leave the room</Btn>
      </div>
    </div>
  );
}


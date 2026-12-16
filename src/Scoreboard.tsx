import { useEffect, useState } from 'react';
import type { PublicPlayer, View } from '../shared/protocol';
import { C, HAND, leftPaper } from './theme';
import { Avatar, Lettering, PageHead } from './ui';

/** Wait for the time's-up banner, then add each player's new points one by one, then reshuffle into the new order. */
export const BANNER_MS = 2800;
const STEP_MS = 900;

const prevTotal = (p: PublicPlayer) => p.total - (p.last ? p.last.guess + p.last.draw : 0);
const byName = (a: PublicPlayer, b: PublicPlayer) => a.name.localeCompare(b.name);

export function Scoreboard({ v }: { v: View }) {
  const list = v.players.filter((p) => p.last);
  const before = list.slice().sort((a, b) => prevTotal(b) - prevTotal(a) || byName(a, b));
  const after = list.slice().sort((a, b) => b.total - a.total || byName(a, b));
  // step 0: old totals; step k: first k players (in the old order) have their points added; last step: reshuffled
  const [step, setStep] = useState(0);
  const n = before.length;
  useEffect(() => {
    setStep(0);
    const ids = [window.setTimeout(() => setStep(1), BANNER_MS)];
    for (let k = 2; k <= n + 1; k++) ids.push(window.setTimeout(() => setStep(k), BANNER_MS + (k - 1) * STEP_MS + (k === n + 1 ? 400 : 0)));
    return () => ids.forEach(clearTimeout);
  }, [v.round, n]);
  const shuffled = step > n;
  const order = shuffled ? after : before;
  const added = (p: PublicPlayer) => before.indexOf(p) < step;
  const rowH = Math.min(66, Math.floor(540 / Math.max(1, n)) - 8);
  const top = after[0]?.total ?? 0;
  const winners = after.filter((p) => p.total === top);
  const title = v.final && shuffled
    ? winners.map((x) => (x.id === v.me ? 'You win!' : `${x.name} wins!`)).join(' ')
    : 'Scores';

  return (
    <div style={{ ...leftPaper, display: 'flex', flexDirection: 'column' }}>
      <PageHead kicker={v.final ? `Game over · ${v.settings.rounds} rounds` : `Round ${v.round} of ${v.settings.rounds}`} title={title} />
      <div style={{ position: 'relative', height: n * (rowH + 8) }}>
        {list.map((p) => {
          const k = order.indexOf(p);
          const on = added(p);
          const shown = on ? p.total : prevTotal(p);
          const rounds = Array.from({ length: v.settings.rounds }, (_, r) => p.history[r] ?? null);
          const lead = shuffled && p.total === top && top > 0;
          return (
            <div key={p.id} style={{
              position: 'absolute', left: 0, right: 0, top: k * (rowH + 8), height: rowH, transition: 'top .8s cubic-bezier(.5,0,.2,1.3)',
              display: 'grid', gridTemplateColumns: `28px ${rowH - 18}px 1fr auto 64px`, alignItems: 'center', gap: 10,
              border: `2px solid ${C.ink}`, borderRadius: 12, padding: '0 10px', background: lead ? C.yellow : p.id === v.me ? '#f3f7ff' : '#fff',
              zIndex: on && !shuffled && before.indexOf(p) === step - 1 ? 2 : 1,
            }}>
              <span style={{ fontFamily: HAND, fontSize: 22 }}>{shuffled ? 1 + after.filter((q) => q.total > p.total).length : 1 + before.filter((q) => prevTotal(q) > prevTotal(p)).length}</span>
              <Avatar p={p} size={rowH - 18} dim={!p.connected} />
              <div style={{ minWidth: 0 }}>
                <div style={{ fontFamily: HAND, fontSize: 22, lineHeight: 1.1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.id === v.me ? 'You' : p.name}</div>
                <div style={{ display: 'flex', gap: 6, height: 22, opacity: on ? 1 : 0, transform: on ? 'none' : 'translateY(6px)', transition: 'opacity .3s, transform .3s' }}>
                  <Pts label="guessed" n={p.last!.guess} bg={C.blue} />
                  <Pts label="drew" n={p.last!.draw} bg={C.yellow} />
                </div>
              </div>
              <Rounds rounds={rounds} now={v.round - 1} on={on} h={rowH - 20} />
              <div style={{ textAlign: 'right' }}><CountUp to={shown} size={rowH > 50 ? 40 : 30} /></div>
            </div>
          );
        })}
      </div>
      <div style={{ marginTop: 'auto', display: 'flex', gap: 14, alignItems: 'center', fontSize: 16, color: '#555' }}>
        <Key bg={C.blue} /> guessing a friend's card <Key bg={C.yellow} /> friends guessing yours
      </div>
    </div>
  );
}

const Key = ({ bg }: { bg: string }) => <span style={{ width: 14, height: 14, background: bg, border: `2px solid ${C.ink}`, borderRadius: 4, display: 'inline-block' }} />;

const Pts = ({ label, n, bg }: { label: string; n: number; bg: string }) => (
  <span style={{ fontFamily: HAND, fontSize: 15, background: bg, border: `1.5px solid ${C.ink}`, borderRadius: 999, padding: '0 8px', whiteSpace: 'nowrap' }}>+{n} {label}</span>
);

/** One little stacked bar per round: guess points (blue) under draw points (yellow). */
function Rounds({ rounds, now, on, h }: { rounds: ({ guess: number; draw: number } | null)[]; now: number; on: boolean; h: number }) {
  const w = rounds.length > 5 ? 9 : 14;
  return (
    <div aria-hidden="true" style={{ display: 'flex', gap: 3, alignItems: 'flex-end', height: h }}>
      {rounds.map((r, k) => {
        const live = k === now && !on ? null : r;
        const g = live ? Math.min(1, live.guess / 12) * (h / 2) : 0, d = live ? Math.min(1, live.draw / 12) * (h / 2) : 0;
        return (
          <div key={k} style={{ width: w, height: h, borderRadius: 4, border: `1.5px solid ${k <= now ? C.ink : '#ccc'}`, display: 'flex', flexDirection: 'column-reverse', overflow: 'hidden', background: '#fff' }}>
            <div style={{ height: g, background: C.blue, transition: 'height .6s' }} />
            <div style={{ height: d, background: C.yellow, transition: 'height .6s .15s' }} />
          </div>
        );
      })}
    </div>
  );
}

function CountUp({ to, size }: { to: number; size: number }) {
  const [shown, setShown] = useState(to);
  useEffect(() => {
    if (shown === to) return;
    const id = setTimeout(() => setShown((s) => s + Math.sign(to - s)), Math.max(40, 500 / Math.abs(to - shown)));
    return () => clearTimeout(id);
  }, [shown, to]);
  return <Lettering text={String(shown)} size={size} ring={Math.max(4, size * 0.1)} line={Math.max(2, size * 0.05)} />;
}

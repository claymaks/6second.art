import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GRACE_MS, Room } from './room.js';
import { isExact, verdict, cardPoints } from '../shared/scoring.js';

const PNG = 'data:image/png;base64,AAAA';
let pics: Record<string, string[]>;
const hooks = {
  changed: () => {},
  pushPics: (room: Room, id: string) => { (pics[id] ??= []).push(...room.picsFor(id)); },
};

beforeEach(() => { vi.useFakeTimers(); pics = {}; });
afterEach(() => vi.useRealTimers());

function threeUp() {
  const r = new Room('TEST12', hooks, () => Date.now());
  const a = r.add('Ann'), b = r.add('Ben'), c = r.add('Cat');
  return { r, a, b, c };
}

describe('scoring', () => {
  it('matches loosely', () => {
    expect(isExact(' the Dogs! ', 'Dog')).toBe(true);
    expect(isExact('Sandcastle', 'Sand castle')).toBe(true);
    expect(isExact('glass', 'Glass')).toBe(true);
    expect(isExact('', 'Dog')).toBe(false);
    expect(isExact('puppy', 'Dog')).toBe(false);
  });
  it('needs a strict majority of close votes', () => {
    expect(verdict('puppy', 'Dog', { a: true, b: false }).point).toBe(false);
    expect(verdict('puppy', 'Dog', { a: true, b: true, c: false }).point).toBe(true);
    expect(verdict('puppy', 'Dog', {}).point).toBe(false);
    expect(cardPoints(['Dog', 'Cat'], ['dog', 'kitty'], { 1: { x: true } })).toBe(2);
  });
});

describe('room', () => {
  it('gives the first player host and dedupes names', () => {
    const r = new Room('X', hooks);
    const a = r.add('Sam'), b = r.add('sam');
    expect(r.hostId).toBe(a.id);
    expect(b.name).toBe('sam 2');
  });

  it('plays a full round', () => {
    const { r, a, b, c } = threeUp();
    expect(() => r.start(b.id)).toThrow(/host/);
    r.start(a.id);
    expect(r.phase).toBe('deal');
    for (const p of [a, b, c]) expect(r.view(p.id).myCard?.items).toHaveLength(10);
    // everyone guesses someone else, and everyone is guessed once
    const targets = r.order.map((id) => r.targetOf(id));
    expect(new Set(targets).size).toBe(3);
    for (const id of r.order) expect(r.targetOf(id)).not.toBe(id);

    r.ready(a.id); r.ready(b.id);
    expect(r.phase).toBe('deal');
    r.ready(c.id);
    expect(r.phase).toBe('draw');
    r.drawing(a.id, 0, PNG);
    expect(r.view(b.id).players.find((p) => p.id === a.id)?.drawn).toBe(1);
    expect(() => r.drawing(a.id, 1, 'javascript:alert(1)')).toThrow();

    vi.advanceTimersByTime(60_000 + GRACE_MS);
    expect(r.phase).toBe('guess');
    const ga = r.guesserOf(a.id)!;
    expect(pics[ga]).toContain(a.id);
    expect(r.view(ga).target?.owner).toBe(a.id);
    r.guess(ga, 0, r.players.get(a.id)!.card!.items[0].toUpperCase());
    r.guess(ga, 1, 'something close');

    for (const id of r.order) r.done(id);
    expect(r.phase).toBe('reveal');
    expect(() => r.vote(ga, a.id, 1, true)).toThrow(/own guess/);
    const others = r.order.filter((id) => id !== ga);
    for (const id of others) r.vote(id, a.id, 1, true);
    r.finish(a.id);
    expect(r.phase).toBe('end');
    expect(r.players.get(ga)!.score).toBe(2);
    expect(r.players.get(ga)!.total).toBe(2);

    r.start(a.id);
    expect(r.round).toBe(2);
    expect(r.players.get(ga)!.total).toBe(2);
  });

  it('skips disconnected players and hands off host', () => {
    const { r, a, b, c } = threeUp();
    r.start(a.id);
    r.ready(a.id); r.ready(b.id);
    r.disconnect(c.id);
    expect(r.phase).toBe('draw');
    r.disconnect(a.id);
    expect(r.hostId).toBe(b.id);
  });

  it('seats late joiners next round', () => {
    const { r, a } = threeUp();
    r.start(a.id);
    const d = r.add('Dee');
    expect(r.view(d.id).myCard).toBeUndefined();
    expect(() => r.ready(d.id)).toThrow(/sitting/);
    expect(r.order).not.toContain(d.id);
  });

  it('rejoins with the right token only', () => {
    const { r, b } = threeUp();
    r.disconnect(b.id);
    expect(() => r.rejoin(b.id, 'nope')).toThrow();
    expect(r.rejoin(b.id, b.token).connected).toBe(true);
  });
});

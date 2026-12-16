import { randomUUID } from 'node:crypto';
import { CATS, catByTitle, type Category } from '../shared/categories.js';
import { ITEMS, MAX_PLAYERS, ROUNDS, SECS, VOTE_SECS, scoreboardSecs, type Phase, type RoundPoints, type Pics, type Result, type Settings, type View } from '../shared/protocol.js';
import { cardPoints, type Votes } from '../shared/scoring.js';

/** Extra time after a deadline for the last drawings and guesses to arrive. */
export const GRACE_MS = 1500;
export const MAX_PNG = 400_000;
const COLORS = ['#98BBFB', '#FBD898', '#FB9898', '#B7E4A8', '#D9B8F5', '#FFC48A', '#9EE3DF', '#F5B8DC'];

export interface Player {
  id: string;
  token: string;
  name: string;
  color: string;
  connected: boolean;
  gone: boolean;
  active: boolean;
  ready: boolean;
  done: boolean;
  card: Category | null;
  lastCat: string | null;
  pics: Pics;
  guesses: string[];
  last: RoundPoints | null;
  history: RoundPoints[];
  total: number;
}

export interface RoomHooks {
  /** state changed: send every player a fresh view */
  changed(room: Room): void;
  /** send this player every drawing they may see right now */
  pushPics(room: Room, playerId: string): void;
}

const shuffle = <T>(a: T[]): T[] => {
  const b = a.slice();
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
};

export class GameError extends Error {
  constructor(msg: string, public fatal = false) {
    super(msg);
  }
}

export class Room {
  hostId = '';
  phase: Phase = 'lobby';
  round = 0;
  settings: Settings = { secs: 60, cats: CATS.slice(0, 5).map((c) => c.t), rounds: 3 };
  players = new Map<string, Player>();
  /** seating order for this round; each player guesses the drawings of the one before them */
  order: string[] = [];
  votes = new Map<string, Record<number, Votes>>();
  deadline: number | null = null;
  emptySince: number | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor(public code: string, private hooks: RoomHooks, private now: () => number = Date.now) {}

  // ---------- membership ----------
  add(rawName: string, id: string = randomUUID().slice(0, 8)): Player {
    const live = [...this.players.values()].filter((p) => !p.gone);
    if (live.length >= MAX_PLAYERS) throw new GameError('That room is full');
    let name = rawName.trim().replace(/\s+/g, ' ').slice(0, 16) || 'Player';
    const taken = new Set(live.map((p) => p.name.toLowerCase()));
    for (let k = 2; taken.has(name.toLowerCase()); k++) name = `${rawName.trim().slice(0, 13) || 'Player'} ${k}`;
    const used = new Set(live.map((p) => p.color));
    const p: Player = {
      id, token: randomUUID(), name,
      color: COLORS.find((c) => !used.has(c)) ?? COLORS[this.players.size % COLORS.length],
      connected: true, gone: false, active: this.phase === 'lobby', ready: false, done: false,
      card: null, lastCat: null, pics: Array(ITEMS).fill(null), guesses: Array(ITEMS).fill(''), last: null, history: [], total: 0,
    };
    this.players.set(p.id, p);
    if (!this.hostId || !this.players.get(this.hostId)?.connected) this.hostId = p.id;
    this.emptySince = null;
    this.hooks.changed(this);
    if (this.phase === 'reveal' || this.phase === 'end') this.hooks.pushPics(this, p.id);
    return p;
  }

  rejoin(id: string, token: string): Player {
    const p = this.players.get(id);
    if (!p || p.gone || p.token !== token) throw new GameError('That seat is gone', true);
    p.connected = true;
    this.emptySince = null;
    if (!this.players.get(this.hostId)?.connected) this.hostId = p.id;
    this.hooks.changed(this);
    this.hooks.pushPics(this, p.id);
    return p;
  }

  disconnect(id: string) {
    const p = this.players.get(id);
    if (!p) return;
    p.connected = false;
    this.afterDeparture(p);
  }

  leave(id: string) {
    const p = this.players.get(id);
    if (!p) return;
    p.connected = false;
    if (this.phase === 'lobby' || !this.order.includes(id)) this.players.delete(id);
    else p.gone = true;
    this.afterDeparture(p);
  }

  private afterDeparture(p: Player) {
    if (this.hostId === p.id) {
      const next = [...this.players.values()].find((q) => q.connected && !q.gone);
      if (next) this.hostId = next.id;
    }
    if (!this.connected().length) this.emptySince = this.now();
    this.checkAdvance();
    this.hooks.changed(this);
  }

  connected = () => [...this.players.values()].filter((p) => p.connected && !p.gone);
  private inRound = () => this.order.map((id) => this.players.get(id)!).filter((p) => p.connected && !p.gone);

  // ---------- host controls ----------
  private host(id: string) {
    if (id !== this.hostId) throw new GameError('Only the host can do that');
  }

  /** between games: in the lobby, or on the final scoreboard */
  get final() {
    return this.phase === 'end' && this.round >= this.settings.rounds;
  }
  private betweenGames = () => this.phase === 'lobby' || this.final;

  setSettings(id: string, s: Partial<Settings>) {
    this.host(id);
    if (!this.betweenGames()) throw new GameError('Change settings between games');
    if (s.secs !== undefined && (SECS as readonly number[]).includes(s.secs)) this.settings.secs = s.secs;
    if (s.rounds !== undefined && (ROUNDS as readonly number[]).includes(s.rounds)) this.settings.rounds = s.rounds;
    if (s.cats) this.settings.cats = [...new Set(s.cats.filter((t) => catByTitle(t)))];
    this.hooks.changed(this);
  }

  /** host starts a new game; later rounds deal themselves */
  start(id: string) {
    this.host(id);
    if (!this.betweenGames()) throw new GameError('A game is already going');
    if (this.connected().length < 2) throw new GameError('You need at least 2 players');
    this.round = 0;
    for (const p of this.players.values()) {
      p.total = 0;
      p.history = [];
      p.last = null;
    }
    this.deal();
  }

  private deal() {
    for (const p of [...this.players.values()]) if (p.gone) this.players.delete(p.id);
    const seated = this.connected();
    if (seated.length < 2) {
      this.order = [];
      return this.setPhase('lobby', null);
    }
    const pool = this.settings.cats.length ? this.settings.cats : CATS.map((c) => c.t);
    let deck = shuffle(pool);
    for (const p of this.players.values()) {
      p.active = p.connected;
      p.ready = p.done = false;
      p.pics = Array(ITEMS).fill(null);
      p.guesses = Array(ITEMS).fill('');
      p.last = null;
      p.card = null;
    }
    this.order = shuffle(seated.map((p) => p.id));
    for (const pid of this.order) {
      const p = this.players.get(pid)!;
      if (!deck.length) deck = shuffle(pool);
      let k = deck.findIndex((t) => t !== p.lastCat);
      if (k < 0) k = 0;
      const [t] = deck.splice(k, 1);
      p.card = catByTitle(t)!;
      p.lastCat = t;
    }
    this.votes = new Map(this.order.map((o) => [o, {}]));
    this.round++;
    this.setPhase('deal', null);
  }

  /** votes are in (or time's up): score the round. The guesser and the drawer each get a point per item that scored. */
  private toEnd() {
    if (this.phase !== 'reveal') return;
    for (const p of this.players.values()) p.last = { guess: 0, draw: 0 };
    for (const r of this.results()) {
      const pts = cardPoints(r.items, r.guesses, r.votes);
      this.players.get(r.guesser)!.last!.guess += pts;
      this.players.get(r.owner)!.last!.draw += pts;
    }
    for (const id of this.order) {
      const p = this.players.get(id)!;
      p.history.push(p.last!);
      p.total += p.last!.guess + p.last!.draw;
    }
    const last = this.round >= this.settings.rounds;
    this.setPhase('end', last ? null : scoreboardSecs(this.order.length));
  }

  // ---------- player actions ----------
  private seat(id: string) {
    const p = this.players.get(id);
    if (!p || !this.order.includes(id)) throw new GameError("You're sitting this round out");
    return p;
  }

  ready(id: string) {
    if (this.phase !== 'deal') return;
    this.seat(id).ready = true;
    this.checkAdvance();
    this.hooks.changed(this);
  }

  drawing(id: string, n: number, png: string | null) {
    if (this.phase !== 'draw') throw new GameError("Time's up for drawing");
    if (!Number.isInteger(n) || n < 0 || n >= ITEMS) throw new GameError('Bad item');
    if (png !== null && (typeof png !== 'string' || !png.startsWith('data:image/png;base64,') || png.length > MAX_PNG))
      throw new GameError('That drawing is too big');
    this.seat(id).pics[n] = png;
    this.hooks.changed(this);
  }

  done(id: string) {
    if (this.phase !== 'draw' && this.phase !== 'guess' && this.phase !== 'reveal') return;
    this.seat(id).done = true;
    this.checkAdvance();
    this.hooks.changed(this);
  }

  guess(id: string, n: number, text: string) {
    if (this.phase !== 'guess') throw new GameError("Time's up for guessing");
    if (!Number.isInteger(n) || n < 0 || n >= ITEMS) throw new GameError('Bad item');
    this.seat(id).guesses[n] = String(text).slice(0, 40);
    this.hooks.changed(this);
  }

  vote(id: string, owner: string, n: number, v: boolean | null) {
    if (this.phase !== 'reveal') throw new GameError('Voting is closed');
    const votes = this.votes.get(owner);
    if (!votes || !Number.isInteger(n) || n < 0 || n >= ITEMS) throw new GameError('Bad vote');
    if (this.guesserOf(owner) === id) throw new GameError("You can't vote on your own guess");
    if (!this.order.includes(id)) throw new GameError("You're sitting this round out");
    const box = (votes[n] ??= {});
    if (v === null) delete box[id];
    else box[id] = !!v;
    this.hooks.changed(this);
  }

  // ---------- flow ----------
  guesserOf(owner: string) {
    const i = this.order.indexOf(owner);
    return i < 0 ? null : this.order[(i + 1) % this.order.length];
  }
  targetOf(guesser: string) {
    const i = this.order.indexOf(guesser);
    return i < 0 ? null : this.order[(i - 1 + this.order.length) % this.order.length];
  }

  private setPhase(phase: Phase, secs: number | null) {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.phase = phase;
    for (const p of this.players.values()) p.done = false;
    this.deadline = secs === null ? null : this.now() + secs * 1000;
    const next = { draw: () => this.toGuess(), guess: () => this.toReveal(), reveal: () => this.toEnd(), end: () => this.phase === 'end' && this.deal() }[phase as string];
    if (secs !== null && next) this.timer = setTimeout(next, secs * 1000 + (phase === 'end' ? 0 : GRACE_MS));
    this.hooks.changed(this);
    if (phase === 'guess' || phase === 'reveal') for (const p of this.connected()) this.hooks.pushPics(this, p.id);
  }

  private toGuess() {
    if (this.phase === 'draw') this.setPhase('guess', this.settings.secs);
  }
  private toReveal() {
    if (this.phase === 'guess') this.setPhase('reveal', VOTE_SECS);
  }

  private checkAdvance() {
    const seated = this.inRound();
    if (!seated.length) return;
    if (this.phase === 'deal' && seated.every((p) => p.ready)) this.setPhase('draw', this.settings.secs);
    else if (this.phase === 'draw' && seated.every((p) => p.done)) this.toGuess();
    else if (this.phase === 'guess' && seated.every((p) => p.done)) this.toReveal();
    else if (this.phase === 'reveal' && seated.every((p) => p.done)) this.toEnd();
  }

  dispose() {
    if (this.timer) clearTimeout(this.timer);
  }

  // ---------- views ----------
  results(): Result[] {
    return this.order.map((owner) => {
      const o = this.players.get(owner)!;
      const guesser = this.guesserOf(owner)!;
      return {
        owner, guesser, cat: o.card!.t, items: o.card!.items,
        guesses: this.players.get(guesser)!.guesses, votes: this.votes.get(owner) ?? {},
      };
    });
  }

  /** owners whose drawings this player may see now */
  picsFor(id: string): string[] {
    if (this.phase === 'draw' && this.order.includes(id)) return [id];
    if (this.phase === 'guess') {
      const t = this.targetOf(id);
      return t ? [id, t] : [];
    }
    if (this.phase === 'reveal' || this.phase === 'end') return this.order.slice();
    return [];
  }

  view(id: string): View {
    const me = this.players.get(id);
    const v: View = {
      code: this.code, me: id, hostId: this.hostId, phase: this.phase, round: this.round, final: this.final,
      settings: this.settings, deadline: this.deadline,
      players: [...this.players.values()].filter((p) => !p.gone || this.order.includes(p.id)).map((p) => ({
        id: p.id, name: p.name, color: p.color, connected: p.connected, gone: p.gone, active: this.order.includes(p.id) && this.phase !== 'lobby',
        ready: p.ready, done: p.done, drawn: p.pics.filter(Boolean).length, guessed: p.guesses.filter((g) => g.trim()).length,
        last: p.last, history: p.history, total: p.total,
      })),
    };
    if (me && me.card && this.phase !== 'lobby' && this.order.includes(id)) {
      v.myCard = { cat: me.card.t, items: me.card.items };
      v.myGuesses = me.guesses;
      const t = this.targetOf(id);
      if (t && this.phase !== 'deal' && this.phase !== 'draw') v.target = { owner: t, cat: this.players.get(t)!.card!.t };
    }
    if (this.phase === 'reveal' || this.phase === 'end') v.results = this.results();
    return v;
  }
}

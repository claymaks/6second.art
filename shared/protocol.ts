import type { Votes } from './scoring.js';

export type Phase = 'lobby' | 'deal' | 'draw' | 'guess' | 'reveal' | 'end';
export const SECS = [30, 60, 90] as const;
export const ROUNDS = [3, 5, 10] as const;
/** time to vote on close calls */
export const VOTE_SECS = 30;
/** how long the scoreboard stays up before the next deal: time's-up banner, points ticking in one by one, reshuffle, a look */
export const scoreboardSecs = (players: number) => Math.round(14 + 0.9 * players);
export const MAX_PLAYERS = 8;
export const ITEMS = 10;

export interface Settings { secs: number; cats: string[]; rounds: number }

export interface RoundPoints { guess: number; draw: number }

export interface PublicPlayer {
  id: string;
  name: string;
  color: string;
  connected: boolean;
  /** left the room mid-round; kept so results still show their name */
  gone: boolean;
  /** false when they joined mid-round and sit this one out */
  active: boolean;
  ready: boolean;
  done: boolean;
  drawn: number;
  guessed: number;
  /** points from the round just scored: for guessing a friend's card, and for friends guessing yours */
  last: RoundPoints | null;
  /** points per round this game */
  history: RoundPoints[];
  /** points this game */
  total: number;
}

export interface Result {
  owner: string;
  guesser: string;
  cat: string;
  items: string[];
  guesses: string[];
  votes: Record<number, Votes>;
}

export interface View {
  code: string;
  me: string;
  hostId: string;
  phase: Phase;
  round: number;
  /** the scoreboard after the last round of the game */
  final: boolean;
  settings: Settings;
  /** server clock, ms; end of the current timed phase */
  deadline: number | null;
  players: PublicPlayer[];
  myCard?: { cat: string; items: string[] };
  /** guess phase: whose drawings I'm guessing */
  target?: { owner: string; cat: string };
  myGuesses?: string[];
  results?: Result[];
}

export type Pics = (string | null)[];

export type ClientMsg =
  | { t: 'create'; name: string }
  | { t: 'join'; code: string; name: string }
  | { t: 'rejoin'; code: string; playerId: string; token: string }
  | { t: 'leave' }
  | { t: 'settings'; secs?: number; cats?: string[]; rounds?: number }
  | { t: 'start' }
  | { t: 'ready' }
  | { t: 'drawing'; n: number; png: string | null }
  | { t: 'done' }
  | { t: 'guess'; n: number; text: string }
  | { t: 'vote'; owner: string; n: number; v: boolean | null };

export type ServerMsg =
  | { t: 'joined'; code: string; playerId: string; token: string }
  | { t: 'state'; view: View; now: number }
  | { t: 'pics'; owner: string; pics: Pics }
  | { t: 'error'; msg: string; fatal?: boolean };

import type { Votes } from './scoring.js';

export type Phase = 'lobby' | 'deal' | 'draw' | 'guess' | 'reveal' | 'end';
export const SECS = [30, 60, 90] as const;
export const MAX_PLAYERS = 8;
export const ITEMS = 10;

export interface Settings { secs: number; cats: string[] }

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
  /** points this round (known from reveal on) */
  score: number;
  /** points across rounds in this room */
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
  | { t: 'settings'; secs?: number; cats?: string[] }
  | { t: 'start' }
  | { t: 'ready' }
  | { t: 'drawing'; n: number; png: string | null }
  | { t: 'done' }
  | { t: 'guess'; n: number; text: string }
  | { t: 'vote'; owner: string; n: number; v: boolean | null }
  | { t: 'finish' };

export type ServerMsg =
  | { t: 'joined'; code: string; playerId: string; token: string }
  | { t: 'state'; view: View; now: number }
  | { t: 'pics'; owner: string; pics: Pics }
  | { t: 'error'; msg: string; fatal?: boolean };

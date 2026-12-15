/** Loose comparison for an exact guess: case, spaces, punctuation, a leading article and a plural "s" don't matter. */
export function norm(s: string): string {
  let v = s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '');
  v = v.replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
  v = v.replace(/^(a|an|the) /, '');
  v = v.replace(/ /g, '');
  if (v.length > 3 && v.endsWith('es') && !v.endsWith('ses')) v = v.slice(0, -2);
  else if (v.length > 2 && v.endsWith('s') && !v.endsWith('ss')) v = v.slice(0, -1);
  return v;
}

export const isExact = (guess: string, answer: string) => !!guess.trim() && norm(guess) === norm(answer);

export type Votes = Record<string, boolean>; // voterId -> close enough?

export type Verdict =
  | { kind: 'exact'; point: true }
  | { kind: 'blank'; point: false }
  | { kind: 'vote'; yes: number; cast: number; point: boolean };

/** One point for an exact guess, or for a close guess that a strict majority voted yes on. A tie, or no votes, is no point. */
export function verdict(guess: string, answer: string, votes: Votes = {}): Verdict {
  if (isExact(guess, answer)) return { kind: 'exact', point: true };
  if (!guess.trim()) return { kind: 'blank', point: false };
  const vs = Object.values(votes);
  const yes = vs.filter(Boolean).length;
  return { kind: 'vote', yes, cast: vs.length, point: yes * 2 > vs.length };
}

export function cardPoints(items: string[], guesses: string[], votes: Record<number, Votes>): number {
  return items.reduce((s, ans, n) => s + (verdict(guesses[n] ?? '', ans, votes[n]).point ? 1 : 0), 0);
}

import type { CSSProperties } from 'react';

export const C = { red: '#F72828', lred: '#FB9898', blue: '#98BBFB', yellow: '#FBD898', deep: '#2F72F5', ink: '#141414', paper: '#fff', pink: '#FCCFCF' };
export const HAND = '"Gochi Hand", cursive';
export const TEXT = '"Patrick Hand", system-ui, sans-serif';

/** Polka dots: two offset grids of circles. */
export const dots = (size = 240, r = 21, col = C.lred): CSSProperties => ({
  backgroundColor: '#fff',
  backgroundImage: `radial-gradient(circle, ${col} ${r}px, transparent ${r + 1}px), radial-gradient(circle, ${col} ${r}px, transparent ${r + 1}px)`,
  backgroundSize: `${size}px ${size}px`,
  backgroundPosition: `${size / 4}px ${size / 4}px, ${(size * 3) / 4}px ${(size * 3) / 4}px`,
});

export const PW = 600;
export const PH = 720;
export const paper: CSSProperties = { position: 'absolute', inset: 0, background: '#fff', border: `2px solid ${C.ink}`, overflow: 'hidden' };
export const leftPaper: CSSProperties = { ...paper, borderRadius: '18px 6px 6px 18px', padding: '34px 46px 30px 40px' };
export const rightPaper: CSSProperties = { ...paper, borderRadius: '6px 18px 18px 6px', padding: '30px 34px 26px 50px' };
export const field: CSSProperties = {
  display: 'block', width: '100%', fontFamily: HAND, fontSize: 22, padding: '6px 12px',
  border: `2px solid ${C.ink}`, borderRadius: 10, marginTop: 4, background: '#fff', color: C.ink,
};

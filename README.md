# 6second.art

The card game 6 Second Scribbles, online and unofficial. Everyone gets a card of 10 things, draws them all against one timer, swaps drawings and guesses a friend's card, then compares side by side and votes on close calls.

## Run it

```sh
npm install
npm run dev      # web on http://localhost:5173, game server on :8787 (proxied at /ws)
npm test         # room + scoring tests
npm run build && npm start   # one process serves the built site and the game on :8787
```

Or with Docker: `docker build -t 6second . && docker run -p 8787:8787 6second`. `GET /healthz` reports the open room count.

## How it's built

- `src/` React client. The whole game plays on a spiral sketchbook spread: a fixed 1280×800 stage scaled to the window, or pages stacked one wide on a portrait phone. Design: "1.0 App" mock, cover C (yellow composition book on soft pink dots).
- `server/` Node + `ws`. Rooms live in memory (lost on restart) and close 15 minutes after the last player leaves. The server owns the phase clock; clients count down to its deadline.
- `shared/` categories, the wire protocol and scoring, used by both sides.

## Rules as implemented

- 2 to 8 players. The host picks the timer (30/60/90s) and the categories, and starts each round.
- Deal: each player gets a different category when there are enough. Drawing starts once everyone connected is ready.
- Draw: one timer for all 10 items. Drawings upload as you move between items. Everyone can finish early.
- Guess: seats form a circle and each player guesses the previous player's drawings, seeing the card's category as a hint.
- Compare & vote: an exact guess scores 1 (case, spaces, punctuation, "a/the" and plurals don't matter). Any other guess scores 1 if a strict majority of the players who voted said it was close enough; a tie or no votes is 0. The guesser can't vote on their own guesses. The host opens the scores.
- Scores: the guesser gets the points. Totals carry across rounds in the same room.
- Reload or drop your connection and you rejoin your seat (the seat is remembered in the browser). People who join mid-round sit out until the next one.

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

- 2 to 8 players. The host picks the timer (30/60/90s), the number of rounds (3/5/10) and the categories, then starts the game. Every later round deals itself.
- Deal: each player gets a different category when there are enough. Drawing starts once everyone connected is ready.
- Draw: one timer for all 10 items. Drawings upload as you move between items. Everyone can finish early.
- Guess: seats form a circle and each player guesses the previous player's drawings, seeing the card's category as a hint.
- Compare & vote: 30 seconds (or until everyone's done) to vote on close calls. An exact guess scores (case, spaces, punctuation, "a/the" and plurals don't matter). Any other guess scores if a strict majority of the players who voted said it was close enough; a tie or no votes doesn't. The guesser can't vote on their own guesses.
- Every item that scores is worth 1 point to the guesser and 1 point to the drawer.
- When any timer runs out, a "Time's up!" card drops in with an alarm (there's a mute button). After voting, the scoreboard adds each player's new guess and draw points one by one, then reshuffles into the new order, and the next round deals itself about 15 seconds later. After the last round the host can start a new game.
- Reload or drop your connection and you rejoin your seat (the seat is remembered in the browser). People who join mid-round sit out until the next one.

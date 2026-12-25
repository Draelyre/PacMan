# Plan: Mefew's Pac-Man

## What we're building
A beginner-friendly Pac-Man clone as a Next.js web app, playable in any browser via a live deployed link.

## Environment notes (cloud session)
- This session runs in a temporary cloud container, not your computer. Node.js, npm, and Git are already installed here — no setup needed on your end.
- Instead of opening a local dev server in your browser, we'll deploy the app (via Vercel) so you get a real, permanent link to play it from any device.
- All code is pushed to the existing GitHub repo (`Draelyre/PacMan`) so it's never lost and can be cloned to your own computer later if you want.

## Stage 0 (this step): Project scaffold — no game code yet
1. Confirm Node.js, npm, Git are available in this container (they are).
2. Run `npx create-next-app@latest` to scaffold the app inside this repo, with:
   - TypeScript
   - ESLint
   - Tailwind CSS
   - `src/` directory
   - App Router
3. Initialize/confirm Git, make a clean starting commit.
4. Start the dev server inside the container to confirm the starter page builds with no errors (verified here, not in your browser).
5. Push the scaffold to GitHub.
6. Deploy to Vercel and hand you the live URL to confirm the starter Next.js page loads for you.

**Stop here for your review before any game code is written.**

## Stage 1 (after approval): Core game
- Maze/board rendering (grid-based)
- Pac-Man movement (arrow keys / WASD)
- Dots + scoring
- Walls/collision

## Stage 2: Ghosts & game logic
- Basic ghost movement/AI
- Collision with ghosts → lose a life
- Win condition (all dots eaten) / lose condition (no lives left)

## Stage 3: Polish
- Start/pause/game-over screens
- Sound effects (optional)
- Mobile touch controls (optional)

Each stage will be a separate commit + push, with the live Vercel URL updating automatically so you can play the latest version after each stage.

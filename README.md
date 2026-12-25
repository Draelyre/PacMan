# Mefew's Pac-Man

A beginner-friendly Pac-Man game built with Next.js, deployed live on Vercel.

## Status

**Stage 4 complete:** maze, player movement, dots, scoring, a ghost, and
Game Over are all working. The Game Over screen now also lets you submit
your name and score to a Supabase-backed leaderboard, which is displayed
alongside the top 10 entries.

## Running locally

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) to play.

### Leaderboard setup (Supabase)

The leaderboard needs two environment variables, read from a `.env.local`
file in the project root (never committed — see `.gitignore`):

```
NEXT_PUBLIC_SUPABASE_URL=your-project-url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-or-publishable-key
```

See `.env.local.example` for the template. The anon/publishable key is safe
to expose client-side; the `leaderboard` table is protected by Row Level
Security so the public can only insert and read rows, never edit or delete
them.

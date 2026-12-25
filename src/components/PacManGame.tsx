"use client";

import { useCallback, useEffect, useRef, useState } from "react";

// '#' = wall, '.' = open path. Every row must be the same length.
const MAZE = [
  "###########",
  "#....#....#",
  "#.##.#.##.#",
  "#.........#",
  "##.##.##.##",
  "#....#....#",
  "##.##.##.##",
  "#.........#",
  "#.##.#.##.#",
  "#....#....#",
  "###########",
];

const ROWS = MAZE.length;
const COLS = MAZE[0].length;
const CELL = 40;

const START_POSITION = { row: 1, col: 1 };
const GHOST_START = { row: 9, col: 9 };
const GHOST_MOVE_INTERVAL_MS = 400;

type Dir = "up" | "down" | "left" | "right";

const DIR_DELTA: Record<Dir, { dr: number; dc: number }> = {
  up: { dr: -1, dc: 0 },
  down: { dr: 1, dc: 0 },
  left: { dr: 0, dc: -1 },
  right: { dr: 0, dc: 1 },
};

const OPPOSITE: Record<Dir, Dir> = {
  up: "down",
  down: "up",
  left: "right",
  right: "left",
};

function isOpen(row: number, col: number) {
  return MAZE[row]?.[col] !== undefined && MAZE[row][col] !== "#";
}

function dotKey(row: number, col: number) {
  return `${row}-${col}`;
}

function buildInitialDots() {
  const dots = new Set<string>();
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      if (!isOpen(row, col)) continue;
      if (row === START_POSITION.row && col === START_POSITION.col) continue;
      dots.add(dotKey(row, col));
    }
  }
  return dots;
}

function pickNextGhostMove(row: number, col: number, lastDir: Dir | null) {
  const openDirs = (Object.keys(DIR_DELTA) as Dir[]).filter((dir) => {
    const { dr, dc } = DIR_DELTA[dir];
    return isOpen(row + dr, col + dc);
  });

  let candidates = openDirs;
  if (lastDir) {
    const nonReverse = openDirs.filter((dir) => dir !== OPPOSITE[lastDir]);
    if (nonReverse.length > 0) candidates = nonReverse;
  }

  const dir = candidates[Math.floor(Math.random() * candidates.length)];
  const { dr, dc } = DIR_DELTA[dir];
  return { row: row + dr, col: col + dc, dir };
}

type GameState = {
  player: { row: number; col: number };
  dots: Set<string>;
  score: number;
  ghost: { row: number; col: number; dir: Dir | null };
  gameOver: boolean;
};

function createInitialState(): GameState {
  return {
    player: START_POSITION,
    dots: buildInitialDots(),
    score: 0,
    ghost: { ...GHOST_START, dir: null },
    gameOver: false,
  };
}

export default function PacManGame() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [state, setState] = useState<GameState>(createInitialState);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.fillStyle = "#000000";
    ctx.fillRect(0, 0, COLS * CELL, ROWS * CELL);

    ctx.fillStyle = "#1d4ed8";
    for (let row = 0; row < ROWS; row++) {
      for (let col = 0; col < COLS; col++) {
        if (MAZE[row][col] === "#") {
          ctx.fillRect(col * CELL, row * CELL, CELL, CELL);
        }
      }
    }

    ctx.fillStyle = "#fef08a";
    state.dots.forEach((key) => {
      const [row, col] = key.split("-").map(Number);
      ctx.beginPath();
      ctx.arc(col * CELL + CELL / 2, row * CELL + CELL / 2, 4, 0, Math.PI * 2);
      ctx.fill();
    });

    // Ghost: a red body with white eyes, visually distinct from the player.
    const gx = state.ghost.col * CELL + CELL / 2;
    const gy = state.ghost.row * CELL + CELL / 2;
    ctx.fillStyle = "#ef4444";
    ctx.beginPath();
    ctx.arc(gx, gy, CELL / 2 - 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(gx - 5, gy - 3, 3, 0, Math.PI * 2);
    ctx.arc(gx + 5, gy - 3, 3, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#facc15";
    ctx.beginPath();
    ctx.arc(
      state.player.col * CELL + CELL / 2,
      state.player.row * CELL + CELL / 2,
      CELL / 2 - 4,
      0,
      Math.PI * 2,
    );
    ctx.fill();
  }, [state]);

  const handleKeyDown = useCallback((event: KeyboardEvent) => {
    const key = event.key;
    if (!["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(key)) return;
    event.preventDefault();

    setState((prev) => {
      if (prev.gameOver) return prev;

      let { row, col } = prev.player;
      if (key === "ArrowUp") row -= 1;
      else if (key === "ArrowDown") row += 1;
      else if (key === "ArrowLeft") col -= 1;
      else col += 1;

      if (!isOpen(row, col)) return prev;

      const hitGhost = row === prev.ghost.row && col === prev.ghost.col;

      const dKey = dotKey(row, col);
      let dots = prev.dots;
      let score = prev.score;
      if (prev.dots.has(dKey)) {
        dots = new Set(prev.dots);
        dots.delete(dKey);
        score += 1;
      }

      return {
        ...prev,
        player: { row, col },
        dots,
        score,
        gameOver: hitGhost,
      };
    });
  }, []);

  useEffect(() => {
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handleKeyDown]);

  useEffect(() => {
    if (state.gameOver) return;

    const id = setInterval(() => {
      setState((prev) => {
        if (prev.gameOver) return prev;

        const next = pickNextGhostMove(prev.ghost.row, prev.ghost.col, prev.ghost.dir);
        const hitPlayer = next.row === prev.player.row && next.col === prev.player.col;

        return {
          ...prev,
          ghost: next,
          gameOver: hitPlayer,
        };
      });
    }, GHOST_MOVE_INTERVAL_MS);

    return () => clearInterval(id);
  }, [state.gameOver]);

  return (
    <div className="flex flex-col items-center gap-4">
      <h1 className="text-3xl font-bold text-yellow-400">Mefew&apos;s Pac-Man</h1>
      <p className="text-sm text-zinc-400">Use the arrow keys to move</p>
      <p className="text-xl font-semibold text-white" data-testid="score">
        Score: {state.score}
      </p>
      <div className="relative w-full max-w-[440px]">
        <canvas
          ref={canvasRef}
          width={COLS * CELL}
          height={ROWS * CELL}
          className="w-full h-auto rounded-md border-4 border-blue-700"
        />
        {state.gameOver && (
          <div
            className="absolute inset-0 flex flex-col items-center justify-center gap-4 rounded-md bg-black/85"
            data-testid="game-over"
          >
            <p className="text-3xl font-bold text-red-500">Game Over</p>
            <p className="text-xl text-white" data-testid="final-score">
              Final Score: {state.score}
            </p>
            <button
              type="button"
              onClick={() => setState(createInitialState())}
              className="rounded-full bg-yellow-400 px-6 py-2 font-semibold text-black transition-colors hover:bg-yellow-300"
              data-testid="play-again"
            >
              Play Again
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

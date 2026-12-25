"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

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

type GameState = {
  player: { row: number; col: number };
  dots: Set<string>;
  score: number;
};

export default function PacManGame() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const initialDots = useMemo(() => buildInitialDots(), []);
  const [state, setState] = useState<GameState>({
    player: START_POSITION,
    dots: initialDots,
    score: 0,
  });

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
    setState((prev) => {
      let { row, col } = prev.player;

      if (event.key === "ArrowUp") row -= 1;
      else if (event.key === "ArrowDown") row += 1;
      else if (event.key === "ArrowLeft") col -= 1;
      else if (event.key === "ArrowRight") col += 1;
      else return prev;

      event.preventDefault();

      if (!isOpen(row, col)) return prev;

      const key = dotKey(row, col);
      if (prev.dots.has(key)) {
        const nextDots = new Set(prev.dots);
        nextDots.delete(key);
        return {
          player: { row, col },
          dots: nextDots,
          score: prev.score + 1,
        };
      }

      return { ...prev, player: { row, col } };
    });
  }, []);

  useEffect(() => {
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handleKeyDown]);

  return (
    <div className="flex flex-col items-center gap-4">
      <h1 className="text-3xl font-bold text-yellow-400">Mefew&apos;s Pac-Man</h1>
      <p className="text-sm text-zinc-400">Use the arrow keys to move</p>
      <p className="text-xl font-semibold text-white" data-testid="score">
        Score: {state.score}
      </p>
      <canvas
        ref={canvasRef}
        width={COLS * CELL}
        height={ROWS * CELL}
        className="w-full max-w-[440px] h-auto rounded-md border-4 border-blue-700"
      />
    </div>
  );
}

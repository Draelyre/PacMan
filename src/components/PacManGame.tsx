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

function isOpen(row: number, col: number) {
  return MAZE[row]?.[col] !== undefined && MAZE[row][col] !== "#";
}

export default function PacManGame() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [player, setPlayer] = useState(START_POSITION);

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

    ctx.fillStyle = "#facc15";
    ctx.beginPath();
    ctx.arc(
      player.col * CELL + CELL / 2,
      player.row * CELL + CELL / 2,
      CELL / 2 - 4,
      0,
      Math.PI * 2,
    );
    ctx.fill();
  }, [player]);

  const handleKeyDown = useCallback((event: KeyboardEvent) => {
    let { row, col } = START_POSITION;
    setPlayer((current) => {
      row = current.row;
      col = current.col;

      if (event.key === "ArrowUp") row -= 1;
      else if (event.key === "ArrowDown") row += 1;
      else if (event.key === "ArrowLeft") col -= 1;
      else if (event.key === "ArrowRight") col += 1;
      else return current;

      event.preventDefault();

      if (isOpen(row, col)) {
        return { row, col };
      }
      return current;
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
      <canvas
        ref={canvasRef}
        width={COLS * CELL}
        height={ROWS * CELL}
        className="w-full max-w-[440px] h-auto rounded-md border-4 border-blue-700"
      />
    </div>
  );
}

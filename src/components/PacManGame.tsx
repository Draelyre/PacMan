"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { supabase, type LeaderboardEntry } from "@/lib/supabaseClient";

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

// Stage 1 always uses these fixed colors. Every later stage picks a random
// (not sequential) color from the pools below, re-rolled each time a new
// stage starts, so consecutive stages can repeat or skip around.
const WALL_COLOR_STAGE_1 = "#4c6ef5";
const WALL_COLOR_CHOICES = [
  "#14b8a6",
  "#f59e0b",
  "#ec4899",
  "#8b5cf6",
  "#84cc16",
  "#e11d48",
  "#06b6d4",
  "#d946ef",
  "#ea580c",
];

const GHOST_COLOR_STAGE_1 = "#ef4444";
const GHOST_COLOR_CHOICES = [
  "#f97316",
  "#a855f7",
  "#22c55e",
  "#38bdf8",
  "#fb7185",
  "#be185d",
  "#10b981",
  "#60a5fa",
  "#c026d3",
];

function randomColor(choices: string[]) {
  return choices[Math.floor(Math.random() * choices.length)];
}

// Difficulty ramps on two piecewise-linear levers, tuned via the Difficulty
// Tuner artifact: ghost SPEED decreases by a fixed step each stage until it
// hits its ramp-end stage, then holds flat; ghost SEEKING ramps linearly from
// 0% up to a "mid" value by its own mid stage, then keeps climbing by a fixed
// step each stage until its end stage, then holds flat.
const BASE_GHOST_MOVE_INTERVAL_MS = 350;
const GHOST_SPEED_STEP_MS = 60;
const SPEED_RAMP_END_STAGE = 3;
const MIN_GHOST_MOVE_INTERVAL_MS = 110;

// The ghost's speed curve never drops below this floor — so the player
// throttles their own move rate to it below, guaranteeing the ghost is never
// strictly faster than the player.
const PLAYER_MOVE_INTERVAL_MS = MIN_GHOST_MOVE_INTERVAL_MS;

function ghostIntervalForStage(stage: number) {
  const rampStage = Math.min(stage, SPEED_RAMP_END_STAGE);
  const raw = BASE_GHOST_MOVE_INTERVAL_MS - GHOST_SPEED_STEP_MS * (rampStage - 1);
  return Math.max(MIN_GHOST_MOVE_INTERVAL_MS, raw);
}

const SEEK_MID_STAGE = 3;
const SEEK_MID_CHANCE = 0.4;
const SEEK_STEP = 0.1;
const SEEK_END_STAGE = 7;

function seekChanceForStage(stage: number) {
  if (stage <= 1) return 0;
  if (stage <= SEEK_MID_STAGE) {
    const t = (stage - 1) / (SEEK_MID_STAGE - 1);
    return SEEK_MID_CHANCE * t;
  }
  const stepsAfterMid = Math.min(stage, SEEK_END_STAGE) - SEEK_MID_STAGE;
  return Math.min(1, SEEK_MID_CHANCE + SEEK_STEP * stepsAfterMid);
}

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

function tryConsumeMoveSlot(ref: { current: number }, intervalMs: number) {
  const now = Date.now();
  if (now - ref.current < intervalMs) return false;
  ref.current = now;
  return true;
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

function pickNextGhostMove(
  row: number,
  col: number,
  lastDir: Dir | null,
  playerRow: number,
  playerCol: number,
  seekChance: number,
) {
  const openDirs = (Object.keys(DIR_DELTA) as Dir[]).filter((dir) => {
    const { dr, dc } = DIR_DELTA[dir];
    return isOpen(row + dr, col + dc);
  });

  let candidates = openDirs;
  if (lastDir) {
    const nonReverse = openDirs.filter((dir) => dir !== OPPOSITE[lastDir]);
    if (nonReverse.length > 0) candidates = nonReverse;
  }

  let dir: Dir;
  if (Math.random() < seekChance) {
    // Seek: move toward whichever open direction most closes the distance
    // to the player, ties broken randomly so it stays slightly unpredictable.
    let bestDirs: Dir[] = [];
    let bestDist = Infinity;
    for (const candidate of candidates) {
      const { dr, dc } = DIR_DELTA[candidate];
      const dist = Math.abs(row + dr - playerRow) + Math.abs(col + dc - playerCol);
      if (dist < bestDist) {
        bestDist = dist;
        bestDirs = [candidate];
      } else if (dist === bestDist) {
        bestDirs.push(candidate);
      }
    }
    dir = bestDirs[Math.floor(Math.random() * bestDirs.length)];
  } else {
    dir = candidates[Math.floor(Math.random() * candidates.length)];
  }

  const { dr, dc } = DIR_DELTA[dir];
  return { row: row + dr, col: col + dc, dir };
}

function DpadArrow({ rotate = 0 }: { rotate?: number }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 20 20"
      style={{ transform: `rotate(${rotate}deg)` }}
      aria-hidden="true"
    >
      <path d="M10 3 L17 16 L3 16 Z" fill="currentColor" />
    </svg>
  );
}

type GameState = {
  player: { row: number; col: number };
  dots: Set<string>;
  score: number;
  stage: number;
  ghost: { row: number; col: number; dir: Dir | null };
  gameOver: boolean;
  wallColor: string;
  ghostColor: string;
};

function createInitialState(): GameState {
  return {
    player: START_POSITION,
    dots: buildInitialDots(),
    score: 0,
    stage: 1,
    ghost: { ...GHOST_START, dir: null },
    gameOver: false,
    wallColor: WALL_COLOR_STAGE_1,
    ghostColor: GHOST_COLOR_STAGE_1,
  };
}

export default function PacManGame() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [state, setState] = useState<GameState>(createInitialState);
  const gameStartRef = useRef<number | null>(null);
  const [finalTimeSeconds, setFinalTimeSeconds] = useState<number | null>(null);
  const [playerName, setPlayerName] = useState("");
  const [submitStatus, setSubmitStatus] = useState<
    "idle" | "submitting" | "submitted" | "error"
  >("idle");
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [leaderboardStatus, setLeaderboardStatus] = useState<
    "loading" | "loaded" | "error"
  >("loading");
  const [leaderboardError, setLeaderboardError] = useState<string | null>(null);

  const loadLeaderboard = useCallback(async () => {
    setLeaderboardStatus("loading");
    setLeaderboardError(null);

    const { data, error } = await supabase
      .from("leaderboard")
      .select("*")
      .order("score", { ascending: false })
      .order("time_seconds", { ascending: true })
      .limit(10);

    if (error) {
      setLeaderboardStatus("error");
      setLeaderboardError(error.message);
      return;
    }

    setLeaderboard(data ?? []);
    setLeaderboardStatus("loaded");
  }, []);

  useEffect(() => {
    gameStartRef.current = Date.now();
    queueMicrotask(() => {
      void loadLeaderboard();
    });
  }, [loadLeaderboard]);

  useEffect(() => {
    if (state.gameOver && finalTimeSeconds === null) {
      const startedAt = gameStartRef.current ?? Date.now();
      setFinalTimeSeconds(Math.max(0, Math.round((Date.now() - startedAt) / 1000)));
    }
  }, [state.gameOver, finalTimeSeconds]);

  const resetGame = useCallback(() => {
    gameStartRef.current = Date.now();
    lastPlayerMoveAtRef.current = 0;
    setFinalTimeSeconds(null);
    setPlayerName("");
    setSubmitStatus("idle");
    setSubmitError(null);
    setState(createInitialState());
  }, []);

  const handleSubmitScore = useCallback(
    async (event: React.FormEvent) => {
      event.preventDefault();
      const trimmedName = playerName.trim();
      if (!trimmedName || finalTimeSeconds === null) return;

      setSubmitStatus("submitting");
      setSubmitError(null);

      const { error } = await supabase.from("leaderboard").insert({
        name: trimmedName.slice(0, 20),
        score: state.score,
        time_seconds: finalTimeSeconds,
      });

      if (error) {
        setSubmitStatus("error");
        setSubmitError(error.message);
        return;
      }

      setSubmitStatus("submitted");
      await loadLeaderboard();
    },
    [playerName, finalTimeSeconds, state.score, loadLeaderboard],
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.fillStyle = "#000000";
    ctx.fillRect(0, 0, COLS * CELL, ROWS * CELL);

    ctx.fillStyle = state.wallColor;
    for (let row = 0; row < ROWS; row++) {
      for (let col = 0; col < COLS; col++) {
        if (MAZE[row][col] === "#") {
          const x = col * CELL;
          const y = row * CELL;
          if (ctx.roundRect) {
            ctx.beginPath();
            ctx.roundRect(x, y, CELL, CELL, 6);
            ctx.fill();
          } else {
            ctx.fillRect(x, y, CELL, CELL);
          }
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

    // Ghost: body color is randomized each new stage so it visibly looks new;
    // white eyes stay constant so it always reads as the same character.
    const gx = state.ghost.col * CELL + CELL / 2;
    const gy = state.ghost.row * CELL + CELL / 2;
    ctx.fillStyle = state.ghostColor;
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

  const lastPlayerMoveAtRef = useRef(0);

  const movePlayer = useCallback((dir: Dir) => {
    if (!tryConsumeMoveSlot(lastPlayerMoveAtRef, PLAYER_MOVE_INTERVAL_MS)) return;

    setState((prev) => {
      if (prev.gameOver) return prev;

      const { dr, dc } = DIR_DELTA[dir];
      const row = prev.player.row + dr;
      const col = prev.player.col + dc;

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

      if (hitGhost) {
        return { ...prev, player: { row, col }, dots, score, gameOver: true };
      }

      if (dots.size === 0) {
        return {
          ...prev,
          player: START_POSITION,
          dots: buildInitialDots(),
          score,
          stage: prev.stage + 1,
          ghost: { ...GHOST_START, dir: null },
          gameOver: false,
          wallColor: randomColor(WALL_COLOR_CHOICES),
          ghostColor: randomColor(GHOST_COLOR_CHOICES),
        };
      }

      return {
        ...prev,
        player: { row, col },
        dots,
        score,
        gameOver: false,
      };
    });
  }, []);

  const handleKeyDown = useCallback(
    (event: KeyboardEvent) => {
      const keyToDir: Record<string, Dir> = {
        ArrowUp: "up",
        ArrowDown: "down",
        ArrowLeft: "left",
        ArrowRight: "right",
      };
      const dir = keyToDir[event.key];
      if (!dir) return;
      event.preventDefault();
      movePlayer(dir);
    },
    [movePlayer],
  );

  useEffect(() => {
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handleKeyDown]);

  const [isTouchDevice, setIsTouchDevice] = useState(false);
  useEffect(() => {
    queueMicrotask(() => {
      setIsTouchDevice(navigator.maxTouchPoints > 0);
    });
  }, []);

  useEffect(() => {
    if (state.gameOver) return;

    const intervalMs = ghostIntervalForStage(state.stage);
    const id = setInterval(() => {
      setState((prev) => {
        if (prev.gameOver) return prev;

        const seekChance = seekChanceForStage(prev.stage);
        const next = pickNextGhostMove(
          prev.ghost.row,
          prev.ghost.col,
          prev.ghost.dir,
          prev.player.row,
          prev.player.col,
          seekChance,
        );
        const hitPlayer = next.row === prev.player.row && next.col === prev.player.col;

        return {
          ...prev,
          ghost: next,
          gameOver: hitPlayer,
        };
      });
    }, intervalMs);

    return () => clearInterval(id);
  }, [state.gameOver, state.stage]);

  return (
    <div className="flex flex-col items-center gap-2 sm:gap-4">
      <h1 className="text-2xl font-bold text-yellow-400 sm:text-3xl">
        Mefew&apos;s Pac-Man
      </h1>
      <p className="text-sm text-zinc-400">
        {isTouchDevice ? "Use the D-pad below to move" : "Use the arrow keys to move"}
      </p>
      <div className="flex items-center gap-4">
        <p className="text-lg font-semibold text-white sm:text-xl" data-testid="score">
          Score: {state.score}
        </p>
        <p className="text-lg font-semibold text-cyan-400 sm:text-xl" data-testid="stage">
          Stage: {state.stage}
        </p>
      </div>
      <div className="relative w-full max-w-[300px] sm:max-w-[440px]">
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
            <p className="text-sm text-cyan-300" data-testid="final-stage">
              Reached Stage: {state.stage}
            </p>
            {finalTimeSeconds !== null && (
              <p className="text-sm text-zinc-300" data-testid="final-time">
                Time: {finalTimeSeconds}s
              </p>
            )}

            {submitStatus === "submitted" ? (
              <p className="text-sm font-semibold text-green-400" data-testid="submit-success">
                Score submitted!
              </p>
            ) : (
              <form
                onSubmit={handleSubmitScore}
                className="flex flex-col items-center gap-2"
              >
                <input
                  type="text"
                  value={playerName}
                  onChange={(event) => setPlayerName(event.target.value)}
                  maxLength={20}
                  placeholder="Enter your name"
                  disabled={submitStatus === "submitting"}
                  className="rounded-md border-2 border-zinc-300 bg-white px-3 py-1 text-center text-black placeholder:text-zinc-400 disabled:opacity-60"
                  data-testid="name-input"
                />
                <button
                  type="submit"
                  disabled={submitStatus === "submitting" || !playerName.trim()}
                  className="rounded-full bg-green-400 px-6 py-2 font-semibold text-black transition-colors hover:bg-green-300 disabled:cursor-not-allowed disabled:opacity-50"
                  data-testid="submit-score"
                >
                  {submitStatus === "submitting" ? "Submitting..." : "Submit Score"}
                </button>
                {submitStatus === "error" && (
                  <p className="text-sm text-red-400" data-testid="submit-error">
                    {submitError}
                  </p>
                )}
              </form>
            )}

            <button
              type="button"
              onClick={resetGame}
              className="rounded-full bg-yellow-400 px-6 py-2 font-semibold text-black transition-colors hover:bg-yellow-300"
              data-testid="play-again"
            >
              Play Again
            </button>
          </div>
        )}
      </div>

      {isTouchDevice && (
        <div
          className="sm:hidden grid grid-cols-3 grid-rows-3 gap-1.5"
          style={{ width: 186, height: 186 }}
          data-testid="dpad"
        >
          <button
            type="button"
            onClick={() => movePlayer("up")}
            className="col-start-2 row-start-1 flex items-center justify-center rounded-lg bg-zinc-800 text-2xl text-yellow-400 active:bg-yellow-400 active:text-black"
            style={{ touchAction: "manipulation", WebkitTouchCallout: "none", userSelect: "none" }}
            aria-label="Move up"
            data-testid="dpad-up"
          >
            <DpadArrow />
          </button>
          <button
            type="button"
            onClick={() => movePlayer("left")}
            className="col-start-1 row-start-2 flex items-center justify-center rounded-lg bg-zinc-800 text-2xl text-yellow-400 active:bg-yellow-400 active:text-black"
            style={{ touchAction: "manipulation", WebkitTouchCallout: "none", userSelect: "none" }}
            aria-label="Move left"
            data-testid="dpad-left"
          >
            <DpadArrow rotate={-90} />
          </button>
          <button
            type="button"
            onClick={() => movePlayer("right")}
            className="col-start-3 row-start-2 flex items-center justify-center rounded-lg bg-zinc-800 text-2xl text-yellow-400 active:bg-yellow-400 active:text-black"
            style={{ touchAction: "manipulation", WebkitTouchCallout: "none", userSelect: "none" }}
            aria-label="Move right"
            data-testid="dpad-right"
          >
            <DpadArrow rotate={90} />
          </button>
          <button
            type="button"
            onClick={() => movePlayer("down")}
            className="col-start-2 row-start-3 flex items-center justify-center rounded-lg bg-zinc-800 text-2xl text-yellow-400 active:bg-yellow-400 active:text-black"
            style={{ touchAction: "manipulation", WebkitTouchCallout: "none", userSelect: "none" }}
            aria-label="Move down"
            data-testid="dpad-down"
          >
            <DpadArrow rotate={180} />
          </button>
        </div>
      )}

      <div
        className="w-full max-w-[300px] sm:max-w-[440px] rounded-md border border-zinc-700 bg-zinc-900 p-4"
        data-testid="leaderboard-panel"
      >
        <p className="mb-2 text-center text-lg font-semibold text-yellow-300">
          Top 10 Leaderboard
        </p>

        {leaderboardStatus === "loading" && (
          <p className="text-center text-sm text-zinc-400" data-testid="leaderboard-loading">
            Loading leaderboard...
          </p>
        )}

        {leaderboardStatus === "error" && (
          <div className="flex flex-col items-center gap-2 text-center" data-testid="leaderboard-error">
            <p className="text-sm text-red-400">Couldn&apos;t load the leaderboard.</p>
            {leaderboardError && (
              <p className="text-xs text-zinc-500">{leaderboardError}</p>
            )}
            <button
              type="button"
              onClick={() => void loadLeaderboard()}
              className="rounded-full bg-zinc-700 px-4 py-1 text-xs font-semibold text-white transition-colors hover:bg-zinc-600"
            >
              Retry
            </button>
          </div>
        )}

        {leaderboardStatus === "loaded" && leaderboard.length === 0 && (
          <p className="text-center text-sm text-zinc-400" data-testid="leaderboard-empty">
            No scores yet — be the first!
          </p>
        )}

        {leaderboardStatus === "loaded" && leaderboard.length > 0 && (
          <ol className="space-y-1 text-sm text-zinc-200" data-testid="leaderboard-list">
            {leaderboard.map((entry, index) => (
              <li key={entry.id} className="flex justify-between gap-2">
                <span className="truncate">
                  {index + 1}. {entry.name}
                </span>
                <span className="shrink-0 text-zinc-400">
                  {entry.score} pts · {entry.time_seconds}s
                </span>
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}

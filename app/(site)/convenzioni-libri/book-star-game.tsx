"use client";

import { useEffect, useRef, useState } from "react";
import { Pause, Play, RotateCcw } from "lucide-react";
import { advance, boost, drawFlight, FLIGHT_HEIGHT, newFlight, resizeFlight } from "./book-star-flight";
import styles from "./book-store-landing.module.css";

type Phase = "idle" | "playing" | "paused" | "over" | "unavailable";
type Controls = { tap: () => void; togglePause: () => void };

export default function BookStarGame() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const controls = useRef<Controls | null>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [score, setScore] = useState(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const surface = canvas;
    const brush = ctx;
    const worldWidth = () => surface.clientWidth && surface.clientHeight
      ? FLIGHT_HEIGHT * surface.clientWidth / surface.clientHeight : 640;
    let viewportWidth = document.documentElement.clientWidth;
    let flight = newFlight(worldWidth());
    let mode: Phase = "idle";
    let frame = 0;
    let last = 0;

    function change(next: Phase) { mode = next; setPhase(next); }
    function paint() { drawFlight(brush, flight); }
    function pause() {
      if (mode !== "playing") return;
      cancelAnimationFrame(frame);
      change("paused");
    }
    function tick(now: number) {
      if (mode !== "playing") return;
      const previousScore = flight.score;
      const flying = advance(flight, Math.min(.035, (now - last) / 1000));
      last = now;
      if (flight.score !== previousScore) setScore(flight.score);
      paint();
      if (flying) frame = requestAnimationFrame(tick);
      else change("over");
    }
    function resume() {
      surface.parentElement?.focus({ preventScroll: true });
      change("playing");
      last = performance.now();
      frame = requestAnimationFrame(tick);
    }
    function tap() {
      if (mode === "paused") { resume(); return; }
      if (mode === "idle" || mode === "over") {
        flight = newFlight(worldWidth());
        setScore(0);
        resume();
      }
      boost(flight);
    }
    controls.current = {
      tap,
      togglePause() { if (mode === "paused") resume(); else pause(); },
    };

    function resize() {
      if (!surface.clientWidth || !surface.clientHeight) return;
      const width = worldWidth();
      // Expanding the track on play also triggers ResizeObserver.
      const nextViewportWidth = document.documentElement.clientWidth;
      if (nextViewportWidth !== viewportWidth) pause();
      viewportWidth = nextViewportWidth;
      const resolution = Math.min(window.devicePixelRatio || 1, 2);
      surface.width = Math.round(surface.clientWidth * resolution);
      surface.height = Math.round(surface.clientHeight * resolution);
      resizeFlight(flight, width);
      brush.setTransform(surface.width / width, 0, 0, surface.height / FLIGHT_HEIGHT, 0, 0);
      paint();
    }
    function onVisibilityChange() { if (document.hidden) pause(); }
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(surface);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      document.removeEventListener("visibilitychange", onVisibilityChange);
      controls.current = null;
    };
  }, []);

  function tapField() {
    if (controls.current) controls.current.tap();
    else setPhase("unavailable");
  }

  const canPause = phase === "playing" || phase === "paused";
  const label = { idle: "Gioca", playing: "Fai salire la stella", paused: "Riprendi",
    over: "Rigioca", unavailable: "Gioco non disponibile" }[phase];
  const result = `${score} ${score === 1 ? "punto" : "punti"}`;

  return (
    <div className={styles.game} data-expanded={canPause}>
      <button type="button" className={styles.field} aria-label={label}
        aria-describedby="book-flight-help" disabled={phase === "unavailable"}
        onClick={tapField}
        onKeyDown={event => {
          if (event.key === "Escape" && phase === "playing") controls.current?.togglePause();
          if (event.key === " " || event.key === "Enter") {
            event.preventDefault();
            if (!event.repeat) tapField();
          }
        }}>
        <canvas ref={canvasRef} className={styles.sky} aria-hidden="true" />
        {phase !== "playing" && (
          <span className={styles.overlay}>
            {phase === "over" && <span className={styles.result}>Volo concluso · {result}</span>}
            <span className={styles.launch}>
              {phase === "over" ? <RotateCcw size={15} /> : <Play size={14} fill="currentColor" />}
              {label}
            </span>
          </span>
        )}
      </button>
      <div className={styles.gameInfo}>
        <p id="book-flight-help">Tocca o premi Spazio per volare tra libri e segnalibri.</p>
        {canPause && <div className={styles.tools}>
          <span>{result}</span>
          <button type="button" onClick={() => controls.current?.togglePause()}
            aria-label={phase === "paused" ? "Riprendi il volo" : "Pausa"}>
            {phase === "paused" ? <Play size={16} /> : <Pause size={16} />}
          </button>
        </div>}
      </div>
      <span className={styles.srOnly} role="status">
        {phase === "over" ? `Volo concluso. ${result}.` : phase === "paused" ? "Volo in pausa." : ""}
      </span>
    </div>
  );
}

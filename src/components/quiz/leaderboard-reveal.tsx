import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { SplitText } from "gsap/SplitText";
import {
  Crown,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Send,
  Sparkles,
  Volume2,
  VolumeX,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Ranking } from "@/lib/quiz-rules";

if (typeof window !== "undefined") {
  gsap.registerPlugin(useGSAP, SplitText);
}

type Props = {
  title: string;
  subtitle?: string;
  leaders: Ranking[];
  released?: boolean;
  onRelease?: () => Promise<void> | void;
  releasing?: boolean;
  onExit?: () => void;
};

const ARABIC_RE = /[\u0600-\u06FF]/;

function playTone(enabled: boolean, kind: "row" | "bronze" | "silver" | "suspense" | "gold") {
  if (!enabled || typeof window === "undefined") return;
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return;
  try {
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    if (kind === "row") {
      osc.type = "triangle";
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(760, now + 0.14);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.start(now);
      osc.stop(now + 0.19);
    } else if (kind === "bronze" || kind === "silver") {
      osc.type = "sine";
      osc.frequency.setValueAtTime(kind === "bronze" ? 440 : 587, now);
      osc.frequency.exponentialRampToValueAtTime(kind === "bronze" ? 660 : 880, now + 0.25);
      gain.gain.setValueAtTime(0.1, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
      osc.start(now);
      osc.stop(now + 0.36);
    } else if (kind === "suspense") {
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(110, now);
      osc.frequency.linearRampToValueAtTime(180, now + 1.4);
      gain.gain.setValueAtTime(0.03, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 1.5);
      osc.start(now);
      osc.stop(now + 1.55);
    } else {
      // Gold fanfare chord arpeggio
      [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = "triangle";
        o.frequency.setValueAtTime(freq, now + idx * 0.08);
        g.gain.setValueAtTime(0.09, now + idx * 0.08);
        g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.08 + 0.65);
        o.connect(g);
        g.connect(ctx.destination);
        o.start(now + idx * 0.08);
        o.stop(now + idx * 0.08 + 0.7);
      });
    }
    setTimeout(() => void ctx.close(), 1800);
  } catch {
    // Ignore Web Audio errors on restricted devices
  }
}

export function LeaderboardRevealStage({
  title,
  subtitle,
  leaders,
  released = false,
  onRelease,
  releasing = false,
  onExit,
}: Props) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const masterRef = useRef<gsap.core.Timeline | null>(null);
  const loopTweensRef = useRef<gsap.core.Tween[]>([]);
  const reducedMotionRef = useRef(false);

  const sorted = useMemo(
    () => [...leaders].sort((a, b) => a.rank - b.rank).slice(0, 10),
    [leaders],
  );
  const total = sorted.length;
  // Reveal order: N down to 1
  const revealOrder = useMemo(() => [...sorted].reverse(), [sorted]);

  const [revealedCount, setRevealedCount] = useState(0);
  const [autoPlay, setAutoPlay] = useState(false);
  const [soundOn, setSoundOn] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [replayNonce, setReplayNonce] = useState(0);

  const isComplete = total > 0 && revealedCount >= total;
  const currentRank = revealedCount > 0 ? revealOrder[revealedCount - 1]?.rank ?? null : null;

  const toggleFullscreen = useCallback(async () => {
    if (typeof document === "undefined") return;
    try {
      if (!document.fullscreenElement) {
        await (stageRef.current ?? document.documentElement).requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore fullscreen errors
    }
  }, []);

  useEffect(() => {
    if (typeof document === "undefined") return;
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  const revealNext = useCallback(() => {
    setRevealedCount((c) => (c < total ? c + 1 : c));
  }, [total]);

  const replay = useCallback(() => {
    setAutoPlay(false);
    setRevealedCount(0);
    setReplayNonce((n) => n + 1);
  }, []);

  // Keyboard shortcuts: Space = next, R = replay, F = fullscreen
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.code === "Space") {
        e.preventDefault();
        revealNext();
      } else if (e.key === "r" || e.key === "R") {
        e.preventDefault();
        replay();
      } else if (e.key === "f" || e.key === "F") {
        e.preventDefault();
        void toggleFullscreen();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [revealNext, replay, toggleFullscreen]);

  // Auto-play progression
  useEffect(() => {
    if (!autoPlay || isComplete || total === 0) return;
    const nextEntry = revealOrder[revealedCount];
    const delayMs =
      revealedCount === 0
        ? 400
        : nextEntry?.rank === 1
          ? 2400
          : nextEntry?.rank && nextEntry.rank <= 3
            ? 1900
            : 1150;
    const timer = setTimeout(() => {
      revealNext();
    }, delayMs);
    return () => clearTimeout(timer);
  }, [autoPlay, isComplete, revealedCount, revealOrder, revealNext, total]);

  // Initialize master timeline & hidden initial state
  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: reduce)", () => {
        reducedMotionRef.current = true;
      });
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        reducedMotionRef.current = false;
      });

      loopTweensRef.current.forEach((t) => t.kill());
      loopTweensRef.current = [];
      masterRef.current?.kill();
      masterRef.current = gsap.timeline();

      gsap.set(
        ".lb-row-item, .lb-podium-3, .lb-podium-2, .lb-podium-1, .lb-podium-1-block, .lb-podium-2-block, .lb-podium-3-block",
        { autoAlpha: 0 },
      );
      gsap.set(
        ".lb-stage-dim, .lb-spotlight, .lb-suspense, .lb-crown, .lb-glint, .lb-silver-sweep, .lb-ember, .lb-confetti-left, .lb-confetti-right",
        { autoAlpha: 0 },
      );
      gsap.set(".lb-rays", { autoAlpha: 0, rotation: 0 });
    },
    { scope: stageRef, dependencies: [replayNonce, total], revertOnUpdate: true },
  );

  // Animate each newly revealed rank into the master timeline
  const { contextSafe } = useGSAP({ scope: stageRef });

  useEffect(() => {
    if (revealedCount === 0) return;
    const entry = revealOrder[revealedCount - 1];
    if (!entry) return;

    const runReveal = contextSafe(() => {
      const tl = masterRef.current ?? gsap.timeline();
      masterRef.current = tl;
      const reduced = reducedMotionRef.current;
      const rank = entry.rank;

      const animateScore = (selector: string, targetScore: number, duration = 0.85) => {
        const el = stageRef.current?.querySelector(selector);
        if (!el) return;
        const counter = { val: 0 };
        tl.to(
          counter,
          {
            val: targetScore,
            duration: reduced ? 0.2 : duration,
            ease: "power2.out",
            onUpdate: () => {
              el.textContent = Math.round(counter.val).toLocaleString();
            },
          },
          "<",
        );
      };

      if (rank >= 4) {
        playTone(soundOn, "row");
        const rowSel = `.lb-row-${rank}`;
        const fromX = rank % 2 === 0 ? -90 : 90;
        if (reduced) {
          tl.fromTo(rowSel, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.35 });
        } else {
          tl.fromTo(
            rowSel,
            { autoAlpha: 0, x: fromX, scale: 0.92 },
            { autoAlpha: 1, x: 0, scale: 1, duration: 0.55, ease: "power3.out" },
          );
          tl.fromTo(
            `${rowSel} .lb-cyan-flash`,
            { autoAlpha: 0.75 },
            { autoAlpha: 0, duration: 0.5, ease: "power2.out" },
            "<",
          );
          tl.fromTo(
            `${rowSel} .lb-inner`,
            { autoAlpha: 0, y: 10 },
            { autoAlpha: 1, y: 0, duration: 0.35, stagger: 0.08, ease: "power2.out" },
            "<0.08",
          );
        }
        animateScore(`${rowSel} .lb-score-val`, entry.score, 0.85);
      } else if (rank === 3) {
        playTone(soundOn, "bronze");
        if (reduced) {
          tl.fromTo(".lb-podium-3", { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.4 });
        } else {
          tl.fromTo(
            ".lb-podium-3-block",
            { autoAlpha: 0, y: 70 },
            { autoAlpha: 1, y: 0, duration: 0.6, ease: "power3.out" },
          );
          tl.fromTo(
            ".lb-podium-3",
            { autoAlpha: 0, y: -140, scale: 0.9 },
            { autoAlpha: 1, y: 0, scale: 1, duration: 0.85, ease: "bounce.out" },
            "<0.1",
          );
          tl.fromTo(
            ".lb-ember",
            { autoAlpha: 0, y: 18, scale: 0.6 },
            {
              autoAlpha: 0.95,
              y: -38,
              scale: 1.15,
              duration: 1.1,
              stagger: { each: 0.08, from: "random" },
              ease: "power1.out",
            },
            "<0.25",
          ).to(".lb-ember", { autoAlpha: 0, duration: 0.4 });
        }
        animateScore(".lb-podium-3 .lb-score-val", entry.score, 0.95);
      } else if (rank === 2) {
        playTone(soundOn, "silver");
        if (reduced) {
          tl.fromTo(".lb-podium-2", { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.4 });
        } else {
          tl.fromTo(
            ".lb-podium-2-block",
            { autoAlpha: 0, y: 70 },
            { autoAlpha: 1, y: 0, duration: 0.55, ease: "power3.out" },
          );
          tl.fromTo(
            ".lb-podium-2",
            { autoAlpha: 0, rotationY: 95, transformPerspective: 1000, scale: 0.92 },
            {
              autoAlpha: 1,
              rotationY: 0,
              scale: 1,
              duration: 0.85,
              ease: "back.out(1.4)",
            },
            "<0.1",
          );
          tl.fromTo(
            ".lb-silver-sweep",
            { xPercent: -130, autoAlpha: 0.85 },
            { xPercent: 220, autoAlpha: 0, duration: 0.85, ease: "power2.inOut" },
            "-=0.25",
          );
          tl.fromTo(
            ".lb-glint",
            { autoAlpha: 0, scale: 0.4 },
            { autoAlpha: 1, scale: 1.2, duration: 0.35, stagger: 0.1, yoyo: true, repeat: 1 },
            "<0.1",
          );
        }
        animateScore(".lb-podium-2 .lb-score-val", entry.score, 0.95);
      } else if (rank === 1) {
        if (reduced) {
          playTone(soundOn, "gold");
          tl.fromTo(".lb-podium-1", { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.5 });
          tl.fromTo(".lb-crown", { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.4 }, "<");
          animateScore(".lb-podium-1 .lb-score-val", entry.score, 0.4);
          return;
        }

        // Dramatic #1 sequence: dim -> spotlight -> 2s suspense -> slam -> crown -> SplitText -> confetti -> loops
        playTone(soundOn, "suspense");
        tl.to(".lb-stage-dim", { autoAlpha: 0.72, duration: 0.45, ease: "power2.out" })
          .fromTo(
            ".lb-spotlight",
            { autoAlpha: 0, scaleY: 0.8, transformOrigin: "50% 0%" },
            { autoAlpha: 1, scaleY: 1, duration: 0.5, ease: "power2.out" },
            "<",
          )
          .fromTo(
            ".lb-suspense",
            { autoAlpha: 0, scale: 0.7 },
            { autoAlpha: 1, scale: 1, duration: 0.35, ease: "back.out(1.7)" },
            "<0.1",
          )
          .to(".lb-suspense", {
            scale: 1.14,
            duration: 0.35,
            repeat: 4,
            yoyo: true,
            ease: "sine.inOut",
          })
          .to(".lb-suspense", {
            x: 6,
            duration: 0.06,
            repeat: 10,
            yoyo: true,
            ease: "none",
          })
          .to(".lb-suspense", { autoAlpha: 0, scale: 1.4, duration: 0.2 })
          .add(() => playTone(soundOn, "gold"))
          .to(".lb-stage-dim", { autoAlpha: 0, duration: 0.45, ease: "power2.out" })
          .fromTo(
            ".lb-podium-1-block",
            { autoAlpha: 0, y: 80 },
            { autoAlpha: 1, y: 0, duration: 0.55, ease: "power3.out" },
            "<",
          )
          .fromTo(
            ".lb-podium-1",
            { autoAlpha: 0, scale: 1.45, y: -30 },
            { autoAlpha: 1, scale: 1, y: 0, duration: 0.7, ease: "back.out(1.7)" },
            "<",
          )
          .fromTo(
            ".lb-crown",
            { autoAlpha: 0, y: -120, rotation: -12 },
            { autoAlpha: 1, y: 0, rotation: 0, duration: 0.95, ease: "elastic.out(1, 0.45)" },
            "-=0.25",
          );

        // Name reveal: SplitText letter-by-letter for Latin; word-level for Arabic to preserve ligatures
        const nameEl = stageRef.current?.querySelector(".lb-winner-name") as HTMLElement | null;
        if (nameEl) {
          const isArabic = ARABIC_RE.test(entry.name);
          const split = new SplitText(nameEl, {
            type: isArabic ? "words" : "chars",
          });
          const targets = isArabic ? split.words : split.chars;
          // Hide the split pieces immediately so the full name never flashes while the podium is still coming up
          gsap.set(targets, { autoAlpha: 0 });
          tl.fromTo(
            targets,
            { autoAlpha: 0, y: 18, scale: 0.85 },
            {
              autoAlpha: 1,
              y: 0,
              scale: 1,
              duration: 0.35,
              stagger: isArabic ? 0.12 : 0.045,
              ease: "back.out(1.5)",
            },
            "-=0.45",
          );
        }

        animateScore(".lb-podium-1 .lb-score-val", entry.score, 1.1);

        // Confetti burst from both sides
        tl.fromTo(
          ".lb-confetti-left",
          { autoAlpha: 1, x: -40, y: 20, rotation: 0, scale: 0.7 },
          {
            autoAlpha: 0,
            x: 190,
            y: -150,
            rotation: 320,
            scale: 1.1,
            duration: 1.35,
            stagger: { each: 0.04, from: "random" },
            ease: "power2.out",
          },
          "<",
        ).fromTo(
          ".lb-confetti-right",
          { autoAlpha: 1, x: 40, y: 20, rotation: 0, scale: 0.7 },
          {
            autoAlpha: 0,
            x: -190,
            y: -150,
            rotation: -320,
            scale: 1.1,
            duration: 1.35,
            stagger: { each: 0.04, from: "random" },
            ease: "power2.out",
          },
          "<",
        );

        // Continuous loops after #1 lands
        tl.to(".lb-rays", { autoAlpha: 0.45, duration: 0.6 }, "<0.2").add(() => {
          const raysTween = gsap.to(".lb-rays", {
            rotation: 360,
            duration: 18,
            repeat: -1,
            ease: "none",
          });
          const floatTween = gsap.to(".lb-podium-1-float", {
            y: -7,
            duration: 2.2,
            repeat: -1,
            yoyo: true,
            ease: "sine.inOut",
          });
          loopTweensRef.current.push(raysTween, floatTween);
        });
      }
    });

    runReveal();
  }, [revealedCount, revealOrder, soundOn, contextSafe]);

  const rank1 = sorted.find((r) => r.rank === 1);
  const rank2 = sorted.find((r) => r.rank === 2);
  const rank3 = sorted.find((r) => r.rank === 3);
  const restRanks = sorted.filter((r) => r.rank >= 4);

  return (
    <div
      ref={stageRef}
      className="relative min-h-screen overflow-hidden bg-[#070d1a] text-foreground select-none"
    >
      {/* Stage dim & spotlight cone for #1 */}
      <div className="lb-stage-dim pointer-events-none fixed inset-0 z-20 bg-black" />
      <div
        className="lb-spotlight pointer-events-none fixed inset-x-0 top-0 z-25 mx-auto h-[72vh] w-[min(680px,90vw)]"
        style={{
          background:
            "conic-gradient(from 180deg at 50% 0%, rgba(34,197,232,0) 150deg, rgba(250,204,21,0.22) 172deg, rgba(250,204,21,0.34) 180deg, rgba(250,204,21,0.22) 188deg, rgba(34,197,232,0) 210deg)",
          filter: "blur(6px)",
        }}
      />
      {/* Suspense "?" silhouette */}
      <div className="lb-suspense pointer-events-none fixed inset-0 z-30 flex flex-col items-center justify-center">
        <div className="flex size-36 items-center justify-center rounded-full border-2 border-amber-400/70 bg-amber-400/10 text-7xl font-bold text-amber-300 shadow-[0_0_80px_rgba(250,204,21,0.45)]">
          ?
        </div>
        <p className="mt-4 text-sm font-semibold tracking-[0.25em] text-amber-300 uppercase">
          1st Place Incoming
        </p>
      </div>

      {/* Header & Host Controls */}
      <header className="relative z-40 mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-6 pt-6 pb-4">
        <div>
          <div className="eyebrow text-[#22C5E8]">{subtitle ?? "IT CLUB QUIZ NIGHT"}</div>
          <h1 className="display text-3xl font-bold tracking-tight sm:text-4xl">{title}</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            onClick={revealNext}
            disabled={isComplete || total === 0}
            className="bg-[#22C5E8] text-[#07111e] hover:bg-[#22C5E8]/90"
          >
            Reveal next ({currentRank ? `#${currentRank}` : "Start"})
          </Button>
          <Button
            size="sm"
            variant={autoPlay ? "default" : "outline"}
            onClick={() => setAutoPlay((v) => !v)}
            disabled={isComplete || total === 0}
          >
            {autoPlay ? <Pause className="size-4" /> : <Play className="size-4" />}
            {autoPlay ? "Pause" : "Auto play"}
          </Button>
          <Button size="sm" variant="outline" onClick={replay} title="Replay (R)">
            <RotateCcw className="size-4" />
            Replay
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => setSoundOn((s) => !s)}
            title="Toggle sound effects"
          >
            {soundOn ? <Volume2 className="size-4 text-[#7ED321]" /> : <VolumeX className="size-4" />}
          </Button>
          <Button size="sm" variant="outline" onClick={() => void toggleFullscreen()} title="Fullscreen (F)">
            {isFullscreen ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
          </Button>
          {isComplete && onRelease && (
            <Button
              size="sm"
              disabled={released || releasing}
              onClick={() => void onRelease()}
              className="bg-[#7ED321] text-[#07111e] hover:bg-[#7ED321]/90"
            >
              <Send className="size-4" />
              {released ? "Released to phones" : releasing ? "Releasing…" : "Release to phones"}
            </Button>
          )}
          {onExit && (
            <Button size="sm" variant="ghost" onClick={onExit}>
              Back
            </Button>
          )}
        </div>
      </header>

      <main className="relative z-10 mx-auto max-w-6xl px-6 pb-16">
        {total === 0 ? (
          <div className="flex min-h-[55vh] flex-col items-center justify-center text-center">
            <p className="text-xl text-muted-foreground">No players in this leaderboard yet.</p>
          </div>
        ) : (
          <>
            {revealedCount === 0 && (
              <div className="flex min-h-[24vh] flex-col items-center justify-center text-center">
                <Sparkles className="mb-3 size-8 animate-pulse text-[#22C5E8]" />
                <p className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
                  Leaderboard
                </p>
                <p className="mt-2 animate-pulse text-sm text-muted-foreground">
                  Press <kbd className="rounded border border-border px-1.5 py-0.5">Space</kbd> or{" "}
                  <span className="text-[#22C5E8]">Auto play</span> to begin the reveal
                </p>
              </div>
            )}

            {/* Podium: 2nd left, 1st center (tallest), 3rd right */}
            <section className="mt-6 grid grid-cols-1 items-end gap-5 md:grid-cols-3">
              {/* 2nd Place (Silver) - Left */}
              <div className="order-2 md:order-1">
                {rank2 && (
                  <div className="flex flex-col items-center">
                    <div
                      className="lb-podium-2 relative w-full overflow-hidden rounded-2xl border border-slate-300/40 p-6 text-center shadow-[0_14px_45px_rgba(148,163,184,0.2)]"
                      style={{
                        background:
                          "linear-gradient(135deg, #273244 0%, #475569 45%, #1e293b 100%)",
                        willChange: "transform, opacity",
                      }}
                    >
                      <div
                        className="lb-silver-sweep pointer-events-none absolute inset-y-0 left-0 w-1/3"
                        style={{
                          background:
                            "linear-gradient(110deg, transparent 0%, rgba(255,255,255,0.45) 50%, transparent 100%)",
                        }}
                      />
                      <span className="lb-glint pointer-events-none absolute top-3 right-4 text-slate-200">
                        ✦
                      </span>
                      <span className="lb-glint pointer-events-none absolute bottom-4 left-4 text-slate-200">
                        ✦
                      </span>
                      <div className="eyebrow text-slate-200">2ND PLACE</div>
                      <h2 dir="auto" className="mt-2 truncate text-2xl font-bold text-white sm:text-3xl">
                        {rank2.name}
                      </h2>
                      <p className="display mt-3 text-3xl font-bold text-[#22C5E8]">
                        <span className="lb-score-val">0</span>{" "}
                        <span className="text-sm font-normal text-slate-200">pts</span>
                      </p>
                    </div>
                    <div className="lb-podium-2-block mt-2 h-14 w-full rounded-t-xl border border-slate-400/30 bg-slate-500/20" />
                  </div>
                )}
              </div>

              {/* 1st Place (Gold) - Center */}
              <div className="order-1 md:order-2">
                {rank1 && (
                  <div className="relative flex flex-col items-center">
                    {/* Rotating light rays */}
                    <div
                      className="lb-rays pointer-events-none absolute -top-12 z-0 size-80 rounded-full"
                      style={{
                        background:
                          "repeating-conic-gradient(from 0deg, rgba(250,204,21,0.28) 0deg 10deg, transparent 10deg 28deg)",
                        filter: "blur(4px)",
                        willChange: "transform, opacity",
                      }}
                    />
                    {/* Confetti left & right */}
                    {["#22C5E8", "#7ED321", "#FACC15", "#F472B6", "#38BDF8", "#A3E635"].map(
                      (c, idx) => (
                        <span
                          key={`cl-${idx}`}
                          className="lb-confetti-left pointer-events-none absolute top-10 left-4 z-30 size-3 rounded-sm"
                          style={{ backgroundColor: c }}
                        />
                      ),
                    )}
                    {["#FACC15", "#22C5E8", "#7ED321", "#FB923C", "#38BDF8", "#FACC15"].map(
                      (c, idx) => (
                        <span
                          key={`cr-${idx}`}
                          className="lb-confetti-right pointer-events-none absolute top-10 right-4 z-30 size-3 rounded-sm"
                          style={{ backgroundColor: c }}
                        />
                      ),
                    )}

                    <div className="lb-podium-1-float relative z-10 w-full">
                      <div className="lb-crown mb-2 flex justify-center">
                        <Crown className="size-12 text-amber-300 drop-shadow-[0_0_20px_rgba(250,204,21,0.8)]" />
                      </div>
                      <div
                        className="lb-podium-1 relative w-full overflow-hidden rounded-2xl border-2 border-amber-300/80 p-7 text-center shadow-[0_0_60px_rgba(250,204,21,0.35)]"
                        style={{
                          background:
                            "linear-gradient(145deg, #2d2108 0%, #4a350a 45%, #1d1606 100%)",
                          willChange: "transform, opacity",
                        }}
                      >
                        <div className="eyebrow text-amber-300">CHAMPION · 1ST PLACE</div>
                        <h2
                          dir="auto"
                          className="lb-winner-name mt-2 text-3xl font-extrabold text-white sm:text-4xl"
                        >
                          {rank1.name}
                        </h2>
                        <p className="display mt-4 text-4xl font-extrabold text-[#7ED321]">
                          <span className="lb-score-val">0</span>{" "}
                          <span className="text-base font-normal text-amber-200">pts</span>
                        </p>
                      </div>
                    </div>
                    <div className="lb-podium-1-block relative z-10 mt-2 h-24 w-full rounded-t-xl border border-amber-400/40 bg-amber-500/20" />
                  </div>
                )}
              </div>

              {/* 3rd Place (Bronze) - Right */}
              <div className="order-3">
                {rank3 && (
                  <div className="relative flex flex-col items-center">
                    {[0, 1, 2, 3, 4].map((idx) => (
                      <span
                        key={`em-${idx}`}
                        className="lb-ember pointer-events-none absolute top-6 z-20 size-2 rounded-full bg-amber-400 shadow-[0_0_10px_#f59e0b]"
                        style={{ left: `${20 + idx * 14}%` }}
                      />
                    ))}
                    <div
                      className="lb-podium-3 relative w-full rounded-2xl border border-amber-600/60 p-6 text-center shadow-[0_14px_40px_rgba(180,83,9,0.25)]"
                      style={{
                        background:
                          "linear-gradient(145deg, #2b180c 0%, #5a2e14 50%, #241309 100%)",
                        willChange: "transform, opacity",
                      }}
                    >
                      {/* Rivet details */}
                      <span className="absolute top-2.5 left-2.5 size-2 rounded-full bg-amber-400/60" />
                      <span className="absolute top-2.5 right-2.5 size-2 rounded-full bg-amber-400/60" />
                      <span className="absolute bottom-2.5 left-2.5 size-2 rounded-full bg-amber-400/60" />
                      <span className="absolute bottom-2.5 right-2.5 size-2 rounded-full bg-amber-400/60" />

                      <div className="eyebrow text-amber-300">3RD PLACE</div>
                      <h2 dir="auto" className="mt-2 truncate text-2xl font-bold text-white sm:text-3xl">
                        {rank3.name}
                      </h2>
                      <p className="display mt-3 text-3xl font-bold text-[#22C5E8]">
                        <span className="lb-score-val">0</span>{" "}
                        <span className="text-sm font-normal text-amber-200">pts</span>
                      </p>
                    </div>
                    <div className="lb-podium-3-block mt-2 h-10 w-full rounded-t-xl border border-amber-600/40 bg-amber-700/20" />
                  </div>
                )}
              </div>
            </section>

            {/* Ranks 4..10 */}
            {restRanks.length > 0 && (
              <section className="mt-8 grid gap-2.5">
                {restRanks.map((entry) => (
                  <div
                    key={entry.rank}
                    className={`lb-row-item lb-row-${entry.rank} relative flex items-center justify-between overflow-hidden rounded-xl border border-border/80 bg-[#0d182d]/90 px-5 py-3.5`}
                    style={{ willChange: "transform, opacity" }}
                  >
                    <div className="lb-cyan-flash pointer-events-none absolute inset-0 bg-[#22C5E8]/25" />
                    <div className="flex min-w-0 items-center gap-4">
                      <span className="lb-inner display w-10 text-xl font-bold text-[#22C5E8]">
                        #{entry.rank}
                      </span>
                      <span dir="auto" className="lb-inner truncate text-lg font-semibold sm:text-xl">
                        {entry.name}
                      </span>
                    </div>
                    <span className="lb-inner display text-xl font-bold text-[#7ED321]">
                      <span className="lb-score-val">0</span>{" "}
                      <span className="text-xs font-normal text-muted-foreground">pts</span>
                    </span>
                  </div>
                ))}
              </section>
            )}
          </>
        )}
      </main>
    </div>
  );
}

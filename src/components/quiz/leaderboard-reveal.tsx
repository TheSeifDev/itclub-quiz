import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { SplitText } from "gsap/SplitText";
import {
  Award,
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

function createAudioEngine() {
  let ctx: AudioContext | null = null;

  function ensureCtx(): AudioContext | null {
    if (typeof window === "undefined") return null;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!ctx || ctx.state === "closed") {
      ctx = new AudioCtx();
    }
    if (ctx.state === "suspended") {
      void ctx.resume();
    }
    return ctx;
  }

  function noiseBurst(c: AudioContext, duration: number, freqStart: number, freqEnd: number, vol: number) {
    const bufferSize = Math.floor(c.sampleRate * duration);
    const buffer = c.createBuffer(1, bufferSize, c.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const src = c.createBufferSource();
    src.buffer = buffer;

    const filter = c.createBiquadFilter();
    filter.type = "bandpass";
    filter.Q.value = 1.8;
    filter.frequency.setValueAtTime(freqStart, c.currentTime);
    filter.frequency.exponentialRampToValueAtTime(freqEnd, c.currentTime + duration);

    const gain = c.createGain();
    gain.gain.setValueAtTime(vol, c.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, c.currentTime + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(c.destination);
    src.start();
    src.stop(c.currentTime + duration);
  }

  function note(
    c: AudioContext,
    freq: number,
    delay: number,
    duration: number,
    type: OscillatorType,
    vol: number,
    endFreq?: number,
  ) {
    const start = c.currentTime + delay;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (endFreq) {
      osc.frequency.exponentialRampToValueAtTime(endFreq, start + duration);
    }
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(vol, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(start);
    osc.stop(start + duration + 0.02);
  }

  return {
    play(enabled: boolean, kind: "row" | "bronze" | "silver" | "suspense" | "gold", rank = 10) {
      if (!enabled) return;
      const c = ensureCtx();
      if (!c) return;
      try {
        if (kind === "row") {
          // Subtle whoosh + rising bell chime pitch as rank nears 4
          const pitchBoost = (10 - Math.min(10, Math.max(4, rank))) * 36;
          noiseBurst(c, 0.18, 400, 1600, 0.045);
          note(c, 520 + pitchBoost, 0.02, 0.28, "triangle", 0.09);
          note(c, (520 + pitchBoost) * 1.5, 0.05, 0.25, "sine", 0.05);
        } else if (kind === "bronze") {
          // Deep impact + warm copper chord
          note(c, 130, 0, 0.35, "sine", 0.18, 46);
          noiseBurst(c, 0.22, 300, 1200, 0.05);
          note(c, 329.63, 0.05, 0.55, "triangle", 0.09);
          note(c, 415.3, 0.12, 0.55, "triangle", 0.08);
          note(c, 493.88, 0.19, 0.65, "sine", 0.08);
        } else if (kind === "silver") {
          // Brushed metallic sweep + crystalline chord
          noiseBurst(c, 0.35, 700, 3400, 0.06);
          note(c, 150, 0.05, 0.3, "sine", 0.16, 55);
          note(c, 440, 0.06, 0.6, "triangle", 0.09);
          note(c, 554.37, 0.12, 0.6, "triangle", 0.09);
          note(c, 659.25, 0.18, 0.7, "sine", 0.09);
          note(c, 880, 0.24, 0.75, "sine", 0.06);
        } else if (kind === "suspense") {
          // Heartbeat sub pulses + rising tension sweep
          [0, 0.45, 0.9, 1.3].forEach((t, idx) => {
            note(c, 75 + idx * 8, t, 0.24, "sine", 0.16, 42);
          });
          note(c, 110, 0, 1.85, "sawtooth", 0.035, 290);
          noiseBurst(c, 1.75, 220, 1800, 0.035);
        } else {
          // Stadium boom + triumphant major-9th fanfare + sparkle cascade
          note(c, 110, 0, 0.55, "sine", 0.25, 36);
          noiseBurst(c, 0.45, 500, 4200, 0.07);
          const fanfare = [
            { f: 523.25, d: 0.02, len: 0.85 },
            { f: 659.25, d: 0.1, len: 0.85 },
            { f: 783.99, d: 0.18, len: 0.9 },
            { f: 1046.5, d: 0.28, len: 1.15 },
            { f: 1174.66, d: 0.38, len: 1.15 },
          ];
          fanfare.forEach(({ f, d, len }) => {
            note(c, f, d, len, "triangle", 0.11);
            note(c, f * 0.5, d, len, "sawtooth", 0.03);
          });
          // High sparkle chimes
          [1567.98, 2093.0, 2637.02].forEach((f, idx) => {
            note(c, f, 0.45 + idx * 0.09, 0.5, "sine", 0.045);
          });
        }
      } catch {
        // Ignore Web Audio errors on restricted devices
      }
    },
    close() {
      if (ctx && ctx.state !== "closed") {
        void ctx.close();
        ctx = null;
      }
    },
  };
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
  const audioRef = useRef<ReturnType<typeof createAudioEngine> | null>(null);

  useEffect(() => {
    audioRef.current = createAudioEngine();
    return () => {
      audioRef.current?.close();
    };
  }, []);

  const sorted = useMemo(
    () => [...leaders].sort((a, b) => a.rank - b.rank).slice(0, 10),
    [leaders],
  );
  const total = sorted.length;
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

  useEffect(() => {
    if (!autoPlay || isComplete || total === 0) return;
    const nextEntry = revealOrder[revealedCount];
    const delayMs =
      revealedCount === 0
        ? 450
        : nextEntry?.rank === 1
          ? 2500
          : nextEntry?.rank && nextEntry.rank <= 3
            ? 1950
            : 1150;
    const timer = setTimeout(() => {
      revealNext();
    }, delayMs);
    return () => clearTimeout(timer);
  }, [autoPlay, isComplete, revealedCount, revealOrder, revealNext, total]);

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
<<<<<<< HEAD
        ".lb-row-item, .lb-podium-3, .lb-podium-2, .lb-podium-1, .lb-podium-1-block, .lb-podium-2-block, .lb-podium-3-block",
        { autoAlpha: 0 },
      );
      gsap.set(
        ".lb-stage-dim, .lb-spotlight, .lb-suspense, .lb-crown, .lb-glint, .lb-silver-sweep, .lb-ember, .lb-confetti-left, .lb-confetti-right",
        { autoAlpha: 0 },
      );
=======
        ".lb-row-item, .lb-podium-3, .lb-podium-3-block, .lb-podium-2, .lb-podium-2-block, .lb-podium-1, .lb-podium-1-block",
        { autoAlpha: 0 },
      );
      gsap.set(".lb-stage-dim, .lb-spotlight, .lb-suspense, .lb-crown", { autoAlpha: 0 });
>>>>>>> 6f5520ffca7a8b284e1b2114fbc73eccee923b54
      gsap.set(".lb-rays", { autoAlpha: 0, rotation: 0 });
    },
    { scope: stageRef, dependencies: [replayNonce, total], revertOnUpdate: true },
  );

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
        audioRef.current?.play(soundOn, "row", rank);
        const rowSel = `.lb-row-${rank}`;
        const fromX = rank % 2 === 0 ? -90 : 90;
        if (reduced) {
          tl.fromTo(rowSel, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.35 });
        } else {
          tl.fromTo(
            rowSel,
            { autoAlpha: 0, x: fromX, scale: 0.94 },
            { autoAlpha: 1, x: 0, scale: 1, duration: 0.55, ease: "power3.out" },
          );
          tl.fromTo(
            `${rowSel} .lb-cyan-flash`,
            { autoAlpha: 0.85 },
            { autoAlpha: 0, duration: 0.55, ease: "power2.out" },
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
        audioRef.current?.play(soundOn, "bronze");
        if (reduced) {
          tl.fromTo(".lb-podium-3, .lb-podium-3-block", { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.4 });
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
              y: -44,
              scale: 1.2,
              duration: 1.1,
              stagger: { each: 0.08, from: "random" },
              ease: "power1.out",
            },
            "<0.25",
          ).to(".lb-ember", { autoAlpha: 0, duration: 0.4 });
        }
        animateScore(".lb-podium-3 .lb-score-val", entry.score, 0.95);
      } else if (rank === 2) {
        audioRef.current?.play(soundOn, "silver");
        if (reduced) {
          tl.fromTo(".lb-podium-2, .lb-podium-2-block", { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.4 });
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
            { autoAlpha: 1, scale: 1.25, duration: 0.35, stagger: 0.1, yoyo: true, repeat: 1 },
            "<0.1",
          );
        }
        animateScore(".lb-podium-2 .lb-score-val", entry.score, 0.95);
      } else if (rank === 1) {
        if (reduced) {
          audioRef.current?.play(soundOn, "gold");
          tl.fromTo(".lb-podium-1, .lb-podium-1-block", { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.5 });
          tl.fromTo(".lb-crown", { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.4 }, "<");
          animateScore(".lb-podium-1 .lb-score-val", entry.score, 0.4);
          return;
        }

        audioRef.current?.play(soundOn, "suspense");
        tl.to(".lb-stage-dim", { autoAlpha: 0.78, duration: 0.45, ease: "power2.out" })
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
            scale: 1.15,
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
          .add(() => audioRef.current?.play(soundOn, "gold"))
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

        tl.fromTo(
          ".lb-confetti-left",
          { autoAlpha: 1, x: -40, y: 20, rotation: 0, scale: 0.7 },
          {
            autoAlpha: 0,
            x: 210,
            y: -170,
            rotation: 340,
            scale: 1.15,
            duration: 1.4,
            stagger: { each: 0.04, from: "random" },
            ease: "power2.out",
          },
          "<",
        ).fromTo(
          ".lb-confetti-right",
          { autoAlpha: 1, x: 40, y: 20, rotation: 0, scale: 0.7 },
          {
            autoAlpha: 0,
            x: -210,
            y: -170,
            rotation: -340,
            scale: 1.15,
            duration: 1.4,
            stagger: { each: 0.04, from: "random" },
            ease: "power2.out",
          },
          "<",
        );

        tl.to(".lb-rays", { autoAlpha: 0.55, duration: 0.6 }, "<0.2").add(() => {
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
      className="relative min-h-screen overflow-hidden bg-[#050a14] text-foreground select-none"
    >
      {/* Ambient Arena Stage Lighting */}
      <div
        className="pointer-events-none fixed inset-0 z-0"
        style={{
          background:
            "radial-gradient(ellipse 75% 50% at 50% 0%, rgba(34,197,232,0.16) 0%, rgba(126,211,33,0.05) 40%, transparent 72%), radial-gradient(circle at 50% 42%, rgba(250,204,21,0.06) 0%, transparent 55%)",
        }}
      />
      {/* Subtle perspective floor grid */}
      <div
        className="pointer-events-none fixed inset-x-0 bottom-0 z-0 h-56 opacity-25"
        style={{
          backgroundImage:
            "linear-gradient(to right, rgba(34,197,232,0.2) 1px, transparent 1px), linear-gradient(to bottom, rgba(34,197,232,0.2) 1px, transparent 1px)",
          backgroundSize: "48px 32px",
          maskImage: "linear-gradient(to top, black 0%, transparent 100%)",
        }}
      />

      {/* Stage dim & spotlight cone for #1 */}
      <div className="lb-stage-dim pointer-events-none fixed inset-0 z-20 bg-black" />
      <div
        className="lb-spotlight pointer-events-none fixed inset-x-0 top-0 z-25 mx-auto h-[74vh] w-[min(760px,95vw)]"
        style={{
          background:
            "conic-gradient(from 180deg at 50% 0%, rgba(34,197,232,0) 150deg, rgba(250,204,21,0.24) 172deg, rgba(250,204,21,0.38) 180deg, rgba(250,204,21,0.24) 188deg, rgba(34,197,232,0) 210deg)",
          filter: "blur(6px)",
        }}
      />

      {/* Suspense "?" silhouette */}
      <div className="lb-suspense pointer-events-none fixed inset-0 z-30 flex flex-col items-center justify-center">
        <div className="flex size-40 items-center justify-center rounded-full border-2 border-amber-400/80 bg-amber-400/10 text-8xl font-bold text-amber-300 shadow-[0_0_90px_rgba(250,204,21,0.5)]">
          ?
        </div>
        <p className="mt-5 text-base font-semibold tracking-[0.28em] text-amber-300 uppercase">
          1st Place Incoming
        </p>
      </div>

      {/* Broadcast Header & Controls */}
      <header className="relative z-40 mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 pt-6 pb-4">
        <div>
          <div className="eyebrow flex items-center gap-2 text-[#22C5E8]">
            <span className="inline-block size-2 rounded-full bg-[#7ED321] shadow-[0_0_8px_#7ED321]" />
            {subtitle ?? "IT CLUB QUIZ NIGHT"}
          </div>
          <h1 className="display mt-1 text-3xl font-bold tracking-tight sm:text-5xl">{title}</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-white/10 bg-[#0b1426]/80 p-2 backdrop-blur-md">
          <Button
            size="sm"
            onClick={revealNext}
            disabled={isComplete || total === 0}
            className="bg-[#22C5E8] font-semibold text-[#06111e] hover:bg-[#22C5E8]/90"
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
            variant={soundOn ? "default" : "outline"}
            onClick={() => setSoundOn((s) => !s)}
            title="Toggle sound effects"
          >
            {soundOn ? <Volume2 className="size-4" /> : <VolumeX className="size-4" />}
          </Button>
          <Button size="sm" variant="outline" onClick={() => void toggleFullscreen()} title="Fullscreen (F)">
            {isFullscreen ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
          </Button>
          {isComplete && onRelease && (
            <Button
              size="sm"
              disabled={released || releasing}
              onClick={() => void onRelease()}
              className="bg-[#7ED321] font-semibold text-[#06111e] hover:bg-[#7ED321]/90"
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

      <main className="relative z-10 mx-auto max-w-6xl px-6 pb-20">
        {total === 0 ? (
          <div className="flex min-h-[55vh] flex-col items-center justify-center text-center">
            <p className="text-xl text-muted-foreground">No players in this leaderboard yet.</p>
          </div>
        ) : (
          <>
            {revealedCount === 0 && (
              <div className="flex min-h-[26vh] flex-col items-center justify-center text-center">
                <Sparkles className="mb-3 size-9 animate-pulse text-[#22C5E8]" />
                <p className="display text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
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
                      className="lb-podium-2 relative w-full overflow-hidden rounded-2xl border border-slate-300/50 p-6 text-center shadow-[0_20px_50px_rgba(148,163,184,0.2)]"
                      style={{
                        background:
                          "linear-gradient(145deg, #1f2b3d 0%, #475569 48%, #162030 100%)",
                        willChange: "transform, opacity",
                      }}
                    >
                      <div
                        className="lb-silver-sweep pointer-events-none absolute inset-y-0 left-0 w-1/3"
                        style={{
                          background:
                            "linear-gradient(110deg, transparent 0%, rgba(255,255,255,0.48) 50%, transparent 100%)",
                        }}
                      />
                      <span className="lb-glint pointer-events-none absolute top-3 right-4 text-slate-200">
                        ✦
                      </span>
                      <span className="lb-glint pointer-events-none absolute bottom-4 left-4 text-slate-200">
                        ✦
                      </span>
                      <div className="inline-flex items-center gap-1.5 rounded-full border border-slate-300/40 bg-slate-200/15 px-3 py-0.5 text-xs font-semibold tracking-widest text-slate-100 uppercase">
                        <Award className="size-3.5" /> 2nd Place
                      </div>
                      <h2
                        dir="auto"
                        className="mt-3 line-clamp-2 text-2xl leading-snug font-bold text-white sm:text-3xl"
                      >
                        {rank2.name}
                      </h2>
                      <p className="display mt-3 text-3xl font-extrabold text-[#22C5E8]">
                        <span className="lb-score-val">0</span>{" "}
                        <span className="text-sm font-normal text-slate-200">pts</span>
                      </p>
                    </div>
                    <div
                      className="lb-podium-2-block mt-2 flex h-20 w-full items-center justify-center rounded-t-xl border-x border-t-2 border-slate-300/45"
                      style={{
                        background:
                          "linear-gradient(180deg, rgba(148,163,184,0.28) 0%, rgba(15,23,42,0.75) 100%)",
                      }}
                    >
                      <span className="display text-4xl font-black text-slate-300/45">2</span>
                    </div>
                  </div>
                )}
              </div>

              {/* 1st Place (Gold) - Center */}
              <div className="order-1 md:order-2">
                {rank1 && (
                  <div className="relative flex flex-col items-center">
                    <div
                      className="lb-rays pointer-events-none absolute -top-14 z-0 size-96 rounded-full"
                      style={{
                        background:
                          "repeating-conic-gradient(from 0deg, rgba(250,204,21,0.3) 0deg 10deg, transparent 10deg 26deg)",
                        filter: "blur(5px)",
                        willChange: "transform, opacity",
                      }}
                    />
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
                        <Crown className="size-14 text-amber-300 drop-shadow-[0_0_24px_rgba(250,204,21,0.9)]" />
                      </div>
                      <div
                        className="lb-podium-1 relative w-full overflow-hidden rounded-2xl border-2 border-amber-300/90 p-7 text-center shadow-[0_0_75px_rgba(250,204,21,0.4)]"
                        style={{
                          background:
                            "linear-gradient(145deg, #2d2007 0%, #5c400b 48%, #1a1305 100%)",
                          willChange: "transform, opacity",
                        }}
                      >
                        <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-300/50 bg-amber-300/15 px-3.5 py-0.5 text-xs font-bold tracking-widest text-amber-200 uppercase">
                          Champion · 1st Place
                        </div>
                        <h2
                          dir="auto"
                          className="lb-winner-name mt-3 text-3xl leading-snug font-extrabold text-white sm:text-5xl"
                        >
                          {rank1.name}
                        </h2>
                        <p className="display mt-4 text-4xl font-black text-[#7ED321] sm:text-5xl">
                          <span className="lb-score-val">0</span>{" "}
                          <span className="text-base font-normal text-amber-200">pts</span>
                        </p>
                      </div>
                    </div>
                    <div
                      className="lb-podium-1-block relative z-10 mt-2 flex h-28 w-full items-center justify-center rounded-t-xl border-x border-t-2 border-amber-300/60"
                      style={{
                        background:
                          "linear-gradient(180deg, rgba(250,204,21,0.3) 0%, rgba(23,18,6,0.8) 100%)",
                      }}
                    >
                      <span className="display text-5xl font-black text-amber-300/55">1</span>
                    </div>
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
                      className="lb-podium-3 relative w-full rounded-2xl border border-amber-600/70 p-6 text-center shadow-[0_18px_45px_rgba(180,83,9,0.28)]"
                      style={{
                        background:
                          "linear-gradient(145deg, #2a170b 0%, #613215 50%, #201007 100%)",
                        willChange: "transform, opacity",
                      }}
                    >
                      <span className="absolute top-2.5 left-2.5 size-2 rounded-full bg-amber-400/70" />
                      <span className="absolute top-2.5 right-2.5 size-2 rounded-full bg-amber-400/70" />
                      <span className="absolute bottom-2.5 left-2.5 size-2 rounded-full bg-amber-400/70" />
                      <span className="absolute bottom-2.5 right-2.5 size-2 rounded-full bg-amber-400/70" />

                      <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/40 bg-amber-500/15 px-3 py-0.5 text-xs font-semibold tracking-widest text-amber-200 uppercase">
                        <Award className="size-3.5" /> 3rd Place
                      </div>
                      <h2
                        dir="auto"
                        className="mt-3 line-clamp-2 text-2xl leading-snug font-bold text-white sm:text-3xl"
                      >
                        {rank3.name}
                      </h2>
                      <p className="display mt-3 text-3xl font-extrabold text-[#22C5E8]">
                        <span className="lb-score-val">0</span>{" "}
                        <span className="text-sm font-normal text-amber-200">pts</span>
                      </p>
                    </div>
                    <div
                      className="lb-podium-3-block mt-2 flex h-14 w-full items-center justify-center rounded-t-xl border-x border-t-2 border-amber-500/45"
                      style={{
                        background:
                          "linear-gradient(180deg, rgba(217,119,6,0.28) 0%, rgba(28,16,8,0.8) 100%)",
                      }}
                    >
                      <span className="display text-3xl font-black text-amber-400/50">3</span>
                    </div>
                  </div>
                )}
              </div>
            </section>

            {/* Ranks 4..10 */}
            {restRanks.length > 0 && (
              <section className="mt-8 grid gap-3">
                {restRanks.map((entry) => (
                  <div
                    key={entry.rank}
                    className={`lb-row-item lb-row-${entry.rank} relative flex items-center justify-between overflow-hidden rounded-xl border border-white/10 bg-[#0b1528]/90 px-5 py-3.5 shadow-lg`}
                    style={{ willChange: "transform, opacity" }}
                  >
                    <div className="absolute inset-y-0 left-0 w-1 bg-[#22C5E8]" />
                    <div className="lb-cyan-flash pointer-events-none absolute inset-0 bg-[#22C5E8]/25" />
                    <div className="flex min-w-0 items-center gap-4">
                      <span className="lb-inner display flex h-9 min-w-11 items-center justify-center rounded-lg border border-[#22C5E8]/30 bg-[#22C5E8]/10 px-2.5 text-lg font-bold text-[#22C5E8]">
                        #{entry.rank}
                      </span>
                      <span dir="auto" className="lb-inner truncate text-lg font-semibold sm:text-2xl">
                        {entry.name}
                      </span>
                    </div>
                    <span className="lb-inner display rounded-lg bg-[#7ED321]/10 px-3 py-1 text-xl font-bold text-[#7ED321] sm:text-2xl">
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

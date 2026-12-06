import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Volume2, VolumeX, X } from "lucide-react";
import { soundController } from "@/lib/soundController";
import { Button } from "@/components/ui/button";

export function useSoundController() {
  return useSyncExternalStore(
    soundController.subscribe,
    soundController.getSnapshot,
    soundController.getSnapshot,
  );
}

export function SoundCornerToggle() {
  const { muted, volume } = useSoundController();

  return (
    <div className="fixed right-4 bottom-4 z-50 flex items-center gap-2 rounded-full border border-white/15 bg-[#091324]/90 px-3 py-1.5 shadow-xl backdrop-blur-md">
      <button
        type="button"
        onClick={() => {
          soundController.preloadAudio();
          soundController.toggleMuted();
        }}
        aria-label={muted ? "Unmute sound effects" : "Mute sound effects"}
        title={muted ? "Unmute sound" : "Mute sound"}
        className="flex size-7 items-center justify-center rounded-full text-foreground transition-colors hover:bg-white/10"
      >
        {muted || volume === 0 ? (
          <VolumeX className="size-4 text-muted-foreground" />
        ) : (
          <Volume2 className="size-4 text-[#22C5E8]" />
        )}
      </button>
      <input
        type="range"
        min={0}
        max={1}
        step={0.05}
        value={muted ? 0 : volume}
        aria-label="Sound effects volume"
        onChange={(e) => {
          soundController.preloadAudio();
          soundController.setVolume(Number(e.target.value));
        }}
        className="h-1.5 w-16 cursor-pointer accent-[#22C5E8]"
      />
    </div>
  );
}

export function AnswerVideoModal({ onDone }: { onDone?: () => void }) {
  const { activeAnswerVideo, muted, volume } = useSoundController();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hasAdvancedRef = useRef(false);
  const [needsTap, setNeedsTap] = useState(false);

  useEffect(() => {
    hasAdvancedRef.current = false;
    if (!activeAnswerVideo) {
      setNeedsTap(false);
      return;
    }
    const video = videoRef.current;
    if (!video) return;
    video.volume = volume;
    video.muted = muted;
    const p = video.play();
    if (p && typeof p.catch === "function") {
      p.catch(() => {
        setNeedsTap(true);
      });
    }
  }, [activeAnswerVideo, muted, volume]);

  if (!activeAnswerVideo) return null;

  const isCorrect = activeAnswerVideo.isCorrect;
  const accentText = isCorrect ? "text-[#7ED321]" : "text-destructive";
  const accentBorder = isCorrect ? "border-[#7ED321]/60" : "border-destructive/60";
  const accentGlow = isCorrect
    ? "shadow-[0_0_60px_rgba(126,211,33,0.35)]"
    : "shadow-[0_0_60px_rgba(239,68,68,0.35)]";

  function finish() {
    if (hasAdvancedRef.current) return;
    hasAdvancedRef.current = true;
    soundController.dismissAnswerVideo();
    onDone?.();
  }

  return (
    <div
      key={activeAnswerVideo.id}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={isCorrect ? "Correct answer reaction" : "Wrong answer reaction"}
    >
      <div
        className={[
          "animate-in zoom-in-95 fade-in duration-200 relative w-full max-w-[92vw] overflow-hidden rounded-2xl border bg-[#0b1322] p-3 sm:max-w-md md:max-w-lg",
          accentBorder,
          accentGlow,
        ].join(" ")}
      >
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className={`eyebrow ${accentText}`}>
            {isCorrect ? "CORRECT ANSWER" : "WRONG ANSWER"}
          </span>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={finish}
            className="h-7 px-2.5 text-xs"
          >
            <X className="size-3.5" />
            Skip / Close
          </Button>
        </div>

        <div className="relative overflow-hidden rounded-xl bg-black">
          <video
            ref={videoRef}
            src={activeAnswerVideo.videoUrl}
            autoPlay
            playsInline
            muted={muted}
            onEnded={finish}
            onError={finish}
            className="max-h-[68vh] w-full object-contain"
          />
          {needsTap && (
            <button
              type="button"
              onClick={() => {
                const v = videoRef.current;
                if (!v) return;
                v.muted = false;
                v.volume = volume;
                void v.play().then(() => setNeedsTap(false));
              }}
              className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/70 text-white"
            >
              <Volume2 className="size-10 text-[#22C5E8]" />
              <span className="text-sm font-semibold">Tap to unmute & play</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

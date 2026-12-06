import { useSyncExternalStore } from "react";
import { Volume2, VolumeX } from "lucide-react";
import { soundController } from "@/lib/soundController";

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

export function MemeStickerOverlay() {
  const { activeReaction } = useSoundController();
  if (!activeReaction) return null;

  return (
    <div
      key={activeReaction.id}
      className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center p-4"
      aria-live="polite"
    >
      <div
        className={[
          "animate-in zoom-in-75 fade-in duration-200 flex flex-col items-center gap-2 rounded-3xl border px-6 py-4 shadow-2xl backdrop-blur-md",
          activeReaction.isCorrect
            ? "border-[#7ED321]/70 bg-[#0b1f16]/90 shadow-[0_0_55px_rgba(126,211,33,0.35)]"
            : "border-destructive/70 bg-[#240d12]/90 shadow-[0_0_55px_rgba(239,68,68,0.35)]",
        ].join(" ")}
      >
        <img
          src={activeReaction.stickerUrl}
          alt={activeReaction.label}
          className="size-36 object-contain drop-shadow-lg sm:size-44"
        />
        <span
          className={[
            "display text-sm font-bold tracking-widest uppercase",
            activeReaction.isCorrect ? "text-[#7ED321]" : "text-red-300",
          ].join(" ")}
        >
          {activeReaction.label}
        </span>
      </div>
    </div>
  );
}

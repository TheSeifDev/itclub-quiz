export type ReactionItem = {
  audioUrl: string;
  stickerUrl: string;
  label: string;
};

export type ActiveStickerReaction = {
  id: number;
  isCorrect: boolean;
  stickerUrl: string;
  label: string;
};

export type ActiveWrongVideo = {
  id: number;
  videoUrl: string;
};

export type SoundControllerSnapshot = {
  muted: boolean;
  volume: number;
  currentRank: number;
  activeReaction: ActiveStickerReaction | null;
  activeWrongVideo: ActiveWrongVideo | null;
};

const CORRECT_POOL: ReactionItem[] = [
  { audioUrl: "/audio/correct/1.mp3", stickerUrl: "/stickers/correct/1.webp", label: "WOW!" },
  { audioUrl: "/audio/correct/2.mp3", stickerUrl: "/stickers/correct/2.webp", label: "MLG PRO!" },
  { audioUrl: "/audio/correct/3.mp3", stickerUrl: "/stickers/correct/3.webp", label: "+COIN!" },
  { audioUrl: "/audio/correct/4.mp3", stickerUrl: "/stickers/correct/4.webp", label: "YIPPEE!" },
  { audioUrl: "/audio/correct/5.mp3", stickerUrl: "/stickers/correct/5.webp", label: "TA-DA!" },
];

const WRONG_POOL: ReactionItem[] = [
  { audioUrl: "/audio/wrong/1.mp3", stickerUrl: "/stickers/wrong/1.webp", label: "BRUH..." },
  { audioUrl: "/audio/wrong/2.mp3", stickerUrl: "/stickers/wrong/2.webp", label: "EMOTIONAL DAMAGE" },
  { audioUrl: "/audio/wrong/3.mp3", stickerUrl: "/stickers/wrong/3.webp", label: "SYSTEM ERROR" },
  { audioUrl: "/audio/wrong/4.mp3", stickerUrl: "/stickers/wrong/4.webp", label: "SAD TROMBONE" },
  { audioUrl: "/audio/wrong/5.mp3", stickerUrl: "/stickers/wrong/5.webp", label: "OH NO!" },
];

const RANK_URLS = Array.from({ length: 10 }, (_, idx) => `/audio/ranks/${idx + 1}.mp3`);
const WRONG_VIDEO_POOL = Array.from({ length: 5 }, (_, idx) => `/videos/wrong/${idx + 1}.mp4`);

class SoundController {
  private currentRank = 10;
  private lastCorrectIndex = -1;
  private lastWrongIndex = -1;
  private lastWrongVideoIndex = -1;
  private muted = false;
  private volume = 0.85;
  private currentAudio: HTMLAudioElement | null = null;
  private activeReaction: ActiveStickerReaction | null = null;
  private activeWrongVideo: ActiveWrongVideo | null = null;
  private reactionSeq = 0;
  private preloaded = false;
  private audioCache = new Map<string, HTMLAudioElement>();
  private listeners = new Set<() => void>();
  private fallbackTimer: ReturnType<typeof setTimeout> | null = null;
  private snapshot: SoundControllerSnapshot = {
    muted: false,
    volume: 0.85,
    currentRank: 10,
    activeReaction: null,
    activeWrongVideo: null,
  };

  private emit() {
    this.snapshot = {
      muted: this.muted,
      volume: this.volume,
      currentRank: this.currentRank,
      activeReaction: this.activeReaction,
      activeWrongVideo: this.activeWrongVideo,
    };
    for (const listener of this.listeners) {
      listener();
    }
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = (): SoundControllerSnapshot => this.snapshot;

  getCurrentRank = () => this.currentRank;
  isMuted = () => this.muted;
  getVolume = () => this.volume;

  setMuted(muted: boolean) {
    this.muted = muted;
    if (this.currentAudio) {
      this.currentAudio.muted = muted;
    }
    this.emit();
  }

  toggleMuted() {
    this.setMuted(!this.muted);
  }

  setVolume(volume: number) {
    const clamped = Math.max(0, Math.min(1, volume));
    this.volume = clamped;
    if (clamped > 0 && this.muted) {
      this.muted = false;
    }
    if (this.currentAudio) {
      this.currentAudio.volume = clamped;
      this.currentAudio.muted = this.muted;
    }
    this.emit();
  }

  preloadAudio() {
    if (this.preloaded || typeof Audio === "undefined") return;
    this.preloaded = true;
    const allUrls = [
      ...RANK_URLS,
      ...CORRECT_POOL.map((i) => i.audioUrl),
      ...WRONG_POOL.map((i) => i.audioUrl),
    ];
    for (const url of allUrls) {
      if (this.audioCache.has(url)) continue;
      try {
        const audio = new Audio(url);
        audio.preload = "auto";
        audio.load();
        this.audioCache.set(url, audio);
      } catch {
        // Ignore preload errors in non-browser environments
      }
    }
  }

  stopCurrentAudio() {
    if (this.fallbackTimer) {
      clearTimeout(this.fallbackTimer);
      this.fallbackTimer = null;
    }
    if (this.currentAudio) {
      this.currentAudio.onended = null;
      this.currentAudio.onerror = null;
      this.currentAudio.pause();
      this.currentAudio.currentTime = 0;
      this.currentAudio = null;
    }
    if (this.activeReaction || this.activeWrongVideo) {
      this.activeReaction = null;
      this.activeWrongVideo = null;
      this.emit();
    }
  }

  triggerWrongAnswerVideo(): ActiveWrongVideo {
    this.stopCurrentAudio();
    let idx = Math.floor(Math.random() * WRONG_VIDEO_POOL.length);
    if (WRONG_VIDEO_POOL.length > 1 && idx === this.lastWrongVideoIndex) {
      idx =
        (idx + 1 + Math.floor(Math.random() * (WRONG_VIDEO_POOL.length - 1))) %
        WRONG_VIDEO_POOL.length;
    }
    this.lastWrongVideoIndex = idx;
    const video: ActiveWrongVideo = {
      id: ++this.reactionSeq,
      videoUrl: WRONG_VIDEO_POOL[idx]!,
    };
    this.activeWrongVideo = video;
    this.emit();
    return video;
  }

  dismissWrongAnswerVideo() {
    if (this.activeWrongVideo) {
      this.activeWrongVideo = null;
      this.emit();
    }
  }

  resetRankCountdown(startRank = 10) {
    this.stopCurrentAudio();
    this.currentRank = Math.max(1, Math.min(10, startRank));
    this.emit();
  }

  revealNextRank(rankOverride?: number): number | null {
    const rankToPlay = rankOverride ?? this.currentRank;
    if (rankToPlay < 1 || rankToPlay > 10) return null;

    this.preloadAudio();
    this.stopCurrentAudio();
    this.currentRank = Math.max(0, rankToPlay - 1);
    this.emit();

    this.playUrl(`/audio/ranks/${rankToPlay}.mp3`);
    return rankToPlay;
  }

  triggerAnswerReaction(isCorrect: boolean): ActiveStickerReaction {
    this.preloadAudio();
    this.stopCurrentAudio();

    const pool = isCorrect ? CORRECT_POOL : WRONG_POOL;
    const lastIdx = isCorrect ? this.lastCorrectIndex : this.lastWrongIndex;

    let idx = Math.floor(Math.random() * pool.length);
    if (pool.length > 1 && idx === lastIdx) {
      idx = (idx + 1 + Math.floor(Math.random() * (pool.length - 1))) % pool.length;
    }

    if (isCorrect) this.lastCorrectIndex = idx;
    else this.lastWrongIndex = idx;

    const item = pool[idx]!;
    const reaction: ActiveStickerReaction = {
      id: ++this.reactionSeq,
      isCorrect,
      stickerUrl: item.stickerUrl,
      label: item.label,
    };

    this.activeReaction = reaction;
    this.emit();

    const clearReaction = () => {
      if (this.fallbackTimer) {
        clearTimeout(this.fallbackTimer);
        this.fallbackTimer = null;
      }
      if (this.activeReaction?.id === reaction.id) {
        this.activeReaction = null;
        this.emit();
      }
    };

    const started = this.playUrl(item.audioUrl, clearReaction);
    // Fallback dismissal if audio is muted/blocked or very short
    this.fallbackTimer = setTimeout(clearReaction, started ? 4500 : 1200);

    return reaction;
  }

  private playUrl(url: string, onDone?: () => void): boolean {
    if (typeof Audio === "undefined") return false;
    try {
      const audio = new Audio(url);
      audio.volume = this.volume;
      audio.muted = this.muted;
      audio.onended = () => {
        if (this.currentAudio === audio) {
          this.currentAudio = null;
        }
        onDone?.();
      };
      audio.onerror = () => {
        if (this.currentAudio === audio) {
          this.currentAudio = null;
        }
        onDone?.();
      };
      this.currentAudio = audio;
      const playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === "function") {
        playPromise.catch(() => {
          // Browser autoplay block: still clean up gracefully
          onDone?.();
        });
      }
      return true;
    } catch {
      onDone?.();
      return false;
    }
  }
}

export const soundController = new SoundController();

export type ActiveAnswerVideo = {
  id: number;
  isCorrect: boolean;
  videoUrl: string;
};

export type SoundControllerSnapshot = {
  muted: boolean;
  volume: number;
  currentRank: number;
  activeAnswerVideo: ActiveAnswerVideo | null;
};

const RANK_URLS = Array.from({ length: 10 }, (_, idx) => `/audio/ranks/${idx + 1}.mp3`);
const WRONG_VIDEO_POOL = Array.from({ length: 5 }, (_, idx) => `/videos/wrong/${idx + 1}.mp4`);
const CORRECT_VIDEO_POOL = Array.from({ length: 5 }, (_, idx) => `/videos/correct/${idx + 1}.mp4`);

class SoundController {
  private currentRank = 10;
  private lastWrongVideoIndex = -1;
  private lastCorrectVideoIndex = -1;
  private muted = false;
  private volume = 0.85;
  private currentAudio: HTMLAudioElement | null = null;
  private activeAnswerVideo: ActiveAnswerVideo | null = null;
  private videoSeq = 0;
  private preloaded = false;
  private audioCache = new Map<string, HTMLAudioElement>();
  private listeners = new Set<() => void>();
  private snapshot: SoundControllerSnapshot = {
    muted: false,
    volume: 0.85,
    currentRank: 10,
    activeAnswerVideo: null,
  };

  private emit() {
    this.snapshot = {
      muted: this.muted,
      volume: this.volume,
      currentRank: this.currentRank,
      activeAnswerVideo: this.activeAnswerVideo,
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
    for (const url of RANK_URLS) {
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
    if (this.currentAudio) {
      this.currentAudio.onended = null;
      this.currentAudio.onerror = null;
      this.currentAudio.pause();
      this.currentAudio.currentTime = 0;
      this.currentAudio = null;
    }
    if (this.activeAnswerVideo) {
      this.activeAnswerVideo = null;
      this.emit();
    }
  }

  private pickVideoIndex(pool: string[], lastIndex: number): number {
    let idx = Math.floor(Math.random() * pool.length);
    if (pool.length > 1 && idx === lastIndex) {
      idx = (idx + 1 + Math.floor(Math.random() * (pool.length - 1))) % pool.length;
    }
    return idx;
  }

  private triggerAnswerVideo(isCorrect: boolean): ActiveAnswerVideo {
    this.stopCurrentAudio();
    const pool = isCorrect ? CORRECT_VIDEO_POOL : WRONG_VIDEO_POOL;
    const lastIndex = isCorrect ? this.lastCorrectVideoIndex : this.lastWrongVideoIndex;
    const idx = this.pickVideoIndex(pool, lastIndex);
    if (isCorrect) this.lastCorrectVideoIndex = idx;
    else this.lastWrongVideoIndex = idx;

    const video: ActiveAnswerVideo = {
      id: ++this.videoSeq,
      isCorrect,
      videoUrl: pool[idx]!,
    };
    this.activeAnswerVideo = video;
    this.emit();
    return video;
  }

  triggerCorrectAnswerVideo(): ActiveAnswerVideo {
    return this.triggerAnswerVideo(true);
  }

  triggerWrongAnswerVideo(): ActiveAnswerVideo {
    return this.triggerAnswerVideo(false);
  }

  dismissAnswerVideo() {
    if (this.activeAnswerVideo) {
      this.activeAnswerVideo = null;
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

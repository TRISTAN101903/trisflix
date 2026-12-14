import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, Loader2, Maximize, Minimize, Pause, Play, RotateCcw, RotateCw, Settings, Volume2, VolumeX } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { fmtTime } from '../lib';

/** Phát video YouTube ngay trong app: ẩn bộ điều khiển của YouTube, dùng bộ điều khiển của TRISFLIX. */

interface YTPlayer {
  playVideo(): void;
  pauseVideo(): void;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  getCurrentTime(): number;
  getDuration(): number;
  getPlayerState(): number;
  getVideoLoadedFraction(): number;
  mute(): void;
  unMute(): void;
  isMuted(): boolean;
  setVolume(v: number): void;
  getVolume(): number;
  setPlaybackRate(r: number): void;
  getAvailableQualityLevels(): string[];
  getPlaybackQuality(): string;
  setPlaybackQuality(q: string): void;
  getOption(module: string, option: string): unknown;
  setOption(module: string, option: string, value: unknown): void;
  loadModule(module: string): void;
  unloadModule(module: string): void;
  destroy(): void;
}
interface YTNamespace {
  Player: new (el: HTMLElement, opts: unknown) => YTPlayer;
}
type YTWindow = Window & { YT?: YTNamespace; onYouTubeIframeAPIReady?: () => void };

let apiPromise: Promise<void> | null = null;
function loadApi(): Promise<void> {
  const w = window as YTWindow;
  if (w.YT?.Player) return Promise.resolve();
  if (!apiPromise) {
    apiPromise = new Promise<void>((resolve, reject) => {
      const prev = w.onYouTubeIframeAPIReady;
      w.onYouTubeIframeAPIReady = () => {
        prev?.();
        resolve();
      };
      const s = document.createElement('script');
      s.src = 'https://www.youtube.com/iframe_api';
      s.async = true;
      s.onerror = () => {
        apiPromise = null;
        reject(new Error('Không tải được trình phát.'));
      };
      document.head.appendChild(s);
    });
  }
  return apiPromise;
}

const SPEEDS = [0.75, 1, 1.25, 1.5, 2];
const QUALITY_LABEL: Record<string, string> = {
  highres: '4K+',
  hd2880: '2880p',
  hd2160: '2160p (4K)',
  hd1440: '1440p',
  hd1080: '1080p',
  hd720: '720p',
  large: '480p',
  medium: '360p',
  small: '240p',
  tiny: '144p',
  auto: 'Tự động',
};

interface Track {
  languageCode: string;
  label: string;
}

type Menu = null | 'cc' | 'quality' | 'speed';
type FsDoc = Document & { webkitFullscreenElement?: Element | null; webkitExitFullscreen?: () => void };
type FsEl = HTMLElement & { webkitRequestFullscreen?: () => void };

interface Props {
  videoId: string;
  title: string;
  label: string;
  startAt: number;
  trackProgress: boolean;
  onBack: () => void;
  onProgress: (position: number, duration: number) => void;
}

function errorText(code: number): string {
  if (code === 100) return 'Video này đã bị gỡ hoặc đặt riêng tư.';
  if (code === 101 || code === 150 || code === 153) return 'Chủ video không cho phát video này bên ngoài YouTube.';
  if (code === 2) return 'Mã video không hợp lệ.';
  return 'Không phát được video. Kiểm tra mạng rồi thử lại.';
}

export default function YouTubePlayer({ videoId, title, label, startAt, trackProgress, onBack, onProgress }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const holderRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<YTPlayer | null>(null);
  const readyRef = useRef(false);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastSave = useRef(0);
  const dragging = useRef(false);
  const visibleAtDown = useRef(true);
  const onProgressRef = useRef(onProgress);
  onProgressRef.current = onProgress;
  const playingRef = useRef(false);

  const [attempt, setAttempt] = useState(0);
  const [ready, setReady] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [buffering, setBuffering] = useState(true);
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(0);
  const [buffered, setBuffered] = useState(0);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(100);
  const [speed, setSpeed] = useState(1);
  const [controls, setControls] = useState(true);
  const [fullscreen, setFullscreen] = useState(false);
  const [error, setError] = useState('');
  const [flash, setFlash] = useState<string | null>(null);
  const [menu, setMenu] = useState<Menu>(null);
  const [tracks, setTracks] = useState<Track[]>([]);
  const [trackSel, setTrackSel] = useState('');
  const [qualities, setQualities] = useState<string[]>([]);
  const [quality, setQuality] = useState('auto');

  const save = useCallback(() => {
    const p = playerRef.current;
    if (!p || !readyRef.current || !trackProgress) return;
    try {
      const d = p.getDuration();
      const t = p.getCurrentTime();
      if (Number.isFinite(d) && d > 0) onProgressRef.current(t, d);
      lastSave.current = Date.now();
    } catch {
      /* bỏ qua */
    }
  }, [trackProgress]);

  const wake = useCallback(() => {
    setControls(true);
    if (hideTimer.current) clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => {
      if (playingRef.current) {
        setControls(false);
        setMenu(null);
      }
    }, 3500);
  }, []);

  // Tạo trình phát YouTube (giao diện của YouTube bị tắt)
  useEffect(() => {
    let alive = true;
    readyRef.current = false;
    setReady(false);
    setError('');
    setBuffering(true);
    const holder = holderRef.current;
    loadApi()
      .then(() => {
        if (!alive || !holder) return;
        const w = window as YTWindow;
        const target = document.createElement('div');
        holder.appendChild(target);
        const start = startAt > 5 ? Math.floor(startAt) : 0;
        playerRef.current = new (w.YT as YTNamespace).Player(target, {
          host: 'https://www.youtube-nocookie.com',
          videoId,
          width: '100%',
          height: '100%',
          playerVars: {
            autoplay: 1,
            controls: 0,
            disablekb: 1,
            fs: 0,
            rel: 0,
            modestbranding: 1,
            playsinline: 1,
            iv_load_policy: 3,
            cc_load_policy: 0,
            start,
            origin: window.location.origin,
          },
          events: {
            onReady: () => {
              if (!alive) return;
              readyRef.current = true;
              setReady(true);
              const p = playerRef.current;
              if (!p) return;
              try {
                setDuration(p.getDuration());
                setVolume(p.getVolume());
                p.playVideo();
              } catch {
                /* bỏ qua */
              }
            },
            onStateChange: (e: { data: number }) => {
              if (!alive) return;
              const s = e.data;
              const isPlaying = s === 1;
              playingRef.current = isPlaying;
              setPlaying(isPlaying);
              setBuffering(s === 3 || s === -1);
              if (s === 1) {
                wake();
                const p = playerRef.current;
                if (p) {
                  try {
                    setQualities(p.getAvailableQualityLevels() || []);
                  } catch {
                    /* bỏ qua */
                  }
                }
              }
              if (s === 2) {
                setControls(true);
                save();
              }
              if (s === 0) {
                setControls(true);
                const p = playerRef.current;
                if (p && trackProgress) {
                  try {
                    const d = p.getDuration();
                    if (d > 0) onProgressRef.current(d, d);
                  } catch {
                    /* bỏ qua */
                  }
                }
              }
            },
            onPlaybackQualityChange: (e: { data: string }) => {
              if (alive) setQuality((q) => (q === 'auto' ? 'auto' : e.data));
            },
            onError: (e: { data: number }) => {
              if (!alive) return;
              setError(errorText(e.data));
              setBuffering(false);
            },
          },
        });
      })
      .catch((e: Error) => {
        if (alive) setError(e.message);
      });
    return () => {
      alive = false;
      save();
      const p = playerRef.current;
      playerRef.current = null;
      readyRef.current = false;
      try {
        p?.destroy();
      } catch {
        /* bỏ qua */
      }
      if (holder) holder.innerHTML = '';
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [videoId, attempt]);

  // Cập nhật thanh tua, lưu tiến độ định kỳ
  useEffect(() => {
    const id = window.setInterval(() => {
      const p = playerRef.current;
      if (!p || !readyRef.current) return;
      try {
        const d = p.getDuration();
        if (!dragging.current) setCurrent(p.getCurrentTime());
        if (Number.isFinite(d) && d > 0) {
          setDuration(d);
          setBuffered(p.getVideoLoadedFraction() * d);
        }
        if (playingRef.current && Date.now() - lastSave.current > 10000) save();
      } catch {
        /* bỏ qua */
      }
    }, 250);
    return () => window.clearInterval(id);
  }, [save]);

  useEffect(() => {
    const flush = () => save();
    const onVis = () => {
      if (document.hidden) flush();
    };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onVis);
      if (hideTimer.current) clearTimeout(hideTimer.current);
      const doc = document as FsDoc;
      if (document.fullscreenElement || doc.webkitFullscreenElement) {
        if (document.exitFullscreen) void document.exitFullscreen().catch(() => undefined);
      }
    };
  }, [save]);

  const toggle = useCallback(() => {
    const p = playerRef.current;
    if (!p || !readyRef.current) return;
    if (p.getPlayerState() === 1) p.pauseVideo();
    else p.playVideo();
  }, []);

  const seekTo = useCallback((t: number) => {
    const p = playerRef.current;
    if (!p || !readyRef.current) return;
    const d = p.getDuration();
    const clamped = Math.max(0, Math.min(Number.isFinite(d) && d > 0 ? d : t, t));
    p.seekTo(clamped, true);
    setCurrent(clamped);
  }, []);

  const seekBy = useCallback(
    (d: number) => {
      const p = playerRef.current;
      if (!p || !readyRef.current) return;
      seekTo(p.getCurrentTime() + d);
      setFlash(d > 0 ? `+${d}s` : `${d}s`);
      setTimeout(() => setFlash(null), 600);
    },
    [seekTo],
  );

  const toggleMute = useCallback(() => {
    const p = playerRef.current;
    if (!p || !readyRef.current) return;
    if (p.isMuted()) {
      p.unMute();
      setMuted(false);
    } else {
      p.mute();
      setMuted(true);
    }
  }, []);

  const toggleFullscreen = useCallback(() => {
    const el = wrapRef.current as FsEl | null;
    const doc = document as FsDoc;
    if (!el) return;
    if (document.fullscreenElement || doc.webkitFullscreenElement) {
      if (document.exitFullscreen) void document.exitFullscreen();
      else doc.webkitExitFullscreen?.();
      return;
    }
    if (el.requestFullscreen) {
      el.requestFullscreen()
        .then(() => {
          const o = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
          o?.lock?.('landscape').catch(() => undefined);
        })
        .catch(() => undefined);
    } else el.webkitRequestFullscreen?.();
  }, []);

  useEffect(() => {
    const onFs = () => {
      const doc = document as FsDoc;
      setFullscreen(!!(document.fullscreenElement || doc.webkitFullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFs);
    document.addEventListener('webkitfullscreenchange', onFs);
    return () => {
      document.removeEventListener('fullscreenchange', onFs);
      document.removeEventListener('webkitfullscreenchange', onFs);
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA') && t.getAttribute('type') !== 'range') return;
      switch (e.key) {
        case ' ':
        case 'k':
          e.preventDefault();
          toggle();
          break;
        case 'ArrowLeft':
        case 'j':
          e.preventDefault();
          seekBy(-10);
          break;
        case 'ArrowRight':
        case 'l':
          e.preventDefault();
          seekBy(10);
          break;
        case 'm':
          toggleMute();
          break;
        case 'f':
          toggleFullscreen();
          break;
        default:
          return;
      }
      wake();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [toggle, seekBy, toggleMute, toggleFullscreen, wake]);

  // ---- Phụ đề
  const readTracks = useCallback(() => {
    const p = playerRef.current;
    if (!p) return;
    try {
      const list = (p.getOption('captions', 'tracklist') as { languageCode?: string; languageName?: string; displayName?: string }[] | undefined) || [];
      setTracks(
        list
          .filter((t) => t.languageCode)
          .map((t) => ({ languageCode: String(t.languageCode), label: t.displayName || t.languageName || String(t.languageCode) })),
      );
    } catch {
      setTracks([]);
    }
  }, []);

  const openMenu = (m: Exclude<Menu, null>) => {
    wake();
    if (menu === m) {
      setMenu(null);
      return;
    }
    setMenu(m);
    const p = playerRef.current;
    if (!p) return;
    if (m === 'cc') {
      try {
        p.loadModule('captions');
      } catch {
        /* bỏ qua */
      }
      readTracks();
      window.setTimeout(readTracks, 700);
    }
    if (m === 'quality') {
      try {
        setQualities(p.getAvailableQualityLevels() || []);
      } catch {
        /* bỏ qua */
      }
    }
  };

  const chooseTrack = (code: string) => {
    const p = playerRef.current;
    if (!p) return;
    try {
      if (!code) {
        p.setOption('captions', 'track', {});
        p.unloadModule('captions');
      } else {
        p.loadModule('captions');
        p.setOption('captions', 'track', { languageCode: code });
      }
      setTrackSel(code);
    } catch {
      /* bỏ qua */
    }
    setMenu(null);
  };

  const chooseQuality = (q: string) => {
    const p = playerRef.current;
    if (!p) return;
    try {
      p.setPlaybackQuality(q);
      setQuality(q);
    } catch {
      /* bỏ qua */
    }
    setMenu(null);
  };

  const chooseSpeed = (s: number) => {
    const p = playerRef.current;
    if (!p) return;
    try {
      p.setPlaybackRate(s);
      setSpeed(s);
    } catch {
      /* bỏ qua */
    }
    setMenu(null);
  };

  // Lớp trong suốt phủ trên video: chạm vào không bao giờ mở trang YouTube
  const onLayerDown = () => {
    visibleAtDown.current = controls;
  };
  const onLayerClick = () => {
    if (menu) {
      setMenu(null);
      return;
    }
    if (!visibleAtDown.current) {
      wake();
      return;
    }
    toggle();
    wake();
  };

  const pctPlayed = duration ? (current / duration) * 100 : 0;
  const pctBuf = duration ? (buffered / duration) * 100 : 0;
  const qList = ['auto', ...qualities.filter((q) => q !== 'auto' && QUALITY_LABEL[q])];

  return (
    <div
      ref={wrapRef}
      onMouseMove={wake}
      className={`relative h-[100dvh] w-full select-none overflow-hidden bg-black ${controls || !playing ? '' : 'cursor-none'}`}
    >
      <div ref={holderRef} className="absolute inset-0 [&>iframe]:h-full [&>iframe]:w-full [&>iframe]:border-0" />
      <div className="absolute inset-0 z-10" onPointerDown={onLayerDown} onClick={onLayerClick} aria-hidden="true" />

      {(buffering || !ready) && !error && (
        <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center">
          <Loader2 size={56} className="animate-spin text-brand" />
        </div>
      )}

      <AnimatePresence>
        {flash && (
          <motion.div
            key={flash}
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            className="pointer-events-none absolute left-1/2 top-1/2 z-20 -translate-x-1/2 -translate-y-1/2 rounded-full bg-black/70 px-5 py-2 text-lg font-bold"
          >
            {flash}
          </motion.div>
        )}
      </AnimatePresence>

      {error && (
        <div className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-4 bg-black/90 px-6 text-center">
          <p className="max-w-sm text-base font-bold">{error}</p>
          <div className="flex gap-3">
            <button onClick={() => setAttempt((a) => a + 1)} className="rounded-md bg-brand px-5 py-2 text-sm font-bold shadow-red">
              Thử lại
            </button>
            <button onClick={onBack} className="rounded-md bg-white/15 px-5 py-2 text-sm font-bold">
              Quay lại
            </button>
          </div>
        </div>
      )}

      <AnimatePresence>
        {controls && !error && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-between"
          >
            <div className="pointer-events-auto flex items-center gap-3 bg-gradient-to-b from-black/80 to-transparent px-4 pb-10 pt-4 md:px-8">
              <button onClick={onBack} aria-label="Quay lại" className="rounded-full p-2 transition hover:bg-white/15">
                <ArrowLeft size={24} />
              </button>
              <div className="min-w-0">
                <h1 className="truncate text-base font-bold md:text-lg">{title}</h1>
                <p className="text-[11px] uppercase tracking-widest text-white/50">{label}</p>
              </div>
            </div>

            <div className="flex flex-1 items-center justify-center gap-10">
              <button onClick={() => seekBy(-10)} aria-label="Lùi 10 giây" className="pointer-events-auto rounded-full p-3 text-white/90 transition hover:bg-white/15">
                <RotateCcw size={32} />
              </button>
              <button
                onClick={toggle}
                aria-label={playing ? 'Tạm dừng' : 'Phát'}
                className="pointer-events-auto flex h-[72px] w-[72px] items-center justify-center rounded-full bg-brand shadow-red transition hover:bg-brand-glow active:scale-95"
              >
                {playing ? <Pause size={34} fill="white" /> : <Play size={34} fill="white" className="ml-1" />}
              </button>
              <button onClick={() => seekBy(10)} aria-label="Tiến 10 giây" className="pointer-events-auto rounded-full p-3 text-white/90 transition hover:bg-white/15">
                <RotateCw size={32} />
              </button>
            </div>

            <div className="pointer-events-auto relative bg-gradient-to-t from-black/90 to-transparent px-4 pb-4 pt-10 md:px-8 md:pb-6">
              {menu && (
                <div className="absolute bottom-full right-4 mb-2 max-h-[50vh] min-w-[180px] overflow-y-auto rounded-xl border border-white/10 bg-ink-800/95 p-1.5 shadow-2xl backdrop-blur md:right-8">
                  <p className="px-3 py-1.5 text-[11px] font-bold uppercase tracking-widest text-white/40">
                    {menu === 'cc' ? 'Phụ đề' : menu === 'quality' ? 'Chất lượng hình' : 'Tốc độ phát'}
                  </p>
                  {menu === 'cc' && (
                    <>
                      <MenuItem active={trackSel === ''} onClick={() => chooseTrack('')}>
                        Tắt phụ đề
                      </MenuItem>
                      {tracks.map((t) => (
                        <MenuItem key={t.languageCode} active={trackSel === t.languageCode} onClick={() => chooseTrack(t.languageCode)}>
                          {t.label}
                        </MenuItem>
                      ))}
                      {tracks.length === 0 && <p className="max-w-[220px] px-3 py-2 text-xs text-white/50">Video này chưa có phụ đề do chủ kênh cung cấp.</p>}
                    </>
                  )}
                  {menu === 'quality' &&
                    qList.map((q) => (
                      <MenuItem key={q} active={quality === q} onClick={() => chooseQuality(q)}>
                        {QUALITY_LABEL[q] || q}
                      </MenuItem>
                    ))}
                  {menu === 'speed' &&
                    SPEEDS.map((s) => (
                      <MenuItem key={s} active={speed === s} onClick={() => chooseSpeed(s)}>
                        {s}x
                      </MenuItem>
                    ))}
                </div>
              )}
              <div className="relative">
                <div className="pointer-events-none absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 overflow-hidden rounded-full bg-white/25">
                  <div className="absolute inset-y-0 left-0 bg-white/35" style={{ width: `${pctBuf}%` }} />
                  <div className="absolute inset-y-0 left-0 bg-brand" style={{ width: `${pctPlayed}%` }} />
                </div>
                <input
                  type="range"
                  className="seek relative"
                  min={0}
                  max={duration || 0}
                  step={0.1}
                  value={Math.min(current, duration || 0)}
                  aria-label="Tua phim"
                  onPointerDown={() => {
                    dragging.current = true;
                  }}
                  onPointerUp={() => {
                    dragging.current = false;
                  }}
                  onPointerCancel={() => {
                    dragging.current = false;
                  }}
                  onBlur={() => {
                    dragging.current = false;
                  }}
                  onChange={(e) => {
                    seekTo(Number(e.target.value));
                    wake();
                  }}
                />
              </div>
              <div className="mt-1 flex items-center gap-2 text-sm">
                <button onClick={toggle} aria-label={playing ? 'Tạm dừng' : 'Phát'} className="rounded-full p-1.5 hover:bg-white/15">
                  {playing ? <Pause size={22} fill="white" /> : <Play size={22} fill="white" />}
                </button>
                <span className="tabular-nums text-white/80">
                  {fmtTime(current)} / {fmtTime(duration)}
                </span>
                <div className="ml-auto flex items-center gap-1">
                  <button onClick={toggleMute} aria-label={muted ? 'Bật tiếng' : 'Tắt tiếng'} className="rounded-full p-1.5 hover:bg-white/15">
                    {muted || volume === 0 ? <VolumeX size={21} /> : <Volume2 size={21} />}
                  </button>
                  <button
                    onClick={() => openMenu('cc')}
                    aria-label="Phụ đề"
                    className={`rounded px-2 py-1 text-xs font-extrabold hover:bg-white/15 ${trackSel ? 'text-brand-soft' : ''}`}
                  >
                    CC
                  </button>
                  <button
                    onClick={() => openMenu('speed')}
                    aria-label="Tốc độ phát"
                    className="rounded px-2 py-1 text-xs font-extrabold tabular-nums hover:bg-white/15"
                  >
                    {speed}x
                  </button>
                  <button onClick={() => openMenu('quality')} aria-label="Chất lượng hình" className="rounded-full p-1.5 hover:bg-white/15">
                    <Settings size={21} />
                  </button>
                  <button
                    onClick={toggleFullscreen}
                    aria-label={fullscreen ? 'Thoát toàn màn hình' : 'Toàn màn hình'}
                    className="rounded-full p-1.5 hover:bg-white/15"
                  >
                    {fullscreen ? <Minimize size={22} /> : <Maximize size={22} />}
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function MenuItem({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={`flex w-full items-center justify-between gap-4 rounded-lg px-3 py-2 text-left text-sm transition hover:bg-white/10 ${active ? 'font-bold text-brand-soft' : 'text-white/85'}`}
    >
      <span>{children}</span>
      {active && <span aria-hidden="true">✓</span>}
    </button>
  );
}

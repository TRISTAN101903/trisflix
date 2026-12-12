import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, Loader2, Maximize, Minimize, Pause, Play, RotateCcw, RotateCw, Volume2, VolumeX } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { fmtTime } from '../lib';

interface Props {
  src: string;
  mime: string;
  poster: string | null;
  title: string;
  startAt: number;
  onBack: () => void;
  onProgress: (position: number, duration: number) => void;
}

const SPEEDS = [0.75, 1, 1.25, 1.5, 2];

type FsDoc = Document & { webkitFullscreenElement?: Element | null; webkitExitFullscreen?: () => void };
type FsEl = HTMLElement & { webkitRequestFullscreen?: () => void };
type FsVideo = HTMLVideoElement & { webkitEnterFullscreen?: () => void };

export default function Player({ src, mime, poster, title, startAt, onBack, onProgress }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastSave = useRef(0);
  const resumed = useRef(false);
  const onProgressRef = useRef(onProgress);
  onProgressRef.current = onProgress;

  const [playing, setPlaying] = useState(false);
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(0);
  const [buffered, setBuffered] = useState(0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [waiting, setWaiting] = useState(true);
  const [controls, setControls] = useState(true);
  const [fullscreen, setFullscreen] = useState(false);
  const [error, setError] = useState('');
  const [flash, setFlash] = useState<string | null>(null);

  const save = useCallback(() => {
    const v = videoRef.current;
    if (!v || !Number.isFinite(v.duration) || v.duration <= 0) return;
    onProgressRef.current(v.currentTime, v.duration);
    lastSave.current = Date.now();
  }, []);

  const wake = useCallback(() => {
    setControls(true);
    if (hideTimer.current) clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => {
      if (videoRef.current && !videoRef.current.paused) setControls(false);
    }, 3200);
  }, []);

  const toggle = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) void v.play().catch(() => undefined);
    else v.pause();
  }, []);

  const seekBy = useCallback((d: number) => {
    const v = videoRef.current;
    if (!v) return;
    const max = Number.isFinite(v.duration) ? v.duration : v.currentTime + Math.abs(d);
    v.currentTime = Math.max(0, Math.min(max, v.currentTime + d));
    setFlash(d > 0 ? `+${d}s` : `${d}s`);
    setTimeout(() => setFlash(null), 600);
  }, []);

  const toggleFullscreen = useCallback(() => {
    const el = wrapRef.current as FsEl | null;
    const v = videoRef.current as FsVideo | null;
    const doc = document as FsDoc;
    if (!el) return;
    const active = document.fullscreenElement || doc.webkitFullscreenElement;
    if (active) {
      if (document.exitFullscreen) void document.exitFullscreen();
      else doc.webkitExitFullscreen?.();
      return;
    }
    if (el.requestFullscreen) {
      el.requestFullscreen()
        .then(() => {
          // Xoay ngang màn hình điện thoại nếu được
          const o = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
          o?.lock?.('landscape').catch(() => undefined);
        })
        .catch(() => undefined);
    } else if (el.webkitRequestFullscreen) el.webkitRequestFullscreen();
    else v?.webkitEnterFullscreen?.(); // iPhone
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

  // Phím tắt
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA')) {
        if (t.getAttribute('type') !== 'range') return;
      }
      const v = videoRef.current;
      if (!v) return;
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
        case 'ArrowUp':
          e.preventDefault();
          v.volume = Math.min(1, v.volume + 0.1);
          break;
        case 'ArrowDown':
          e.preventDefault();
          v.volume = Math.max(0, v.volume - 0.1);
          break;
        case 'm':
          v.muted = !v.muted;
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
  }, [toggle, seekBy, toggleFullscreen, wake]);

  // Lưu tiến độ khi rời trang / đóng tab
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
      flush();
      if (hideTimer.current) clearTimeout(hideTimer.current);
      const doc = document as FsDoc;
      if (document.fullscreenElement || doc.webkitFullscreenElement) {
        if (document.exitFullscreen) void document.exitFullscreen().catch(() => undefined);
      }
    };
  }, [save]);

  const onLoadedMetadata = () => {
    const v = videoRef.current;
    if (!v) return;
    setDuration(v.duration);
    if (!resumed.current) {
      resumed.current = true;
      if (startAt > 5 && Number.isFinite(v.duration) && startAt < v.duration - 15) v.currentTime = startAt;
    }
  };

  const onTimeUpdate = () => {
    const v = videoRef.current;
    if (!v) return;
    setCurrent(v.currentTime);
    if (Date.now() - lastSave.current > 10000) save();
  };

  const onProgressEvt = () => {
    const v = videoRef.current;
    if (!v || !v.buffered.length) return;
    let end = 0;
    for (let i = 0; i < v.buffered.length; i++) {
      if (v.buffered.start(i) <= v.currentTime + 0.5) end = Math.max(end, v.buffered.end(i));
    }
    setBuffered(end);
  };

  const onError = () => {
    const code = videoRef.current?.error?.code;
    setError(
      code === 4
        ? 'Trình duyệt không phát được định dạng phim này.'
        : 'Không tải được phim. Kiểm tra mạng rồi thử lại.',
    );
    setWaiting(false);
  };

  const retry = () => {
    const v = videoRef.current;
    if (!v) return;
    setError('');
    setWaiting(true);
    const t = v.currentTime;
    v.load();
    v.currentTime = t;
    void v.play().catch(() => undefined);
  };

  const pctPlayed = duration ? (current / duration) * 100 : 0;
  const pctBuf = duration ? (buffered / duration) * 100 : 0;

  return (
    <div
      ref={wrapRef}
      onMouseMove={wake}
      onTouchStart={wake}
      className={`relative h-[100dvh] w-full select-none overflow-hidden bg-black ${controls || !playing ? '' : 'cursor-none'}`}
    >
      <video
        ref={videoRef}
        className="h-full w-full bg-black object-contain"
        poster={poster || undefined}
        autoPlay
        playsInline
        preload="auto"
        onClick={toggle}
        onLoadedMetadata={onLoadedMetadata}
        onTimeUpdate={onTimeUpdate}
        onProgress={onProgressEvt}
        onPlay={() => {
          setPlaying(true);
          wake();
        }}
        onPause={() => {
          setPlaying(false);
          setControls(true);
          save();
        }}
        onEnded={() => {
          setPlaying(false);
          setControls(true);
          const v = videoRef.current;
          if (v) onProgressRef.current(v.duration, v.duration);
        }}
        onWaiting={() => setWaiting(true)}
        onPlaying={() => setWaiting(false)}
        onCanPlay={() => setWaiting(false)}
        onVolumeChange={() => {
          const v = videoRef.current;
          if (v) {
            setVolume(v.volume);
            setMuted(v.muted);
          }
        }}
        onError={onError}
      >
        <source src={src} type={mime} />
      </video>

      {waiting && !error && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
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
            className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-black/70 px-5 py-2 text-lg font-bold"
          >
            {flash}
          </motion.div>
        )}
      </AnimatePresence>

      {error && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-black/85 px-6 text-center">
          <p className="max-w-sm text-base font-bold">{error}</p>
          <div className="flex gap-3">
            <button onClick={retry} className="rounded-md bg-brand px-5 py-2 text-sm font-bold shadow-red">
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
            className="absolute inset-0 flex flex-col justify-between"
            onClick={(e) => {
              if (e.target === e.currentTarget) toggle();
            }}
          >
            <div className="flex items-center gap-3 bg-gradient-to-b from-black/80 to-transparent px-4 pb-10 pt-4 md:px-8">
              <button onClick={onBack} aria-label="Quay lại" className="rounded-full p-2 transition hover:bg-white/15">
                <ArrowLeft size={24} />
              </button>
              <h1 className="truncate text-base font-bold md:text-lg">{title}</h1>
            </div>

            <div
              className="flex flex-1 items-center justify-center gap-10"
              onClick={(e) => {
                if (e.target === e.currentTarget) toggle();
              }}
            >
              <button onClick={() => seekBy(-10)} aria-label="Lùi 10 giây" className="rounded-full p-3 text-white/90 transition hover:bg-white/15">
                <RotateCcw size={32} />
              </button>
              <button
                onClick={toggle}
                aria-label={playing ? 'Tạm dừng' : 'Phát'}
                className="flex h-[72px] w-[72px] items-center justify-center rounded-full bg-brand shadow-red transition hover:bg-brand-glow active:scale-95"
              >
                {playing ? <Pause size={34} fill="white" /> : <Play size={34} fill="white" className="ml-1" />}
              </button>
              <button onClick={() => seekBy(10)} aria-label="Tiến 10 giây" className="rounded-full p-3 text-white/90 transition hover:bg-white/15">
                <RotateCw size={32} />
              </button>
            </div>

            <div className="bg-gradient-to-t from-black/90 to-transparent px-4 pb-4 pt-10 md:px-8 md:pb-6">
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
                  onChange={(e) => {
                    const v = videoRef.current;
                    if (v) {
                      v.currentTime = Number(e.target.value);
                      setCurrent(v.currentTime);
                    }
                    wake();
                  }}
                />
              </div>
              <div className="mt-1 flex items-center gap-3 text-sm">
                <button onClick={toggle} aria-label={playing ? 'Tạm dừng' : 'Phát'} className="rounded-full p-1.5 hover:bg-white/15">
                  {playing ? <Pause size={22} fill="white" /> : <Play size={22} fill="white" />}
                </button>
                <span className="tabular-nums text-white/80">
                  {fmtTime(current)} / {fmtTime(duration)}
                </span>
                <div className="ml-auto flex items-center gap-1 md:gap-2">
                  <div className="hidden items-center gap-1 md:flex">
                    <button
                      onClick={() => {
                        const v = videoRef.current;
                        if (v) v.muted = !v.muted;
                      }}
                      aria-label={muted ? 'Bật tiếng' : 'Tắt tiếng'}
                      className="rounded-full p-1.5 hover:bg-white/15"
                    >
                      {muted || volume === 0 ? <VolumeX size={21} /> : <Volume2 size={21} />}
                    </button>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={muted ? 0 : volume}
                      aria-label="Âm lượng"
                      onChange={(e) => {
                        const v = videoRef.current;
                        if (v) {
                          v.volume = Number(e.target.value);
                          v.muted = Number(e.target.value) === 0;
                        }
                      }}
                      className="h-1 w-20 cursor-pointer accent-brand"
                    />
                  </div>
                  <select
                    value={speed}
                    aria-label="Tốc độ phát"
                    onChange={(e) => {
                      const s = Number(e.target.value);
                      setSpeed(s);
                      if (videoRef.current) videoRef.current.playbackRate = s;
                    }}
                    className="cursor-pointer rounded bg-white/10 px-2 py-1 text-xs font-bold outline-none"
                  >
                    {SPEEDS.map((s) => (
                      <option key={s} value={s} className="bg-ink-800">
                        {s}x
                      </option>
                    ))}
                  </select>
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

import React, { useEffect, useState, useRef, useCallback } from 'react';
import { usePortfolio } from '../context/PortfolioContext';
import { Volume2, VolumeX } from 'lucide-react';

interface LogoPreloaderProps {
  onComplete?: () => void;
  forcePlay?: boolean;
}

const STATUS_MESSAGES = [
  'Initializing digital experience...',
  'Loading creative projects...',
  'Preparing developer portfolio...',
  'Almost ready...'
];

const RING_RADIUS = 126;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export const LogoPreloader: React.FC<LogoPreloaderProps> = ({ onComplete, forcePlay = false }) => {
  const {
    profile,
    settings,
    projects,
    certificates,
    isInitialHydrated,
    setIsSiteReady
  } = usePortfolio();

  const [visible, setVisible] = useState(true);
  const [isExiting, setIsExiting] = useState(false);
  const [displayProgress, setDisplayProgress] = useState(0);
  const [statusMessage, setStatusMessage] = useState(STATUS_MESSAGES[0]);
  const [showingVideoPhase, setShowingVideoPhase] = useState(false);
  const [isVideoMuted, setIsVideoMuted] = useState(settings.introVideoMuted ?? true);
  const [imageError, setImageError] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hasFinishedRef = useRef(false);
  const targetProgressRef = useRef(0);
  const displayProgressRef = useRef(0);
  const exitTimerRef = useRef<number | null>(null);
  const hydratedRef = useRef(isInitialHydrated);
  const mediaRef = useRef({ profile, projects, certificates, settings });

  // Keep latest hydration flag and media URLs readable inside the single-run mount effect
  useEffect(() => {
    hydratedRef.current = isInitialHydrated;
    mediaRef.current = { profile, projects, certificates, settings };
  }, [isInitialHydrated, profile, projects, certificates, settings]);

  const avatarSrc = profile.profilePhoto || profile.logoImage || '';
  const hasIntroVideo = !forcePlay && Boolean(settings.introVideo && settings.introVideoEnabled !== false);
  const brandInitials = (profile.logoText || 'ILS').trim().slice(0, 4).toUpperCase();

  // Reset image error state if the real profile URL updates
  useEffect(() => {
    setImageError(false);
  }, [avatarSrc]);

  const handleFinish = useCallback(() => {
    if (hasFinishedRef.current) return;
    hasFinishedRef.current = true;

    setIsSiteReady(true);
    setIsExiting(true);

    exitTimerRef.current = window.setTimeout(() => {
      setVisible(false);
      if (onComplete) onComplete();
    }, 520);
  }, [onComplete, setIsSiteReady]);

  // Cleanup exit timer on unmount
  useEffect(() => {
    return () => {
      if (exitTimerRef.current !== null) {
        window.clearTimeout(exitTimerRef.current);
      }
    };
  }, []);

  // Smooth rAF interpolation for the counter & SVG progress ring (cleaned up on unmount)
  useEffect(() => {
    if (!visible || showingVideoPhase) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    const tick = () => {
      const target = targetProgressRef.current;
      const current = displayProgressRef.current;

      if (prefersReduced) {
        if (current !== target) {
          displayProgressRef.current = target;
          setDisplayProgress(target);
        }
      } else {
        const diff = target - current;
        if (Math.abs(diff) <= 0.35) {
          if (current !== target) {
            displayProgressRef.current = target;
            setDisplayProgress(target);
          }
        } else {
          const next = current + diff * 0.16;
          displayProgressRef.current = next;
          setDisplayProgress(next);
        }
      }

      if (displayProgressRef.current < 100 || target < 100) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [visible, showingVideoPhase]);

  // Real application loading orchestrator (no forced minimum delay)
  useEffect(() => {
    let isCancelled = false;
    const timers: number[] = [];

    const wait = (ms: number) =>
      new Promise<void>((resolve) => {
        const id = window.setTimeout(resolve, ms);
        timers.push(id);
      });

    const preloadImage = (url: string, timeoutMs: number) =>
      new Promise<void>((resolve) => {
        if (!url) {
          resolve();
          return;
        }
        const img = new Image();
        let settled = false;
        const done = () => {
          if (settled) return;
          settled = true;
          window.clearTimeout(timerId);
          resolve();
        };
        const timerId = window.setTimeout(done, timeoutMs);
        timers.push(timerId);

        img.onload = () => {
          if (typeof img.decode === 'function') {
            img.decode().then(done).catch(done);
          } else {
            done();
          }
        };
        img.onerror = done;
        img.referrerPolicy = 'no-referrer';
        img.src = url;
      });

    const setTarget = (val: number) => {
      if (!isCancelled && val > targetProgressRef.current) {
        targetProgressRef.current = Math.min(100, val);
      }
    };

    const runPreviewSequence = async () => {
      setStatusMessage(STATUS_MESSAGES[0]);
      setTarget(25);
      await wait(450);
      if (isCancelled) return;
      setStatusMessage(STATUS_MESSAGES[1]);
      setTarget(58);
      await wait(550);
      if (isCancelled) return;
      setStatusMessage(STATUS_MESSAGES[2]);
      setTarget(86);
      await wait(500);
      if (isCancelled) return;
      setStatusMessage(STATUS_MESSAGES[3]);
      setTarget(100);
      await wait(320);
      if (isCancelled) return;
      handleFinish();
    };

    const runRealLoad = async () => {
      try {
        // Stage 1: DOM readiness
        setStatusMessage(STATUS_MESSAGES[0]);
        if (document.readyState === 'complete') {
          setTarget(35);
        } else if (document.readyState === 'interactive') {
          setTarget(22);
        } else {
          setTarget(12);
          await new Promise<void>((resolve) => {
            const onReady = () => {
              document.removeEventListener('DOMContentLoaded', onReady);
              resolve();
            };
            document.addEventListener('DOMContentLoaded', onReady, { once: true });
            const guard = window.setTimeout(() => {
              document.removeEventListener('DOMContentLoaded', onReady);
              resolve();
            }, 800);
            timers.push(guard);
          });
          setTarget(25);
        }
        if (isCancelled) return;

        // Stage 2: Portfolio data hydration (Firestore / localStorage cache)
        setStatusMessage(STATUS_MESSAGES[1]);
        let waitCount = 0;
        while (!hydratedRef.current && waitCount < 20) {
          await wait(75);
          waitCount++;
          if (isCancelled) return;
          setTarget(Math.min(50, 28 + waitCount));
        }
        setTarget(55);
        if (isCancelled) return;

        // Stage 3: Decode real admin profile photo + top visible imagery
        setStatusMessage(STATUS_MESSAGES[2]);
        const latestMedia = mediaRef.current;
        const criticalUrls: string[] = [];
        if (latestMedia.profile.profilePhoto) criticalUrls.push(latestMedia.profile.profilePhoto);
        if (latestMedia.profile.logoImage && latestMedia.profile.logoImage !== latestMedia.profile.profilePhoto) {
          criticalUrls.push(latestMedia.profile.logoImage);
        }
        latestMedia.projects.slice(0, 3).forEach((p) => {
          if (p.image) criticalUrls.push(p.image);
        });
        latestMedia.certificates.slice(0, 2).forEach((c) => {
          if (c.certificateImage) criticalUrls.push(c.certificateImage);
        });

        const uniqueUrls = Array.from(new Set(criticalUrls));
        if (uniqueUrls.length > 0) {
          let completed = 0;
          await Promise.all(
            uniqueUrls.map((url) =>
              preloadImage(url, 1400).then(() => {
                completed += 1;
                const frac = completed / uniqueUrls.length;
                setTarget(55 + Math.round(frac * 30));
              })
            )
          );
        } else {
          setTarget(85);
        }
        if (isCancelled) return;

        // Stage 4: Webfont readiness (bounded, never stalls)
        setStatusMessage(STATUS_MESSAGES[3]);
        if ('fonts' in document) {
          await Promise.race([
            document.fonts.ready.catch(() => undefined),
            wait(550)
          ]);
        }
        if (isCancelled) return;

        setTarget(100);
        // Let the counter visibly hit 100% smoothly without imposing an artificial delay
        let settleTries = 0;
        while (displayProgressRef.current < 98.5 && settleTries < 14) {
          await wait(30);
          settleTries++;
          if (isCancelled) return;
        }
        displayProgressRef.current = 100;
        setDisplayProgress(100);

        // Optional intro video phase if configured and enabled
        const liveSettings = mediaRef.current.settings;
        const videoReady = !forcePlay && Boolean(liveSettings.introVideo && liveSettings.introVideoEnabled !== false);
        if (videoReady && liveSettings.introVideo) {
          setShowingVideoPhase(true);
        } else {
          handleFinish();
        }
      } catch (err) {
        console.warn('Preloader notice:', err);
        targetProgressRef.current = 100;
        displayProgressRef.current = 100;
        setDisplayProgress(100);
        handleFinish();
      }
    };

    if (forcePlay) {
      void runPreviewSequence();
    } else {
      void runRealLoad();
    }

    return () => {
      isCancelled = true;
      timers.forEach((id) => window.clearTimeout(id));
    };
    // Run once per mount so later background refreshes never replay or stall the preloader
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [forcePlay]);

  // Intro video autoplay & auto-skip timer
  useEffect(() => {
    if (!showingVideoPhase || !videoRef.current) return;

    videoRef.current.play().catch(() => {
      // Autoplay may be blocked by browser policy
    });

    const autoSeconds = Math.max(5, settings.introVideoAutoSkipSeconds || 15) * 1000;
    const autoTimer = window.setTimeout(() => {
      handleFinish();
    }, autoSeconds);

    return () => window.clearTimeout(autoTimer);
  }, [showingVideoPhase, settings.introVideoAutoSkipSeconds, handleFinish]);

  if (!visible) return null;

  // Phase 2: Optional Intro Video Stream (preserved existing functionality)
  if (showingVideoPhase && hasIntroVideo && settings.introVideo) {
    return (
      <div
        id="starting-video-intro-preloader"
        className={`fixed inset-0 z-[100] w-screen h-screen flex items-center justify-center bg-black overflow-hidden select-none transition-opacity duration-500 ${
          isExiting ? 'opacity-0 pointer-events-none' : 'opacity-100'
        }`}
      >
        <video
          ref={videoRef}
          src={settings.introVideo}
          autoPlay
          playsInline
          muted={isVideoMuted}
          onEnded={handleFinish}
          className="w-full h-full object-cover bg-black"
        />

        <div className="absolute top-4 right-4 z-20 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setIsVideoMuted(!isVideoMuted)}
            className="px-3 py-1.5 rounded-full bg-black/65 hover:bg-black/85 text-white/90 hover:text-white border border-white/20 hover:border-cyan-400 backdrop-blur-md text-xs transition-colors flex items-center gap-1.5 cursor-pointer"
            title={isVideoMuted ? 'Unmute audio' : 'Mute audio'}
          >
            {isVideoMuted ? (
              <VolumeX className="w-3.5 h-3.5 text-[#00D9FF]" />
            ) : (
              <Volume2 className="w-3.5 h-3.5 text-[#00D9FF]" />
            )}
            <span className="text-[10px] font-mono font-bold uppercase">
              {isVideoMuted ? 'Muted' : 'Sound On'}
            </span>
          </button>

          <button
            type="button"
            onClick={handleFinish}
            className="px-4 py-1.5 rounded-full bg-black/75 hover:bg-[#00D9FF] text-white hover:text-slate-950 border border-[#00D9FF]/60 backdrop-blur-md text-xs font-orbitron font-bold transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <span>Skip &amp; Enter</span>
            <span aria-hidden="true">→</span>
          </button>
        </div>
      </div>
    );
  }

  const roundedPct = Math.min(100, Math.max(0, Math.round(displayProgress)));
  const paddedPct = roundedPct < 10 ? `0${roundedPct}` : `${roundedPct}`;
  const dashOffset = RING_CIRCUMFERENCE * (1 - Math.min(100, Math.max(0, displayProgress)) / 100);
  const headingText = roundedPct >= 100 ? 'PORTFOLIO READY' : 'INITIALIZING PORTFOLIO...';

  return (
    <div
      id="profile-circle-preloader"
      role="status"
      aria-live="polite"
      aria-label={`Loading portfolio ${roundedPct}%`}
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center px-4 py-6 bg-[#030714] overflow-hidden select-none transition-all duration-500 ease-out ${
        isExiting ? 'opacity-0 scale-[1.03] pointer-events-none' : 'opacity-100 scale-100'
      }`}
    >
      {/* Subtle Digital Cyber Grid Backdrop (pure CSS, zero extra DOM) */}
      <div className="cyber-portal-grid absolute inset-0 pointer-events-none" aria-hidden="true" />

      {/* Layered Ambient Radial Aurora Glows */}
      <div
        className="absolute inset-0 pointer-events-none"
        aria-hidden="true"
        style={{
          background:
            'radial-gradient(circle at 50% 44%, rgba(22,139,255,0.22) 0%, rgba(147,51,255,0.12) 28%, rgba(3,7,20,0.92) 66%, #02040b 100%)'
        }}
      />
      <div
        className="cyber-portal-glow-pulse absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[min(86vw,520px)] aspect-square rounded-full pointer-events-none"
        aria-hidden="true"
        style={{
          background:
            'radial-gradient(circle, rgba(0,217,255,0.16) 0%, rgba(147,51,255,0.1) 42%, transparent 72%)'
        }}
      />

      {/* Central Portal Stack */}
      <div className="relative z-10 flex flex-col items-center justify-center w-full max-w-lg portal-entrance">
        {/* Small Glowing ILS Brand Mark */}
        <div className="mb-3 sm:mb-4 flex items-center gap-2" aria-hidden="true">
          <span className="w-7 h-px bg-gradient-to-r from-transparent to-[#00D9FF]/80" />
          <span className="px-2.5 py-0.5 rounded-md border border-[#00D9FF]/45 bg-[#071430]/75 backdrop-blur-md font-orbitron text-[10px] sm:text-[11px] font-bold tracking-[0.28em] text-[#00D9FF] shadow-[0_0_18px_rgba(0,217,255,0.35)]">
            {brandInitials}
          </span>
          <span className="w-7 h-px bg-gradient-to-l from-transparent to-[#EC00FF]/80" />
        </div>

        {/* Circular Digital Cyber Portal */}
        <div className="relative flex items-center justify-center w-[224px] h-[224px] sm:w-[268px] sm:h-[268px] md:w-[300px] md:h-[300px]">
          {/* Outer Orbiting Particles Layer 1 (Cyan / Blue) */}
          <div
            className="portal-orbit-slow absolute inset-[-6%] pointer-events-none"
            aria-hidden="true"
          >
            <span className="absolute top-0 left-1/2 -translate-x-1/2 w-2 h-2 rounded-full bg-[#00D9FF] shadow-[0_0_12px_#00D9FF,0_0_24px_#168BFF]" />
            <span className="absolute bottom-[10%] left-[12%] w-1.5 h-1.5 rounded-full bg-[#168BFF] shadow-[0_0_10px_#168BFF]" />
            <span className="absolute bottom-[18%] right-[8%] w-1.5 h-1.5 rounded-full bg-[#00D9FF] shadow-[0_0_10px_#00D9FF]" />
          </div>

          {/* Outer Orbiting Particles Layer 2 (Purple / Magenta, Reverse) */}
          <div
            className="portal-orbit-reverse absolute inset-[-2%] pointer-events-none"
            aria-hidden="true"
          >
            <span className="absolute top-[14%] right-[8%] w-2 h-2 rounded-full bg-[#EC00FF] shadow-[0_0_12px_#EC00FF,0_0_24px_#9333FF]" />
            <span className="absolute top-[52%] left-0 -translate-x-1/2 w-1.5 h-1.5 rounded-full bg-[#9333FF] shadow-[0_0_10px_#9333FF]" />
            <span className="absolute bottom-0 left-[55%] w-1.5 h-1.5 rounded-full bg-[#EC00FF] shadow-[0_0_10px_#EC00FF]" />
          </div>

          {/* Futuristic SVG Holographic Rings & Dynamic Progress Indicator */}
          <svg
            className="absolute inset-0 w-full h-full overflow-visible pointer-events-none"
            viewBox="0 0 300 300"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="cyberProgressGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#00D9FF" />
                <stop offset="38%" stopColor="#168BFF" />
                <stop offset="72%" stopColor="#9333FF" />
                <stop offset="100%" stopColor="#EC00FF" />
              </linearGradient>
              <linearGradient id="cyberOuterGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#168BFF" stopOpacity="0.95" />
                <stop offset="50%" stopColor="#00D9FF" stopOpacity="0.2" />
                <stop offset="100%" stopColor="#168BFF" stopOpacity="0.95" />
              </linearGradient>
              <linearGradient id="cyberHoloGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#9333FF" stopOpacity="0.95" />
                <stop offset="50%" stopColor="#EC00FF" stopOpacity="0.8" />
                <stop offset="100%" stopColor="#00D9FF" stopOpacity="0.15" />
              </linearGradient>
              <filter id="cyberGlow" x="-25%" y="-25%" width="150%" height="150%">
                <feGaussianBlur stdDeviation="2.6" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {/* Layer 1: Outer Neon-Blue Rotating Segmented Ring */}
            <g className="portal-spin-cw" style={{ transformOrigin: '150px 150px' }}>
              <circle
                cx="150"
                cy="150"
                r="142"
                fill="none"
                stroke="url(#cyberOuterGrad)"
                strokeWidth="1.5"
                strokeDasharray="68 18 14 14 54 22"
                strokeLinecap="round"
                opacity="0.9"
              />
              {/* Subtle precision ticks */}
              <circle
                cx="150"
                cy="150"
                r="136"
                fill="none"
                stroke="#00D9FF"
                strokeWidth="1.2"
                strokeDasharray="2 14"
                opacity="0.45"
              />
              {/* Four cardinal reticle pips */}
              <circle cx="150" cy="8" r="2.5" fill="#00D9FF" filter="url(#cyberGlow)" />
              <circle cx="292" cy="150" r="2" fill="#168BFF" />
              <circle cx="150" cy="292" r="2.5" fill="#00D9FF" filter="url(#cyberGlow)" />
              <circle cx="8" cy="150" r="2" fill="#168BFF" />
            </g>

            {/* Layer 2: Dynamic Progress Track & Glowing Arc (Synced to real %) */}
            <circle
              cx="150"
              cy="150"
              r={RING_RADIUS}
              fill="none"
              stroke="rgba(22,139,255,0.18)"
              strokeWidth="3"
            />
            <circle
              cx="150"
              cy="150"
              r={RING_RADIUS}
              fill="none"
              stroke="url(#cyberProgressGrad)"
              strokeWidth="3.2"
              strokeLinecap="round"
              strokeDasharray={RING_CIRCUMFERENCE}
              strokeDashoffset={dashOffset}
              transform="rotate(-90 150 150)"
              filter="url(#cyberGlow)"
            />

            {/* Layer 3: Second Rotating Purple/Pink Holographic Ring (Counter-Clockwise) */}
            <g className="portal-spin-ccw" style={{ transformOrigin: '150px 150px' }}>
              <circle
                cx="150"
                cy="150"
                r="112"
                fill="none"
                stroke="url(#cyberHoloGrad)"
                strokeWidth="2"
                strokeDasharray="48 16 10 12 72 24"
                strokeLinecap="round"
                opacity="0.92"
              />
              <circle
                cx="150"
                cy="38"
                r="2.4"
                fill="#EC00FF"
                filter="url(#cyberGlow)"
              />
              <circle
                cx="150"
                cy="262"
                r="2"
                fill="#9333FF"
              />
            </g>

            {/* Layer 4: Inner Technical Hairline Reticle */}
            <circle
              cx="150"
              cy="150"
              r="102"
              fill="none"
              stroke="rgba(0,217,255,0.32)"
              strokeWidth="0.9"
              strokeDasharray="4 6"
            />
          </svg>

          {/* Center Real Admin Profile Picture inside Circular Glass Portal */}
          <div className="portal-avatar-reveal relative z-10 w-[144px] h-[144px] sm:w-[174px] sm:h-[174px] md:w-[192px] md:h-[192px] rounded-full p-[3px] bg-gradient-to-tr from-[#00D9FF] via-[#168BFF] to-[#EC00FF] shadow-[0_0_32px_rgba(0,217,255,0.45),0_0_54px_rgba(147,51,255,0.28)]">
            <div className="relative w-full h-full rounded-full overflow-hidden bg-[#050b1f] border border-white/30 shadow-[inset_0_2px_12px_rgba(255,255,255,0.2)]">
              {avatarSrc && !imageError ? (
                <img
                  src={avatarSrc}
                  alt={profile.fullName || 'IRAKOZE Lionel Sabin'}
                  onError={() => setImageError(true)}
                  className="w-full h-full object-cover object-center"
                  referrerPolicy="no-referrer"
                  loading="eager"
                  decoding="async"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center bg-gradient-to-tr from-[#06122e] via-[#0c1e4a] to-[#261144]">
                  <span className="font-orbitron font-black text-3xl sm:text-4xl text-transparent bg-clip-text bg-gradient-to-r from-[#00D9FF] via-white to-[#EC00FF]">
                    {brandInitials}
                  </span>
                </div>
              )}

              {/* Subtle Glass Reflection Sheen Overlay */}
              <div
                className="absolute inset-0 pointer-events-none"
                style={{
                  background:
                    'linear-gradient(135deg, rgba(255,255,255,0.22) 0%, rgba(255,255,255,0.03) 34%, transparent 58%, rgba(0,217,255,0.08) 100%)'
                }}
              />
            </div>
          </div>
        </div>

        {/* Dynamic Percentage Counter */}
        <div className="mt-5 sm:mt-6 flex flex-col items-center text-center">
          <div
            className="font-orbitron font-black tabular-nums leading-none tracking-[0.06em] text-transparent bg-clip-text bg-gradient-to-r from-[#00D9FF] via-white to-[#EC00FF]"
            style={{
              fontSize: 'clamp(2.4rem, 6vw, 3.6rem)',
              filter: 'drop-shadow(0 0 18px rgba(0,217,255,0.45))'
            }}
          >
            {paddedPct}
            <span className="text-[0.55em] font-bold text-[#00D9FF] ml-0.5">%</span>
          </div>

          <p className="mt-2 font-orbitron text-[11px] sm:text-xs font-bold tracking-[0.26em] text-[#00D9FF]">
            {headingText}
          </p>

          <p className="mt-1.5 min-h-[18px] text-xs sm:text-[13px] font-mono text-slate-300/90 transition-opacity duration-300">
            {statusMessage}
          </p>
        </div>

        {/* Subtle Hairline Divider */}
        <div
          className="mt-5 sm:mt-6 w-48 sm:w-64 h-px bg-gradient-to-r from-transparent via-[#00D9FF]/50 to-transparent"
          aria-hidden="true"
        />

        {/* Personal Branding */}
        <div className="mt-4 sm:mt-5 text-center space-y-1.5">
          <h1 className="font-orbitron font-extrabold text-sm sm:text-base md:text-lg tracking-[0.2em] text-white drop-shadow-[0_0_16px_rgba(22,139,255,0.45)]">
            IRAKOZE LIONEL SABIN
          </h1>
          <p className="font-mono text-[9.5px] sm:text-[11px] font-semibold tracking-[0.16em] text-slate-200/85">
            SOFTWARE DEVELOPER <span className="text-[#00D9FF] mx-1">|</span> FULL-STACK WEB ENGINEER
          </p>
          <p className="text-[11px] sm:text-xs italic text-[#c4b5fd]/90 tracking-wide">
            &ldquo;Building Digital Experiences&rdquo;
          </p>
        </div>
      </div>
    </div>
  );
};

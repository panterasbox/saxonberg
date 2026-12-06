import { useEffect, type ReactNode } from 'react';
import type { StreamAlert, StreamAlertAnimation } from '../../show/wire';
import { mediaUrl } from '../../hooks/useAlerts';
import { CHANNEL } from '../../show/channel';
import { palette } from '../../tokens/palette';
import { FACE_STACKS } from '../../tokens/faces';

/** A gift burst stamps once per gift, quickly, then the flourish (the requirements' sound table). */
const EACH_GAP_MS = 180;
/** The most stamps a burst plays — a big gift still stamps quickly, never for long. */
const EACH_MAX = 10;

/**
 * Play an alert's sound: a burst's `each` once per gift, then its sound.
 * A browser that refuses to play (no user gesture outside OBS) stays
 * silent — the alert still shows; OBS's browser source plays freely.
 */
function playSound(alert: StreamAlert): () => void {
  const timers: Array<ReturnType<typeof setTimeout>> = [];
  const play = (key: string) => {
    try {
      const audio = new Audio(mediaUrl(key));
      void audio.play().catch(() => undefined);
    } catch {
      // No audio element (a test page) — the alert shows without its sound.
    }
  };
  const each = alert.each !== undefined ? Math.min(EACH_MAX, Math.max(1, alert.count ?? 1)) : 0;
  for (let i = 0; i < each; i++) timers.push(setTimeout(() => play(alert.each!), i * EACH_GAP_MS));
  timers.push(setTimeout(() => play(alert.sound), each * EACH_GAP_MS));
  return () => timers.forEach(clearTimeout);
}

/** The Pantera's Box hex — three rhombi; filled when linked, drawn in outline when not. */
function Hex({ size, outline }: { size: number; outline: boolean }) {
  const paint = outline
    ? { fill: 'none', stroke: palette.text.fg, strokeWidth: 3 }
    : { fill: palette.text.fg };
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden>
      <path d="M50 50 L17.09 31 L50 12 L82.91 31 Z" {...paint} />
      <path d="M50 50 L82.91 31 L82.91 69 L50 88 Z" {...paint} />
      <path d="M50 50 L50 88 L17.09 69 L17.09 31 Z" {...paint} />
    </svg>
  );
}

/** A brass coin under the mark — money (bits, Super Chat, a tip in the game). */
function Coin({ size, children }: { size: number; children: ReactNode }) {
  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: '50%',
        background: `radial-gradient(circle at 35% 30%, #f0d77a, ${palette.accent} 60%, #8a6d12)`,
        border: `3px solid ${palette.brand.white}`,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {children}
    </div>
  );
}

/** The mark an alert's animation brings in, by brand and look. */
function Mark({ animation, linked }: { animation: StreamAlertAnimation; linked: boolean }) {
  switch (animation) {
    case 'seal':
      return <img src="/brand/saxonberg-seal.svg" width={150} height={150} alt="" style={{ animation: 'rodney-stamp 450ms cubic-bezier(.2,.9,.3,1.2) both' }} />;
    case 'seal-coin':
      return (
        <div style={{ animation: 'rodney-stamp 450ms cubic-bezier(.2,.9,.3,1.2) both' }}>
          <Coin size={150}>
            <img src="/brand/saxonberg-seal.svg" width={110} height={110} alt="" />
          </Coin>
        </div>
      );
    case 'hex':
      return (
        <div style={{ animation: 'rodney-hex-open 600ms ease-out both' }}>
          <Hex size={150} outline={!linked} />
        </div>
      );
    case 'hex-coin':
      return (
        <div style={{ animation: 'rodney-hex-open 600ms ease-out both' }}>
          <Coin size={150}>
            <Hex size={100} outline={!linked} />
          </Coin>
        </div>
      );
    case 'nameplate':
      return (
        <div
          style={{
            animation: 'rodney-slide-out 700ms ease-out both',
            fontFamily: FACE_STACKS.display,
            fontSize: 30,
            letterSpacing: '0.12em',
            color: palette.accent,
            whiteSpace: 'nowrap',
            textTransform: 'uppercase',
          }}
        >
          {CHANNEL.person}
        </div>
      );
  }
}

/**
 * ⭐ One alert in the lower third (broadcast D9), over the rotation for its
 * duration: the three brands by the act's job — the Saxonberg seal stamps
 * (the world: an arrival, a verdict, a tip), the Pantera's Box hex opens
 * (the community: subs, gifts, members, platform money — in outline for an
 * unlinked supporter), the Bobalu nameplate slides out to make room for a
 * raider. The words are the server's, as sent; the sound plays on mount.
 */
export default function AlertStage({ alert, height }: { alert: StreamAlert; height: number }) {
  useEffect(() => playSound(alert), [alert]);
  const formal = alert.brand === 'saxonberg';
  return (
    <div
      key={alert.id}
      data-testid="alert-stage"
      data-alert={alert.alert}
      data-brand={alert.brand}
      style={{
        position: 'absolute',
        inset: 0,
        height,
        boxSizing: 'border-box',
        padding: '0 40px',
        display: 'flex',
        alignItems: 'center',
        gap: 36,
        background: palette.bg.surface,
        animation: 'rodney-fade-in 400ms ease-out',
      }}
    >
      <style>{`
        @keyframes rodney-stamp { from { opacity: 0; transform: scale(1.8) rotate(-12deg); } to { opacity: 1; transform: none; } }
        @keyframes rodney-hex-open { from { opacity: 0; transform: scale(0.2) rotate(-60deg); } to { opacity: 1; transform: none; } }
        @keyframes rodney-slide-out { from { opacity: 0; transform: translateX(-120px); } to { opacity: 1; transform: none; } }
      `}</style>
      <Mark animation={alert.animation} linked={alert.linked} />
      <div
        style={{
          flex: 1,
          fontFamily: formal ? FACE_STACKS.display : FACE_STACKS.chrome,
          fontSize: formal ? 34 : 32,
          lineHeight: 1.25,
          color: palette.text.fg,
          animation: 'rodney-fade-in 600ms ease-out 250ms both',
        }}
      >
        {alert.words}
      </div>
    </div>
  );
}

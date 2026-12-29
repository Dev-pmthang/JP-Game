import type { CharacterVisual } from '../../core/schemas/character';

interface FighterPortraitProps {
  visual: CharacterVisual;
  className?: string;
}

/**
 * A bust drawn from the character's palette, matching the procedural fighter
 * on the stage. When a character supplies a portrait image, that is used instead.
 */
export function FighterPortrait({ visual, className }: FighterPortraitProps) {
  if (visual.portrait) {
    return <img src={visual.portrait} alt="" className={className} />;
  }

  const { primary, secondary, glow } = visual.palette;
  const hair = visual.palette.hair ?? secondary;
  const skin = visual.palette.skin ?? '#fde4cf';
  const style = visual.style.hair;

  return (
    <svg viewBox="0 0 120 120" aria-hidden="true" className={className}>
      <defs>
        <radialGradient id={`halo-${primary.slice(1)}`} cx="50%" cy="45%" r="60%">
          <stop offset="0%" stopColor={glow} stopOpacity="0.45" />
          <stop offset="100%" stopColor={glow} stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="120" height="120" fill="#0a0c1c" />
      <rect width="120" height="120" fill={`url(#halo-${primary.slice(1)})`} />

      {/* Hair behind the head */}
      {style === 'long' && <rect x="26" y="34" width="62" height="78" rx="22" fill={hair} opacity="0.85" />}
      {style === 'ponytail' && <path d="M38 40 L8 62 L30 92 L42 62 Z" fill={hair} opacity="0.85" />}
      {style === 'spiky' && <path d="M40 44 L14 36 L34 62 L16 70 L42 74 Z" fill={hair} opacity="0.85" />}

      {/* Shoulders and collar */}
      <path d="M16 120 Q22 88 60 86 Q98 88 104 120 Z" fill={primary} />
      <path d="M60 86 L52 120 L68 120 Z" fill={secondary} />
      <path d="M60 88 L60 120" stroke={glow} strokeWidth="2" />
      <rect x="53" y="74" width="14" height="16" fill={skin} opacity="0.85" />

      {/* Face */}
      <circle cx="60" cy="56" r="27" fill={skin} />
      <ellipse cx="50" cy="60" rx="4" ry="6.5" fill="#05060f" />
      <ellipse cx="72" cy="60" rx="4.5" ry="7" fill="#05060f" />
      <ellipse cx="50.5" cy="61" rx="2.2" ry="4" fill={glow} />
      <ellipse cx="72.5" cy="61" rx="2.6" ry="4.4" fill={glow} />
      <path d="M56 73 Q61 76 67 73" stroke="#7c4a3a" strokeWidth="1.8" fill="none" strokeLinecap="round" />

      {/* Fringe */}
      <path d="M32 56 A28 28 0 0 1 88 56 L82 50 L76 62 L68 48 L60 62 L52 48 L44 62 L38 50 Z" fill={hair} />
      {style === 'spiky' && <path d="M40 34 L36 10 L54 28 L62 6 L70 28 L88 14 L82 38 Z" fill={hair} />}

      {/* Visor band */}
      <rect x="32" y="45" width="56" height="3.5" fill={glow} />
    </svg>
  );
}

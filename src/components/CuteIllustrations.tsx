import { LightLevel } from '../utils/wellness';

/**
 * Top mascot that changes facial expression based on today's light level:
 * - calm (0): happy smiling face
 * - green (1-2): gentle calm smile
 * - orange (3): sweating worried face
 * - red (4+): warm hugging cheer-up character
 */
export function MoodMascot({
  level,
  className = 'w-14 h-14',
}: {
  level: LightLevel;
  className?: string;
}) {
  if (level === 'calm') {
    return (
      <svg
        viewBox="0 0 80 80"
        className={className}
        role="img"
        aria-label="開心的雲朵笑臉"
      >
        {/* Soft sun halo */}
        <circle cx="40" cy="40" r="35" fill="#DCEFFA" />
        {/* Little ears / puffs */}
        <circle cx="21" cy="25" r="10" fill="#FFFDF9" stroke="#5C4B3B" strokeWidth="2.8" />
        <circle cx="59" cy="25" r="10" fill="#FFFDF9" stroke="#5C4B3B" strokeWidth="2.8" />
        {/* Main face */}
        <ellipse cx="40" cy="43" rx="26" ry="23" fill="#FFFDF9" stroke="#5C4B3B" strokeWidth="2.8" />
        {/* Rosy cheeks */}
        <ellipse cx="24" cy="46" rx="5.5" ry="3.5" fill="#FFC2D1" opacity="0.85" />
        <ellipse cx="56" cy="46" rx="5.5" ry="3.5" fill="#FFC2D1" opacity="0.85" />
        {/* Happy curved eyes */}
        <path d="M27 38 Q31 32 35 38" fill="none" stroke="#5C4B3B" strokeWidth="3" strokeLinecap="round" />
        <path d="M45 38 Q49 32 53 38" fill="none" stroke="#5C4B3B" strokeWidth="3" strokeLinecap="round" />
        {/* Joyful smile */}
        <path d="M32 48 Q40 57 48 48" fill="none" stroke="#5C4B3B" strokeWidth="3" strokeLinecap="round" />
        {/* Tiny blue sparkle star */}
        <path d="M64 14 L65.8 19 L71 20.5 L65.8 22 L64 27 L62.2 22 L57 20.5 L62.2 19 Z" fill="#6AB8E0" />
      </svg>
    );
  }

  if (level === 'green') {
    return (
      <svg
        viewBox="0 0 80 80"
        className={className}
        role="img"
        aria-label="平靜微笑的小精靈"
      >
        <circle cx="40" cy="40" r="35" fill="#D1F1E1" />
        {/* Sprout leaf on top */}
        <path d="M40 20 Q40 11 49 10 Q48 19 40 20 Z" fill="#7CD1A7" stroke="#5C4B3B" strokeWidth="2.4" strokeLinejoin="round" />
        <path d="M40 20 Q39 13 31 13 Q33 20 40 20 Z" fill="#9AE2BF" stroke="#5C4B3B" strokeWidth="2.4" strokeLinejoin="round" />
        <ellipse cx="40" cy="44" rx="26" ry="22.5" fill="#FFFDF9" stroke="#5C4B3B" strokeWidth="2.8" />
        <ellipse cx="24" cy="47" rx="5" ry="3.2" fill="#FFD3B0" opacity="0.85" />
        <ellipse cx="56" cy="47" rx="5" ry="3.2" fill="#FFD3B0" opacity="0.85" />
        {/* Calm round eyes */}
        <circle cx="31" cy="40" r="3.4" fill="#5C4B3B" />
        <circle cx="32" cy="38.8" r="1.1" fill="#FFFFFF" />
        <circle cx="49" cy="40" r="3.4" fill="#5C4B3B" />
        <circle cx="50" cy="38.8" r="1.1" fill="#FFFFFF" />
        {/* Gentle smile */}
        <path d="M34 49 Q40 53.5 46 49" fill="none" stroke="#5C4B3B" strokeWidth="2.8" strokeLinecap="round" />
      </svg>
    );
  }

  if (level === 'orange') {
    return (
      <svg
        viewBox="0 0 80 80"
        className={className}
        role="img"
        aria-label="流汗擔心的小表情"
      >
        <circle cx="40" cy="40" r="35" fill="#FFE2C7" />
        <ellipse cx="40" cy="43" rx="26" ry="23" fill="#FFFDF9" stroke="#5C4B3B" strokeWidth="2.8" />
        {/* Worried brows */}
        <path d="M25 32 Q29 30 34 34" fill="none" stroke="#5C4B3B" strokeWidth="2.6" strokeLinecap="round" />
        <path d="M55 32 Q51 30 46 34" fill="none" stroke="#5C4B3B" strokeWidth="2.6" strokeLinecap="round" />
        {/* Eyes */}
        <circle cx="31" cy="40" r="3.2" fill="#5C4B3B" />
        <circle cx="49" cy="40" r="3.2" fill="#5C4B3B" />
        {/* Wavy mouth */}
        <path d="M32 50 Q36 47 40 50 Q44 53 48 50" fill="none" stroke="#5C4B3B" strokeWidth="2.8" strokeLinecap="round" />
        {/* Sweat drop */}
        <path d="M59 23 C59 23 65 31 65 35 C65 38.5 62.3 41 59 41 C55.7 41 53 38.5 53 35 C53 31 59 23 59 23 Z" fill="#8CD0F2" stroke="#5C4B3B" strokeWidth="2.2" />
        <ellipse cx="57.2" cy="34.5" rx="1.3" ry="2.2" fill="#FFFFFF" opacity="0.9" />
      </svg>
    );
  }

  // Red level: warm hugging cheer-up character
  return (
    <svg
      viewBox="0 0 80 80"
      className={className}
      role="img"
      aria-label="給你一個擁抱打氣的角色"
    >
      <circle cx="40" cy="40" r="35" fill="#FFD5E0" />
      {/* Tiny floating heart */}
      <path
        d="M40 19 C36 13 28 16 32 23 C34.5 26 40 29 40 29 C40 29 45.5 26 48 23 C52 16 44 13 40 19 Z"
        fill="#F07396"
        stroke="#5C4B3B"
        strokeWidth="2.1"
        strokeLinejoin="round"
      />
      {/* Body/Head */}
      <ellipse cx="40" cy="47" rx="25" ry="22" fill="#FFFDF9" stroke="#5C4B3B" strokeWidth="2.8" />
      {/* Rosy warm cheeks */}
      <ellipse cx="25" cy="49" rx="5.5" ry="3.5" fill="#FFC2D1" />
      <ellipse cx="55" cy="49" rx="5.5" ry="3.5" fill="#FFC2D1" />
      {/* Soft closed comforting eyes */}
      <path d="M27 42 Q31 45 35 42" fill="none" stroke="#5C4B3B" strokeWidth="2.8" strokeLinecap="round" />
      <path d="M45 42 Q49 45 53 42" fill="none" stroke="#5C4B3B" strokeWidth="2.8" strokeLinecap="round" />
      {/* Warm gentle smile */}
      <path d="M35 50 Q40 54 45 50" fill="none" stroke="#5C4B3B" strokeWidth="2.6" strokeLinecap="round" />
      {/* Cute hugging arms holding a little pink heart */}
      <path d="M16 48 C15 58 24 63 32 58" fill="#FFFDF9" stroke="#5C4B3B" strokeWidth="2.8" strokeLinecap="round" />
      <path d="M64 48 C65 58 56 63 48 58" fill="#FFFDF9" stroke="#5C4B3B" strokeWidth="2.8" strokeLinecap="round" />
      <path
        d="M40 56 C37.5 52 32 54 34.5 59 C36.2 61.8 40 64 40 64 C40 64 43.8 61.8 45.5 59 C48 54 42.5 52 40 56 Z"
        fill="#FF9EB6"
        stroke="#5C4B3B"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Section 1 icon: Cute cloud & warm sun */
export function MoodCloudSunIcon({ className = 'w-11 h-11' }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      {/* Sun behind cloud */}
      <circle cx="43" cy="22" r="11" fill="#FFD98A" stroke="#5C4B3B" strokeWidth="2.6" />
      <g stroke="#E9A84C" strokeWidth="2.6" strokeLinecap="round">
        <line x1="43" y1="5" x2="43" y2="8" />
        <line x1="56" y1="12" x2="53.8" y2="14.2" />
        <line x1="60" y1="24" x2="57" y2="24" />
        <line x1="30" y1="11" x2="32.2" y2="13.2" />
      </g>
      {/* Cute fluffy cloud */}
      <path
        d="M17 48 H46 C51.5 48 55 44.3 55 39.5 C55 35.1 51.9 31.6 47.6 31.1 C46.4 24.8 40.9 20.5 34.4 20.5 C27.4 20.5 21.8 25.6 20.8 32.3 C15.2 32.9 11 36.6 11 41.2 C11 45.4 13.7 48 17 48 Z"
        fill="#FFFDF9"
        stroke="#5C4B3B"
        strokeWidth="2.6"
        strokeLinejoin="round"
      />
      <circle cx="26" cy="38" r="2.1" fill="#5C4B3B" />
      <circle cx="39" cy="38" r="2.1" fill="#5C4B3B" />
      <path d="M30 41.5 Q32.5 44 35 41.5" fill="none" stroke="#5C4B3B" strokeWidth="2.2" strokeLinecap="round" />
      <ellipse cx="21" cy="41.5" rx="2.8" ry="1.8" fill="#FFC2D1" />
      <ellipse cx="44" cy="41.5" rx="2.8" ry="1.8" fill="#FFC2D1" />
    </svg>
  );
}

/** Section 2 icon: Cute sticky note & little footprint */
export function BehaviorNoteIcon({ className = 'w-11 h-11' }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      {/* Sticky note */}
      <rect
        x="11"
        y="12"
        width="36"
        height="40"
        rx="8"
        transform="rotate(-6 29 32)"
        fill="#FFE5CC"
        stroke="#5C4B3B"
        strokeWidth="2.6"
      />
      {/* Tape */}
      <rect
        x="21"
        y="8"
        width="16"
        height="8"
        rx="3"
        transform="rotate(-6 29 12)"
        fill="#B8E6D0"
        stroke="#5C4B3B"
        strokeWidth="2"
      />
      {/* Note lines */}
      <path d="M20 26 L36 24" stroke="#5C4B3B" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M21 34 L33 32.5" stroke="#5C4B3B" strokeWidth="2.4" strokeLinecap="round" />
      {/* Cute little bear paw / footprint badge */}
      <g transform="translate(42, 41)">
        <circle cx="0" cy="0" r="12" fill="#FFFDF9" stroke="#5C4B3B" strokeWidth="2.4" />
        <ellipse cx="0" cy="2.5" rx="5.2" ry="4.2" fill="#F2B485" />
        <circle cx="-5.2" cy="-3.2" r="2.2" fill="#F2B485" />
        <circle cx="0" cy="-5.2" r="2.3" fill="#F2B485" />
        <circle cx="5.2" cy="-3.2" r="2.2" fill="#F2B485" />
      </g>
    </svg>
  );
}

/** Section 3 icon: Cute crescent moon wearing a nightcap */
export function SleepMoonIcon({ className = 'w-11 h-11' }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      {/* Night sky halo */}
      <circle cx="32" cy="34" r="24" fill="#E3F2FA" />
      {/* Crescent moon */}
      <path
        d="M38 14 C25 14 15 24 15 37 C15 48.5 24 55 34.5 55 C44.5 55 51.5 48 53 40 C48 42.5 41 42 36.5 37 C31.5 31.5 32 21.5 38 14 Z"
        fill="#FFE8A3"
        stroke="#5C4B3B"
        strokeWidth="2.6"
        strokeLinejoin="round"
      />
      {/* Nightcap */}
      <path
        d="M17 26 Q24 9 43 10 Q38 18 33 21 Q25 23 17 26 Z"
        fill="#B5DDF5"
        stroke="#5C4B3B"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <circle cx="44.5" cy="11" r="4.2" fill="#FFFDF9" stroke="#5C4B3B" strokeWidth="2.4" />
      {/* Sleepy eye & smile */}
      <path d="M24 38 Q27 41 30 38" fill="none" stroke="#5C4B3B" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M28 45 Q31.5 47 34.5 44.5" fill="none" stroke="#5C4B3B" strokeWidth="2.2" strokeLinecap="round" />
      <ellipse cx="22.5" cy="43" rx="2.6" ry="1.8" fill="#FFC2D1" />
      {/* Tiny stars */}
      <circle cx="51" cy="24" r="2.2" fill="#F2B950" />
      <circle cx="47" cy="31" r="1.4" fill="#89C9EC" />
    </svg>
  );
}

/** Section 4 icon: Gentle medicine & notebook */
export function CareNoteIcon({ className = 'w-11 h-11' }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <circle cx="32" cy="32" r="24" fill="#E6F5EC" />
      {/* Cute notebook */}
      <rect x="16" y="14" width="32" height="36" rx="7" fill="#FFFDF9" stroke="#5C4B3B" strokeWidth="2.6" />
      {/* Spine rings */}
      <circle cx="16" cy="23" r="2.2" fill="#96DAB8" stroke="#5C4B3B" strokeWidth="1.8" />
      <circle cx="16" cy="32" r="2.2" fill="#96DAB8" stroke="#5C4B3B" strokeWidth="1.8" />
      <circle cx="16" cy="41" r="2.2" fill="#96DAB8" stroke="#5C4B3B" strokeWidth="1.8" />
      {/* Heart cross */}
      <path
        d="M32 25 C29.5 21.5 24 23.5 26.5 28 C28.2 30.5 32 33 32 33 C32 33 35.8 30.5 37.5 28 C40 23.5 34.5 21.5 32 25 Z"
        fill="#FFC2D1"
        stroke="#5C4B3B"
        strokeWidth="2.1"
        strokeLinejoin="round"
      />
      <path d="M24 39 H40" stroke="#5C4B3B" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M27 44 H37" stroke="#B7A38E" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

/** Comforting hug heart icon for 1925 care reminder card */
export function WarmHeartIcon({ className = 'w-11 h-11' }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <circle cx="32" cy="32" r="27" fill="#FFE6EC" />
      <path
        d="M32 50 C32 50 13 38.5 13 24.5 C13 17.5 19 13 25 13 C28.8 13 31 15.2 32 17.5 C33 15.2 35.2 13 39 13 C45 13 51 17.5 51 24.5 C51 38.5 32 50 32 50 Z"
        fill="#FFAFC3"
        stroke="#5C4B3B"
        strokeWidth="2.6"
        strokeLinejoin="round"
      />
      <circle cx="25" cy="27" r="2.2" fill="#5C4B3B" />
      <circle cx="39" cy="27" r="2.2" fill="#5C4B3B" />
      <path d="M28 32 Q32 36 36 32" fill="none" stroke="#5C4B3B" strokeWidth="2.3" strokeLinecap="round" />
      <ellipse cx="21" cy="31" rx="2.8" ry="1.8" fill="#FF87A7" opacity="0.65" />
      <ellipse cx="43" cy="31" rx="2.8" ry="1.8" fill="#FF87A7" opacity="0.65" />
    </svg>
  );
}

/** Exercise offset icon: Cute pastel running sneaker with happy sparkle */
export function ExerciseSparkIcon({ className = 'w-11 h-11' }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <circle cx="32" cy="33" r="24" fill="#E6F8EE" />
      {/* Little motion lines */}
      <path d="M9 31 H16" stroke="#6AC499" strokeWidth="2.8" strokeLinecap="round" />
      <path d="M7 38 H13" stroke="#96DAB8" strokeWidth="2.5" strokeLinecap="round" />
      {/* Cute pastel sneaker */}
      <path
        d="M17 36 C17 30 22 25 27 25 L31 32 C34 34 40 34 46 35 C51 35.8 54 39 54 43 L54 46 C54 47.6 52.6 49 51 49 L19 49 C17.3 49 16 47.7 16 46 L16 39 C16 37.8 16.4 36.8 17 36 Z"
        fill="#FFFDF9"
        stroke="#5C4B3B"
        strokeWidth="2.6"
        strokeLinejoin="round"
      />
      {/* Mint shoe body accent */}
      <path
        d="M16.5 42 L53.5 42 L53.5 46 C53.5 47.4 52.4 48.5 51 48.5 L19 48.5 C17.6 48.5 16.5 47.4 16.5 46 Z"
        fill="#B8E6D0"
      />
      {/* Shoelace stripes */}
      <path d="M31 31 L34 35" stroke="#5C4B3B" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M36 32.5 L38.5 36" stroke="#5C4B3B" strokeWidth="2.2" strokeLinecap="round" />
      {/* Cute smile on shoe side */}
      <circle cx="24.5" cy="39" r="1.8" fill="#5C4B3B" />
      <circle cx="29.5" cy="39" r="1.8" fill="#5C4B3B" />
      <ellipse cx="21.5" cy="41.5" rx="2.1" ry="1.3" fill="#FFC2D1" />
      {/* Little star sparkle */}
      <path
        d="M47 16 L48.6 20.4 L53 22 L48.6 23.6 L47 28 L45.4 23.6 L41 22 L45.4 20.4 Z"
        fill="#FFD47D"
        stroke="#5C4B3B"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
    </svg>
  );
}


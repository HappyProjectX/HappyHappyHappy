import React from 'react';

interface FiligreeCornersProps {
  tone?: 'gold' | 'patronus' | 'emerald';
  size?: 'sm' | 'md' | 'lg';
}

const TONE_STROKES: Record<NonNullable<FiligreeCornersProps['tone']>, { main: string; accent: string }> = {
  gold: { main: 'rgba(230, 184, 92, 0.72)', accent: 'rgba(255, 243, 207, 0.9)' },
  patronus: { main: 'rgba(125, 211, 252, 0.74)', accent: 'rgba(255, 243, 207, 0.82)' },
  emerald: { main: 'rgba(110, 231, 183, 0.72)', accent: 'rgba(253, 230, 138, 0.85)' },
};

const SIZE_CLASSES: Record<NonNullable<FiligreeCornersProps['size']>, string> = {
  sm: 'h-5 w-5',
  md: 'h-7 w-7',
  lg: 'h-9 w-9',
};

const CornerOrnament: React.FC<{
  className: string;
  mainStroke: string;
  accentStroke: string;
}> = ({ className, mainStroke, accentStroke }) => (
  <svg
    aria-hidden="true"
    viewBox="0 0 36 36"
    fill="none"
    className={`pointer-events-none absolute ${className}`}
  >
    {/* Primary filigree L-bracket */}
    <path
      d="M2 30V9.5C2 5.36 5.36 2 9.5 2H30"
      stroke={mainStroke}
      strokeWidth="1.25"
      strokeLinecap="round"
    />
    {/* Inner delicate flourish */}
    <path
      d="M6.5 23V11C6.5 8.51 8.51 6.5 11 6.5H23"
      stroke={mainStroke}
      strokeWidth="0.75"
      strokeOpacity="0.65"
      strokeLinecap="round"
    />
    {/* Corner diamond star rivet */}
    <path
      d="M8 5.2L9.4 8L12.2 9.4L9.4 10.8L8 13.6L6.6 10.8L3.8 9.4L6.6 8L8 5.2Z"
      fill={accentStroke}
      fillOpacity="0.88"
    />
  </svg>
);

export const FiligreeCorners: React.FC<FiligreeCornersProps> = ({
  tone = 'gold',
  size = 'md',
}) => {
  const { main, accent } = TONE_STROKES[tone];
  const dim = SIZE_CLASSES[size];

  return (
    <>
      <CornerOrnament
        className={`top-1.5 left-1.5 ${dim}`}
        mainStroke={main}
        accentStroke={accent}
      />
      <CornerOrnament
        className={`top-1.5 right-1.5 ${dim} scale-x-[-1]`}
        mainStroke={main}
        accentStroke={accent}
      />
      <CornerOrnament
        className={`bottom-1.5 left-1.5 ${dim} scale-y-[-1]`}
        mainStroke={main}
        accentStroke={accent}
      />
      <CornerOrnament
        className={`bottom-1.5 right-1.5 ${dim} scale-x-[-1] scale-y-[-1]`}
        mainStroke={main}
        accentStroke={accent}
      />
    </>
  );
};

export const FiligreeDivider: React.FC<{
  tone?: 'gold' | 'patronus';
  className?: string;
}> = ({ tone = 'gold', className = '' }) => {
  const lineColor =
    tone === 'patronus'
      ? 'from-transparent via-[#7dd3fc]/45 to-transparent'
      : 'from-transparent via-[#e6b85c]/45 to-transparent';
  const starColor = tone === 'patronus' ? '#cbefff' : '#f3d082';

  return (
    <div
      aria-hidden="true"
      className={`flex items-center justify-center gap-3 ${className}`}
    >
      <span className={`h-px flex-1 bg-gradient-to-r ${lineColor}`} />
      <svg viewBox="0 0 18 18" className="h-3 w-3 shrink-0" fill="none">
        <path
          d="M9 1L10.8 7.2L17 9L10.8 10.8L9 17L7.2 10.8L1 9L7.2 7.2L9 1Z"
          fill={starColor}
          fillOpacity="0.85"
        />
      </svg>
      <span className={`h-px flex-1 bg-gradient-to-r ${lineColor}`} />
    </div>
  );
};

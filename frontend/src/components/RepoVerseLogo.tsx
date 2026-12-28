export type LogoVariant = 'dark' | 'light' | 'mono-white' | 'mono-black' | 'app-icon';
export type LogoLayout = 'symbol' | 'horizontal';

export interface RepoVerseLogoProps {
  variant?: LogoVariant;
  layout?: LogoLayout;
  size?: number;
  className?: string;
}

/**
 * Official RepoVerse Brand Mark — THE MODULAR OPEN CUBE.
 * Isometric geometry (64x64 grid): three distinct structural faces separated
 * by clean negative-space channels, with an intentional open right frame
 * housing the core Signal Red dependency module.
 *
 * Zero gradients, zero glows, zero drop shadows. Recognizable at 16px+.
 */
export function RepoVerseCube({
  variant = 'dark',
  size = 24,
  className,
}: {
  variant?: LogoVariant;
  size?: number;
  className?: string;
}) {
  const isLight = variant === 'light' || variant === 'mono-black';
  const isMono = variant === 'mono-white' || variant === 'mono-black';

  const primary = isLight ? '#111111' : '#F5F5F5';
  const secondary = isMono ? primary : isLight ? '#555555' : '#777777';
  const accent = isMono ? primary : '#E53935';
  const bg = variant === 'app-icon' ? '#111111' : null;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {bg ? <rect width="64" height="64" rx="12" fill={bg} /> : null}

      <g transform={bg ? 'translate(8, 8) scale(0.75)' : undefined}>
        {/* Top structural face (architectural layer) */}
        <polygon points="32,7 53,19.1 32,31.2 11,19.1" fill={primary} />

        {/* Left solid face (modules & files) separated by negative-space channel */}
        <polygon points="9.5,22 30.2,34 30.2,57 9.5,44.9" fill={secondary} />

        {/* Right open structural frame (suggesting discovery & exploration) */}
        <path
          d="M33.8 34 L54.5 22 L54.5 34.5 L49 37.7 L49 30.2 L38.5 36.2 L38.5 48.2 L44.2 44.9 L49 47.7 L33.8 57 Z"
          fill={primary}
        />

        {/* Core modular dependency block inside the open cavity (Signal Red) */}
        <polygon points="44.2,34.4 54.5,40.4 44.2,46.4 38.5,43.1" fill={accent} />
      </g>
    </svg>
  );
}

export function RepoVerseLogo({
  variant = 'dark',
  layout = 'horizontal',
  size = 24,
  className,
}: RepoVerseLogoProps) {
  if (layout === 'symbol') {
    return <RepoVerseCube variant={variant} size={size} className={className} />;
  }

  const textColor =
    variant === 'light' || variant === 'mono-black' ? '#111111' : '#F5F5F5';

  return (
    <span
      className={className}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: Math.max(8, Math.round(size * 0.36)),
        lineHeight: 1,
        userSelect: 'none',
      }}
    >
      <RepoVerseCube variant={variant} size={size} />
      <span
        style={{
          fontFamily: "'Space Grotesk', 'Geist', system-ui, -apple-system, sans-serif",
          fontSize: Math.round(size * 0.74),
          fontWeight: 600,
          letterSpacing: '-0.025em',
          color: textColor,
        }}
      >
        RepoVerse
      </span>
    </span>
  );
}

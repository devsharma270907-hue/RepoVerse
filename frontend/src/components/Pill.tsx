import type { ButtonHTMLAttributes, ReactNode } from 'react';

export type PillVariant = 'default' | 'accent' | 'success' | 'warning' | 'danger' | 'steel';

export interface PillProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  variant?: PillVariant;
  selected?: boolean;
  interactive?: boolean;
  children: ReactNode;
}

/**
 * Standardized Pill component for tags, filters, status indicators, and metadata badges.
 * Preserves layout geometry, supports keyboard focus, and avoids hover clipping/overlap.
 */
export function Pill({
  variant = 'default',
  selected = false,
  interactive = false,
  disabled = false,
  className,
  onClick,
  children,
  ...rest
}: PillProps) {
  const isButton = Boolean(interactive || onClick);
  const classes = [
    'rv-pill',
    variant !== 'default' ? `rv-pill--${variant}` : '',
    selected ? 'rv-pill--selected' : '',
    isButton ? 'rv-pill--interactive' : '',
    disabled ? 'rv-pill--disabled' : '',
    className ?? '',
  ]
    .filter(Boolean)
    .join(' ');

  if (isButton) {
    return (
      <button
        type="button"
        className={classes}
        disabled={disabled}
        aria-pressed={selected || undefined}
        onClick={onClick}
        {...rest}
      >
        {children}
      </button>
    );
  }

  return (
    <span className={classes} aria-disabled={disabled || undefined}>
      {children}
    </span>
  );
}

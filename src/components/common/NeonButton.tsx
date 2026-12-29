import type { ButtonHTMLAttributes, ReactNode, Ref } from 'react';
import { Link } from 'react-router-dom';

type Variant = 'primary' | 'secondary';

const BASE =
  'cut-corners inline-flex min-h-12 items-center justify-center gap-2 px-6 py-3 text-center text-base font-bold uppercase tracking-wider transition duration-150';

const VARIANTS: Record<Variant, string> = {
  primary:
    'bg-neon-pink-deep text-white shadow-[0_0_24px_rgb(255_45_120/0.55)] hover:brightness-90 active:translate-y-px',
  secondary: 'bg-panel-2 text-neon-cyan ring-1 ring-inset ring-neon-cyan/50 hover:bg-neon-cyan/15 active:translate-y-px',
};

const DISABLED = 'cursor-not-allowed bg-slate-700 text-slate-400 shadow-none';

interface NeonButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  children: ReactNode;
  ref?: Ref<HTMLButtonElement>;
}

export function NeonButton({ variant = 'primary', className = '', disabled, children, ref, ...rest }: NeonButtonProps) {
  return (
    <button
      ref={ref}
      type="button"
      disabled={disabled}
      className={`${BASE} ${disabled ? DISABLED : VARIANTS[variant]} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}

interface NeonLinkProps {
  to: string;
  variant?: Variant;
  className?: string;
  children: ReactNode;
}

/** Navigation that looks like a button but is a real link. */
export function NeonLink({ to, variant = 'primary', className = '', children }: NeonLinkProps) {
  return (
    <Link to={to} className={`${BASE} ${VARIANTS[variant]} ${className}`}>
      {children}
    </Link>
  );
}

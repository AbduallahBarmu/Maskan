export interface PatternProps {
  tone?: 'teal' | 'gold';
  /** Fades the pattern out across the panel. */
  fade?: boolean;
}

/** Eight-point star lattice behind panels and the footer. Decorative only. */
export function Pattern({ tone = 'teal', fade = false }: PatternProps) {
  const className = ['pat', tone === 'gold' && 'gold', fade && 'fade'].filter(Boolean).join(' ');
  return <div className={className} aria-hidden="true" />;
}

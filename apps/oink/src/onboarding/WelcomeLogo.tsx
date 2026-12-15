import type { CSSProperties } from 'react';

const BRIDGE = 'M10.5 16H20.5L32 29L43.5 16H53.5L35.5 38.5Q32 42.5 28.5 38.5Z';
const LEFT_WING = 'M9 22.5L19.5 34.5V48.5H9Z';
const RIGHT_WING = 'M55 22.5L44.5 34.5V48.5H55Z';

const STROKES: Array<{ d: string; dot?: boolean }> = [
  { d: 'M7 58V9L27.5 35.5L48 9V58' },
  { d: 'M70 25.5V58' },
  { d: 'M70 7h0', dot: true },
  { d: 'M93 25.5V58' },
  { d: 'M93 58V38.5a13 13 0 0 1 26 0V58' },
  { d: 'M142 5.5V58' },
  { d: 'M162.5 25.5L142 43.5' },
  { d: 'M150 37L165 58' },
];

export function WelcomeLogo({ leaving }: { leaving: boolean }) {
  return (
    <div className="ob-logo" data-leaving={leaving ? '' : undefined} role="img" aria-label="Mink">
      <svg className="ob-logo__mark" viewBox="4 8 56 48" aria-hidden>
        <path className="ob-logo__bridge brand-bridge" d={BRIDGE} pathLength={1} />
        <path className="ob-logo__ptr-path" d={LEFT_WING} pathLength={1} />
        <path className="ob-logo__ptr-path" d={RIGHT_WING} pathLength={1} />
      </svg>
      <svg className="ob-logo__word" viewBox="-6 -6 184 77" aria-hidden>
        {STROKES.map((s, i) => (
          <path
            key={i}
            d={s.d}
            pathLength={1}
            className={s.dot ? 'ob-logo__dot' : 'ob-logo__stroke'}
            style={{ '--i': i } as CSSProperties}
          />
        ))}
      </svg>
    </div>
  );
}

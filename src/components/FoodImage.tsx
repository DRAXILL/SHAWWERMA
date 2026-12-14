import { useState } from 'react';
import { isHttpsImageUrl } from '../lib/orders';

interface FoodImageProps {
  src: string | null | undefined;
  alt: string;
  height?: number;
  width?: number;
  radius?: number;
}

export function FoodImage({ src, alt, height = 84, width = 84, radius = 12 }: FoodImageProps) {
  const [broken, setBroken] = useState(false);
  const validSrc = !broken && isHttpsImageUrl(src) ? src : null;

  if (validSrc) {
    return (
      <img
        src={validSrc}
        alt={alt}
        loading="lazy"
        onError={() => setBroken(true)}
        style={{
          width,
          height,
          objectFit: 'cover',
          borderRadius: radius,
          border: '1px solid var(--border)',
          flexShrink: 0,
          display: 'block',
          background: 'var(--surface-2)',
        }}
      />
    );
  }

  return (
    <div
      aria-hidden="true"
      style={{
        width,
        height,
        borderRadius: radius,
        border: '1px solid var(--border)',
        background:
          'radial-gradient(circle at 30% 25%, rgba(245, 158, 11, 0.16), transparent 60%), var(--surface-2)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
        color: 'var(--accent)',
      }}
    >
      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
        <path d="M4 15c0-4.4 3.6-8 8-8s8 3.6 8 8" />
        <path d="M3 15h18l-1.2 3.2a2 2 0 0 1-1.9 1.3H6.1a2 2 0 0 1-1.9-1.3L3 15Z" />
        <path d="M9 11.5c1 .8 2 .8 3 0s2-.8 3 0" />
      </svg>
    </div>
  );
}

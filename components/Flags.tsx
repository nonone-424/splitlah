"use client";

/** Small, correctly proportioned inline SVG flags (no emoji dependence).
 * Union Jack: official 1:2 proportion drawn in a 20x10 viewBox.
 * Malaysia: 14 stripes, canton with crescent and a 14-point star. */

export function FlagGB({ width = 24 }: { width?: number }) {
  return (
    <svg width={width} height={width / 2} viewBox="0 0 60 30" aria-hidden="true" className="flag-svg">
      <clipPath id="gb-clip"><rect width="60" height="30" rx="3" /></clipPath>
      <g clipPath="url(#gb-clip)">
        <rect width="60" height="30" fill="#012169" />
        <path d="M0,0 60,30M60,0 0,30" stroke="#fff" strokeWidth="6" />
        <path d="M0,0 60,30M60,0 0,30" stroke="#C8102E" strokeWidth="4" />
        <path d="M30,0 v30 M0,15 h60" stroke="#fff" strokeWidth="10" />
        <path d="M30,0 v30 M0,15 h60" stroke="#C8102E" strokeWidth="6" />
      </g>
    </svg>
  );
}

export function FlagMY({ width = 24 }: { width?: number }) {
  // 14 stripes: alternate red/white; blue canton 1/2 height, crescent + star
  const stripes = Array.from({ length: 14 }, (_, i) => i);
  return (
    <svg width={width} height={width / 2} viewBox="0 0 60 30" aria-hidden="true" className="flag-svg">
      <clipPath id="my-clip"><rect width="60" height="30" rx="3" /></clipPath>
      <g clipPath="url(#my-clip)">
        <rect width="60" height="30" fill="#fff" />
        {stripes.filter(i => i % 2 === 0).map(i => (
          <rect key={i} y={(30 / 14) * i} width="60" height={30 / 14} fill="#CC0001" />
        ))}
        <rect width="30" height="15" fill="#010066" />
        <circle cx="11" cy="7.5" r="5" fill="#FFCC00" />
        <circle cx="13" cy="7.5" r="4.4" fill="#010066" />
        <path d="M20 2.2 21.2 5.6 24.8 5.6 21.9 7.7 23 11.1 20 9 17 11.1 18.1 7.7 15.2 5.6 18.8 5.6 Z" fill="#FFCC00" />
      </g>
    </svg>
  );
}

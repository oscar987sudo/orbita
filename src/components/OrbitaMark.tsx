import React, { useEffect, useId, useRef } from 'react';

interface OrbitaMarkProps {
  size?: number;
  className?: string;
  animate?: boolean;
}

/**
 * Custom animated Órbita logo:
 * A sleek metallic blue "O" pierced diagonally by a glowing meteorite using
 * native SVG SMIL (<animateTransform> / <animate>) so motion runs smoothly at
 * 60fps in every browser and iframe without CSS SVG-transform quirks.
 */
export function OrbitaMark({ size = 44, className = '', animate = true }: OrbitaMarkProps) {
  const uid = useId().replace(/:/g, '');
  const svgRef = useRef<SVGSVGElement | null>(null);
  const ringGradId = `orb-ring-${uid}`;
  const tailGradId = `orb-tail-${uid}`;
  const headGlowId = `orb-head-${uid}`;
  const backClipId = `orb-back-${uid}`;
  const frontClipId = `orb-front-${uid}`;

  useEffect(() => {
    const el = svgRef.current;
    if (!el || typeof el.pauseAnimations !== 'function') return;
    try {
      if (animate) el.unpauseAnimations();
      else el.pauseAnimations();
    } catch {
      // ignore unsupported SVG SMIL controls
    }
  }, [animate]);

  return (
    <svg
      ref={svgRef}
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-label="Órbita"
      role="img"
      className={`shrink-0 overflow-visible ${className}`}
    >
      <defs>
        <linearGradient id={ringGradId} x1="10" y1="8" x2="54" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#E0F2FE" />
          <stop offset="40%" stopColor="#60A5FA" />
          <stop offset="100%" stopColor="#1D4ED8" />
        </linearGradient>

        <linearGradient id={tailGradId} x1="-30" y1="0" x2="3" y2="0" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#3B82F6" stopOpacity="0" />
          <stop offset="45%" stopColor="#60A5FA" stopOpacity="0.45" />
          <stop offset="84%" stopColor="#BAE6FD" stopOpacity="0.92" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="1" />
        </linearGradient>

        <radialGradient id={headGlowId} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="1" />
          <stop offset="42%" stopColor="#7DD3FC" stopOpacity="0.9" />
          <stop offset="100%" stopColor="#2563EB" stopOpacity="0" />
        </radialGradient>

        {/* Split O into back (upper) and front (lower) halves for true pass-through depth */}
        <clipPath id={backClipId}>
          <rect x="0" y="0" width="64" height="32.5" />
        </clipPath>
        <clipPath id={frontClipId}>
          <rect x="0" y="31.5" width="64" height="33" />
        </clipPath>
      </defs>

      {/* Breathing ambient blue aura */}
      <circle cx="32" cy="32" r="22" fill="#3B82F6" fillOpacity="0.14">
        <animate
          attributeName="r"
          values="20;24.5;20"
          dur="2.8s"
          repeatCount="indefinite"
        />
        <animate
          attributeName="fill-opacity"
          values="0.08;0.22;0.08"
          dur="2.8s"
          repeatCount="indefinite"
        />
      </circle>

      {/* Subtle animated orbital ring behind the O */}
      <g transform="translate(32 32) rotate(-28)">
        <ellipse
          cx="0"
          cy="0"
          rx="28"
          ry="8.5"
          stroke="#60A5FA"
          strokeOpacity="0.35"
          strokeWidth="1.2"
          strokeDasharray="6 6"
        >
          <animate
            attributeName="stroke-dashoffset"
            from="0"
            to="-24"
            dur="1.6s"
            repeatCount="indefinite"
          />
        </ellipse>
      </g>

      {/* Back (upper) half of the O */}
      <g clipPath={`url(#${backClipId})`}>
        <circle cx="32" cy="32" r="16.5" stroke={`url(#${ringGradId})`} strokeWidth="6.4" />
      </g>

      {/* Secondary smaller orbiting spark traveling continuously along the ellipse */}
      <g transform="translate(32 32) rotate(-28)">
        <circle r="1.5" fill="#BAE6FD">
          <animateMotion
            path="M -28,0 A 28,8.5 0 1,1 28,0 A 28,8.5 0 1,1 -28,0"
            dur="2.6s"
            repeatCount="indefinite"
          />
          <animate
            attributeName="opacity"
            values="0.3;1;0.3"
            dur="1.3s"
            repeatCount="indefinite"
          />
        </circle>
      </g>

      {/* Primary Meteorite slicing diagonally straight through the O */}
      <g transform="translate(32 32) rotate(-28)">
        <g>
          <animateTransform
            attributeName="transform"
            type="translate"
            values="-36 0; 34 0; 34 0"
            keyTimes="0; 0.78; 1"
            dur="2.1s"
            repeatCount="indefinite"
          />
          <animate
            attributeName="opacity"
            values="0; 1; 1; 0; 0"
            keyTimes="0; 0.14; 0.66; 0.80; 1"
            dur="2.1s"
            repeatCount="indefinite"
          />

          {/* Glowing comet tail */}
          <path d="M-30 -0.5 L0 -3.1 L0 3.1 L-30 0.5 Z" fill={`url(#${tailGradId})`} />
          {/* Hot core streak */}
          <line
            x1="-20"
            y1="0"
            x2="0.5"
            y2="0"
            stroke="#F0F9FF"
            strokeWidth="1.7"
            strokeLinecap="round"
          />

          {/* Twinkling trailing sparks */}
          <circle cx="-11" cy="-2.8" r="1.1" fill="#E0F2FE">
            <animate attributeName="opacity" values="1;0.2;1" dur="0.45s" repeatCount="indefinite" />
          </circle>
          <circle cx="-18" cy="2.6" r="0.9" fill="#7DD3FC">
            <animate attributeName="opacity" values="0.3;1;0.3" dur="0.55s" repeatCount="indefinite" />
          </circle>
          <circle cx="-24" cy="-1" r="0.7" fill="#60A5FA">
            <animate attributeName="opacity" values="1;0.1;1" dur="0.4s" repeatCount="indefinite" />
          </circle>

          {/* Radial glow halo */}
          <circle cx="0.6" cy="0" r="7.2" fill={`url(#${headGlowId})`} />

          {/* Meteorite rock head */}
          <polygon
            points="4.8,0 1.6,-2.9 -2.5,-2.1 -3.5,0.6 -1.6,2.9 2.4,2.4"
            fill="#F8FAFC"
            stroke="#7DD3FC"
            strokeWidth="0.65"
          />
        </g>
      </g>

      {/* Front (lower) half of the O passing over the meteor line */}
      <g clipPath={`url(#${frontClipId})`}>
        <circle cx="32" cy="32" r="16.5" stroke={`url(#${ringGradId})`} strokeWidth="6.4" />
        <circle
          cx="32"
          cy="32"
          r="13.5"
          stroke="#E0F2FE"
          strokeOpacity="0.34"
          strokeWidth="0.9"
        />
      </g>

      {/* Impact flare flash right as the meteor crosses the center of the O */}
      <circle cx="32" cy="32" r="1" fill="#E0F2FE" opacity="0">
        <animate
          attributeName="r"
          values="1; 1; 9; 14; 1; 1"
          keyTimes="0; 0.34; 0.42; 0.54; 0.56; 1"
          dur="2.1s"
          repeatCount="indefinite"
        />
        <animate
          attributeName="opacity"
          values="0; 0; 0.55; 0; 0; 0"
          keyTimes="0; 0.34; 0.42; 0.54; 0.56; 1"
          dur="2.1s"
          repeatCount="indefinite"
        />
      </circle>

      {/* Crisp upper highlight on back rim */}
      <path
        d="M21 20.5 A15 15 0 0 1 38 17.8"
        stroke="#E0F2FE"
        strokeOpacity="0.5"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

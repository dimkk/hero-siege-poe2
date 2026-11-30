import React from 'react';
import { FactionId } from '../game/types';

export function TitleEmblemSvg({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 420 112"
      className={className}
      role="img"
      aria-label="Ironbound Siege"
      fill="none"
    >
      {/* Forged iron crest mark */}
      <g transform="translate(8, 12)">
        <path
          d="M36 4 L64 16 L60 54 L36 78 L12 54 L8 16 Z"
          fill="#1b1f27"
          stroke="#d99b38"
          strokeWidth="2.5"
        />
        <path
          d="M36 12 L56 21 L53 50 L36 68 L19 50 L16 21 Z"
          fill="#12151c"
          stroke="#6b5633"
          strokeWidth="1.2"
        />
        {/* Crossed siege blade & citadel spire */}
        <path d="M36 18 L41 36 L36 60 L31 36 Z" fill="#e8c45a" />
        <path d="M24 34 L48 34 L45 40 L27 40 Z" fill="#c9852c" />
        <circle cx="36" cy="36" r="3" fill="#0c0e12" />
      </g>

      {/* Display lockup */}
      <text
        x="92"
        y="56"
        fill="#f2eadc"
        fontFamily="Cinzel, Georgia, serif"
        fontWeight="700"
        fontSize="36"
        letterSpacing="3"
      >
        IRONBOUND
      </text>
      <text
        x="94"
        y="86"
        fill="#d99b38"
        fontFamily="Cinzel, Georgia, serif"
        fontWeight="600"
        fontSize="20"
        letterSpacing="8"
      >
        SIEGE
      </text>
      <line x1="94" y1="65" x2="360" y2="65" stroke="#574832" strokeWidth="1.2" />
    </svg>
  );
}

export function FactionCrestSvg({
  faction,
  className = 'w-5 h-5',
}: {
  faction: FactionId;
  className?: string;
}) {
  if (faction === 'iron_legion') {
    return (
      <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
        <path
          d="M12 2L20 5.5V12.5C20 17 16.5 20.5 12 22C7.5 20.5 4 17 4 12.5V5.5L12 2Z"
          fill="#1f3b2e"
          stroke="#3b9e6d"
          strokeWidth="1.8"
        />
        <path d="M12 6V17M8.5 10H15.5" stroke="#a6e3c2" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    );
  }
  if (faction === 'cinder_covenant') {
    return (
      <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
        <path
          d="M12 2C14.5 6 18 8.5 18 13.5C18 17.5 15.2 21 12 21C8.8 21 6 17.5 6 13.5C6 10.5 8 8.5 9.5 6.8C9.7 9 11 9.5 11.4 9.5C11 6.5 11.5 4.2 12 2Z"
          fill="#4a2212"
          stroke="#d97530"
          strokeWidth="1.8"
        />
        <circle cx="12" cy="14.5" r="2.2" fill="#f5b062" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      <path
        d="M12 2L19 12L12 22L5 12L12 2Z"
        fill="#192f47"
        stroke="#4c8cc4"
        strokeWidth="1.8"
      />
      <path d="M12 6.5L15.2 12L12 17.5L8.8 12L12 6.5Z" fill="#9bc9f2" />
    </svg>
  );
}

export function SkillIconSvg({
  kind,
  color,
  className = 'w-6 h-6',
}: {
  kind: 'LMB' | 'Q' | 'E' | 'R' | 'dash' | 'rally' | 'potion';
  color: string;
  className?: string;
}) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
      {kind === 'LMB' && (
        <>
          <path d="M5 19L19 5M14 5H19V10" stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M7 13L11 17" stroke="#f0ece4" strokeWidth="2" strokeLinecap="round" />
        </>
      )}
      {kind === 'Q' && (
        <>
          <path d="M4 12C4 7.5 8 4 12 4C16 4 20 7.5 20 12" stroke={color} strokeWidth="2.2" strokeLinecap="round" />
          <path d="M7 16L12 9L17 16H7Z" fill={color} fillOpacity="0.35" stroke={color} strokeWidth="1.8" />
        </>
      )}
      {kind === 'E' && (
        <>
          <circle cx="12" cy="12" r="8" stroke={color} strokeWidth="2" strokeDasharray="4 2" />
          <circle cx="12" cy="12" r="3.5" fill={color} />
        </>
      )}
      {kind === 'R' && (
        <>
          <path d="M12 3L14.8 9.2L21 10L16.2 14.5L17.5 21L12 17.6L6.5 21L7.8 14.5L3 10L9.2 9.2L12 3Z" fill={color} fillOpacity="0.35" stroke={color} strokeWidth="1.8" />
        </>
      )}
      {kind === 'dash' && (
        <>
          <path d="M4 12H18M13 7L19 12L13 17" stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M4 8H9M4 16H8" stroke="#9a9284" strokeWidth="1.8" strokeLinecap="round" />
        </>
      )}
      {kind === 'rally' && (
        <>
          <path d="M6 4V20" stroke="#e8c45a" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M6 5H18L15.5 9.5L18 14H6V5Z" fill={color} fillOpacity="0.4" stroke={color} strokeWidth="1.8" />
        </>
      )}
      {kind === 'potion' && (
        <>
          <path d="M10 3H14M10.5 3V7L6.5 13.5C5.6 15 6.7 19 9.5 19H14.5C17.3 19 18.4 15 17.5 13.5L13.5 7V3" stroke="#e8e1d5" strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M7.8 14.5H16.2L15.2 18H8.8L7.8 14.5Z" fill={color} />
        </>
      )}
    </svg>
  );
}

import { useId } from 'react';
import type { FeaturedToolId } from '../types';

// Miniature desk objects share the same paper, enamel and brass finishes.
export function DeskIcon({ id }: { id: FeaturedToolId }) {
  const key = useId();
  const jade = `url(#${key}-jade)`;
  const paper = `url(#${key}-paper)`;
  const red = `url(#${key}-red)`;
  const brass = `url(#${key}-brass)`;

  function drawing() {
    switch (id) {
      case 'gpa':
        return (
          <g transform="rotate(-10 36 36)">
            <rect x="12" y="9" width="46" height="58" rx="8" fill="#174741" />
            <rect x="12" y="6" width="46" height="58" rx="8" fill={jade} stroke="#296459" />
            <rect x="14" y="7.5" width="42" height="55" rx="6" stroke="#fff" strokeOpacity=".31" />
            <rect x="17" y="12" width="36" height="15" rx="3" fill="#164640" />
            <rect x="18" y="14" width="34" height="12" rx="2" fill="#e3ecda" />
            <path d="M34 16v4h5m0-4v8m5-8h4v8h-4zM41 24h.15" stroke="#28514a" strokeWidth="1.5" />
            {Array.from({ length: 12 }, (_, i) => (
              <rect key={i} x={17 + (i % 4) * 9.4} y={32 + Math.floor(i / 4) * 9.5}
                width="7.2" height="6.5" rx="1.6" stroke="#214940" strokeWidth=".6"
                fill={i === 11 ? '#ffc15d' : i % 4 === 3 ? '#b4d2bf' : paper} />
            ))}
          </g>
        );
      case 'ics':
        return (
          <g transform="rotate(7 36 36)">
            <path d="M16 13h40l10 44H18z" fill={jade} stroke="#315e56" />
            <path d="M5 59h45l16-2-6 6H10Z" fill="#275f56" />
            <path d="M16 13h45l-8 46-47 1Z" fill="#dacfb6" stroke="#ab926e" />
            <path d="M15 12h46l-9 45H5Z" fill={paper} stroke="#c6b698" />
            <path d="M17 11h42q3 0 2 3l-2 10H12l2-10q0-3 3-3Z" fill={red} />
            {[22,34,46,56].map(x => <path key={x} d={`M${x} 16q-1-13 5-8q1 1 1 3`} stroke="#695747" strokeWidth="2.6" />)}
            <path d="M16 31h34M14 38h34m-36 7h34M19 29l-4 21m12-21-4 21m12-21-4 21m12-21-4 21" stroke="#dcd4c3" strokeWidth="1.1" />
            <path d="M17 34h5m12 0h4m-14 7h5m-15 7h5" stroke="#729b90" strokeWidth="2.7" />
            <path d="M29 46q3-10 14-8q7 3 0 10q-10 6-14 0" stroke="#ab3428" strokeWidth="2" />
          </g>
        );
      case 'pdf':
        return (
          <>
            <rect x="16" y="11" width="42" height="53" rx="4" fill="#e4c9b6" stroke="#b69982" transform="rotate(10 37 37)" />
            <g transform="rotate(-8 35 36)">
              <path d="M15 6h27l14 14v39q0 3-4 3H15q-4 0-4-4V10q0-4 4-4Z" fill={paper} stroke="#bba98d" />
              <path d="M42 6v11q0 3 4 3h10" fill="#d6c8ac" stroke="#bba98d" />
              <path d="M18 18h14M18 24h24M18 30h29M18 55h26" stroke="#ac9c81" strokeWidth="1.6" />
              <rect x="7" y="34" width="46" height="17" rx="3" fill={red} />
              <path d="M18 47v-9h4q5 0 4 3q0 3-4 3h-4m12 3v-9h3q6 0 5 5q0 4-5 4Zm12 0v-9h6m-6 4h5" stroke="#fff8e7" strokeWidth="1.9" />
            </g>
          </>
        );
      case 'paper':
        return (
          <>
            <g transform="rotate(-9 30 38)">
              <rect x="9" y="11" width="42" height="53" rx="3" fill="#bd9261" stroke="#95662c" />
              <rect x="8" y="8" width="42" height="53" rx="3" fill={paper} stroke="#c2ac85" />
              <path d="M15 9v51" stroke="#c98470" />
              <path d="M21 18h21M21 24h16M21 30h21M21 36h14M21 42h10" stroke="#a59b8a" strokeWidth="1.5" />
              <path d="M20 53q8-11 5-2t7-2" stroke="#8b1a1a" strokeWidth="1.5" />
            </g>
            <g transform="rotate(30 50 33)">
              <rect x="46" y="1" width="10" height="44" rx="4" fill={jade} stroke="#25433e" />
              <path d="M47 7h9m-9 15h9m-9 20h9m-2-33v8" stroke="#e7bd75" strokeWidth="2" />
              <path d="M47 45h8l1 7-5 11-5-11Z" fill={brass} stroke="#9f7033" />
              <path d="M51 62v-9" stroke="#80582c" />
              <circle cx="51" cy="52" r="1.4" fill="#80582c" />
            </g>
          </>
        );
      case 'mindmap':
        return (
          <g transform="rotate(-5 35 35)">
            <rect x="5" y="11" width="61" height="49" rx="5" fill={paper} stroke="#b4a284" />
            <path d="M6 20h58" stroke="#d8ccb6" />
            <path d="M11 16h1m4 0h1m4 0h1" stroke="#a77046" strokeWidth="2" />
            <path d="M24 40h6q4 0 4-5v-3q0-4 6-4h7M32 39h16m-18 1q4 0 4 5v2q0 4 6 4h7" stroke="#386557" strokeWidth="2" />
            <rect x="9" y="34" width="18" height="12" rx="4" fill={jade} />
            <rect x="43" y="24" width="17" height="8" rx="3" fill={red} />
            <rect x="43" y="35.5" width="17" height="8" rx="3" fill={brass} />
            <rect x="43" y="47" width="17" height="8" rx="3" fill={jade} />
          </g>
        );
      case 'yanyuan-shilu':
        return (
          <>
            <path d="M40 33 56 4m-9 30L66 8" stroke="#744128" strokeWidth="3.2" />
            <path d="M41 33 57 4m-9 30L67 8" stroke="#e0b073" />
            <path d="M19 23q4-3 0-7t0-9m10 15q5-5 0-10t0-9" stroke="#b49970" strokeWidth="1.6" />
            <ellipse cx="35" cy="33" rx="31" ry="9" fill="#b78d5d" />
            <ellipse cx="35" cy="34" rx="28" ry="7" fill="#d88633" />
            <path d="M14 34q5-9 9-2t8-2q2-4 6 1t6-3m-22 8q7-9 10-2t12-2" stroke="#fbe4ad" strokeWidth="2"/>
            <path d="M43 34q2-12 12-10-2 9-12 10 12-8 16-3-4 6-16 3Z" fill={jade}/>
            <path d="M22 59h26v5H22z" fill="#8f332c"/>
            <path d="M4 33q30 13 62 0Q60 62 35 62T4 33Z" fill={paper} stroke="#b79168" />
            <path d="M6 38q29 12 58 0m-53 9q24 9 48 0" stroke="#a2382c" strokeWidth="2.6" />
            <path d="M16 53q19 8 38 0" stroke="#c19a61" strokeWidth="1.4" />
          </>
        );
      case 'pku-baoyan':
        return (
          <>
            <path d="M12 42h49q-5 8 0 16H12Q0 49 12 42" fill={paper} stroke="#7e342d" strokeWidth="3" />
            <path d="M18 47h38M16 52h39" stroke="#c4ae8a" />
            <path d="M48 46v18l-4-4-4 4V46" fill={red} />
            <path d="M16 31h44q10 5 0 12H16q4-8 0-12Z" fill="#eee2c4" stroke="#367361" strokeWidth="3" />
            <path d="M18 17h37v14q-17 9-37 0Z" fill={jade} stroke="#27453e" />
            <path d="M3 17 36 4l33 13-33 12Z" fill="#294d47" stroke="#163b35" />
            <path d="M36 17 12 22v10" stroke="#d49a42" strokeWidth="2"/>
            <path d="M8 40l4-10 4 10Z" fill={brass} />
            <ellipse cx="36" cy="16" rx="4" ry="2" fill={brass} />
          </>
        );
      default:
        return null;
    }
  }

  return (
    <svg viewBox="0 0 72 72" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <defs>
        {[
          ['jade', '#67a294', '#195649'], ['paper', '#fffef6', '#efe3ca'],
          ['red', '#cf6040', '#982d24'], ['brass', '#f5d795', '#c58937'],
        ].map(([name, light, dark]) => (
          <linearGradient id={`${key}-${name}`} key={name} x1="0" y1="0" x2=".5" y2="1">
            <stop stopColor={light} /><stop offset="1" stopColor={dark} />
          </linearGradient>
        ))}
      </defs>
      {drawing()}
    </svg>
  );
}

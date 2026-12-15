import type { ArtifactSpec } from '../game/types';

interface ArtifactIllustrationProps {
  artifact: ArtifactSpec;
  className?: string;
}

export function ArtifactIllustration({ artifact, className = 'w-20 h-20' }: ArtifactIllustrationProps) {
  const c = artifact.accentColor;

  return (
    <svg
      viewBox="0 0 120 90"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label={artifact.name}
    >
      <defs>
        <radialGradient id={`glow-${artifact.id}`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={c} stopOpacity="0.28" />
          <stop offset="100%" stopColor={c} stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="60" cy="48" rx="46" ry="34" fill={`url(#glow-${artifact.id})`} />

      {artifact.iconType === 'anchor' && (
        <g stroke={c} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="60" cy="20" r="6" />
          <line x1="60" y1="26" x2="60" y2="74" />
          <line x1="45" y1="36" x2="75" y2="36" />
          <path d="M34 56 C38 72, 50 76, 60 74 C70 76, 82 72, 86 56" />
          <polyline points="30,61 34,54 40,59" />
          <polyline points="80,59 86,54 90,61" />
        </g>
      )}

      {artifact.iconType === 'lure' && (
        <g>
          <path
            d="M32 45 C42 28, 76 28, 88 45 C76 62, 42 62, 32 45 Z"
            fill={c}
            fillOpacity="0.88"
            stroke="#f7e8c8"
            strokeWidth="2"
          />
          <circle cx="44" cy="45" r="4" fill="#18241e" />
          <path d="M52 38 Q65 45 52 52" stroke="#b83b28" strokeWidth="3.5" strokeLinecap="round" />
          <path d="M88 45 L98 45 M96 40 L103 45 L96 50" stroke="#d5dfe3" strokeWidth="2.5" strokeLinecap="round" />
        </g>
      )}

      {artifact.iconType === 'coin' && (
        <g>
          <circle cx="60" cy="45" r="28" fill={c} fillOpacity="0.88" stroke="#fff2cc" strokeWidth="2.5" />
          <circle cx="60" cy="45" r="22" stroke="#473517" strokeWidth="1.5" strokeDasharray="3 2" />
          <path d="M52 34 L60 28 L68 34 L65 56 L55 56 Z" fill="#473517" fillOpacity="0.45" />
          <circle cx="60" cy="44" r="7" stroke="#473517" strokeWidth="2" />
        </g>
      )}

      {artifact.iconType === 'bottle' && (
        <g>
          <rect x="53" y="14" width="14" height="8" rx="2" fill="#a83b2e" />
          <rect x="54" y="21" width="12" height="14" fill={c} fillOpacity="0.82" stroke="#d7f2e4" strokeWidth="1.5" />
          <path
            d="M54 35 L42 46 L42 74 C42 78, 78 78, 78 74 L78 46 L66 35 Z"
            fill={c}
            fillOpacity="0.72"
            stroke="#d7f2e4"
            strokeWidth="2"
          />
          <rect x="49" y="51" width="22" height="13" rx="2" fill="#efe2c4" fillOpacity="0.82" />
        </g>
      )}

      {artifact.iconType === 'pipe' && (
        <g>
          <path
            d="M24 58 Q56 62 72 50 L74 28 L92 28 L90 54 C88 68, 66 72, 24 64 Z"
            fill={c}
            stroke="#f2d6be"
            strokeWidth="2"
          />
          <ellipse cx="83" cy="28" rx="9" ry="3.5" fill="#2b1e16" />
          <path d="M78 36 L88 36 M78 42 L88 42" stroke="#4a2b18" strokeWidth="1.8" />
        </g>
      )}

      {artifact.iconType === 'horseshoe' && (
        <g>
          <path
            d="M38 72 L36 42 C36 22, 84 22, 84 42 L82 72 L71 72 L73 43 C73 33, 47 33, 47 43 L49 72 Z"
            fill={c}
            stroke="#f0dec6"
            strokeWidth="2"
          />
          <circle cx="42" cy="56" r="2.2" fill="#1b241f" />
          <circle cx="43" cy="40" r="2.2" fill="#1b241f" />
          <circle cx="78" cy="56" r="2.2" fill="#1b241f" />
          <circle cx="77" cy="40" r="2.2" fill="#1b241f" />
        </g>
      )}

      {artifact.iconType === 'compass' && (
        <g>
          <circle cx="60" cy="47" r="27" fill="#232c28" stroke={c} strokeWidth="4.5" />
          <circle cx="60" cy="47" r="21" fill="#efe6cf" />
          <polygon points="60,30 65,47 60,44 55,47" fill="#c93a2b" />
          <polygon points="60,64 65,47 60,50 55,47" fill="#253b4a" />
          <circle cx="60" cy="47" r="3" fill={c} />
          <circle cx="60" cy="15" r="4" stroke={c} strokeWidth="2.5" />
        </g>
      )}

      {artifact.iconType === 'watch' && (
        <g>
          <circle cx="60" cy="14" r="5" stroke={c} strokeWidth="2.5" />
          <rect x="56" y="18" width="8" height="5" fill={c} />
          <circle cx="60" cy="49" r="26" fill={c} stroke="#fff3d1" strokeWidth="2" />
          <circle cx="60" cy="49" r="21" fill="#f7f2e3" />
          <line x1="60" y1="49" x2="60" y2="35" stroke="#1e2420" strokeWidth="2.5" strokeLinecap="round" />
          <line x1="60" y1="49" x2="72" y2="54" stroke="#1e2420" strokeWidth="2" strokeLinecap="round" />
          <circle cx="60" cy="49" r="2.5" fill="#b8842e" />
        </g>
      )}

      {artifact.iconType === 'samovar' && (
        <g>
          <rect x="48" y="68" width="24" height="7" rx="2" fill={c} stroke="#f7dec0" strokeWidth="1.5" />
          <path d="M53 68 L56 60 L64 60 L67 68 Z" fill={c} />
          <path d="M44 26 L76 26 L71 60 L49 60 Z" fill={c} stroke="#f7dec0" strokeWidth="2" />
          <path d="M48 26 Q60 15 72 26 Z" fill={c} stroke="#f7dec0" strokeWidth="1.5" />
          <rect x="57" y="13" width="6" height="6" fill={c} />
          <path d="M44 33 C34 34, 34 48, 46 49" stroke={c} strokeWidth="3" fill="none" />
          <path d="M76 33 C86 34, 86 48, 74 49" stroke={c} strokeWidth="3" fill="none" />
          <path d="M60 46 L60 55 L65 55" stroke="#f7dec0" strokeWidth="2.5" strokeLinecap="round" />
        </g>
      )}

      {artifact.iconType === 'pendant' && (
        <g>
          <path d="M42 14 Q60 30 78 14" stroke="#d9e4e8" strokeWidth="2" fill="none" />
          <ellipse cx="60" cy="52" rx="18" ry="24" fill={c} stroke="#dce8ed" strokeWidth="3" />
          <ellipse cx="55" cy="44" rx="6" ry="10" fill="#ffe69e" fillOpacity="0.55" />
        </g>
      )}

      {artifact.iconType === 'spearhead' && (
        <g>
          <path d="M60 12 L76 48 L65 58 L64 76 L56 76 L55 58 L44 48 Z" fill={c} stroke="#d7f2e6" strokeWidth="2" />
          <line x1="60" y1="15" x2="60" y2="73" stroke="#1e3d33" strokeWidth="2.5" />
        </g>
      )}

      {artifact.iconType === 'goblet' && (
        <g>
          <path d="M40 20 L80 20 L74 48 C72 56, 48 56, 46 48 Z" fill={c} stroke="#ffffff" strokeWidth="2" />
          <rect x="56" y="54" width="8" height="16" fill={c} />
          <ellipse cx="60" cy="72" rx="16" ry="5" fill={c} stroke="#ffffff" strokeWidth="1.5" />
          <path d="M45 30 Q60 38 75 30" stroke="#2f3f4a" strokeWidth="2.5" fill="none" />
          <path d="M47 40 Q60 46 73 40" stroke="#2f3f4a" strokeWidth="2" fill="none" />
        </g>
      )}

      {artifact.iconType === 'ivory' && (
        <g>
          <path
            d="M28 66 C48 64, 72 52, 92 22 C96 28, 86 58, 66 70 C50 78, 34 78, 28 66 Z"
            fill={c}
            stroke="#d9c6a3"
            strokeWidth="2.2"
          />
          <path d="M42 66 Q66 56 82 36" stroke="#c9b48f" strokeWidth="1.5" fill="none" />
        </g>
      )}

      {artifact.iconType === 'astrolabe' && (
        <g stroke={c} fill="none">
          <circle cx="60" cy="48" r="27" strokeWidth="4" />
          <circle cx="60" cy="48" r="19" strokeWidth="2" strokeDasharray="4 3" />
          <ellipse cx="60" cy="48" rx="25" ry="10" strokeWidth="1.8" />
          <line x1="60" y1="21" x2="60" y2="75" strokeWidth="2" />
          <line x1="36" y1="62" x2="84" y2="34" strokeWidth="3" stroke="#fff0bf" />
          <circle cx="60" cy="16" r="4.5" strokeWidth="2.5" />
        </g>
      )}
    </svg>
  );
}

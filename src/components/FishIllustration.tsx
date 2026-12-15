import type { FishSpecies } from '../game/types';

interface FishIllustrationProps {
  species: FishSpecies;
  className?: string;
}

/**
 * Anatomically structured SVG renderer for all 20 Eurasian fish species
 * using real body shapes (carp/bream, pike/salmonid, perch, catfish, sturgeon),
 * fins, lateral lines, gill covers, and realistic scale/stripe/spot markings.
 */
export function FishIllustration({ species, className = 'w-full h-24' }: FishIllustrationProps) {
  const gradId = `fish-grad-${species.id}`;
  const clipId = `fish-clip-${species.id}`;

  // Tailored body silhouettes per ichthyological bodyShape
  const bodyPathByShape = {
    deep: 'M 250 62 C 232 30, 178 16, 128 20 C 86 24, 54 44, 34 62 C 54 84, 92 104, 136 105 C 184 106, 232 90, 250 62 Z',
    fusiform:
      'M 258 62 C 236 38, 186 28, 136 30 C 90 32, 54 47, 32 62 C 54 78, 92 92, 138 94 C 188 96, 236 84, 258 62 Z',
    elongated:
      'M 268 62 C 242 42, 198 35, 146 37 C 96 39, 58 48, 30 62 C 58 76, 98 86, 148 87 C 200 88, 244 80, 268 62 Z',
    perch:
      'M 254 63 C 230 34, 186 22, 144 26 C 96 30, 56 46, 34 63 C 56 80, 96 96, 142 97 C 190 98, 234 86, 254 63 Z',
    catfish:
      'M 264 60 C 242 36, 204 34, 162 40 C 110 47, 62 52, 20 62 C 62 74, 110 84, 166 86 C 210 88, 246 82, 264 60 Z',
    sturgeon:
      'M 274 64 C 254 48, 214 40, 164 40 C 110 40, 62 50, 24 63 C 62 76, 112 82, 168 82 C 218 82, 254 76, 274 64 Z',
  };

  const tailPathByShape = {
    deep: 'M 40 62 L 8 30 C 18 50, 18 74, 8 94 Z',
    fusiform: 'M 38 62 L 6 32 C 18 52, 18 72, 6 92 Z',
    elongated: 'M 36 62 L 6 34 C 16 52, 16 72, 6 90 Z',
    perch: 'M 40 63 L 8 36 C 18 52, 18 74, 8 90 Z',
    catfish: 'M 34 62 C 16 48, 8 54, 6 62 C 8 72, 18 78, 34 62 Z',
    sturgeon: 'M 34 63 L 4 24 C 14 48, 16 64, 12 84 Z', // heterocercal shark-like tail
  };

  const dorsalPathByShape = {
    deep: 'M 118 22 C 138 6, 174 8, 186 24 L 122 28 Z',
    fusiform: 'M 122 31 C 138 14, 164 16, 172 32 Z',
    elongated:
      species.id === 'grayling'
        ? 'M 96 38 C 122 4, 174 4, 188 37 Z' // signature sail fin of grayling
        : species.id === 'pike'
          ? 'M 64 46 C 78 28, 100 28, 108 42 Z' // rear-set dorsal fin of pike
          : 'M 122 37 C 138 19, 166 20, 174 38 Z',
    perch: 'M 102 31 C 120 10, 150 10, 164 26 L 174 12 C 190 12, 204 20, 208 32 Z', // spiky double dorsal
    catfish: 'M 178 39 C 186 26, 198 28, 202 38 Z',
    sturgeon: 'M 72 46 C 84 28, 102 30, 108 44 Z',
  };

  const eyeX = species.bodyShape === 'sturgeon' ? 236 : species.bodyShape === 'elongated' ? 234 : 224;
  const eyeY = species.bodyShape === 'catfish' ? 56 : 55;

  return (
    <svg
      viewBox="0 0 286 124"
      className={className}
      role="img"
      aria-label={`${species.name} (${species.latinName})`}
    >
      <defs>
        <linearGradient id={gradId} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor={species.backColor} />
          <stop offset="52%" stopColor={species.flankColor} />
          <stop offset="100%" stopColor={species.bellyColor} />
        </linearGradient>
        <clipPath id={clipId}>
          <path d={bodyPathByShape[species.bodyShape]} />
        </clipPath>
      </defs>

      {/* Caudal (Tail) Fin */}
      <path
        d={tailPathByShape[species.bodyShape]}
        fill={species.finColor}
        stroke="#131916"
        strokeWidth="1.6"
        opacity="0.92"
      />

      {/* Dorsal Fin */}
      <path
        d={dorsalPathByShape[species.bodyShape]}
        fill={species.finColor}
        stroke="#131916"
        strokeWidth="1.5"
        opacity="0.92"
      />

      {/* Adipose Fin for Salmonids (Trout, Grayling, Taimen, Arctic Char) */}
      {species.hasAdiposeFin && (
        <path
          d="M 68 45 C 74 34, 86 35, 88 45 Z"
          fill={species.backColor}
          stroke="#131916"
          strokeWidth="1.2"
        />
      )}

      {/* Anal & Pelvic Fins */}
      <path
        d={
          species.bodyShape === 'catfish'
            ? 'M 42 68 C 82 94, 146 98, 182 84 Z'
            : 'M 72 82 C 84 104, 108 104, 114 86 Z'
        }
        fill={species.finColor}
        stroke="#131916"
        strokeWidth="1.4"
        opacity="0.88"
      />
      <path
        d="M 142 86 C 152 108, 174 106, 178 88 Z"
        fill={species.finColor}
        stroke="#131916"
        strokeWidth="1.4"
        opacity="0.9"
      />

      {/* Main Fish Body */}
      <path
        d={bodyPathByShape[species.bodyShape]}
        fill={`url(#${gradId})`}
        stroke="#121714"
        strokeWidth="1.8"
      />

      {/* Species-authentic Markings clipped inside body */}
      <g clipPath={`url(#${clipId})`}>
        {species.pattern === 'stripes' &&
          [92, 114, 136, 158, 180, 200].map((x) => (
            <path
              key={x}
              d={`M ${x} 16 C ${x - 4} 42, ${x + 5} 62, ${x - 2} 80`}
              stroke="#1b2618"
              strokeWidth="8"
              strokeLinecap="round"
              opacity="0.34"
              fill="none"
            />
          ))}

        {species.pattern === 'spots' &&
          [
            [86, 52], [104, 46], [116, 62], [130, 48], [144, 58],
            [158, 45], [170, 60], [184, 48], [198, 56], [124, 70], [152, 68],
          ].map(([cx, cy], idx) => (
            <circle
              key={idx}
              cx={cx}
              cy={cy}
              r={idx % 3 === 0 ? 3.2 : 2.3}
              fill={species.id === 'arctic_char' ? '#f6d2b0' : species.id === 'pike' ? '#d8e0a8' : '#251e1b'}
              opacity={species.id === 'pike' ? 0.55 : 0.65}
            />
          ))}

        {species.pattern === 'marbled' &&
          [74, 108, 142, 174, 206].map((x, idx) => (
            <ellipse
              key={x}
              cx={x}
              cy={50 + (idx % 2) * 18}
              rx={16}
              ry={10}
              fill="#1b1f16"
              opacity="0.28"
            />
          ))}

        {species.pattern === 'plates' &&
          [72, 92, 112, 132, 152, 172, 192, 210].map((x) => (
            <g key={x}>
              <polygon points={`${x},41 ${x + 6},45 ${x},49 ${x - 6},45`} fill="#c9ccc0" opacity="0.72" />
              <polygon points={`${x},59 ${x + 6},63 ${x},67 ${x - 6},63`} fill="#d5d8cc" opacity="0.65" />
            </g>
          ))}

        {species.pattern === 'scales' && (
          <path
            d="M 75 44 Q 145 36 210 46 M 70 58 Q 145 50 212 60 M 78 72 Q 145 66 208 74"
            stroke="#ffffff"
            strokeWidth="1.2"
            strokeDasharray="4 6"
            opacity="0.24"
            fill="none"
          />
        )}

        {/* Lateral line */}
        <path
          d="M 46 62 Q 136 56 210 59"
          stroke="#ffffff"
          strokeWidth="1.1"
          opacity="0.34"
          fill="none"
        />

        {/* Subtle dorsal specular highlight */}
        <path
          d="M 62 42 Q 150 26 232 45"
          stroke="#ffffff"
          strokeWidth="3"
          opacity="0.14"
          fill="none"
        />
      </g>

      {/* Gill Cover (Operculum) */}
      <path
        d={`M ${eyeX - 18} 42 C ${eyeX - 28} 56, ${eyeX - 26} 72, ${eyeX - 14} 82`}
        stroke="#1a211d"
        strokeWidth="2"
        fill="none"
        opacity="0.7"
      />

      {/* Pectoral Fin */}
      <path
        d={`M ${eyeX - 22} 72 C ${eyeX - 42} 84, ${eyeX - 44} 96, ${eyeX - 20} 88 Z`}
        fill={species.finColor}
        stroke="#131916"
        strokeWidth="1.3"
        opacity="0.88"
      />

      {/* Barbels / Whiskers for Catfish, Carp, Tench, Burbot, Sturgeon */}
      {species.hasBarbels && (
        <g stroke="#2a2d24" strokeWidth={species.id === 'catfish' ? '2.2' : '1.4'} fill="none">
          <path
            d={
              species.id === 'catfish'
                ? 'M 256 64 C 272 78, 276 96, 266 112'
                : 'M 248 68 C 254 76, 256 82, 250 86'
            }
          />
          <path
            d={
              species.id === 'catfish'
                ? 'M 252 68 C 262 82, 260 94, 248 102'
                : 'M 242 70 C 246 78, 245 83, 240 86'
            }
          />
        </g>
      )}

      {/* Mouth line */}
      <path
        d={`M ${eyeX + 18} 64 Q ${eyeX + 8} 68 ${eyeX + 2} 66`}
        stroke="#161b18"
        strokeWidth="1.8"
        fill="none"
      />

      {/* Realistic Eye */}
      <circle
        cx={eyeX}
        cy={eyeY}
        r="5.6"
        fill={species.id === 'roach' ? '#d9582e' : '#e5d58c'}
        stroke="#121714"
        strokeWidth="1.3"
      />
      <circle cx={eyeX + 0.8} cy={eyeY} r="3.1" fill="#0d1110" />
      <circle cx={eyeX + 1.8} cy={eyeY - 1.4} r="1.2" fill="#ffffff" />
    </svg>
  );
}

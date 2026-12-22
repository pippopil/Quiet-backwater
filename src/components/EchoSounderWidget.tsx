import { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Radar, Volume2 } from 'lucide-react';
import type { SonarProfile } from '../game/echoSounder';
import { soundEngine } from '../game/soundEngine';
import type { EchoSounderItem } from '../game/types';

interface EchoSounderWidgetProps {
  sonar: EchoSounderItem;
  profile: SonarProfile;
  castDepthM: number;
  embedded?: boolean;
}

function drawFishSilhouette(
  ctx: CanvasRenderingContext2D,
  bx: number,
  by: number,
  size: 'small' | 'medium' | 'large' | 'monster',
  color: string,
) {
  const len = size === 'monster' ? 14 : size === 'large' ? 10 : size === 'medium' ? 7.5 : 5.5;
  const h = len * 0.42;
  ctx.save();
  ctx.translate(bx, by);
  ctx.fillStyle = color;
  ctx.beginPath();
  // Streamlined fish body
  ctx.ellipse(0, 0, len * 0.52, h * 0.52, 0, 0, Math.PI * 2);
  ctx.fill();
  // Tail fin
  ctx.beginPath();
  ctx.moveTo(-len * 0.42, 0);
  ctx.lineTo(-len * 0.85, -h * 0.58);
  ctx.lineTo(-len * 0.85, h * 0.58);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export function EchoSounderWidget({ sonar, profile, embedded = false }: EchoSounderWidgetProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [viewMode, setViewMode] = useState<'down' | 'sidescan'>('down');
  const [pingPulse, setPingPulse] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sweepRef = useRef(0);
  const profileRef = useRef(profile);
  const sonarRef = useRef(sonar);
  const viewModeRef = useRef(viewMode);
  profileRef.current = profile;
  sonarRef.current = sonar;
  viewModeRef.current = viewMode;

  useEffect(() => {
    if (!sonar.showSideScan && viewMode === 'sidescan') {
      setViewMode('down');
    }
  }, [sonar.showSideScan, viewMode]);

  // Real-time animated sonar canvas with scrolling sweep & swimming fish silhouettes
  useEffect(() => {
    if (collapsed && !embedded) return;
    let raf = 0;
    let last = performance.now();

    const draw = (now: number) => {
      const dt = Math.min(0.08, (now - last) / 1000);
      last = now;
      sweepRef.current = (sweepRef.current + dt * 0.28) % 1;

      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (canvas && ctx) {
        const w = canvas.width;
        const h = canvas.height;
        const p = profileRef.current;
        const s = sonarRef.current;
        const mode = viewModeRef.current;
        ctx.clearRect(0, 0, w, h);

        if (mode === 'sidescan' && s.showSideScan && p.sideScanLeft && p.sideScanRight) {
          // Dual-channel SideScan bottom-structure view (left bank | center keel | right bank)
          ctx.fillStyle = '#0c0b09';
          ctx.fillRect(0, 0, w, h);
          const midX = w * 0.5;
          const left = p.sideScanLeft;
          const right = p.sideScanRight;
          const rows = 14;
          const rowH = h / rows;

          for (let r = 0; r < rows; r++) {
            const scrollShift = Math.sin(now * 0.001 + r * 0.6) * 0.08;
            const y = ((r * rowH + (sweepRef.current * h) % h) % h);
            for (let i = 0; i < left.length; i++) {
              const frac = (i + 1) / left.length;
              const lInt = Math.max(0.08, Math.min(1, left[i] + scrollShift));
              const rInt = Math.max(0.08, Math.min(1, right[i] - scrollShift * 0.8));
              const segW = (midX - 5) / left.length + 0.6;
              // Warm amber-copper SideScan palette (classic Humminbird/Lowrance look)
              ctx.fillStyle = `rgba(${Math.round(90 + lInt * 165)}, ${Math.round(52 + lInt * 138)}, ${Math.round(18 + lInt * 46)}, 0.9)`;
              ctx.fillRect(midX - 4 - frac * (midX - 5), y, segW, rowH + 0.6);
              ctx.fillStyle = `rgba(${Math.round(90 + rInt * 165)}, ${Math.round(52 + rInt * 138)}, ${Math.round(18 + rInt * 46)}, 0.9)`;
              ctx.fillRect(midX + 4 + (frac - 1 / right.length) * (midX - 5), y, segW, rowH + 0.6);
            }
          }

          // Center water column dark band
          ctx.fillStyle = 'rgba(4, 10, 14, 0.92)';
          ctx.fillRect(midX - 3.5, 0, 7, h);
          ctx.strokeStyle = 'rgba(255, 210, 110, 0.55)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(midX, 0);
          ctx.lineTo(midX, h);
          ctx.stroke();

          // Lateral scale & pit side callout
          ctx.fillStyle = 'rgba(255, 232, 180, 0.85)';
          ctx.font = '8px monospace';
          ctx.fillText('Л -25м', 3, 9);
          ctx.fillText('П +25м', w - 34, 9);
          if (p.sideScanPitSide === 'left') {
            ctx.fillStyle = '#ffb84d';
            ctx.fillText('◀ ЯМА', 6, h - 4);
          } else if (p.sideScanPitSide === 'right') {
            ctx.fillStyle = '#ffb84d';
            ctx.fillText('ЯМА ▶', w - 34, h - 4);
          } else if (p.sideScanPitSide === 'center') {
            ctx.fillStyle = '#ff9d3b';
            ctx.fillText('ПОД ЛОДКОЙ', midX - 24, h - 4);
          }
        } else {
          // Standard / Color HD DownScan view
          const bg = s.tier <= 1 ? '#0e1913' : s.tier === 2 ? '#0a1d18' : s.tier === 3 ? '#071c26' : '#051520';
          ctx.fillStyle = bg;
          ctx.fillRect(0, 0, w, h);

          // Faint depth grid lines
          ctx.strokeStyle = s.tier <= 2 ? 'rgba(90, 210, 155, 0.14)' : 'rgba(90, 195, 235, 0.16)';
          ctx.lineWidth = 1;
          for (let i = 1; i <= 3; i++) {
            const y = (h / 4) * i;
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(w, y);
            ctx.stroke();
          }

          // Thermocline band (tier 3+)
          if (p.thermoclineFrac !== null) {
            const ty = p.thermoclineFrac * h;
            ctx.save();
            ctx.strokeStyle = 'rgba(245, 200, 90, 0.55)';
            ctx.setLineDash([4, 3]);
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(0, ty);
            ctx.lineTo(w, ty);
            ctx.stroke();
            ctx.restore();
          }

          // Bottom contour & deep pit highlighting
          const samples = p.bottomSamples;
          const stepX = w / Math.max(1, samples.length - 1);
          ctx.beginPath();
          ctx.moveTo(0, h);
          for (let i = 0; i < samples.length; i++) {
            ctx.lineTo(i * stepX, samples[i] * h);
          }
          ctx.lineTo(w, h);
          ctx.closePath();

          const grad = ctx.createLinearGradient(0, h * 0.25, 0, h);
          if (p.inPit && s.showDeepPits) {
            grad.addColorStop(0, 'rgba(220, 155, 58, 0.72)');
            grad.addColorStop(1, 'rgba(72, 42, 16, 0.92)');
          } else if (s.tier <= 2) {
            grad.addColorStop(0, 'rgba(72, 185, 128, 0.65)');
            grad.addColorStop(1, 'rgba(18, 52, 38, 0.92)');
          } else {
            grad.addColorStop(0, 'rgba(62, 168, 198, 0.68)');
            grad.addColorStop(1, 'rgba(14, 42, 62, 0.94)');
          }
          ctx.fillStyle = grad;
          ctx.fill();

          // Crisp seabed ridge stroke (+ amber pit rim highlight)
          for (let i = 1; i < samples.length; i++) {
            ctx.beginPath();
            ctx.moveTo((i - 1) * stepX, samples[i - 1] * h);
            ctx.lineTo(i * stepX, samples[i] * h);
            ctx.strokeStyle =
              p.pitMask[i] && s.showDeepPits
                ? '#f5b84b'
                : s.tier <= 2
                  ? '#79ebae'
                  : '#6edff6';
            ctx.lineWidth = p.pitMask[i] && s.showDeepPits ? 2.4 : 1.7;
            ctx.stroke();
          }

          // Live swimming fish signals (tier 2 dots, tier 3+ crisp fish silhouettes + sonar arcs)
          for (let idx = 0; idx < p.fishBlips.length; idx++) {
            const blip = p.fishBlips[idx];
            const drift = (now * 0.000018 * (idx % 2 === 0 ? 1 : -1) + blip.xFrac + 2) % 0.92 + 0.04;
            const bx = drift * w;
            const by = blip.depthFrac * h + Math.sin(now * 0.002 + idx * 1.4) * 1.6;
            const rad =
              blip.size === 'monster' ? 6.5 : blip.size === 'large' ? 4.8 : blip.size === 'medium' ? 3.6 : 2.5;
            const color = blip.isBottomPredator
              ? '#ff9d3b'
              : blip.size === 'large'
                ? '#ffe066'
                : '#8ff2b4';

            if (s.showFishArcs) {
              drawFishSilhouette(ctx, bx, by, blip.size, color);
              ctx.beginPath();
              ctx.arc(bx, by + rad * 0.55, rad * 1.15, Math.PI * 1.18, Math.PI * 1.82);
              ctx.strokeStyle = 'rgba(255,255,255,0.45)';
              ctx.lineWidth = 1;
              ctx.stroke();
            } else if (s.showFishDots) {
              ctx.beginPath();
              ctx.arc(bx, by, rad * 0.65, 0, Math.PI * 2);
              ctx.fillStyle = blip.size === 'large' ? '#f5d76e' : '#8ef0b2';
              ctx.fill();
            }
          }

          // Live scrolling sonar sweep bar
          const sx = sweepRef.current * w;
          const sweepGrad = ctx.createLinearGradient(sx - 18, 0, sx, 0);
          sweepGrad.addColorStop(0, 'rgba(110, 235, 220, 0)');
          sweepGrad.addColorStop(1, s.tier <= 2 ? 'rgba(120, 240, 175, 0.24)' : 'rgba(115, 225, 255, 0.28)');
          ctx.fillStyle = sweepGrad;
          ctx.fillRect(Math.max(0, sx - 18), 0, Math.min(18, sx), h);

          // Center cast line marker
          ctx.strokeStyle = 'rgba(255,255,255,0.22)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(w * 0.5, 0);
          ctx.lineTo(w * 0.5, h);
          ctx.stroke();

          // Depth scale labels
          ctx.fillStyle = 'rgba(220, 240, 245, 0.78)';
          ctx.font = '9px monospace';
          ctx.fillText('0м', 3, 9);
          ctx.fillText(`${Math.round(p.displayMaxDepthM / 2)}м`, 3, h * 0.5 - 2);
          ctx.fillText(`${p.displayMaxDepthM}м`, 3, h - 3);
        }
      }

      raf = requestAnimationFrame(draw);
    };

    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [collapsed, embedded]);

  const [showHelp, setShowHelp] = useState(false);

  const handlePing = () => {
    soundEngine.playSonarPing(profile.currentDepthM, profile.fishBlips.length > 0);
    setPingPulse(true);
    window.setTimeout(() => setPingPulse(false), 380);
  };

  const body = (
    <div className={embedded ? 'space-y-1' : 'p-1.5 space-y-1'}>
      <div className="flex items-center justify-between gap-1 text-[9.5px]">
        {sonar.showSideScan ? (
          <div className="flex items-center gap-0.5 rounded bg-black/40 p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('down')}
              className={`px-1.5 py-0.5 rounded cursor-pointer font-semibold ${
                viewMode === 'down' ? 'bg-[#1c596b] text-[#aef0ff]' : 'text-[#8ba8a2]'
              }`}
            >
              Срез
            </button>
            <button
              type="button"
              data-testid="sonar-sidescan-toggle"
              onClick={() => setViewMode('sidescan')}
              className={`px-1.5 py-0.5 rounded cursor-pointer font-semibold ${
                viewMode === 'sidescan' ? 'bg-[#8f5e1c] text-[#ffe1a6]' : 'text-[#8ba8a2]'
              }`}
            >
              SideScan
            </button>
          </div>
        ) : (
          <span className="text-[9px] text-[#7ea69b] font-semibold">
            {sonar.tier === 1 ? 'Звуковой' : sonar.tier === 2 ? 'Монохром' : 'Цветной HD'}
          </span>
        )}
        <div className="flex items-center gap-1">
          <button
            type="button"
            data-testid="sonar-help-toggle"
            onClick={() => setShowHelp((v) => !v)}
            title="Как читать эхолот"
            className={`px-1.5 py-0.5 rounded border cursor-pointer font-bold transition-colors ${
              showHelp
                ? 'border-[#e8bc5c]/70 bg-[#3a2d15] text-[#ffe08a]'
                : 'border-white/10 bg-black/30 hover:bg-white/10 text-[#9ebfb4]'
            }`}
          >
            ?
          </button>
          <button
            type="button"
            onClick={handlePing}
            title="Звуковой импульс эхолота"
            className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded border cursor-pointer transition-colors ${
              pingPulse
                ? 'border-[#7ff0c2] bg-[#1e5a49] text-[#caffea]'
                : 'border-white/10 bg-black/30 hover:bg-white/10 text-[#9ad6c4]'
            }`}
          >
            <Volume2 className="w-2.5 h-2.5" />
            <span>Пинг</span>
          </button>
        </div>
      </div>

      <canvas
        ref={canvasRef}
        width={184}
        height={78}
        className="w-full h-[68px] sm:h-[76px] rounded-md border border-white/10 block"
      />
      <div className="flex items-center justify-between text-[10px] font-mono tabular-nums px-0.5">
        <span className="text-[#8be6c2] font-bold">
          {profile.currentDepthM.toFixed(1)} м
        </span>
        <span className="text-[#b8d4c8]">
          {profile.waterTempC.toFixed(0)}°C
        </span>
        {profile.hasCatfishSignal ? (
          <span
            data-testid="sonar-catfish-alert"
            className="text-[#ffb84d] font-bold"
          >
            ЯМА · СОМ!
          </span>
        ) : (
          <span className="text-[#96b6ab] truncate max-w-[82px]">
            {profile.inPit && sonar.showDeepPits ? 'Яма' : 'Рельеф'}
          </span>
        )}
      </div>
      {profile.inPit && sonar.showDeepPits && profile.pitName && (
        <div className="text-[9px] text-[#f5c469] font-semibold px-0.5 truncate">
          {profile.pitName}
        </div>
      )}
      <div className="text-[9px] leading-tight text-[#a9c7bc] px-0.5">
        {profile.hasCatfishSignal
          ? 'Ловите у дна — высокий шанс сома и трофея!'
          : profile.inPit && sonar.showDeepPits
            ? 'Вы над ямой: выше шанс крупной донной рыбы.'
            : profile.fishBlips.length >= 3
              ? `Рыба найдена (${profile.fishBlips.length} метки) — ставьте глубину по дугам.`
              : 'Ищите жёлтые ямы и дуги рыбы — там лучший клёв.'}
      </div>

      {showHelp && (
        <div
          data-testid="sonar-help-legend"
          className="rounded-md bg-black/55 border border-white/10 p-1.5 text-[9px] leading-snug text-[#cde2da] space-y-0.5"
        >
          <div className="font-bold text-[#ffe08a]">Польза эхолота:</div>
          <div>• <span className="text-[#f5b84b] font-semibold">Жёлтое дно</span> — глубокая яма (бонус к сому и трофею ×1.4–2.4).</div>
          <div>• <span className="text-[#8ff2b4] font-semibold">Зелёные / оранж. дуги</span> — косяк и донный хищник; выставляйте спуск на их глубину.</div>
          <div>• <span className="text-[#f5c85a] font-semibold">Пунктир</span> — термоклин (граница тёплой и холодной воды).</div>
          <div>• <span className="text-[#aef0ff] font-semibold">Пинг</span> — звуковой сигнал: двойной эхо-отклик подтверждает рыбу под точкой.</div>
          {sonar.showSideScan && (
            <div>• <span className="text-[#ffd27a] font-semibold">SideScan</span> — обзор дна на 25 м влево и вправо, чтобы находить ямы с лодки.</div>
          )}
        </div>
      )}
    </div>
  );

  if (embedded) {
    return (
      <div data-testid="echo-sounder-widget" className="w-full">
        {body}
      </div>
    );
  }

  return (
    <div
      data-testid="echo-sounder-widget"
      className="hud-panel rounded-xl border border-[#5ec299]/35 bg-[#0a1714]/90 text-[#edf5f0] shadow-xl overflow-hidden w-[174px] sm:w-[202px]"
    >
      <button
        type="button"
        onClick={() => setCollapsed((c) => !c)}
        className="w-full px-2.5 py-1.5 flex items-center justify-between gap-1.5 bg-[#0f2420] hover:bg-[#15312c] text-[10px] font-bold tracking-wide cursor-pointer"
      >
        <span className="flex items-center gap-1.5 truncate">
          <Radar className="w-3.5 h-3.5 text-[#6be0b2] shrink-0" />
          <span className="truncate">{sonar.name.replace(/^[^«]+«|»$/g, '') || 'Эхолот'}</span>
        </span>
        {collapsed ? <ChevronDown className="w-3 h-3 shrink-0" /> : <ChevronUp className="w-3 h-3 shrink-0" />}
      </button>

      {!collapsed && body}
    </div>
  );
}

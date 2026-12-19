import { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Radar } from 'lucide-react';
import type { SonarProfile } from '../game/echoSounder';
import type { EchoSounderItem } from '../game/types';

interface EchoSounderWidgetProps {
  sonar: EchoSounderItem;
  profile: SonarProfile;
  castDepthM: number;
  embedded?: boolean;
}

export function EchoSounderWidget({ sonar, profile, embedded = false }: EchoSounderWidgetProps) {
  const [collapsed, setCollapsed] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (collapsed && !embedded) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Classic marine sonar palette scaled by tier (pocket amber-green -> HD deep cyan -> pro 3D gold-teal)
    const bg = sonar.tier <= 2 ? '#0a1d18' : sonar.tier === 3 ? '#071c26' : '#051520';
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Faint depth grid lines
    ctx.strokeStyle = sonar.tier <= 2 ? 'rgba(90, 210, 155, 0.14)' : 'rgba(90, 195, 235, 0.16)';
    ctx.lineWidth = 1;
    for (let i = 1; i <= 3; i++) {
      const y = (h / 4) * i;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // Thermocline band (tier 3+)
    if (profile.thermoclineFrac !== null) {
      const ty = profile.thermoclineFrac * h;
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
    const samples = profile.bottomSamples;
    const stepX = w / Math.max(1, samples.length - 1);
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let i = 0; i < samples.length; i++) {
      ctx.lineTo(i * stepX, samples[i] * h);
    }
    ctx.lineTo(w, h);
    ctx.closePath();

    const grad = ctx.createLinearGradient(0, h * 0.25, 0, h);
    if (profile.inPit && sonar.showDeepPits) {
      grad.addColorStop(0, 'rgba(220, 155, 58, 0.72)');
      grad.addColorStop(1, 'rgba(72, 42, 16, 0.92)');
    } else if (sonar.tier <= 2) {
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
        profile.pitMask[i] && sonar.showDeepPits
          ? '#f5b84b'
          : sonar.tier <= 2
            ? '#79ebae'
            : '#6edff6';
      ctx.lineWidth = profile.pitMask[i] && sonar.showDeepPits ? 2.4 : 1.7;
      ctx.stroke();
    }

    // Fish signals (dots on tier 2, crisp sonar arcs on tier 3+)
    for (const blip of profile.fishBlips) {
      const bx = blip.xFrac * w;
      const by = blip.depthFrac * h;
      const rad =
        blip.size === 'monster' ? 6.5 : blip.size === 'large' ? 4.8 : blip.size === 'medium' ? 3.6 : 2.5;
      if (sonar.showFishArcs) {
        ctx.beginPath();
        ctx.arc(bx, by + rad * 0.4, rad * 1.15, Math.PI * 1.15, Math.PI * 1.85);
        ctx.strokeStyle = blip.isBottomPredator
          ? '#ff9d3b'
          : blip.size === 'large'
            ? '#ffe066'
            : '#8ff2b4';
        ctx.lineWidth = blip.isBottomPredator ? 2.4 : 1.8;
        ctx.stroke();
      } else if (sonar.showFishDots) {
        ctx.beginPath();
        ctx.arc(bx, by, rad * 0.65, 0, Math.PI * 2);
        ctx.fillStyle = blip.size === 'large' ? '#f5d76e' : '#8ef0b2';
        ctx.fill();
      }
    }

    // Center cast line marker
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(w * 0.5, 0);
    ctx.lineTo(w * 0.5, h);
    ctx.stroke();

    // Depth scale labels
    ctx.fillStyle = 'rgba(220, 240, 245, 0.72)';
    ctx.font = '9px monospace';
    ctx.fillText('0м', 3, 9);
    ctx.fillText(`${Math.round(profile.displayMaxDepthM / 2)}м`, 3, h * 0.5 - 2);
    ctx.fillText(`${profile.displayMaxDepthM}м`, 3, h - 3);
  }, [collapsed, embedded, profile, sonar]);

  const body = (
    <div className={embedded ? 'space-y-1' : 'p-1.5 space-y-1'}>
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
      className="hud-panel rounded-xl border border-[#5ec299]/35 bg-[#0a1714]/90 text-[#edf5f0] shadow-xl overflow-hidden w-[168px] sm:w-[196px]"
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

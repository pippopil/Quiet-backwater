import { useEffect, useState } from 'react';
import type { PerfStats } from '../game/engine3d/FishingWorld3D';

interface DevPerfOverlayProps {
  visible: boolean;
  getStats: () => PerfStats | null;
}

export function DevPerfOverlay({ visible, getStats }: DevPerfOverlayProps) {
  const [stats, setStats] = useState<PerfStats | null>(null);

  useEffect(() => {
    if (!visible) {
      setStats(null);
      return;
    }
    const sample = () => {
      setStats(getStats());
    };
    sample();
    const timer = window.setInterval(sample, 500);
    return () => window.clearInterval(timer);
  }, [visible, getStats]);

  if (!visible || !stats) return null;

  const fpsTone =
    stats.fps >= 50
      ? 'text-[#7ef0a6]'
      : stats.fps >= 30
        ? 'text-[#f3c660]'
        : 'text-[#ff8570]';

  return (
    <div
      data-testid="dev-perf-overlay"
      className="fixed left-3 top-[max(0.75rem,env(safe-area-inset-top))] z-[55] pointer-events-none select-none rounded-lg bg-[#09120e]/85 border border-[#d49a38]/45 px-2.5 py-1.5 text-[10px] leading-[1.35] font-mono-num text-[#dce9de] shadow-lg backdrop-blur-sm"
    >
      <div className="flex items-center gap-2">
        <span className={`font-bold ${fpsTone}`}>{stats.fps} FPS</span>
        <span className="text-[#9cb3a1]">{stats.frameMs.toFixed(1)} ms</span>
        <span className="text-[#9cb3a1]">DPR {stats.pixelRatio.toFixed(2)}</span>
      </div>
      <div className="text-[#c1d3c4]">
        DC {stats.drawCalls} · Tri {(stats.triangles / 1000).toFixed(1)}k
      </div>
      <div className="text-[#9cb3a1]">
        Geo {stats.geometries} · Tex {stats.textures} · Shd {stats.programs}
      </div>
      {stats.jsHeapMb !== null && (
        <div className="text-[#e6c373]">Heap {stats.jsHeapMb.toFixed(0)} MB</div>
      )}
    </div>
  );
}

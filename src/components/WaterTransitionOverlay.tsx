interface WaterTransitionOverlayProps {
  visible: boolean;
  fadingOut: boolean;
  title: string;
  subtitle: string;
  progress: number;
  eyebrow?: string;
  statusLabel?: string;
}

export function WaterTransitionOverlay({
  visible,
  fadingOut,
  title,
  subtitle,
  progress,
  eyebrow = 'Переход на водоём',
  statusLabel = 'Подготовка берега и воды',
}: WaterTransitionOverlayProps) {
  if (!visible) return null;

  const clamped = Math.max(0, Math.min(100, Math.round(progress)));

  return (
    <div
      data-testid="water-transition-overlay"
      aria-live="polite"
      className={`fixed inset-0 z-[70] flex flex-col items-center justify-center px-6 bg-[#0a120f] bg-[radial-gradient(ellipse_at_50%_40%,rgba(28,54,43,0.45),rgba(7,13,10,0.96)_72%)] transition-opacity ease-out select-none ${
        fadingOut ? 'opacity-0 duration-[420ms] pointer-events-none' : 'opacity-100 duration-200'
      }`}
    >
      <div className="max-w-sm w-full text-center space-y-3">
        <div className="text-[10px] font-semibold uppercase tracking-[0.28em] text-[#9eb7a6]/80">
          {eyebrow}
        </div>

        <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-wide text-[#f2f6f2] leading-tight">
          {title}
        </h2>

        {subtitle && (
          <p className="text-xs text-[#9cb4a4] tracking-wide">
            {subtitle}
          </p>
        )}

        <div className="pt-4">
          <div className="h-[2px] w-full rounded-full bg-white/10 overflow-hidden">
            <div
              className="h-full bg-[#d4a853] transition-[width] duration-300 ease-out"
              style={{ width: `${clamped}%` }}
            />
          </div>
          <div className="mt-2 flex items-center justify-between text-[10px] text-[#7f9788] tracking-wide">
            <span>{statusLabel}</span>
            <span className="font-mono-num text-[#c7d6cb]">{clamped}%</span>
          </div>
        </div>
      </div>
    </div>
  );
}

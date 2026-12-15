/**
 * Lightweight, zero-dependency haptic feedback wrapper for mobile Android WebView & browsers.
 * Uses the standard Web Vibration API (natively supported in Android WebView & Chrome without
 * requiring extra native Capacitor Gradle plugins). Safely no-ops on desktop or iOS browsers.
 */
class HapticsController {
  private lastTensionPulseMs = 0;

  private vibrate(pattern: number | number[]): void {
    if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
    try {
      navigator.vibrate(pattern);
    } catch {
      // Ignore if user hasn't interacted yet or platform blocks vibration
    }
  }

  public pulseCastPlop(): void {
    this.vibrate(14);
  }

  public pulseBite(): void {
    this.vibrate([32, 36, 48]);
  }

  /**
   * Unmistakable tactile strike burst for Hardcore spinning retrieve —
   * lets the angler feel the predator hitting the lure in their hands with zero UI prompts.
   */
  public pulseSpinningStrike(): void {
    this.vibrate([70, 40, 95, 45, 70]);
  }

  /**
   * Secondary tug pulse while a fish is still on the lure during the Hardcore bite window.
   */
  public pulseSpinningTug(): void {
    this.vibrate([45, 35, 55]);
  }

  public pulseHookSet(): void {
    this.vibrate(38);
  }

  public pulseHighTension(lineTension: number): void {
    if (lineTension < 80) return;
    const now = performance.now();
    const intervalMs = lineTension > 90 ? 190 : 320;
    if (now - this.lastTensionPulseMs < intervalMs) return;
    this.lastTensionPulseMs = now;
    this.vibrate(lineTension > 90 ? 36 : 20);
  }

  public pulseCatch(isSpecial: boolean): void {
    this.vibrate(isSpecial ? [45, 50, 70, 50, 110] : [35, 45, 65]);
  }

  public pulseSnap(): void {
    this.vibrate([70, 35, 90]);
  }
}

export const haptics = new HapticsController();

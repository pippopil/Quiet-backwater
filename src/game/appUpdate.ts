import type { PlayerSaveState } from './types';

declare const __APP_BUILD_ID__: string | undefined;
declare const __APP_BUILT_AT__: string | undefined;

export const APP_VERSION = '2.5.0';
export const APP_BUILD_ID =
  typeof __APP_BUILD_ID__ !== 'undefined' ? __APP_BUILD_ID__ : APP_VERSION;
export const APP_BUILT_AT =
  typeof __APP_BUILT_AT__ !== 'undefined' ? __APP_BUILT_AT__ : '';
export const UPDATE_RELOAD_PARAM = '__app_updated';
export const SAVE_SCHEMA_VERSION = 2;
export const SAVE_KEY = 'tikhaya_zavod_3d_save_v1';
export const SAVE_BACKUP_KEY = 'tikhaya_zavod_3d_save_backup_v1';
export const UPDATE_HISTORY_KEY = 'tikhaya_zavod_3d_update_history_v1';

export interface AppVersionManifest {
  version: string;
  buildId: string;
  builtAt: string;
}

export function compareSemver(a: string, b: string): number {
  const parseParts = (v: string) =>
    v
      .trim()
      .replace(/^v/i, '')
      .split('.')
      .map((seg) => {
        const n = Number.parseInt(seg.replace(/[^\d].*$/, ''), 10);
        return Number.isFinite(n) && n >= 0 ? n : 0;
      });
  const pa = parseParts(a);
  const pb = parseParts(b);
  const len = Math.max(pa.length, pb.length, 3);
  for (let i = 0; i < len; i++) {
    const da = pa[i] ?? 0;
    const db = pb[i] ?? 0;
    if (da > db) return 1;
    if (da < db) return -1;
  }
  return 0;
}

export function parseVersionManifest(raw: unknown): AppVersionManifest | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const version = typeof obj.version === 'string' ? obj.version.trim() : '';
  const buildId = typeof obj.buildId === 'string' ? obj.buildId.trim() : '';
  const builtAt = typeof obj.builtAt === 'string' ? obj.builtAt.trim() : '';
  if (!version) return null;
  return {
    version,
    buildId,
    builtAt,
  };
}

export function isRemoteUpdateAvailable(
  remote: AppVersionManifest,
  currentVersion: string = APP_VERSION,
  currentBuildId: string = APP_BUILD_ID,
): boolean {
  const cmp = compareSemver(remote.version, currentVersion);
  if (cmp > 0) return true;
  if (cmp < 0) return false;
  if (remote.buildId && currentBuildId && remote.buildId !== currentBuildId) {
    return true;
  }
  return false;
}

export function buildCacheBustedReloadUrl(currentHref: string, stamp: number = Date.now()): string {
  try {
    const url = new URL(currentHref);
    url.searchParams.set(UPDATE_RELOAD_PARAM, String(stamp));
    return url.toString();
  } catch {
    const sep = currentHref.includes('?') ? '&' : '?';
    return `${currentHref.split('#')[0]}${sep}${UPDATE_RELOAD_PARAM}=${stamp}`;
  }
}

export function isNativeCapacitorApp(): boolean {
  if (typeof window === 'undefined') return false;
  const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  if (cap && typeof cap.isNativePlatform === 'function') {
    try {
      return cap.isNativePlatform() === true;
    } catch {
      return false;
    }
  }
  return false;
}

export interface SaveBackupEnvelope {
  appVersion: string;
  schemaVersion: number;
  savedAt: string;
  save: PlayerSaveState;
}

export interface UpdateHistoryEntry {
  version: string;
  appliedAt: string;
  fishCount: number;
  level: number;
  money: number;
}

export function createSaveBackupSnapshot(
  save: PlayerSaveState,
  nowIso: string = new Date().toISOString(),
): SaveBackupEnvelope {
  return {
    appVersion: APP_VERSION,
    schemaVersion: SAVE_SCHEMA_VERSION,
    savedAt: nowIso,
    save: JSON.parse(JSON.stringify(save)) as PlayerSaveState,
  };
}

export function writeLocalBackup(save: PlayerSaveState): SaveBackupEnvelope | null {
  if (typeof window === 'undefined') return null;
  try {
    const env = createSaveBackupSnapshot(save);
    window.localStorage.setItem(SAVE_BACKUP_KEY, JSON.stringify(env));
    return env;
  } catch {
    return null;
  }
}

export function readLocalBackup(): SaveBackupEnvelope | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(SAVE_BACKUP_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SaveBackupEnvelope>;
    if (!parsed || !parsed.save || typeof parsed.save !== 'object') return null;
    return {
      appVersion: String(parsed.appVersion ?? APP_VERSION),
      schemaVersion: Number(parsed.schemaVersion ?? 1),
      savedAt: String(parsed.savedAt ?? ''),
      save: parsed.save as PlayerSaveState,
    };
  } catch {
    return null;
  }
}

export function getUpdateHistory(): UpdateHistoryEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(UPDATE_HISTORY_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

export function recordUpdateApplied(save: PlayerSaveState, version: string = APP_VERSION): void {
  if (typeof window === 'undefined') return;
  try {
    const history = getUpdateHistory();
    const last = history[history.length - 1];
    if (last?.version === version) return;
    const next: UpdateHistoryEntry[] = [
      ...history.slice(-9),
      {
        version,
        appliedAt: new Date().toISOString(),
        fishCount: save.totalFishCaught ?? 0,
        level: save.level ?? 1,
        money: save.money ?? 0,
      },
    ];
    window.localStorage.setItem(UPDATE_HISTORY_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
}

export function serializeBackupJson(save: PlayerSaveState): string {
  return JSON.stringify(createSaveBackupSnapshot(save), null, 2);
}

export function parseBackupJson(rawJson: string): {
  ok: boolean;
  save?: PlayerSaveState;
  appVersion?: string;
  savedAt?: string;
  error?: string;
} {
  try {
    const parsed = JSON.parse(rawJson) as Partial<SaveBackupEnvelope> & Partial<PlayerSaveState>;
    // Support both wrapped SaveBackupEnvelope and raw PlayerSaveState JSON
    const candidate = parsed.save && typeof parsed.save === 'object' ? parsed.save : parsed;
    if (
      typeof candidate.money !== 'number' ||
      !Array.isArray(candidate.unlockedWaterIds) ||
      !Array.isArray(candidate.ownedRodIds)
    ) {
      return { ok: false, error: 'Файл не похож на резервную копию «Тихая Заводь 3D».' };
    }
    return {
      ok: true,
      save: candidate as PlayerSaveState,
      appVersion: typeof parsed.appVersion === 'string' ? parsed.appVersion : undefined,
      savedAt: typeof parsed.savedAt === 'string' ? parsed.savedAt : undefined,
    };
  } catch {
    return { ok: false, error: 'Не удалось прочитать JSON-файл резервной копии.' };
  }
}

export function countProgressItems(save: PlayerSaveState): {
  watersUnlocked: number;
  diarySpecies: number;
  totalFish: number;
  artifactsFound: number;
} {
  return {
    watersUnlocked: save.unlockedWaterIds?.length ?? 1,
    diarySpecies: Object.keys(save.diary ?? {}).length,
    totalFish: save.totalFishCaught ?? 0,
    artifactsFound: save.foundArtifactIds?.length ?? 0,
  };
}

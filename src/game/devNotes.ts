import { APP_BUILD_ID, APP_BUILD_NUMBER, APP_VERSION } from './appUpdate';
import type { CameraMode, RigType, SceneMode, Season } from './types';

export const DEV_NOTES_STORAGE_KEY = 'tikhaya_zavod_3d_dev_notes_v1';

export type DevNoteCategory = 'bug' | 'improve' | 'physics' | 'ui' | 'idea';
export type DevNotePriority = 'low' | 'normal' | 'high';

export interface DevNoteContext {
  sceneMode: SceneMode;
  waterId: string;
  waterName: string;
  season: Season;
  timeLabel: string;
  rigType: RigType;
  inBoat: boolean;
  cameraMode: CameraMode;
  appVersion: string;
  buildId: string;
}

export interface DevNote {
  id: string;
  text: string;
  category: DevNoteCategory;
  priority: DevNotePriority;
  done: boolean;
  createdAt: string;
  context: DevNoteContext;
}

export const DEV_NOTE_CATEGORY_LABELS: Record<DevNoteCategory, string> = {
  bug: 'Баг',
  improve: 'Улучшить',
  physics: 'Физика',
  ui: 'Интерфейс',
  idea: 'Идея',
};

export const DEV_NOTE_PRIORITY_LABELS: Record<DevNotePriority, string> = {
  high: 'Важно',
  normal: 'Обычно',
  low: 'Позже',
};

const SCENE_LABELS: Record<SceneMode, string> = {
  home: 'База',
  fishing: 'Водоём',
  driving: 'Дорога',
  spearfishing: 'Подвод. охота',
};

const SEASON_SHORT: Record<Season, string> = {
  spring: 'Весна',
  summer: 'Лето',
  autumn: 'Осень',
  winter: 'Зима',
};

export function formatDevHourLabel(timeHours?: number): string {
  const hr = (((timeHours ?? 8) % 24) + 24) % 24;
  const h = Math.floor(hr);
  const m = Math.floor((hr - h) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function formatDevNoteContextLine(ctx: DevNoteContext): string {
  const parts: string[] = [SCENE_LABELS[ctx.sceneMode] ?? ctx.sceneMode];
  if (ctx.waterName && (ctx.sceneMode === 'fishing' || ctx.sceneMode === 'spearfishing')) {
    parts.push(ctx.waterName);
  }
  parts.push(SEASON_SHORT[ctx.season] ?? ctx.season);
  parts.push(ctx.timeLabel);
  if (ctx.inBoat) parts.push('Лодка');
  return parts.join(' · ');
}

export function createDevNote(
  text: string,
  category: DevNoteCategory,
  priority: DevNotePriority,
  context: Omit<DevNoteContext, 'appVersion' | 'buildId'>,
  nowIso: string = new Date().toISOString(),
): DevNote {
  const id = `dn_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  return {
    id,
    text: text.trim(),
    category,
    priority,
    done: false,
    createdAt: nowIso,
    context: {
      ...context,
      appVersion: APP_BUILD_NUMBER > 0 ? `${APP_VERSION}.${APP_BUILD_NUMBER}` : APP_VERSION,
      buildId: APP_BUILD_ID,
    },
  };
}

export function loadDevNotes(): DevNote[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(DEV_NOTES_STORAGE_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    return arr.filter(
      (n): n is DevNote =>
        Boolean(n && typeof n === 'object' && typeof n.id === 'string' && typeof n.text === 'string'),
    );
  } catch {
    return [];
  }
}

export function saveDevNotes(notes: DevNote[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(DEV_NOTES_STORAGE_KEY, JSON.stringify(notes));
  } catch {
    // ignore storage errors
  }
}

export function toggleDevNoteDone(notes: DevNote[], id: string): DevNote[] {
  return notes.map((n) => (n.id === id ? { ...n, done: !n.done } : n));
}

export function updateDevNoteText(notes: DevNote[], id: string, nextText: string): DevNote[] {
  const trimmed = nextText.trim();
  if (!trimmed) return notes;
  return notes.map((n) => (n.id === id ? { ...n, text: trimmed } : n));
}

export function deleteDevNote(notes: DevNote[], id: string): DevNote[] {
  return notes.filter((n) => n.id !== id);
}

export function clearDoneDevNotes(notes: DevNote[]): DevNote[] {
  return notes.filter((n) => !n.done);
}

export function formatDevNotesMarkdown(notes: DevNote[]): string {
  if (notes.length === 0) return 'Заметок пока нет.';
  const lines = [
    `# Заметки разработчика — Тихая Заводь 3D (v${APP_VERSION}${APP_BUILD_NUMBER > 0 ? `.${APP_BUILD_NUMBER}` : ''})`,
    '',
  ];
  const prioOrder: Record<DevNotePriority, number> = { high: 0, normal: 1, low: 2 };
  const sorted = [...notes].sort((a, b) => {
    if (a.done !== b.done) return a.done ? 1 : -1;
    return (prioOrder[a.priority] ?? 1) - (prioOrder[b.priority] ?? 1);
  });
  for (const n of sorted) {
    const check = n.done ? 'x' : ' ';
    const cat = DEV_NOTE_CATEGORY_LABELS[n.category] ?? n.category;
    const prio = n.priority === 'high' ? ' [ВАЖНО]' : n.priority === 'low' ? ' [позже]' : '';
    const ctx = n.context ? formatDevNoteContextLine(n.context) : '';
    lines.push(`- [${check}] **${cat}**${prio}: ${n.text}${ctx ? ` _(${ctx}, v${n.context.appVersion})_` : ''}`);
  }
  return lines.join('\n');
}

export function parseDevNotesImport(rawJson: string): { ok: boolean; notes?: DevNote[]; error?: string } {
  try {
    const parsed = JSON.parse(rawJson);
    const list = Array.isArray(parsed)
      ? parsed
      : parsed && typeof parsed === 'object' && Array.isArray((parsed as { notes?: unknown }).notes)
        ? (parsed as { notes: unknown[] }).notes
        : null;
    if (!list) {
      return { ok: false, error: 'Файл не похож на список заметок разработчика.' };
    }
    const valid = list.filter(
      (n): n is DevNote =>
        Boolean(n && typeof n === 'object' && typeof (n as DevNote).id === 'string' && typeof (n as DevNote).text === 'string'),
    );
    return { ok: true, notes: valid };
  } catch {
    return { ok: false, error: 'Не удалось прочитать JSON-файл заметок.' };
  }
}

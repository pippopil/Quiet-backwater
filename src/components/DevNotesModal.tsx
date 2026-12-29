import { useRef, useState } from 'react';
import {
  Check,
  ClipboardCopy,
  Download,
  Edit3,
  Plus,
  Trash2,
  Upload,
  Wrench,
  X,
} from 'lucide-react';
import {
  DEV_NOTE_CATEGORY_LABELS,
  DEV_NOTE_PRIORITY_LABELS,
  clearDoneDevNotes,
  createDevNote,
  deleteDevNote,
  formatDevNoteContextLine,
  formatDevNotesMarkdown,
  parseDevNotesImport,
  toggleDevNoteDone,
  updateDevNoteText,
  type DevNote,
  type DevNoteCategory,
  type DevNoteContext,
  type DevNotePriority,
} from '../game/devNotes';
import { APP_BUILD_NUMBER, APP_VERSION } from '../game/appUpdate';

interface DevNotesModalProps {
  visible: boolean;
  notes: DevNote[];
  currentContext: Omit<DevNoteContext, 'appVersion' | 'buildId'>;
  onChangeNotes: (next: DevNote[]) => void;
  perfOverlayEnabled?: boolean;
  onTogglePerfOverlay?: () => void;
  onClose: () => void;
}

const CATEGORIES: DevNoteCategory[] = ['bug', 'improve', 'physics', 'ui', 'idea'];
const PRIORITIES: DevNotePriority[] = ['high', 'normal', 'low'];

export function DevNotesModal({
  visible,
  notes,
  currentContext,
  onChangeNotes,
  perfOverlayEnabled = false,
  onTogglePerfOverlay,
  onClose,
}: DevNotesModalProps) {
  const [draftText, setDraftText] = useState('');
  const [category, setCategory] = useState<DevNoteCategory>('bug');
  const [priority, setPriority] = useState<DevNotePriority>('normal');
  const [filter, setFilter] = useState<'active' | 'all' | 'done'>('active');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const importRef = useRef<HTMLInputElement | null>(null);

  if (!visible) return null;

  const openCount = notes.filter((n) => !n.done).length;
  const doneCount = notes.length - openCount;
  const filtered = notes.filter((n) => {
    if (filter === 'active') return !n.done;
    if (filter === 'done') return n.done;
    return true;
  });

  const flashMsg = (msg: string) => {
    setStatusMsg(msg);
    window.setTimeout(() => {
      setStatusMsg((cur) => (cur === msg ? null : cur));
    }, 2400);
  };

  const handleAdd = () => {
    const trimmed = draftText.trim();
    if (!trimmed) return;
    const note = createDevNote(trimmed, category, priority, currentContext);
    onChangeNotes([note, ...notes]);
    setDraftText('');
    setFilter('active');
    flashMsg('Заметка сохранена!');
  };

  const handleCopyMarkdown = async () => {
    const md = formatDevNotesMarkdown(notes);
    try {
      await navigator.clipboard.writeText(md);
      flashMsg('Список скопирован в буфер!');
    } catch {
      flashMsg('Скопировать автоматически не удалось — используйте «Экспорт».');
    }
  };

  const handleExportJson = () => {
    const payload = JSON.stringify(
      {
        app: 'tikhaya-zavod-3d-dev-notes',
        version: APP_BUILD_NUMBER > 0 ? `${APP_VERSION}.${APP_BUILD_NUMBER}` : APP_VERSION,
        exportedAt: new Date().toISOString(),
        notes,
      },
      null,
      2,
    );
    const blob = new Blob([payload], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `tikhaya-zavod-dev-notes-v${APP_VERSION}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    flashMsg('Файл заметок сохранён.');
  };

  const handleImportFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const parsed = parseDevNotesImport(String(reader.result ?? ''));
      if (!parsed.ok || !parsed.notes) {
        flashMsg(parsed.error ?? 'Ошибка импорта.');
        return;
      }
      const existingIds = new Set(notes.map((n) => n.id));
      const merged = [
        ...parsed.notes.filter((n) => !existingIds.has(n.id)),
        ...notes,
      ];
      onChangeNotes(merged);
      flashMsg(`Импортировано заметок: ${parsed.notes.length}`);
    };
    reader.readAsText(file);
  };

  const versionLabel = APP_BUILD_NUMBER > 0 ? `v${APP_VERSION}.${APP_BUILD_NUMBER}` : `v${APP_VERSION}`;
  const contextPreview = formatDevNoteContextLine({
    ...currentContext,
    appVersion: versionLabel,
    buildId: '',
  });

  return (
    <div
      data-testid="dev-notes-modal"
      className="fixed inset-0 z-[65] flex items-center justify-center p-3 sm:p-4 bg-black/70"
    >
      <div className="hud-panel-warm rounded-2xl max-w-lg w-full max-h-[calc(100dvh-24px)] flex flex-col overflow-hidden border border-[#d49a38]/50 text-[#edf3ee]">
        {/* Header */}
        <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between gap-2 bg-[#141f18]">
          <div className="flex items-center gap-2 min-w-0">
            <Wrench className="w-4 h-4 text-[#f0b44c] shrink-0" />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="font-display text-lg font-bold tracking-wide text-[#f7faf7] leading-none">
                  Заметки разработчика
                </h2>
                <span className="px-1.5 py-0.5 rounded bg-[#d49a38]/20 border border-[#d49a38]/50 text-[10px] font-mono-num font-bold text-[#f2c464]">
                  DEV {versionLabel}
                </span>
              </div>
              <div className="text-[10px] text-[#9bb1a0] truncate mt-1">
                Место: {contextPreview}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {onTogglePerfOverlay && (
              <button
                type="button"
                data-testid="toggle-perf-overlay-btn"
                onClick={onTogglePerfOverlay}
                className={`px-2 py-1 rounded-lg text-[10px] font-bold border cursor-pointer transition-colors ${
                  perfOverlayEnabled
                    ? 'bg-[#2a654b] border-[#6ec494]/70 text-white'
                    : 'bg-[#1a2921] border-white/15 text-[#b7cabd] hover:bg-[#24382d]'
                }`}
                title="Показать FPS, draw calls, геометрию и память текстур"
              >
                FPS {perfOverlayEnabled ? 'ВКЛ' : 'ВЫКЛ'}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-[#c9d7cc] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Add Note Form */}
        <div className="p-4 border-b border-white/10 space-y-2.5 bg-[#0f1813]">
          <div className="flex flex-wrap gap-1.5">
            {CATEGORIES.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCategory(c)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                  category === c
                    ? 'bg-[#2a654b] text-white border border-[#6ec494]/60'
                    : 'bg-[#16241d] text-[#a9c0ae] border border-white/10 hover:bg-[#1f3329]'
                }`}
              >
                {DEV_NOTE_CATEGORY_LABELS[c]}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-[10px] text-[#8da394] uppercase tracking-wider mr-1">Приоритет:</span>
            {PRIORITIES.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPriority(p)}
                className={`px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer ${
                  priority === p
                    ? p === 'high'
                      ? 'bg-[#b34232] text-white'
                      : p === 'normal'
                        ? 'bg-[#d49a38] text-[#111914]'
                        : 'bg-[#2b4238] text-[#dcebe0]'
                    : 'bg-[#16241d] text-[#9eb4a5] border border-white/10'
                }`}
              >
                {DEV_NOTE_PRIORITY_LABELS[p]}
              </button>
            ))}
          </div>

          <textarea
            value={draftText}
            onChange={(e) => setDraftText(e.target.value)}
            placeholder="Например: при забросе на течении дёргается леска, поправить звук катушки..."
            rows={2}
            className="w-full rounded-xl bg-[#0a120e] border border-white/15 focus:border-[#d49a38]/70 outline-none px-3 py-2 text-xs text-[#f2f6f2] placeholder-[#6e8576] resize-none"
          />

          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-[#9ee0b8] min-h-[16px]">
              {statusMsg ?? ''}
            </span>
            <button
              type="button"
              data-testid="add-dev-note-btn"
              disabled={!draftText.trim()}
              onClick={handleAdd}
              className="px-3.5 py-2 rounded-lg bg-[#d49a38] hover:bg-[#e5aa46] disabled:opacity-40 text-[#111914] font-bold text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Добавить заметку</span>
            </button>
          </div>
        </div>

        {/* Filters */}
        <div className="px-4 py-2 border-b border-white/10 flex items-center justify-between gap-2 bg-[#111b15]">
          <div className="flex items-center gap-1.5">
            {(
              [
                ['active', `Активные (${openCount})`],
                ['done', `Готово (${doneCount})`],
                ['all', `Все (${notes.length})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                  filter === key
                    ? 'bg-[#214f3b] text-white'
                    : 'bg-transparent text-[#9eb4a5] hover:bg-white/5'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          {doneCount > 0 && (
            <button
              type="button"
              onClick={() => onChangeNotes(clearDoneDevNotes(notes))}
              className="text-[10px] text-[#d99d8b] hover:text-[#f7b8a3] cursor-pointer"
            >
              Очистить готовые
            </button>
          )}
        </div>

        {/* Notes List */}
        <div className="flex-1 overflow-y-auto custom-scroll p-3 space-y-2 bg-[#0b130f]">
          {filtered.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#7c9485]">
              {filter === 'active'
                ? 'Активных заметок нет — записывайте баги и идеи прямо во время игры.'
                : 'Список пуст.'}
            </div>
          ) : (
            filtered.map((n) => (
              <div
                key={n.id}
                className={`rounded-xl p-2.5 border ${
                  n.done
                    ? 'bg-[#101914]/60 border-white/5 opacity-65'
                    : n.priority === 'high'
                      ? 'bg-[#1c1614] border-[#c45b48]/45'
                      : 'bg-[#121f18] border-white/10'
                }`}
              >
                <div className="flex items-start gap-2">
                  <button
                    type="button"
                    onClick={() => onChangeNotes(toggleDevNoteDone(notes, n.id))}
                    className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 cursor-pointer ${
                      n.done
                        ? 'bg-[#2a654b] border-[#6ec494] text-white'
                        : 'border-white/25 hover:border-[#d4a853]'
                    }`}
                  >
                    {n.done && <Check className="w-3.5 h-3.5" />}
                  </button>

                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 mb-1">
                      <span className="text-[10px] font-bold uppercase tracking-wide text-[#e8bc5c]">
                        {DEV_NOTE_CATEGORY_LABELS[n.category] ?? n.category}
                      </span>
                      {n.priority === 'high' && (
                        <span className="text-[10px] font-bold text-[#ff937d]">• ВАЖНО</span>
                      )}
                      <span className="text-[10px] text-[#7f9788]">
                        {new Date(n.createdAt).toLocaleString('ru-RU', {
                          day: '2-digit',
                          month: '2-digit',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>

                    {editingId === n.id ? (
                      <div className="space-y-1.5">
                        <textarea
                          value={editingText}
                          onChange={(e) => setEditingText(e.target.value)}
                          rows={2}
                          className="w-full rounded-lg bg-[#0a120e] border border-[#d49a38]/50 px-2 py-1 text-xs text-white outline-none resize-none"
                        />
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              onChangeNotes(updateDevNoteText(notes, n.id, editingText));
                              setEditingId(null);
                            }}
                            className="px-2 py-1 rounded bg-[#2a654b] text-[10px] font-bold text-white cursor-pointer"
                          >
                            Сохранить
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="px-2 py-1 rounded bg-white/10 text-[10px] text-[#c7d7cb] cursor-pointer"
                          >
                            Отмена
                          </button>
                        </div>
                      </div>
                    ) : (
                      <p className={`text-xs leading-snug whitespace-pre-wrap break-words ${n.done ? 'line-through text-[#8ca193]' : 'text-[#eef4ef]'}`}>
                        {n.text}
                      </p>
                    )}

                    {n.context && (
                      <div className="mt-1.5 text-[10px] text-[#839b8c]">
                        {formatDevNoteContextLine(n.context)} · v{n.context.appVersion}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-col gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(n.id);
                        setEditingText(n.text);
                      }}
                      className="p-1 rounded hover:bg-white/10 text-[#9db3a4] cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangeNotes(deleteDevNote(notes, n.id))}
                      className="p-1 rounded hover:bg-red-500/20 text-[#d8897b] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-3 py-2.5 border-t border-white/10 bg-[#121c16] flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={notes.length === 0}
            onClick={() => void handleCopyMarkdown()}
            className="flex-1 py-2 px-3 rounded-lg bg-[#214f3b] hover:bg-[#2a654b] disabled:opacity-40 text-white font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <ClipboardCopy className="w-3.5 h-3.5" />
            <span>Копировать список</span>
          </button>

          <button
            type="button"
            disabled={notes.length === 0}
            onClick={handleExportJson}
            className="py-2 px-2.5 rounded-lg bg-[#162720] hover:bg-[#20382e] disabled:opacity-40 border border-white/10 text-[#d8e6da] text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-[#d4a853]" />
            <span>Экспорт</span>
          </button>

          <button
            type="button"
            onClick={() => importRef.current?.click()}
            className="py-2 px-2.5 rounded-lg bg-[#162720] hover:bg-[#20382e] border border-white/10 text-[#d8e6da] text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5 text-[#87d1a5]" />
            <span>Импорт</span>
          </button>
          <input
            ref={importRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleImportFile(f);
              e.target.value = '';
            }}
          />
        </div>
      </div>
    </div>
  );
}

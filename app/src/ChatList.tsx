import { useEffect, useRef, useState } from 'react';
import Icon from './Icon';
import { displayTitle, type Conversation } from './conversations';
import { useLang, useT, type T } from './i18n';

interface Props {
  open: boolean;
  conversations: Conversation[];
  activeId: string;
  busyId: string | null;
  onClose(): void;
  onSelect(id: string): void;
  onNew(): void;
  onRename(id: string, title: string): void;
  onDelete(id: string): void;
}

const DAY = 86400000;

/** Grupo por fecha (Hoy, Ayer, Esta semana, Antes) y hora o día corto. */
function when(t: T, lang: string, ms: number) {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const d = new Date(ms);
  const locale = lang === 'es' ? 'es-ES' : 'en-US';
  if (ms >= start) return { group: t('chats.today'), time: d.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' }) };
  if (ms >= start - DAY)
    return { group: t('chats.yesterday'), time: d.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' }) };
  if (ms >= start - 6 * DAY) return { group: t('chats.thisWeek'), time: d.toLocaleDateString(locale, { weekday: 'short' }) };
  return { group: t('chats.older'), time: d.toLocaleDateString(locale, { day: 'numeric', month: 'short' }) };
}

/** Última línea de la conversación, para la vista previa. */
function snippet(c: Conversation): string {
  const last = [...c.messages].reverse().find((m) => m.content.trim() && !m.error);
  return last ? last.content.replace(/\[\[[^\]]*\]\]/g, '').replace(/[#*`>_[\]]/g, '').replace(/\s+/g, ' ').trim() : '';
}

/** Cajón lateral con los chats: cambiar, crear, renombrar y borrar. */
export default function ChatList({ open, conversations, activeId, busyId, onClose, onSelect, onNew, onRename, onDelete }: Props) {
  const t = useT();
  const lang = useLang();
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  // Chat que se está yendo de la lista (animación antes de borrarlo).
  const [removing, setRemoving] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editing) inputRef.current?.select();
  }, [editing]);

  // Al cerrar, se olvida lo que estuviera a medias.
  useEffect(() => {
    if (!open) setEditing(null);
  }, [open]);

  const sorted = [...conversations].sort((a, b) => b.updatedAt - a.updatedAt);

  const startRename = (c: Conversation) => {
    setEditing(c.id);
    setDraft(c.title);
  };

  const commitRename = () => {
    if (editing) onRename(editing, draft);
    setEditing(null);
  };

  let lastGroup = '';
  return (
    <>
      <div className={`scrim ${open ? 'on' : ''}`} onClick={onClose} />
      <aside className={`drawer ${open ? 'open' : ''}`} aria-label={t('chats.title')} aria-hidden={!open}>
        <div className="d-head">
          <h2>{t('chats.title')}</h2>
          <button type="button" className="ib close-btn" onClick={onClose} aria-label={t('chats.close')} data-tip={t('common.close')}>
            <Icon name="x" />
          </button>
        </div>
        <button type="button" className="new-btn" onClick={onNew}>
          <Icon name="newchat" />
          {t('chats.new')}
        </button>
        <div className="d-list">
          {sorted.map((c, i) => {
            const w = when(t, lang, c.updatedAt);
            const head = w.group !== lastGroup ? <div className="d-grp">{w.group}</div> : null;
            lastGroup = w.group;
            const busy = busyId === c.id;
            return (
              <div key={c.id} className="citem-wrap">
                {head}
                {editing === c.id ? (
                  <form
                    className="chat-rename"
                    onSubmit={(e) => {
                      e.preventDefault();
                      commitRename();
                    }}
                  >
                    <input
                      ref={inputRef}
                      value={draft}
                      maxLength={60}
                      placeholder={t('chats.namePlaceholder')}
                      onChange={(e) => setDraft(e.target.value)}
                      onBlur={commitRename}
                      onKeyDown={(e) => {
                        if (e.key === 'Escape') {
                          e.stopPropagation();
                          setEditing(null);
                        }
                      }}
                    />
                  </form>
                ) : (
                  <div
                    className={`citem ${c.id === activeId ? 'current' : ''} ${removing === c.id ? 'removing' : ''}`}
                    style={{ '--d': Math.min(i, 12) } as React.CSSProperties}
                  >
                    <button
                      type="button"
                      className="citem-main"
                      aria-current={c.id === activeId}
                      onClick={() => onSelect(c.id)}
                      onDoubleClick={() => startRename(c)}
                    >
                      <b>{displayTitle(c, t('chats.untitled'))}</b>
                      <time>{busy ? t('chats.replying') : w.time}</time>
                      <span>{snippet(c) || t('chats.noMessages')}</span>
                    </button>
                    <span className="citem-actions">
                      <button type="button" className="ib" data-tip={t('chats.rename')} onClick={() => startRename(c)}>
                        <Icon name="edit" />
                      </button>
                      <button
                        type="button"
                        className="ib danger"
                        data-tip={busy ? t('chats.waitReply') : t('chats.delete')}
                        disabled={busy || removing === c.id}
                        onClick={() => {
                          setEditing(null);
                          setRemoving(c.id);
                          setTimeout(() => {
                            setRemoving(null);
                            onDelete(c.id);
                          }, 220);
                        }}
                      >
                        <Icon name="trash" />
                      </button>
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </aside>
    </>
  );
}

import { useEffect, useRef, useState } from 'react';
import { useT } from './i18n';
import type { MemoryItem } from './types';

// Sección "Memoria" de Ajustes: lo que Arky AI recuerda entre chats. Se puede añadir, editar y borrar.

export default function MemorySection() {
  const t = useT();
  const [items, setItems] = useState<MemoryItem[]>([]);
  const [draft, setDraft] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const [editText, setEditText] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);
  const editRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    window.arky.memoryList().then(setItems);
    return window.arky.onMemory(setItems);
  }, []);

  useEffect(() => {
    if (editing) editRef.current?.focus();
  }, [editing]);

  const add = async () => {
    const t = draft.trim();
    if (!t) return;
    setItems(await window.arky.memoryAdd(t));
    setDraft('');
  };

  const saveEdit = async () => {
    if (editing && editText.trim()) setItems(await window.arky.memoryUpdate(editing, editText.trim()));
    setEditing(null);
  };

  const sorted = [...items].sort((a, b) => (b.updatedAt ?? b.createdAt) - (a.updatedAt ?? a.createdAt));

  return (
    // Sin título propio: va sola en la página «Memoria» de Ajustes, que ya lo lleva arriba.
    <section id="memoria">
      <p className="hint">{t('memory.hint')}</p>

      <div className="memory-add">
        <input
          value={draft}
          maxLength={300}
          placeholder={t('memory.placeholder')}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              add();
            }
          }}
        />
        <button type="button" className="btn-secondary" onClick={add} disabled={!draft.trim()}>
          {t('common.add')}
        </button>
      </div>

      {sorted.length ? (
        <ul className="memory-list">
          {sorted.map((m) => (
            <li key={m.id}>
              {editing === m.id ? (
                <input
                  ref={editRef}
                  className="memory-edit"
                  value={editText}
                  maxLength={300}
                  onChange={(e) => setEditText(e.target.value)}
                  onBlur={saveEdit}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      saveEdit();
                    } else if (e.key === 'Escape') {
                      e.stopPropagation();
                      setEditing(null);
                    }
                  }}
                />
              ) : (
                <>
                  <span
                    className="memory-text"
                    data-tip={[
                      m.source === 'ai' ? t('memory.fromChatTip') : t('memory.editTip'),
                      m.char ? t('memory.charTip', { name: m.char }) : '',
                    ]
                      .filter(Boolean)
                      .join('\n')}
                    onDoubleClick={() => {
                      setEditing(m.id);
                      setEditText(m.text);
                    }}
                  >
                    {m.source === 'ai' ? <span className="memory-badge">{t('memory.fromChat')}</span> : null}
                    {m.char ? <span className="memory-badge char">{m.char}</span> : null}
                    {m.text}
                  </span>
                  <span className="memory-actions">
                    <button
                      type="button"
                      className="icon-btn"
                      data-tip={t('common.edit')}
                      onClick={() => {
                        setEditing(m.id);
                        setEditText(m.text);
                      }}
                    >
                      ✎
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      data-tip={t('memory.forget')}
                      onClick={async () => setItems(await window.arky.memoryRemove(m.id))}
                    >
                      ✕
                    </button>
                  </span>
                </>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="memory-empty">{t('memory.empty')}</p>
      )}

      {sorted.length ? (
        confirmClear ? (
          <div className="memory-clear">
            <span>{t('memory.clearConfirm')}</span>
            <button
              type="button"
              className="btn-danger btn-small"
              onClick={async () => {
                setItems(await window.arky.memoryClear());
                setConfirmClear(false);
              }}
            >
              {t('memory.clearButton')}
            </button>
            <button type="button" className="btn-secondary btn-small" onClick={() => setConfirmClear(false)}>
              {t('common.no')}
            </button>
          </div>
        ) : (
          <button type="button" className="link-btn" onClick={() => setConfirmClear(true)}>
            {t('memory.clearAll')}
          </button>
        )
      ) : null}
    </section>
  );
}

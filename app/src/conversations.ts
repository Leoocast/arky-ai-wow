import type { ChatMessage } from './types';

// Varios chats guardados en el navegador de la app (localStorage), con nombre editable.

export interface Conversation {
  id: string;
  title: string;
  /** true si el jugador le puso nombre a mano (entonces no se cambia solo). */
  renamed?: boolean;
  messages: ChatMessage[];
  createdAt: number;
  updatedAt: number;
  /**
   * El personaje del chat (su clave en ArkyDB: «Arky-Shadowheart»): cada personaje tiene sus chats. '' si se
   * empezó sin datos del juego (pasa al primer personaje que se vea). Sin el campo: chat de antes de que los
   * chats fueran por personaje, que se reparte con settleChats.
   */
  char?: string;
}

export interface ChatStore {
  conversations: Conversation[];
  activeId: string;
}

const KEY = 'arky.chats.v2';
const OLD_KEY = 'arky.chat.v1'; // versión anterior: un solo chat
// Por personaje.
const MAX_CONVERSATIONS = 50;
const MAX_MESSAGES = 100;
// Solo un tope para preguntas muy largas: el título se recorta al mostrarlo (con «…», según el sitio que
// haya en la barra o en la lista de chats), no al guardarlo.
const TITLE_LENGTH = 120;
// Antes se guardaba recortado a 40 caracteres: esos títulos se rehacen al cargar (ver fullTitle).
const OLD_TITLE_LENGTH = 40;

export const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

export function newConversation(char = ''): Conversation {
  const now = Date.now();
  return { id: newId(), title: '', messages: [], createdAt: now, updatedAt: now, char };
}

/**
 * ¿Sale este chat con el personaje `key`? Sin personaje (sin datos del juego) salen todos; los de antes, aún
 * sin repartir, salen con cualquiera.
 */
export function isChatOf(c: Conversation, key: string): boolean {
  return !key || c.char === key || c.char === undefined;
}

/** ¿Hay chats por repartir entre los personajes? */
export const hasUnsettled = (list: Conversation[]) => list.some((c) => c.char === undefined || c.char === '');

/**
 * Reparte los chats sin personaje: los empezados sin datos del juego ('') pasan al que se ve (`key`); los de
 * antes, al que diga `owners` (por cuándo se empezaron, ver electron/characters.cjs), y los vacíos o de los
 * que no se sabe de quién son se borran. Sin `owners`, los de antes se quedan como están.
 */
export function settleChats(list: Conversation[], key: string, owners: Record<string, string> | null): Conversation[] {
  return list.flatMap((c) => {
    if (c.char === '') return [{ ...c, char: key }];
    if (c.char !== undefined || !owners) return [c];
    const owner = c.messages.length ? owners[c.id] : '';
    return owner ? [{ ...c, char: owner }] : [];
  });
}

/** El chat abierto con el personaje `key`: el de ahora si es suyo; si no, su último chat o uno nuevo. */
export function pickActive(store: ChatStore, key: string): ChatStore {
  const cur = store.conversations.find((c) => c.id === store.activeId);
  if (cur && isChatOf(cur, key)) return store;
  const mine = store.conversations.filter((c) => isChatOf(c, key)).sort((a, b) => b.updatedAt - a.updatedAt);
  if (mine.length) return { ...store, activeId: mine[0].id };
  const c = newConversation(key);
  return { conversations: [c, ...store.conversations], activeId: c.id };
}

/** Nombre automático a partir de la primera pregunta. */
export function autoTitle(text: string): string {
  const line = text.replace(/\s+/g, ' ').trim();
  return line.length > TITLE_LENGTH ? `${line.slice(0, TITLE_LENGTH - 1).trimEnd()}…` : line;
}

/**
 * Título automático guardado con el recorte antiguo (40 caracteres y «…»): se rehace entero a partir de la
 * primera pregunta. Los que el jugador renombró se dejan como están.
 */
function fullTitle(c: Conversation): string {
  const title = c.title || '';
  if (c.renamed || !title.endsWith('…') || title.length > OLD_TITLE_LENGTH) return title;
  const first = c.messages.find((m) => m.role === 'user');
  if (!first) return title;
  const full = autoTitle(first.content);
  return full.startsWith(title.slice(0, -1)) ? full : title;
}

/** Nombre del chat, o `untitled` (traducido, "Nuevo chat") si aún no tiene. */
export function displayTitle(c: Conversation, untitled: string): string {
  return c.title || untitled;
}

function clean(messages: unknown): ChatMessage[] {
  return Array.isArray(messages)
    ? (messages as ChatMessage[]).filter((m) => m && !m.pending && typeof m.content === 'string')
    : [];
}

export function loadChats(): ChatStore {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as ChatStore;
      const conversations = (parsed.conversations || [])
        .filter((c) => c && c.id)
        .map((c) => {
          const conv = { ...c, messages: clean(c.messages) };
          return { ...conv, title: fullTitle(conv) };
        });
      if (conversations.length) {
        const activeId = conversations.some((c) => c.id === parsed.activeId) ? parsed.activeId : conversations[0].id;
        return { conversations, activeId };
      }
    }
    // Migración: el chat único de la versión anterior pasa a ser el primero de la lista.
    const old = localStorage.getItem(OLD_KEY);
    const oldMessages = old ? clean(JSON.parse(old)) : [];
    if (oldMessages.length) {
      const first = oldMessages.find((m) => m.role === 'user');
      // Sin personaje: se reparte como los demás chats de antes.
      const now = Date.now();
      const title = first ? autoTitle(first.content) : '';
      const c: Conversation = { id: newId(), title, messages: oldMessages, createdAt: now, updatedAt: now };
      return { conversations: [c], activeId: c.id };
    }
  } catch {
    // almacenamiento no disponible o dañado: se empieza de cero
  }
  const c = newConversation();
  return { conversations: [c], activeId: c.id };
}

export function saveChats(store: ChatStore) {
  try {
    const kept = new Map<string, number>();
    const conversations = [...store.conversations]
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .filter((c) => {
        const k = c.char ?? '\0';
        kept.set(k, (kept.get(k) ?? 0) + 1);
        return kept.get(k)! <= MAX_CONVERSATIONS;
      })
      .map((c) => ({ ...c, messages: c.messages.filter((m) => !m.pending).slice(-MAX_MESSAGES) }));
    localStorage.setItem(KEY, JSON.stringify({ conversations, activeId: store.activeId }));
    localStorage.removeItem(OLD_KEY);
  } catch {
    // sin almacenamiento: el chat sigue funcionando sin guardar
  }
}

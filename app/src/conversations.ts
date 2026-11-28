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
}

export interface ChatStore {
  conversations: Conversation[];
  activeId: string;
}

const KEY = 'arky.chats.v2';
const OLD_KEY = 'arky.chat.v1'; // versión anterior: un solo chat
const MAX_CONVERSATIONS = 50;
const MAX_MESSAGES = 100;
// Solo un tope para preguntas muy largas: el título se recorta al mostrarlo (con «…», según el sitio que
// haya en la barra o en la lista de chats), no al guardarlo.
const TITLE_LENGTH = 120;
// Antes se guardaba recortado a 40 caracteres: esos títulos se rehacen al cargar (ver fullTitle).
const OLD_TITLE_LENGTH = 40;

export const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

export function newConversation(): Conversation {
  const now = Date.now();
  return { id: newId(), title: '', messages: [], createdAt: now, updatedAt: now };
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
      const c: Conversation = { ...newConversation(), messages: oldMessages, title: first ? autoTitle(first.content) : '' };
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
    const conversations = [...store.conversations]
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, MAX_CONVERSATIONS)
      .map((c) => ({ ...c, messages: c.messages.filter((m) => !m.pending).slice(-MAX_MESSAGES) }));
    localStorage.setItem(KEY, JSON.stringify({ conversations, activeId: store.activeId }));
    localStorage.removeItem(OLD_KEY);
  } catch {
    // sin almacenamiento: el chat sigue funcionando sin guardar
  }
}

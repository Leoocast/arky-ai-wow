import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Markdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import Settings from './Settings';
import Welcome, { fill, HotkeyKeys } from './Welcome';
import CharacterHeader from './CharacterHeader';
import ChatList from './ChatList';
import TooltipLayer from './Tooltip';
import GamePanel from './GamePanel';
import CenterNotice from './CenterNotice';
import Icon from './Icon';
import MaximizeButton from './MaximizeButton';
import Seg from './Seg';
import Companion, { type CompanionMood } from './Companion';
import { Ico } from './WowIcon';
import VideoEmbed, { findVideos } from './VideoEmbed';
import WayBlock, { isWayCommand } from './WayButton';
import { AddImageButton, Lightbox, MessageImages, OpenLightbox, WebImage, fileToDataUrl } from './ChatImages';
import { Toasts, toast } from './toast';
import { addonInstallNotice } from './addon-notice';
import { flyToComposer, replayClass } from './motion';
import { imageAttachment, toApiMessage } from './attachments';
import { qualityColor } from './wow';
import { applyMascot, applySkin, DEFAULT_MASCOT } from './skin';
import { buildLexicon, remarkGameLinks, setGameLexicon } from './game-links';
import { LangContext, resolveLang, translate, useT, type T, type TKey } from './i18n';
import UpdateChip from './UpdateChip';
import {
  autoTitle,
  displayTitle,
  hasUnsettled,
  isChatOf,
  loadChats,
  newConversation,
  newId,
  pickActive,
  saveChats,
  settleChats,
  type ChatStore,
  type Conversation,
} from './conversations';
import type {
  ApiMessage,
  Attachment,
  ChatMessage,
  ContextState,
  Effort,
  ImageResult,
  ModelOption,
  PublicSettings,
  RightPanel,
} from './types';

const MAX_CONTEXT = 20;

// Las etiquetas [[memoria: …]] / [[olvidar: …]] las procesa el proceso principal; aquí solo se ocultan
// mientras la respuesta llega (incluida una etiqueta a medio escribir al final).
function hideMemoryMarkers(text: string): string {
  return text
    .replace(/\[\[\s*(memoria|recordar|olvidar)\s*:[^\]]*\]\]/gi, '')
    .replace(/\[\[[^\]]*$/, '')
    .trimEnd();
}

/** Texto de un nodo del Markdown (para reconocer un bloque de código que es solo un /way). */
function nodeText(node: unknown): string {
  const n = node as { value?: string; children?: unknown[] } | undefined;
  if (!n) return '';
  if (typeof n.value === 'string') return n.value;
  return (n.children ?? []).map(nodeText).join('');
}

// Fuera del componente: si se crearan en cada render, React volvería a montar los bloques /way y los
// vídeos (se repetirían sus animaciones y un vídeo en marcha se pararía).
// remarkGameLinks: nombres del juego (objetos, misiones, PNJ y lugares) con su color, como en el chat de WoW.
const REMARK = [remarkGfm, remarkGameLinks];
const MD_COMPONENTS: Components = {
  a: ({ node, ...props }) => <a {...props} target="_blank" rel="noreferrer" />,
  // Imágenes de internet: solo las de webs de WoW conocidas; las demás, como enlace (ver web-images.ts).
  img: ({ src, alt }) => <WebImage src={src} alt={alt} />,
  // Un bloque de código que es solo un /way: bloque con botón de copiar.
  pre: ({ node, children, ...props }) => {
    const text = nodeText(node).trim();
    if (isWayCommand(text)) return <WayBlock command={text} />;
    return <pre {...props}>{children}</pre>;
  },
  code: ({ node, children, className, ...props }) => {
    const text = String(children ?? '');
    if (!className && isWayCommand(text)) return <WayBlock command={text.trim()} />;
    return (
      <code className={className} {...props}>
        {children}
      </code>
    );
  },
};

type Connection = 'checking' | 'ok' | 'error' | 'nokey';

// Anchos que se cambian arrastrando el divisor entre el chat y el panel (se recuerdan en este PC).
const PANEL_W = { def: 344, min: 300 }; // panel normal
const MIN_CHAT = 320; // el chat nunca queda más estrecho que esto

// La lista de chats fija a la izquierda (se recuerda en este PC). Solo va al lado del chat si caben ella, el
// chat (MIN_CHAT), el panel derecho si está abierto y la barra de la derecha, y nunca por debajo de 761 px; si
// no, se abre encima, como un cajón. Pasa en ventanas estrechas y también con la letra grande (Ctrl +), que
// deja menos sitio en la misma ventana. En styles.css es la clase chats-side.
const CHATS_KEY = 'arky.chatsOpen';
const SIDE_W = 260; // --side en styles.css
// (la barra de la derecha se mide: cada tema le da su ancho)
const chatsFitBeside = (panel: number) => {
  const rail = document.querySelector<HTMLElement>('.rail')?.offsetWidth ?? 68;
  return window.innerWidth >= Math.max(761, SIDE_W + MIN_CHAT + panel + rail);
};

function readWidth(key: string, fallback: number): number {
  try {
    const v = Number(localStorage.getItem(key));
    return v > 0 ? v : fallback;
  } catch {
    return fallback;
  }
}

function writeWidth(key: string, v: number) {
  try {
    localStorage.setItem(key, String(Math.round(v)));
  } catch {
    // sin almacenamiento: no se recuerda
  }
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(v, Math.max(lo, hi)));

/** Sin IA: las dos pestañas que hay bajo el personaje (el Mercado va aparte, con su botón). */
type NoAiTab = 'huellas' | 'quests';

/**
 * ¿Se puede salir de Ajustes? Con IA y sin cuenta, no (Ajustes se queda abierto hasta conectar); sin IA, o en la
 * bienvenida (va encima), sí.
 */
const canLeaveSettings = (s: PublicSettings | null) => Boolean(s && (s.ready || !s.onboarded || s.useAi === false));

export default function App() {
  const [settings, setSettings] = useState<PublicSettings | null>(null);
  // Sin IA: sin chat ni barra derecha; el personaje, las pestañas Diario y Misiones y el botón del Mercado.
  const noAi = settings?.useAi === false;
  const [noAiTab, setNoAiTab] = useState<NoAiTab>('huellas');
  const [view, setView] = useState<'chat' | 'settings'>('chat');
  const [settingsFocus, setSettingsFocus] = useState<string | undefined>(undefined);
  // Esc dentro de una categoría de Ajustes: vuelve a su menú (Settings lo rellena).
  const settingsBack = useRef<(() => boolean) | null>(null);
  /** Abre Ajustes en una categoría (o en el menú, sin nada). */
  const openSettings = (focus?: string) => {
    setSettingsFocus(focus);
    setView('settings');
  };
  // Lista de chats: fija a la izquierda (empuja el chat) y se abre o cierra con su botón; se recuerda.
  // En ventanas estrechas no cabe al lado, así que va encima del chat como un cajón (ver chatsOverlay).
  const [drawerOpen, setDrawerOpen] = useState(() => localStorage.getItem(CHATS_KEY) === '1');
  useEffect(() => {
    localStorage.setItem(CHATS_KEY, drawerOpen ? '1' : '0');
  }, [drawerOpen]);
  const [panelW, setPanelW] = useState(() => readWidth('arky.panelW', PANEL_W.def));
  const [resizing, setResizing] = useState(false);
  // ¿Cabe la lista de chats al lado del chat? (ver chatsFitBeside). Si deja de caber estando abierta, se
  // cierra: si no, saltaría de golpe encima del chat. Con su botón se vuelve a abrir, ya como cajón.
  const panelOpenW = settings?.rightPanel ? panelW : 0;
  const [chatsSide, setChatsSide] = useState(() => chatsFitBeside(0));
  const chatsSideRef = useRef<boolean | null>(null);
  useEffect(() => {
    const check = () => {
      const fits = chatsFitBeside(panelOpenW);
      if (chatsSideRef.current === true && !fits) setDrawerOpen(false);
      chatsSideRef.current = fits;
      setChatsSide(fits);
    };
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, [panelOpenW]);
  const chatsOverlay = () => !chatsSideRef.current;
  const bodyRef = useRef<HTMLDivElement>(null);
  const [connection, setConnection] = useState<Connection>('checking');
  const [connectionError, setConnectionError] = useState('');
  const [models, setModels] = useState<ModelOption[]>([]);
  const [store, setStore] = useState<ChatStore>(loadChats);
  const [input, setInput] = useState('');
  // Mensaje de Arky que se está escribiendo y el chat al que pertenece.
  const [streaming, setStreaming] = useState<{ messageId: string; chatId: string } | null>(null);
  const [ctx, setCtx] = useState<ContextState | null>(null);
  // Instalar el addon desde el aviso del chat. restartWow: se instaló por primera vez con WoW abierto
  // (el juego no lo ve hasta que se vuelve a abrir; con /reload no basta).
  const [addonBusy, setAddonBusy] = useState(false);
  const [restartWow, setRestartWow] = useState(false);
  // Misiones/objetos adjuntados a la próxima pregunta (se quitan con × o al enviar).
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [leaving, setLeaving] = useState<string | null>(null);
  const [lightbox, setLightbox] = useState<Attachment | null>(null);
  const [imageError, setImageError] = useState('');
  const [dragging, setDragging] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [, setTick] = useState(0);

  // Idioma de la interfaz: el elegido en Ajustes o, en automático, el del cliente de WoW (si no, el del sistema).
  const lang = resolveLang(settings?.language ?? 'auto', ctx?.summary?.locale, navigator.language);
  const t: T = useCallback((key, vars) => translate(lang, key, vars), [lang]);
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  // Reducir movimiento (Ajustes → Apariencia): sin animaciones ni transiciones.
  const reduceMotion = Boolean(settings?.reduceMotion);
  useEffect(() => {
    document.documentElement.classList.toggle('rm', reduceMotion);
  }, [reduceMotion]);
  // Tema (Ajustes → Apariencia): main.tsx ya puso el recordado; aquí manda el de los ajustes guardados.
  // Sin valor (un proceso principal anterior al ajuste) se queda el que haya.
  // «Juego» sin texturas en este PC (se borraron, o son los ajustes de otro PC): se ve el Moderno.
  const skin = settings?.skin === 'juego' && !settings.gameTextures ? 'moderno' : settings?.skin;
  useEffect(() => {
    if (skin) applySkin(skin);
  }, [skin]);
  // Mascota (Ajustes → Apariencia): cómo se ve el compañero y si se quita del chat (skin.ts, <html data-mascot>).
  const mascot = settings?.mascot ?? DEFAULT_MASCOT;
  const mascotStyle = settings?.mascotStyle ?? 'auto';
  useEffect(() => {
    applyMascot(mascot, mascotStyle);
  }, [mascot, mascotStyle]);
  // Con las texturas del juego en este PC, las monedas de oro, plata y cobre son las del juego en todos los temas.
  const gameTextures = Boolean(settings?.gameTextures);
  useEffect(() => {
    document.documentElement.toggleAttribute('data-gametex', gameTextures);
  }, [gameTextures]);

  const inputRef = useRef<HTMLTextAreaElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<HTMLFormElement>(null);
  const sendRef = useRef<HTMLButtonElement>(null);
  const stickToBottom = useRef(true);

  // El personaje que se ve: cada uno tiene sus chats. '' sin datos del juego (entonces salen todos). Mientras WoW
  // está a mitad de escribir el archivo (no se puede leer) se queda el de antes.
  const lastCharKey = useRef('');
  const charKey = !ctx?.useGameContext
    ? ''
    : ctx.summary.available
      ? ctx.summary.charKey || ''
      : ctx.summary.error
        ? lastCharKey.current
        : '';
  lastCharKey.current = charKey;
  const chats = useMemo(() => store.conversations.filter((c) => isChatOf(c, charKey)), [store.conversations, charKey]);
  const active = store.conversations.find((c) => c.id === store.activeId) ?? chats[0] ?? store.conversations[0];
  const messages = active?.messages ?? [];

  const updateChat = useCallback((id: string, fn: (c: Conversation) => Conversation) => {
    setStore((s) => ({ ...s, conversations: s.conversations.map((c) => (c.id === id ? fn(c) : c)) }));
  }, []);

  const checkConnection = useCallback(async (s: PublicSettings) => {
    // Sin IA no se pregunta por los modelos: no hay cuenta (o no se usa).
    if (!s.ready || s.useAi === false) {
      setConnection('nokey');
      return;
    }
    setConnection('checking');
    const res = await window.arky.listModels();
    if (res.ok) {
      setConnection('ok');
      setConnectionError('');
      setModels(res.models ?? []);
      // El proceso principal puede haber elegido un modelo por defecto.
      setSettings(await window.arky.getSettings());
    } else {
      setConnection('error');
      setConnectionError(res.error ?? '');
    }
  }, []);

  useEffect(() => {
    window.arky.getSettings().then((s) => {
      setSettings(s);
      // La primera vez sale la bienvenida (encima del chat); después, si falta la cuenta, Ajustes (sin IA no hace falta).
      if (!s.ready && s.onboarded && s.useAi !== false) openSettings('ia');
      checkConnection(s);
    });
  }, [checkConnection]);

  // Ajustes que cambian fuera de la pantalla de Ajustes (un sitio de confianza nuevo al abrir un enlace).
  useEffect(() => window.arky.onSettings(setSettings), []);

  // Datos del addon: llegan al arrancar y cada vez que WoW reescribe el archivo.
  useEffect(() => {
    window.arky.getContext().then(setCtx);
    return window.arky.onContext(setCtx);
  }, []);

  // Al cambiar de personaje se abre su último chat (o uno nuevo).
  useEffect(() => {
    if (charKey) setStore((s) => pickActive(s, charKey));
  }, [charKey]);

  // Chats sin personaje: los empezados sin datos del juego pasan al que se ve, y los de antes de que los chats
  // fueran por personaje se reparten por cuándo se empezaron (los que no se sabe de quién son se borran).
  const settling = useRef(false);
  const settleFailed = useRef('');
  useEffect(() => {
    if (!charKey || settling.current || settleFailed.current === charKey || !hasUnsettled(store.conversations)) return;
    // Con un proceso principal anterior (hasta reiniciar la app en desarrollo) no se puede preguntar.
    if (typeof window.arky.assignChats !== 'function') return;
    const old = store.conversations.filter((c) => c.char === undefined);
    settling.current = true;
    (old.length ? window.arky.assignChats(old.map((c) => ({ id: c.id, at: c.createdAt }))) : Promise.resolve({}))
      .catch(() => null)
      .then((owners) => {
        if (!owners) settleFailed.current = charKey;
        setStore((s) => pickActive({ ...s, conversations: settleChats(s.conversations, charKey, owners) }, charKey));
      })
      .finally(() => {
        settling.current = false;
      });
  }, [charKey, store.conversations]);

  // Ya llegan datos del juego: WoW cargó el addon, así que no hace falta volver a abrirlo.
  const gameAvailable = Boolean(ctx?.summary.available);
  // Lo que el chat reconoce y colorea en las respuestas; se rehace cuando llegan datos nuevos del juego.
  const lexicon = useMemo(() => buildLexicon(ctx?.summary, t), [ctx?.summary, t]);
  setGameLexicon(lexicon);
  useEffect(() => {
    if (gameAvailable) setRestartWow(false);
  }, [gameAvailable]);

  // Refresca los "hace X min" cada 30 s.
  useEffect(() => {
    const id = setInterval(() => setTick((n) => n + 1), 30000);
    return () => clearInterval(id);
  }, []);

  // Texto que llega en directo desde la IA (va al chat correcto aunque cambies de chat).
  useEffect(
    () =>
      window.arky.onChunk(({ requestId, delta }) => {
        setStore((s) => ({
          ...s,
          conversations: s.conversations.map((c) =>
            c.messages.some((m) => m.id === requestId)
              ? { ...c, messages: c.messages.map((m) => (m.id === requestId ? { ...m, content: m.content + delta } : m)) }
              : c,
          ),
        }));
      }),
    [],
  );

  // "Buscando en la web…" mientras el modelo usa la búsqueda.
  useEffect(
    () =>
      window.arky.onStatus(({ requestId, status }) => {
        setStore((s) => ({
          ...s,
          conversations: s.conversations.map((c) =>
            c.messages.some((m) => m.id === requestId)
              ? { ...c, messages: c.messages.map((m) => (m.id === requestId ? { ...m, status } : m)) }
              : c,
          ),
        }));
      }),
    [],
  );

  // Al abrir con el atajo, el cursor va directo al cuadro de texto.
  useEffect(
    () =>
      window.arky.onShown(() => {
        requestAnimationFrame(() => inputRef.current?.focus());
      }),
    [],
  );

  useEffect(() => {
    if (!streaming) saveChats(store);
  }, [store, streaming]);

  useEffect(() => {
    const el = listRef.current;
    if (el && stickToBottom.current) el.scrollTop = el.scrollHeight;
  }, [messages]);

  // Al cambiar de chat, empieza abajo del todo; y sigue abajo si el contenido crece después
  // (miniaturas de vídeo, imágenes, fuentes…) mientras no hayas subido a leer.
  useEffect(() => {
    stickToBottom.current = true;
    const el = listRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
    const thread = el.firstElementChild;
    if (!thread) return;
    const ro = new ResizeObserver(() => {
      if (stickToBottom.current) el.scrollTop = el.scrollHeight;
    });
    ro.observe(thread);
    return () => ro.disconnect();
  }, [store.activeId, view]);

  // Esc: cierra el cajón o los ajustes; si no hay nada abierto, oculta Arky.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      if (drawerOpen && chatsOverlay()) setDrawerOpen(false);
      else if (view === 'settings' && settingsBack.current?.()) return;
      else if (view === 'settings' && canLeaveSettings(settings)) setView('chat');
      else window.arky.hide();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [view, settings, drawerOpen]);

  useEffect(() => {
    if (view === 'chat' && (!drawerOpen || !chatsOverlay())) inputRef.current?.focus();
  }, [view, store.activeId, drawerOpen]);

  /** Pide la respuesta de Arky para `history` y la va escribiendo en el mensaje `assistant`. */
  const runChat = useCallback(
    async (chatId: string, history: ChatMessage[], assistant: ChatMessage, char = '') => {
      const apiHistory: ApiMessage[] = history
        .filter((m) => !m.error && !m.pending && m.content.trim())
        .slice(-MAX_CONTEXT)
        .map(toApiMessage);
      setStreaming({ messageId: assistant.id, chatId });

      // Con los datos del personaje del chat (aunque mientras tanto se cambie a otro en la cabecera).
      const res = await window.arky.sendChat(assistant.id, apiHistory, char);

      updateChat(chatId, (c) => ({
        ...c,
        updatedAt: Date.now(),
        messages: c.messages.map((m) => {
          if (m.id !== assistant.id) return m;
          const finalText = res.text ?? m.content;
          if (!res.ok) return { ...m, pending: false, status: '', content: finalText, error: res.error, memory: res.memory };
          return {
            ...m,
            pending: false,
            status: '',
            content: finalText || (res.aborted ? '' : t('chat.emptyReply')),
            memory: res.memory,
          };
        }),
      }));
      if (res.ok) setConnection('ok');
      setStreaming(null);
      // Por si el modelo rechazó el nivel de razonamiento o la búsqueda web (se refleja en el selector).
      window.arky.getSettings().then(setSettings);
      requestAnimationFrame(() => inputRef.current?.focus());
    },
    [t, updateChat],
  );

  const send = useCallback(
    async (text: string) => {
      const attached = attachments;
      const content = text.trim() || (attached.length ? t('chat.defaultAttachmentQuestion') : '');
      if (!content || streaming || !active) return;
      const chatId = active.id;
      replayClass(sendRef.current, 'go');

      const user: ChatMessage = {
        id: newId(),
        role: 'user',
        content,
        ...(attached.length ? { attachments: attached } : {}),
      };
      const assistant: ChatMessage = { id: newId(), role: 'assistant', content: '', pending: true };

      stickToBottom.current = true;
      updateChat(chatId, (c) => ({
        ...c,
        title: c.renamed || c.title ? c.title : autoTitle(content),
        messages: [...c.messages, user, assistant],
        updatedAt: Date.now(),
      }));
      setInput('');
      setAttachments([]);
      await runChat(chatId, [...active.messages, user], assistant, active.char || charKey);
    },
    [active, attachments, streaming, updateChat, runChat, t, charKey],
  );

  /** Vuelve a pedir la última respuesta de Arky. */
  const regenerate = (assistantId: string) => {
    if (streaming || !active) return;
    const idx = active.messages.findIndex((m) => m.id === assistantId);
    if (idx < 1) return;
    const history = active.messages.slice(0, idx);
    const assistant: ChatMessage = { id: newId(), role: 'assistant', content: '', pending: true };
    stickToBottom.current = true;
    updateChat(active.id, (c) => ({ ...c, messages: [...history, assistant], updatedAt: Date.now() }));
    runChat(active.id, history, assistant, active.char || charKey);
  };

  const copyReply = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      toast(t('chat.replyCopied'), { ms: 1600 });
    } catch {
      toast(t('way.failed'), { ok: false });
    }
  };

  /** Deshace un recuerdo que Arky acaba de guardar. */
  const undoMemory = async (messageId: string, text: string) => {
    const list = await window.arky.memoryList();
    const item = list.find((m) => m.text === text);
    if (item) await window.arky.memoryRemove(item.id);
    if (active)
      updateChat(active.id, (c) => ({
        ...c,
        messages: c.messages.map((m) =>
          m.id === messageId && m.memory ? { ...m, memory: { ...m.memory, saved: m.memory.saved.filter((s) => s !== text) } } : m,
        ),
      }));
    toast(t('memory.undone'), { ms: 1600 });
  };

  const stop = () => {
    if (streaming) window.arky.abortChat(streaming.messageId);
  };

  const newChat = () => {
    setView('chat');
    if (chatsOverlay()) setDrawerOpen(false);
    // Si el chat actual está vacío, se reutiliza.
    if (active && active.messages.length === 0) {
      inputRef.current?.focus();
      return;
    }
    const c = newConversation(charKey);
    setStore((s) => ({ conversations: [c, ...s.conversations], activeId: c.id }));
  };

  // Ctrl + y Ctrl −: el tamaño de la letra (lo cambia el proceso principal); aquí solo se avisa.
  useEffect(
    () =>
      window.arky.onZoom(({ percent, limit }) =>
        toast(t(limit === 'min' ? 'titlebar.zoomMin' : limit === 'max' ? 'titlebar.zoomMax' : 'titlebar.zoom', { n: percent }), {
          ms: 1400,
        }),
      ),
    [t],
  );

  // Ctrl+N: chat nuevo (como el botón +), desde cualquier sitio de la app. Sin IA no hay chats.
  const newChatRef = useRef<(() => void) | null>(newChat);
  newChatRef.current = noAi ? null : newChat;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || e.key.toLowerCase() !== 'n') return;
      if (!newChatRef.current) return;
      e.preventDefault();
      newChatRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const selectChat = (id: string) => {
    setStore((s) => ({ ...s, activeId: id }));
    setView('chat');
    if (chatsOverlay()) setDrawerOpen(false);
  };

  const renameChat = (id: string, title: string) => {
    const clean = title.replace(/\s+/g, ' ').trim();
    updateChat(id, (c) => (clean ? { ...c, title: clean, renamed: true } : { ...c, renamed: false }));
  };

  // Borra el chat al momento; el aviso de abajo permite deshacerlo durante unos segundos.
  const deleteChat = (id: string) => {
    const removed = store.conversations.find((c) => c.id === id);
    const wasActive = store.activeId === id;
    if (removed) {
      toast(t('chats.deleted', { title: displayTitle(removed, t('chats.untitled')) }), {
        icon: 'trash',
        ms: 5000,
        action: {
          label: t('memory.undo'),
          onClick: () =>
            setStore((s) => {
              if (s.conversations.some((c) => c.id === removed.id)) return s;
              // Si al borrarlo quedó un chat nuevo vacío en su lugar (del mismo personaje), se quita.
              const now = s.conversations.find((c) => c.id === s.activeId);
              const filler =
                wasActive && now && !now.messages.length && !now.title && now.char === removed.char ? now : null;
              return {
                conversations: [removed, ...s.conversations.filter((c) => c !== filler)],
                activeId: filler ? removed.id : s.activeId,
              };
            }),
        },
      });
    }
    // Si era el abierto, se abre el último del mismo personaje (o uno nuevo).
    setStore((s) => pickActive({ ...s, conversations: s.conversations.filter((c) => c.id !== id) }, charKey));
  };

  const setEffort = async (effort: Effort) => {
    const { settings: next } = await window.arky.saveSettings({ reasoningEffort: effort });
    setSettings(next);
  };

  const toggleRightPanel = async (panel: RightPanel) => {
    setSettings(await window.arky.setRightPanel(panel));
  };

  // Arrastrar el divisor cambia el ancho del panel.
  const startResize = (e: React.PointerEvent<HTMLElement>) => {
    if (e.button !== 0 || !bodyRef.current) return;
    e.preventDefault();
    const rail = bodyRef.current.querySelector<HTMLElement>('.rail')?.offsetWidth ?? 68;
    // Sin contar la lista de chats fija (va como relleno a la izquierda del cuerpo).
    const side = parseFloat(getComputedStyle(bodyRef.current).paddingLeft) || 0;
    const total = bodyRef.current.getBoundingClientRect().width - rail - side;
    const startX = e.clientX;
    const start = panelW;
    let last = start;
    setResizing(true);
    // Se escucha en toda la ventana: el ratón sale enseguida de los 8 px del divisor.
    const move = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      setPanelW((last = clamp(start - dx, PANEL_W.min, total - MIN_CHAT)));
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      window.removeEventListener('blur', up);
      setResizing(false);
      writeWidth('arky.panelW', last);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    window.addEventListener('blur', up);
  };

  // Doble clic en el divisor: vuelve al ancho de siempre.
  const resetResize = () => {
    setPanelW(PANEL_W.def);
    writeWidth('arky.panelW', PANEL_W.def);
  };

  /** Adjunta estos objetos y deja la pregunta escrita en el cuadro de texto (para revisarla y enviar). */
  const askWith = (atts: Attachment[], text: string) => {
    setView('chat');
    setAttachments((prev) => [...prev, ...atts.filter((a) => !prev.some((p) => p.key === a.key))]);
    setInput(text);
    replayClass(composerRef.current, 'flash');
    requestAnimationFrame(() => {
      const el = inputRef.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(el.value.length, el.value.length);
    });
  };

  const attach = (a: Attachment, fromEl?: Element | null) => {
    if (attachments.some((p) => p.key === a.key)) {
      replayClass(composerRef.current, 'flash');
      return;
    }
    setView('chat');
    const add = () => {
      setAttachments((prev) => (prev.some((p) => p.key === a.key) ? prev : [...prev, a]));
      requestAnimationFrame(() => inputRef.current?.focus());
    };
    if (fromEl && view === 'chat') flyToComposer(fromEl, add);
    else add();
  };

  const removeAttachment = (key: string) => {
    setLeaving(key);
    setTimeout(() => {
      setAttachments((prev) => prev.filter((p) => p.key !== key));
      setLeaving(null);
      inputRef.current?.focus();
    }, 180);
  };

  const addImage = (res: ImageResult, label: string) => {
    if (res.ok) {
      setImageError('');
      attach(imageAttachment(t, res.image, label));
    } else if (!res.canceled) {
      setImageError(res.error || t('images.addFailed'));
    }
  };

  const addImageFiles = async (files: File[]) => {
    for (const file of files.filter((x) => x.type.startsWith('image/')).slice(0, 4)) {
      addImage(await window.arky.imageFromData(await fileToDataUrl(file)), file.name || t('images.label'));
    }
  };

  // Ctrl+V con una imagen en el portapapeles.
  const onPaste = (e: React.ClipboardEvent) => {
    const files = [...e.clipboardData.files];
    if (files.some((x) => x.type.startsWith('image/'))) {
      e.preventDefault();
      addImageFiles(files.map((x) => new File([x], t('images.pasted'), { type: x.type })));
    }
  };

  // "Preguntar en un chat nuevo": abre un chat nuevo solo con este adjunto (y lo que hubiera escrito se descarta).
  const attachInNewChat = (a: Attachment) => {
    newChat();
    setInput('');
    setAttachments([a]);
    requestAnimationFrame(() => inputRef.current?.focus());
  };

  const onInputKey = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      send(input);
    }
  };

  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [input]);

  // Instalar el addon desde el chat. Sin carpeta de WoW, primero se elige (y si se cancela, nada).
  const installAddonFromChat = async () => {
    setAddonBusy(true);
    try {
      if (!ctx?.addon.wowFound) {
        const picked = await window.arky.pickWowFolder();
        setCtx(picked.state);
        if (!picked.ok) {
          if (!picked.canceled) toast(picked.error ?? t('settings.addonInstallFailed'), { ok: false, ms: 5000 });
          return;
        }
        // Al elegir la carpeta puede que ya estuviera instalado.
        if (picked.state.addon.installedVersion) return;
      }
      const res = await window.arky.installAddon();
      setCtx(res.state);
      if (res.ok) setRestartWow(Boolean(res.fresh && res.wowRunning));
      const notice = addonInstallNotice(t, res);
      toast(notice.text, { ok: res.ok, ms: 7000 });
    } finally {
      setAddonBusy(false);
    }
  };

  if (!settings) return <div className="app" />;

  const busyHere = streaming?.chatId === active?.id;
  const game = ctx?.useGameContext && ctx.summary.available ? ctx.summary : null;
  const playerName = game?.character?.name || '';
  // Con el addon instalado pero sin datos del juego todavía: Arky le dice cómo mandarlos.
  const needsSync = Boolean(ctx?.useGameContext && !ctx.summary.available && ctx.addon.installedVersion);
  // Sin el addon en la carpeta AddOns: aviso fijo encima del chat con el botón para instalarlo.
  const addonMissing = Boolean(ctx?.useGameContext && !ctx.summary.available && !ctx.addon.installedVersion);
  // Sin IA no hay chat donde decirlo: si ninguna pestaña tiene nada que enseñar, el aviso va en el centro del
  // contenido (recién instalado con WoW abierto, sin addon o sin WoW, o sin datos del personaje).
  const installButton = (
    <button type="button" className="btn-primary" onClick={installAddonFromChat} disabled={addonBusy}>
      {addonBusy ? t('settings.installing') : ctx?.addon.wowFound ? t('settings.install') : t('settings.pickFolder')}
    </button>
  );
  const noAiNotice = !noAi ? null : needsSync && restartWow ? (
    <CenterNotice title={t('welcome.installed')} text={t('panel.restartText')} cmd="/arky sync" />
  ) : addonMissing ? (
    <CenterNotice
      title={t('chat.addonMissingTitle')}
      text={ctx?.addon.wowFound ? undefined : t('chat.addonMissingNoWow')}
      action={installButton}
    />
  ) : needsSync ? (
    <CenterNotice title={t('panel.noDataTitle')} text={t('panel.noDataText')} cmd="/arky sync" />
  ) : null;

  const status = {
    checking: { label: t('status.checking'), cls: 'muted' },
    ok: { label: t('status.ok'), cls: 'ok' },
    error: { label: t('status.error'), cls: 'err' },
    nokey: { label: settings.authMode === 'chatgpt' ? t('status.noSession') : t('status.noKey'), cls: 'warn' },
  }[connection];

  const statusTip =
    connection === 'error'
      ? connectionError || t('common.unknownError')
      : settings.authMode === 'chatgpt' && settings.account.email
        ? t('status.tipChatgpt', { email: settings.account.email })
        : settings.authMode === 'groq' && connection === 'ok'
          ? t('status.tipGroq')
          : t('status.tipDefault');

  const effortSupport = settings.effortSupport;
  const effortNone = Array.isArray(effortSupport) && effortSupport.length === 0;
  const thinkingText =
    settings.reasoningEffort && !effortNone
      ? t('chat.thinking', { level: t(`effort.${settings.reasoningEffort}` as TKey).toLowerCase() })
      : `${t('chat.typing')}…`;

  const minimizeTip = `${t('titlebar.minimize')}\n${t(settings.hotkeyActive ? 'footer.tipToggle' : 'footer.tipUnavailable', { hotkey: settings.hotkey })}`;
  const hideTip = `${t('titlebar.hide')}\n${t(settings.hotkeyActive ? 'footer.tipToggle' : 'footer.tipUnavailable', { hotkey: settings.hotkey })}`;
  const lastAssistant = [...messages].reverse().find((m) => m.role === 'assistant');
  const title = active ? displayTitle(active, t('chats.untitled')) : 'Arky';
  // Sin IA no hay lista de chats (ni a la izquierda ni encima).
  const chatsOpen = drawerOpen && !noAi;

  return (
    <LangContext.Provider value={lang}>
      <div className={`app ${chatsOpen ? 'chats-open' : ''} ${chatsSide ? 'chats-side' : ''} ${noAi ? 'noai' : ''}`}>
        <TooltipLayer />
        <Toasts />
        {lightbox ? <Lightbox image={lightbox} onClose={() => setLightbox(null)} /> : null}

        <header className="titlebar">
          {noAi ? (
            // Sin IA: sin chats ni chat nuevo; en el sitio del título, el nombre, y en el de «Conectado», el aviso
            // discreto de que va sin IA (abre Ajustes, en la página de la IA).
            <>
              <div className="brand">
                <span className="brand-name">Arky</span>
              </div>
              <UpdateChip t={t} />
              <button type="button" className="noai-chip" data-tip={t('titlebar.noAiTip')} onClick={() => openSettings('ia')}>
                <span className="noai-dot" aria-hidden />
                {t('titlebar.noAi')}
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                className="ib"
                aria-label={t('chats.title')}
                aria-expanded={drawerOpen}
                data-tip={t('chats.title')}
                onClick={() => setDrawerOpen((o) => !o)}
              >
                <Icon name="menu" />
              </button>
              <div className="brand">
                <span className="chat-title swap" key={title}>
                  {title}
                </span>
              </div>
              <UpdateChip t={t} />
              <button
                type="button"
                className={`status ${status.cls}`}
                data-tip={statusTip}
                onClick={() => (connection === 'ok' ? undefined : openSettings('ia'))}
              >
                <span className="pulse" aria-hidden />
                <span className="status-text">{status.label}</span>
              </button>
              <button type="button" className="ib" aria-label={t('titlebar.newChat')} data-tip={t('titlebar.newChat')} onClick={newChat}>
                <Icon name="plus" />
              </button>
            </>
          )}
          <button
            type="button"
            className="ib"
            aria-label={t('titlebar.settings')}
            aria-expanded={view === 'settings'}
            data-tip={t('titlebar.settings')}
            onClick={() => {
              setSettingsFocus(undefined);
              setView(view === 'settings' ? 'chat' : 'settings');
            }}
          >
            <Icon name="gear" />
          </button>
          <button type="button" className="ib win-btn" aria-label={t('titlebar.minimize')} data-tip={minimizeTip} onClick={() => window.arky.hide()}>
            <Icon name="minimize" />
          </button>
          <MaximizeButton />
          <button type="button" className="ib win-btn close-btn" aria-label={t('titlebar.hide')} data-tip={hideTip} onClick={() => window.arky.hide()}>
            <Icon name="x" />
          </button>
        </header>

        <div
          ref={bodyRef}
          className={`body ${resizing ? 'resizing' : ''}`}
          style={{ '--panel': `${panelW}px` } as React.CSSProperties}
        >
          <main className="main">
            <CharacterHeader
              ctx={ctx}
              onOpenSettings={() => openSettings('juego')}
              onRefresh={async () => setCtx(await window.arky.refreshContext())}
              onSelectCharacter={async (key) => setCtx(await window.arky.selectCharacter(key))}
            />

            {/* Sin IA este aviso va en el centro del contenido (noAiNotice) */}
            {addonMissing && !noAi ? (
              <div className="addon-missing" role="alert">
                <Companion size={26} still className="empty-sync-pal" />
                <div className="addon-missing-text">
                  <strong>{t('chat.addonMissingTitle')}</strong>
                  {/* Con WoW encontrado, solo el título y el botón; sin WoW, cómo seguir */}
                  {ctx?.addon.wowFound ? null : <span>{t('chat.addonMissingNoWow')}</span>}
                </div>
                <button type="button" className="btn-primary btn-small" onClick={installAddonFromChat} disabled={addonBusy}>
                  {addonBusy ? t('settings.installing') : ctx?.addon.wowFound ? t('settings.install') : t('settings.pickFolder')}
                </button>
              </div>
            ) : null}

            {/* El chat y el cuadro de texto, solo con IA */}
            {noAi ? null : (
            <>
            <div
              className={`scroller ${scrolled ? 'shadow-top' : ''}`}
              ref={listRef}
              onScroll={(e) => {
                const el = e.currentTarget;
                stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
                setScrolled(el.scrollTop > 4);
              }}
            >
              <div className="thread" key={active?.id} role="log" aria-live="polite">
                {messages.length === 0 ? (
                  <div className="empty">
                    <Companion size={76} className="empty-pal" />
                    <h2>{playerName ? t('chat.emptyHeading', { name: playerName }) : t('chat.emptyHeadingAnon')}</h2>
                    <p>{game ? t('chat.emptySub') : t('chat.emptyTitle')}</p>
                    {/* El atajo, también fuera de la bienvenida: es lo primero que se ve al terminarla. */}
                    {settings.hotkeyActive ? (
                      <p className="empty-hotkey">{fill(t('chat.emptyHotkey'), { key: <HotkeyKeys hotkey={settings.hotkey} /> })}</p>
                    ) : null}
                    {needsSync ? (
                      <div className="empty-sync" role="note">
                        <Companion size={26} still className="empty-sync-pal" />
                        <p className="md">
                          {fill(t(restartWow ? 'chat.needRestart' : 'chat.needSync'), { cmd: <code>/arky sync</code> })}
                        </p>
                      </div>
                    ) : null}
                  </div>
                ) : (
                  messages.map((m, i) =>
                    m.role === 'user' ? (
                      <div key={m.id} className="msg user" style={{ '--d': Math.min(i, 6) } as React.CSSProperties}>
                        {m.attachments?.length ? <MessageImages attachments={m.attachments} onOpen={setLightbox} /> : null}
                        {m.attachments?.some((a) => a.kind !== 'image') ? (
                          <div className="atts">
                            {m.attachments
                              .filter((a) => a.kind !== 'image')
                              .map((a) => (
                                <AttachChip key={a.key} a={a} />
                              ))}
                          </div>
                        ) : null}
                        <div className="bubble">{m.content}</div>
                      </div>
                    ) : (
                      <div
                        key={m.id}
                        className={`msg ai ${m.pending ? 'live' : ''}`}
                        style={{ '--d': Math.min(i, 6) } as React.CSSProperties}
                      >
                        <AiAvatar m={m} />
                        <div className="ai-body">
                          {m.content ? (
                            <div className={`md ${m.pending ? 'live' : ''}`}>
                              <OpenLightbox.Provider value={setLightbox}>
                                <Markdown remarkPlugins={REMARK} components={MD_COMPONENTS}>
                                  {hideMemoryMarkers(m.content)}
                                </Markdown>
                              </OpenLightbox.Provider>
                              {/* Vídeos de YouTube enlazados en la respuesta (cuando ya terminó de escribirse). */}
                              {!m.pending
                                ? findVideos(m.content).map((v) => (
                                    <VideoEmbed key={v.id} slot={`${m.id}:${v.id}`} id={v.id} href={v.href} />
                                  ))
                                : null}
                            </div>
                          ) : m.pending && m.status === 'searching' ? (
                            <div className="typing">
                              <span className="dots" aria-hidden>
                                <i />
                                <i />
                                <i />
                              </span>
                              <span className="think-text">{t('chat.searching')}</span>
                            </div>
                          ) : m.pending ? (
                            <div className="typing" aria-label={t('chat.typing')}>
                              <span className="dots" aria-hidden>
                                <i />
                                <i />
                                <i />
                              </span>
                              <span className="think-text">{thinkingText}</span>
                            </div>
                          ) : null}

                          {m.memory?.saved.map((x) => (
                            <div key={`s-${x}`} className="memory">
                              <Icon name="brain" />
                              <span className="mem-text">
                                {t('memory.savedLabel')} <b>{x}</b>
                              </span>
                              <button type="button" className="link-btn" onClick={() => undoMemory(m.id, x)}>
                                {t('memory.undo')}
                              </button>
                              <button
                                type="button"
                                className="link-btn"
                                onClick={() => {
                                  openSettings('memoria');
                                }}
                              >
                                {t('memory.view')}
                              </button>
                            </div>
                          ))}
                          {m.memory?.forgotten.map((x) => (
                            <div key={`f-${x}`} className="memory forgot">
                              <Icon name="brain" />
                              <span className="mem-text">
                                {t('memory.forgottenLabel')} <b>{x}</b>
                              </span>
                            </div>
                          ))}

                          {m.error ? <div className="msg-error">{m.error}</div> : null}

                          {!m.pending && m.content ? (
                            <div className="msg-actions">
                              <button
                                type="button"
                                className="ib"
                                aria-label={t('chat.copyReply')}
                                data-tip={t('chat.copyReply')}
                                onClick={() => copyReply(hideMemoryMarkers(m.content))}
                              >
                                <Icon name="copy" />
                              </button>
                              {m.id === lastAssistant?.id ? (
                                <button
                                  type="button"
                                  className="ib"
                                  aria-label={t('chat.regenerate')}
                                  data-tip={t('chat.regenerate')}
                                  disabled={!!streaming}
                                  onClick={() => regenerate(m.id)}
                                >
                                  <Icon name="redo" />
                                </button>
                              ) : null}
                            </div>
                          ) : null}
                        </div>
                      </div>
                    ),
                  )
                )}
              </div>
            </div>

            <div className="composer-wrap">
              {imageError ? (
                <div className="image-error" role="alert">
                  {imageError}
                  <button type="button" className="link-btn" onClick={() => setImageError('')}>
                    {t('common.close')}
                  </button>
                </div>
              ) : null}
              <form
                ref={composerRef}
                className={`composer ${dragging ? 'dropping' : ''}`}
                onSubmit={(e) => {
                  e.preventDefault();
                  send(input);
                }}
                onDragOver={(e) => {
                  if ([...e.dataTransfer.items].some((i) => i.type.startsWith('image/'))) {
                    e.preventDefault();
                    setDragging(true);
                  }
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragging(false);
                  addImageFiles([...e.dataTransfer.files]);
                }}
              >
                {attachments.length ? (
                  <div className="attach-row">
                    {attachments.map((a) => (
                      <AttachChip key={a.key} a={a} leaving={leaving === a.key} onRemove={() => removeAttachment(a.key)} />
                    ))}
                  </div>
                ) : null}
                <textarea
                  ref={inputRef}
                  onPaste={onPaste}
                  rows={1}
                  value={input}
                  placeholder={
                    streaming && !busyHere
                      ? t('composer.placeholderBusy')
                      : attachments.length
                        ? t('composer.placeholderAttached')
                        : t('composer.placeholder')
                  }
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={onInputKey}
                  autoFocus
                />
                <div className="cbar">
                  <AddImageButton disabled={!!streaming && busyHere} onResult={addImage} />
                  <div
                    className={`reason ${effortNone ? 'off' : ''}`}
                    data-tip={effortNone ? t('effort.unsupported') : t('effort.tip')}
                  >
                    <span className="reason-label">{t('effort.label')}</span>
                    <Seg<Effort>
                      ariaLabel={t('effort.label')}
                      value={effortNone ? null : settings.reasoningEffort}
                      disabled={!!streaming || effortNone}
                      onChange={setEffort}
                      options={(['low', 'medium', 'high'] as const).map((id) => {
                        const unavailable = Array.isArray(effortSupport) && !effortSupport.includes(id);
                        return {
                          value: id,
                          label: t(`effort.${id}`),
                          tip: unavailable ? t('effort.levelUnsupported') : t(`effort.${id}Tip`),
                          disabled: unavailable,
                        };
                      })}
                    />
                  </div>
                  {busyHere ? (
                    <button type="button" className="send stop" aria-label={t('composer.stop')} data-tip={t('composer.stop')} onClick={stop}>
                      <Icon name="stop" />
                    </button>
                  ) : (
                    <button
                      ref={sendRef}
                      type="submit"
                      className="send"
                      aria-label={t('composer.send')}
                      data-tip={t('composer.send')}
                      disabled={(!input.trim() && attachments.length === 0) || !!streaming}
                    >
                      <Icon name="send" />
                    </button>
                  )}
                </div>
              </form>
            </div>
            </>
            )}
          </main>

          <GamePanel
            game={game}
            noAddon={addonMissing}
            noAi={noAi}
            notice={noAiNotice}
            open={noAi ? noAiTab : settings.rightPanel}
            onToggle={noAi ? (p) => setNoAiTab(p === 'quests' ? 'quests' : 'huellas') : toggleRightPanel}
            onAttach={attach}
            onAttachNewChat={attachInNewChat}
            attachedKeys={new Set(attachments.map((a) => a.key))}
            onResizeStart={startResize}
            onResizeReset={resetResize}
          />
        </div>

        {noAi ? null : (
          <ChatList
            open={drawerOpen}
            conversations={chats}
            activeId={store.activeId}
            busyId={streaming?.chatId ?? null}
            onClose={() => setDrawerOpen(false)}
            onSelect={selectChat}
            onNew={newChat}
            onRename={renameChat}
            onDelete={deleteChat}
          />
        )}

        <div
          className={`modal-scrim ${view === 'settings' ? 'on' : ''}`}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && canLeaveSettings(settings)) setView('chat');
          }}
        >
          {view === 'settings' ? (
            <div className="modal" role="dialog" aria-modal="true" aria-label={t('settings.title')}>
              <Settings
                settings={settings}
                models={models}
                ctx={ctx}
                onCtx={setCtx}
                onSaved={(s) => {
                  setSettings(s);
                  checkConnection(s);
                }}
                onClose={canLeaveSettings(settings) ? () => setView('chat') : undefined}
                onWelcome={async () => {
                  const { settings: next } = await window.arky.saveSettings({ onboarded: false });
                  setSettings(next);
                  setView('chat');
                }}
                focus={settingsFocus}
                backRef={settingsBack}
              />
            </div>
          ) : null}
        </div>

        {!settings.onboarded && view !== 'settings' ? (
          <Welcome
            settings={settings}
            ctx={ctx}
            onCtx={setCtx}
            onSaved={(s) => {
              setSettings(s);
              checkConnection(s);
            }}
            onOpenSettings={openSettings}
            onDone={(question) => (question ? askWith([], question) : setView('chat'))}
          />
        ) : null}
      </div>
    </LangContext.Provider>
  );
}

/**
 * Avatar de cada respuesta: el compañero con la cara (y el accesorio) de lo que está haciendo.
 * Mientras responde: pensando → buscando en internet → escribiendo (o guardando en memoria si está
 * escribiendo una nota de memoria). Al terminar delante de ti: un momento de alegría ("listo", o
 * estrellitas si guardó algo en memoria) y luego quieto. Con error: carita triste.
 */
const MEMORY_MARKER = /\[\[\s*(memoria|recordar|olvidar)/i;
const FLASH_MS = 1800;

function AiAvatar({ m }: { m: ChatMessage }) {
  const [flash, setFlash] = useState<CompanionMood | null>(null);
  const wasPending = useRef(Boolean(m.pending));

  useEffect(() => {
    // Solo cuando la respuesta acaba de terminar (no al abrir un chat con respuestas viejas).
    if (wasPending.current && !m.pending && !m.error) {
      wasPending.current = false;
      setFlash(m.memory?.saved.length ? 'remember' : 'done');
      const id = setTimeout(() => setFlash(null), FLASH_MS);
      return () => clearTimeout(id);
    }
    wasPending.current = Boolean(m.pending);
  }, [m.pending, m.error, m.memory]);

  let mood: CompanionMood = 'idle';
  if (m.pending) {
    if (m.status === 'searching') mood = 'searching';
    else if (!m.content) mood = 'thinking';
    else mood = MEMORY_MARKER.test(m.content) ? 'remember' : 'writing';
  } else if (flash) mood = flash;
  else if (m.error) mood = 'sad';

  return (
    <span className="ai-av" aria-hidden>
      <Companion size={28} mood={mood} still={!m.pending && !flash} />
    </span>
  );
}

function AttachChip({ a, onRemove, leaving }: { a: Attachment; onRemove?: () => void; leaving?: boolean }) {
  const t = useT();
  return (
    <span className={`att kind-${a.kind} ${leaving ? 'out' : ''}`} data-tip={`${t(`attach.${a.kind}`)}\n${a.detail}`}>
      {a.thumb ? (
        <img className="shot-thumb" src={a.thumb} alt="" />
      ) : a.icon ? (
        <Ico name={a.icon} px={21} style={{ boxShadow: `0 0 0 1px ${qualityColor(a.quality) ?? 'transparent'}` }} />
      ) : null}
      <span className="att-name" style={{ color: qualityColor(a.quality) }}>
        {a.label}
      </span>
      {onRemove ? (
        <button type="button" className="x" aria-label={t('attach.remove')} data-tip={t('attach.remove')} onClick={onRemove}>
          <Icon name="x" />
        </button>
      ) : null}
    </span>
  );
}

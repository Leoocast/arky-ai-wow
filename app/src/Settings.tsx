import { useEffect, useRef, useState } from 'react';
import MemorySection from './MemorySection';
import AddonCheck from './AddonCheck';
import Icon from './Icon';
import Companion from './Companion';
import OptionCards, { SkinSwatch } from './OptionCards';
import { Ico } from './WowIcon';
import Seg from './Seg';
import { GAME_VERSIONS } from './wow';
import { addonInstallNotice, addonNeedsInstall, isNewerVersion } from './addon-notice';
import { LANGS, timeAgo, useT, type LangSetting, type TKey } from './i18n';
import { applyMascot, applySkin, cachedSkin, DEFAULT_MASCOT } from './skin';
import { MASCOTS, SKINS, type AuthMode, type ContextState, type Mascot, type MascotStyle, type ModelOption, type PublicSettings, type Skin } from './types';

const SKIN_LABEL: Record<Skin, TKey> = { default: 'settings.skinDefault', moderno: 'settings.skinModerno', clasico: 'settings.skinClasico', juego: 'settings.skinJuego' };
// En las tarjetas: el nombre corto y una línea con cómo es.
const SKIN_CARD: Record<Skin, TKey> = { default: 'settings.skinCardDefault', moderno: 'settings.skinCardModerno', clasico: 'settings.skinCardClasico', juego: 'settings.skinCardJuego' };
const SKIN_CARD_HINT: Record<Skin, TKey> = { default: 'settings.skinCardDefaultHint', moderno: 'settings.skinCardModernoHint', clasico: 'settings.skinCardClasicoHint', juego: 'settings.skinCardJuegoHint' };

// Botón flotante: sobre el juego (solo con WoW delante), siempre (aunque el juego no esté) u oculto.
type BubbleMode = 'juego' | 'siempre' | 'oculto';

// Opciones de mascota: nombre y, según el tema, cómo se ve.
const MASCOT_LABEL: Record<Mascot, TKey> = { original: 'settings.mascotOriginal', tema: 'settings.mascotTema', boton: 'settings.mascotBoton', oculta: 'settings.mascotOculta' };
const MASCOT_HINT: Record<Mascot, Record<Skin, TKey>> = {
  original: { default: 'settings.mascotOriginalHint', moderno: 'settings.mascotOriginalHint', clasico: 'settings.mascotOriginalHint', juego: 'settings.mascotOriginalHint' },
  tema: { default: 'settings.mascotTemaDefault', moderno: 'settings.mascotTemaModerno', clasico: 'settings.mascotTemaClasico', juego: 'settings.mascotTemaJuego' },
  boton: { default: 'settings.mascotBotonDefault', moderno: 'settings.mascotBotonModerno', clasico: 'settings.mascotBotonClasico', juego: 'settings.mascotBotonJuego' },
  oculta: { default: 'settings.mascotOcultaHint', moderno: 'settings.mascotOcultaHint', clasico: 'settings.mascotOcultaHint', juego: 'settings.mascotOcultaHint' },
};

// Ajustes se abre en un menú de categorías; cada una es una página con «volver» arriba.
export type SettingsPage = 'ia' | 'memoria' | 'juego' | 'apariencia' | 'general';
const PAGES: SettingsPage[] = ['apariencia', 'juego', 'ia', 'memoria', 'general'];
const PAGE_LABEL: Record<SettingsPage, TKey> = {
  ia: 'settings.aiTitle',
  memoria: 'memory.title',
  juego: 'settings.pageGame',
  apariencia: 'settings.pageLook',
  general: 'settings.pageGeneral',
};
// En el menú, el icono del juego de cada categoría (los de objetos y hechizos del CDN, como en el resto de la app).
const PAGE_WOW_ICON: Record<SettingsPage, string> = { ia: 'spell_holy_magicalsentry', memoria: 'inv_misc_book_09', juego: 'inv_sword_04', apariencia: 'inv_misc_gem_variety_01', general: 'trade_engineering' };
/** La página en la que está cada sitio al que se puede saltar al abrir Ajustes (`focus`). */
const FOCUS_PAGE: Record<string, SettingsPage> = {
  ia: 'ia',
  avanzado: 'ia',
  memoria: 'memoria',
  juego: 'juego',
  apariencia: 'apariencia',
  general: 'general',
  ventana: 'general',
};

interface Props {
  settings: PublicSettings;
  models: ModelOption[];
  ctx: ContextState | null;
  onCtx(c: ContextState): void;
  onSaved(s: PublicSettings): void;
  /** Cerrar Ajustes (sin él no hay ✕: falta conectar la IA). */
  onClose?(): void;
  /** Volver a mostrar la bienvenida del primer arranque. */
  onWelcome(): void;
  /** Página (o sitio dentro de una, como 'avanzado') con que se abre; sin él, el menú. */
  focus?: string;
  /** Esc: App llama aquí primero; si estás en una página, vuelve al menú y devuelve true. */
  backRef?: React.MutableRefObject<(() => boolean) | null>;
}

type Notice = { kind: 'ok' | 'warn'; text: string } | null;

/** Donde se crean las claves de Groq. Se abre en el navegador. */
export const GROQ_KEY_URL = 'https://console.groq.com/keys';

/**
 * Abre la página de claves de Groq. Arky se queda encima (hay que pegar la clave aquí), así que si
 * está maximizado se achica para que el navegador se vea al lado.
 */
export function openGroqKeys(e: React.MouseEvent) {
  e.preventDefault();
  void window.arky.openLinkBeside(GROQ_KEY_URL);
}

/** Sitio al que irá la clave de API con esta Base URL ('' si aún no es una URL). */
function baseUrlHost(raw: string): string {
  try {
    return new URL(raw.trim()).host;
  } catch {
    return '';
  }
}

export default function Settings({ settings, models, ctx, onCtx, onSaved, onClose, onWelcome, focus, backRef }: Props) {
  const t = useT();
  const [notice, setNotice] = useState<Notice>(null);
  const [page, setPage] = useState<SettingsPage | null>(focus ? (FOCUS_PAGE[focus] ?? null) : null);
  // Hacia dónde se mueve la página al cambiar (entrar a una categoría o volver al menú).
  const [dir, setDir] = useState<'in' | 'back'>('in');
  const bodyRef = useRef<HTMLFormElement>(null);
  const backBtnRef = useRef<HTMLButtonElement>(null);
  // La categoría de la que vienes, para devolverle el foco al volver al menú.
  const cameFrom = useRef<SettingsPage | null>(null);

  const go = (next: SettingsPage | null) => {
    setNotice(null);
    setDir(next ? 'in' : 'back');
    if (!next) cameFrom.current = page;
    setPage(next);
  };

  // Al cambiar de página se empieza por arriba, y el foco va a «volver» (o a la categoría de la que vienes).
  useEffect(() => {
    bodyRef.current?.scrollTo({ top: 0 });
    if (page) backBtnRef.current?.focus({ preventScroll: true });
    else if (cameFrom.current) bodyRef.current?.querySelector<HTMLElement>(`[data-page="${cameFrom.current}"]`)?.focus({ preventScroll: true });
  }, [page]);

  useEffect(() => {
    if (focus && !FOCUS_PAGE[focus]) return;
    setPage(focus ? FOCUS_PAGE[focus] : null);
    // Un sitio dentro de la página (como 'avanzado'): se baja hasta él.
    if (focus && focus !== FOCUS_PAGE[focus]) requestAnimationFrame(() => document.getElementById(focus)?.scrollIntoView({ block: 'start' }));
  }, [focus]);

  useEffect(() => {
    if (!backRef) return;
    backRef.current = page
      ? () => {
          go(null);
          return true;
        }
      : null;
    return () => {
      backRef.current = null;
    };
  });

  // Cuántos recuerdos hay, para el menú.
  const [memoryCount, setMemoryCount] = useState<number | null>(null);
  useEffect(() => {
    window.arky.memoryList().then((l) => setMemoryCount(l.length));
    return window.arky.onMemory((l) => setMemoryCount(l.length));
  }, []);

  // La carpeta de WoW es la de la app (ctx) mientras no la escriba a mano: así no se guarda una vieja (o vacía, si
  // Ajustes se abrió antes de que llegaran los datos) encima de la que se eligió con el botón o con la versión.
  const [wowPathDraft, setWowPathDraft] = useState<string | null>(null);
  const wowPath = wowPathDraft ?? ctx?.wowPath ?? '';
  const [useGameContext, setUseGameContext] = useState(ctx?.useGameContext ?? true);
  const [installing, setInstalling] = useState(false);
  const [authMode, setAuthMode] = useState<AuthMode>(settings.authMode);
  const [planModel, setPlanModel] = useState(settings.planModel);
  const [apiKey, setApiKey] = useState('');
  const [groqKey, setGroqKey] = useState('');
  const [groqModel, setGroqModel] = useState(settings.groqModel);
  const [model, setModel] = useState(settings.model);
  const [baseUrl, setBaseUrl] = useState(settings.baseUrl);
  const [hotkey, setHotkey] = useState(settings.hotkey);
  const [hideOnBlur, setHideOnBlur] = useState(settings.hideOnBlur);
  const [bubble, setBubble] = useState(settings.bubble);
  const [bubbleMode, setBubbleMode] = useState<BubbleMode>(!settings.bubble ? 'oculto' : settings.bubbleAlways ? 'siempre' : 'juego');
  const [reduceMotion, setReduceMotion] = useState(settings.reduceMotion);
  const [skin, setSkin] = useState<Skin>(settings.skin ?? cachedSkin());
  const [mascot, setMascot] = useState<Mascot>(settings.mascot ?? DEFAULT_MASCOT);
  const [mascotStyle, setMascotStyle] = useState<MascotStyle>(settings.mascotStyle ?? 'auto');
  // El estilo con que se ve la mascota: el elegido o, con «El del tema», el tema de arriba.
  const lookStyle: Skin = mascotStyle === 'auto' ? skin : mascotStyle;
  const [webSearch, setWebSearch] = useState(settings.webSearch);
  const [language, setLanguage] = useState<LangSetting>(settings.language);
  const [opacity, setOpacity] = useState(settings.opacity);
  const [openAtLogin, setOpenAtLogin] = useState(settings.openAtLogin);
  const [showAdvanced, setShowAdvanced] = useState(settings.authMode === 'apikey' || focus === 'avanzado');
  const [busy, setBusy] = useState<'' | 'save' | 'signin' | 'signout'>('');

  const account = settings.account;
  // Lo que se muestra en el selector de modelo cuando la lista aún no llegó.
  const planModelValue = planModel || settings.planModel;
  // La clave de API (avanzado) va con la pestaña de ChatGPT/OpenAI.
  const provider = authMode === 'groq' ? 'groq' : 'chatgpt';
  // La lista de modelos que llega es la del modo guardado.
  const groqModels = settings.authMode === 'groq' ? models : [];

  // Versión del juego: se guarda ya y la carpeta de WoW pasa a la suya (_retail_…) si está en este PC.
  const pickGameVersion = async (gameVersion: string) => {
    setNotice(null);
    const { settings: next } = await window.arky.saveSettings({ profile: { gameVersion } });
    onSaved(next);
    const state = await window.arky.refreshContext();
    if (state.wowPath !== ctx?.wowPath) setWowPathDraft(null);
    onCtx(state);
  };

  // Mascota: se ve al momento (chat y botón flotante) y se guarda ya, como el tema.
  const pickMascot = async (v: Mascot) => {
    if (v === mascot) return;
    setMascot(v);
    applyMascot(v, mascotStyle);
    const { settings: next } = await window.arky.saveSettings({ mascot: v });
    onSaved(next);
  };
  // Tema: se ve al momento; se guarda con los ajustes (y en local, para el próximo arranque).
  const pickSkin = async (v: Skin) => {
    setSkin(v);
    applySkin(v);
    const { settings: next } = await window.arky.saveSettings({ skin: v });
    onSaved(next);
  };
  // Botón flotante: se aplica al momento (sin esperar a Guardar).
  const pickBubble = (v: BubbleMode) => {
    setBubbleMode(v);
    setBubble(v !== 'oculto');
    void window.arky.saveSettings(v === 'oculto' ? { bubble: false } : { bubble: true, bubbleAlways: v === 'siempre' });
  };
  const pickMascotStyle = async (v: MascotStyle) => {
    setMascotStyle(v);
    applyMascot(mascot, v);
    const { settings: next } = await window.arky.saveSettings({ mascotStyle: v });
    onSaved(next);
  };
  // Con o sin IA: se aplica al momento (la ventana cambia detrás) y se guarda ya, como el tema.
  const useAi = settings.useAi !== false;
  const pickUseAi = async (v: boolean) => {
    setNotice(null);
    const { settings: next } = await window.arky.saveSettings({ useAi: v });
    onSaved(next);
  };

  // Guardar: se queda en Ajustes y dice cómo fue (y si aún falta algo para poder chatear). Se sale con la ✕.
  const save = async () => {
    setBusy('save');
    const newGroqKey = groqKey.trim();
    const { settings: saved, warnings } = await window.arky.saveSettings({
      authMode,
      planModel: planModelValue,
      apiKey: apiKey || undefined,
      groqKey: newGroqKey || undefined,
      groqModel,
      model,
      baseUrl,
      hotkey,
      hideOnBlur,
      bubble,
      reduceMotion,
      webSearch,
      language,
      opacity,
      // La carpeta, solo si la escribió a mano (la versión del juego ya se guardó al elegirla).
      ...(wowPathDraft !== null ? { wowPath: wowPathDraft } : {}),
      useGameContext,
    });
    setWowPathDraft(null);
    let next = saved;
    // Clave de Groq nueva (o pegada en el campo de OpenAI): se comprueba antes de dar nada por bueno.
    let keyError = '';
    const groqKeyAdded = next.authMode === 'groq' && (newGroqKey || (apiKey && authMode !== 'groq'));
    if (groqKeyAdded) {
      const check = await window.arky.listModels();
      if (!check.ok) keyError = check.error ?? t('common.unknownError');
      next = await window.arky.getSettings();
      setAuthMode('groq');
    }
    onCtx(await window.arky.refreshContext());
    setBusy('');
    setApiKey('');
    setGroqKey('');
    setHotkey(next.hotkey);
    onSaved(next);
    if (warnings.length || keyError) {
      setNotice({ kind: 'warn', text: [...warnings, keyError].filter(Boolean).join(' ') });
      return;
    }
    if (!next.ready) {
      setNotice({
        kind: 'warn',
        text:
          next.authMode === 'chatgpt'
            ? t('settings.savedNeedSignIn')
            : next.authMode === 'groq'
              ? t('settings.savedNeedGroqKey')
              : t('settings.savedNeedKey'),
      });
    } else if (groqKeyAdded) setNotice({ kind: 'ok', text: t('settings.groqConnected') });
    else setNotice({ kind: 'ok', text: t('settings.saved') });
  };

  const signIn = async (forceConsent = false) => {
    setBusy('signin');
    setNotice({ kind: 'ok', text: t('settings.browserOpened') });
    // Guarda antes el modo para que el chat use ChatGPT al volver.
    if (authMode !== 'chatgpt' || settings.authMode !== 'chatgpt') {
      setAuthMode('chatgpt');
      await window.arky.saveSettings({ authMode: 'chatgpt' });
    }
    const res = await window.arky.signIn({ forceConsent });
    setBusy('');
    onSaved(res.settings);
    if (!res.ok) setNotice({ kind: 'warn', text: res.error ?? t('settings.signInFailed') });
    else if (!res.settings.account.planUsage) {
      setNotice({
        kind: 'warn',
        text: t('settings.noPlanPermission'),
      });
    } else setNotice({ kind: 'ok', text: t('settings.connectedAs', { email: res.settings.account.email || t('settings.yourAccount') }) });
  };

  const signOut = async () => {
    setBusy('signout');
    const res = await window.arky.signOut();
    setBusy('');
    onSaved(res.settings);
    setNotice({
      kind: res.revoked ? 'ok' : 'warn',
      text: res.revoked
        ? t('settings.signedOut')
        : t('settings.signedOutLocal'),
    });
  };

  const installAddon = async () => {
    setInstalling(true);
    // Guarda antes la carpeta por si el jugador la acaba de escribir.
    if (wowPathDraft !== null) {
      onSaved((await window.arky.saveSettings({ wowPath: wowPathDraft })).settings);
      setWowPathDraft(null);
    }
    const res = await window.arky.installAddon();
    setInstalling(false);
    onCtx(res.state);
    setNotice(addonInstallNotice(t, res));
  };

  const pickFolder = async () => {
    const res = await window.arky.pickWowFolder();
    onCtx(res.state);
    // (la versión del juego se pone a juego con la carpeta: llega con settings:changed)
    if (res.ok) setWowPathDraft(null);
    else if (!res.canceled) setNotice({ kind: 'warn', text: res.error ?? '' });
  };

  const addon = ctx?.addon;
  const game = ctx?.summary;
  const gameChar = game?.available ? game.character : undefined;
  const needsUpdate = Boolean(addon?.installedVersion) && addonNeedsInstall(addon);

  const clearKey = async () => {
    const { settings: next } = await window.arky.saveSettings({ clearKey: true });
    onSaved(next);
    setNotice({ kind: 'ok', text: t('settings.keyCleared') });
  };

  const forgetTrustedSites = async () => {
    const { settings: next } = await window.arky.saveSettings({ clearTrustedSites: true });
    onSaved(next);
    setNotice({ kind: 'ok', text: t('settings.trustedSitesForgotten') });
  };

  const clearGroqKey = async () => {
    const { settings: next } = await window.arky.saveSettings({ clearGroqKey: true });
    onSaved(next);
    setNotice({ kind: 'ok', text: t('settings.keyCleared') });
  };

  // Lo que se ve de cada categoría en el menú, con aviso si falta algo.
  const summary = (p: SettingsPage): { text: string; warn?: boolean } => {
    switch (p) {
      case 'ia':
        if (!useAi) return { text: t('settings.sumAiNone') };
        if (settings.authMode === 'groq')
          return settings.hasGroqKey
            ? { text: t('settings.sumAiGroq', { hint: settings.groqKeyHint }) }
            : { text: t('settings.sumAiGroqNoKey'), warn: true };
        if (settings.authMode === 'apikey')
          return settings.hasKey
            ? { text: t('settings.sumAiApiKey', { hint: settings.keyHint }) }
            : { text: t('settings.sumAiApiKeyMissing'), warn: true };
        if (!account.signedIn) return { text: t('settings.sumAiOff'), warn: true };
        if (!account.planUsage) return { text: t('settings.sumAiNoPlan'), warn: true };
        return { text: t('settings.sumAiChatgpt', { who: account.name || account.email || t('settings.yourAccount') }) };
      case 'memoria':
        // Mientras llega la lista, un hueco del mismo alto (sin texto).
        if (memoryCount == null) return { text: '\u00a0' };
        if (memoryCount === 0) return { text: t('settings.sumMemoryNone') };
        return { text: memoryCount === 1 ? t('settings.sumMemoryOne') : t('settings.sumMemoryMany', { n: memoryCount }) };
      case 'juego':
        if (!addon?.installedVersion) return { text: t('settings.sumGameNoAddon'), warn: true };
        if (needsUpdate) return { text: t('settings.sumGameUpdate', { version: addon.bundledVersion ?? '' }), warn: true };
        if (!ctx?.useGameContext) return { text: t('settings.sumGameOff') };
        if (gameChar) return { text: t('settings.receivingFrom', { name: gameChar.name }) };
        return { text: t('settings.sumGameInstalled', { version: addon.installedVersion }) };
      case 'apariencia':
        return { text: t('settings.sumLook', { skin: t(SKIN_LABEL[skin]), mascot: t(MASCOT_LABEL[mascot]) }) };
      case 'general': {
        if (!settings.hotkeyActive) return { text: t('settings.sumHotkeyBusy', { key: settings.hotkey }), warn: true };
        const lang =
          settings.language === 'auto'
            ? t('settings.languageAutoShort')
            : (LANGS.find((l) => l.id === settings.language)?.label ?? settings.language);
        return { text: t('settings.sumGeneral', { key: settings.hotkey, lang }) };
      }
    }
  };

  return (
    <div
      className="s-root"
      onMouseUp={(e) => {
        // El botón «atrás» del ratón también vuelve al menú.
        if (e.button === 3 && page) go(null);
      }}
    >
      <div className="m-head">
        {page ? (
          <button ref={backBtnRef} type="button" className="ib s-back" aria-label={t('settings.back')} data-tip={t('settings.back')} onClick={() => go(null)}>
            <Icon name="chev" />
          </button>
        ) : null}
        <h2 key={page ?? 'menu'} className="s-title">
          {page ? t(PAGE_LABEL[page]) : t('settings.title')}
        </h2>
        {onClose ? (
          <button type="button" className="ib close-btn" aria-label={t('settings.close')} data-tip={t('common.close')} onClick={onClose}>
            <Icon name="x" />
          </button>
        ) : null}
      </div>

      <form
        ref={bodyRef}
        className="settings"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <div key={page ?? 'menu'} className="s-page" data-dir={dir}>
          {page === null ? (
            <nav className="s-menu" aria-label={t('settings.title')}>
              {PAGES.map((p) => {
                const s = summary(p);
                return (
                  <button key={p} type="button" className="s-cat" data-page={p} data-warn={s.warn || undefined} onClick={() => go(p)}>
                    <span className="s-cat-ic">
                      <Ico name={PAGE_WOW_ICON[p]} px={56} />
                    </span>
                    <span className="s-cat-t">
                      <b>{t(PAGE_LABEL[p])}</b>
                      <small className={s.warn ? 'warn-text' : undefined}>{s.text}</small>
                    </span>
                    <Icon name="chev" className="s-cat-go" />
                  </button>
                );
              })}
            </nav>
          ) : null}

          {page === 'ia' ? (
            <>
              {/* Con o sin IA: sin ella no hace falta cuenta, así que la conexión no sale. */}
              <section>
                <SwitchRow title={t('settings.useAi')} hint={t('settings.useAiHint')} checked={useAi} onChange={pickUseAi} />
              </section>
              {useAi ? (
              <>
              <section>
                <h2>{t('settings.aiConnection')}</h2>
                <Seg<'chatgpt' | 'groq'>
                  className="provider"
                  ariaLabel={t('settings.aiTitle')}
                  value={provider}
                  onChange={(p) => {
                    setNotice(null);
                    setAuthMode(p);
                  }}
                  options={[
                    { value: 'chatgpt', label: 'ChatGPT' },
                    { value: 'groq', label: t('settings.groqTab') },
                  ]}
                />
                {provider === 'groq' ? (
                  <>
                    {settings.hasGroqKey ? (
                      <div className="account">
                        <div className="account-row">
                          <span className="account-dot" data-ok />
                          <span className="account-text">
                            <strong>{t('settings.groqKeySaved', { hint: settings.groqKeyHint })}</strong>
                            <span className="muted block">{t('settings.groqKeySavedHint')}</span>
                          </span>
                        </div>
                        <div className="account-actions">
                          <button type="button" className="btn-secondary" onClick={clearGroqKey} disabled={!!busy}>
                            {t('settings.clearKey')}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <ol className="key-steps">
                        <li>{t('settings.groqStep1')}</li>
                        <li>{t('settings.groqStep2')}</li>
                        <li>{t('settings.groqStep3')}</li>
                      </ol>
                    )}
                    <a className="btn-secondary btn-link" href={GROQ_KEY_URL} target="_blank" rel="noreferrer" onClick={openGroqKeys}>
                      {t(settings.hasGroqKey ? 'settings.groqManageKeys' : 'settings.groqGetKey')}
                    </a>
                    <label className="field">
                      <span>{t('settings.groqKey')}</span>
                      <input
                        type="password"
                        autoComplete="off"
                        spellCheck={false}
                        value={groqKey}
                        onChange={(e) => setGroqKey(e.target.value)}
                        placeholder={settings.hasGroqKey ? t('settings.apiKeySaved', { hint: settings.groqKeyHint }) : 'gsk_…'}
                      />
                    </label>
                    {groqKey.trim() && !groqKey.trim().startsWith('gsk_') ? (
                      <p className="hint warn-text">{t('settings.groqKeyFormat')}</p>
                    ) : null}
                    <SwitchRow title={t('settings.webSearch')} hint={t('settings.groqWebSearchHint')} checked={webSearch} onChange={setWebSearch} />
                    {settings.authMode === 'groq' && settings.hasGroqKey && webSearch ? (
                      <label className="field">
                        <span>{t('settings.model')}</span>
                        <select value={groqModel} onChange={(e) => setGroqModel(e.target.value)} disabled={groqModels.length === 0}>
                          {groqModels.some((m) => m.id === groqModel) ? null : <option value={groqModel}>{groqModel}</option>}
                          {groqModels.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.label}
                            </option>
                          ))}
                        </select>
                      </label>
                    ) : null}
                    <p className="hint">{t('settings.groqHint')}</p>
                  </>
                ) : account.signedIn ? (
                  <div className="account">
                    <div className="account-row">
                      <span className="acct-av" aria-hidden>
                        {(account.name || account.email || 'C').slice(0, 1).toUpperCase()}
                      </span>
                      <span className="account-text">
                        <strong>{account.name || account.email || t('settings.accountFallback')}</strong>
                        {account.name && account.email ? <span className="muted block">{account.email}</span> : null}
                        <span className="muted block">{account.planUsage ? t('settings.usingPlan') : t('settings.missingPlan')}</span>
                      </span>
                    </div>
                    <div className="account-actions">
                      {!account.planUsage ? (
                        <button type="button" className="btn-primary" onClick={() => signIn(true)} disabled={!!busy}>
                          {t('settings.enablePlan')}
                        </button>
                      ) : null}
                      <button type="button" className="btn-secondary" onClick={signOut} disabled={!!busy}>
                        {busy === 'signout' ? t('settings.signingOut') : t('settings.signOut')}
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <button type="button" className="btn-chatgpt" onClick={() => signIn(false)} disabled={!!busy}>
                      {busy === 'signin' ? t('settings.waitingBrowser') : t('settings.signIn')}
                    </button>
                    <p className="hint">{t('settings.signInHint')}</p>
                  </>
                )}

                {authMode === 'chatgpt' && account.planUsage ? (
                  <>
                    <label className="field">
                      <span>{t('settings.model')}</span>
                      <select
                        value={planModelValue}
                        onChange={(e) => setPlanModel(e.target.value)}
                        disabled={!account.planUsage || models.length === 0}
                      >
                        {models.length === 0 ? <option value={planModelValue}>{planModelValue || '—'}</option> : null}
                        {models.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    {account.planUsage && models.length === 0 ? <p className="hint">{t('settings.loadingModels')}</p> : null}
                    <SwitchRow title={t('settings.webSearch')} hint={t('settings.webSearchHint')} checked={webSearch} onChange={setWebSearch} />
                  </>
                ) : null}
              </section>

              <section id="avanzado">
                <button type="button" className="adv-toggle" aria-expanded={showAdvanced} onClick={() => setShowAdvanced((v) => !v)}>
                  <Icon name="chev" />
                  {t('settings.advanced')}
                </button>
                {showAdvanced ? (
                  <div className="advanced">
                    <SwitchRow
                      title={t('settings.useApiKey')}
                      checked={authMode === 'apikey'}
                      onChange={(on) => setAuthMode(on ? 'apikey' : 'chatgpt')}
                    />
                    {authMode === 'apikey' ? (
                      <>
                        <label className="field">
                          <span>{t('settings.apiKey')}</span>
                          <input
                            type="password"
                            autoComplete="off"
                            spellCheck={false}
                            value={apiKey}
                            onChange={(e) => setApiKey(e.target.value)}
                            placeholder={settings.hasKey ? t('settings.apiKeySaved', { hint: settings.keyHint }) : 'sk-…'}
                          />
                        </label>
                        <p className="hint">
                          {t('settings.apiKeyStored')}
                          {settings.hasKey ? (
                            <>
                              {' '}
                              <button type="button" className="link-btn" onClick={clearKey}>
                                {t('settings.clearKey')}
                              </button>
                            </>
                          ) : null}
                        </p>
                        <label className="field">
                          <span>{t('settings.model')}</span>
                          <input list="arky-models" value={model} onChange={(e) => setModel(e.target.value)} spellCheck={false} />
                          <datalist id="arky-models">
                            {settings.authMode === 'apikey' ? models.map((m) => <option key={m.id} value={m.id} />) : null}
                          </datalist>
                        </label>
                        <label className="field">
                          <span>{t('settings.baseUrl')}</span>
                          <input value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} spellCheck={false} />
                        </label>
                        {baseUrlHost(baseUrl) ? <p className="hint">{t('settings.baseUrlHint', { host: baseUrlHost(baseUrl) })}</p> : null}
                      </>
                    ) : null}
                  </div>
                ) : null}
              </section>
              </>
              ) : null}
            </>
          ) : null}

          {page === 'memoria' ? <MemorySection /> : null}

          {page === 'juego' ? (
            <>
              <section>
                <h2>{t('settings.addon')}</h2>
                <div className="account">
                  <div className="account-row">
                    <span className="account-dot" data-ok={Boolean(gameChar)} />
                    <span className="account-text">
                      {gameChar ? (
                        <>
                          <strong>{t('settings.receivingFrom', { name: gameChar.name })}</strong>
                          <span className="badge badge-level inline-badge">{t('header.levelShort', { level: gameChar.level })}</span>
                          <span className="muted block">{t('settings.lastSync', { ago: timeAgo(t, game?.updatedAt) })}</span>
                          {addon?.installedVersion ? (
                            <span className="muted block">
                              {t('settings.addonVersion', { version: addon.installedVersion })}
                              {/* Recién actualizado: el juego sigue con la versión de antes hasta el /reload */}
                              {game?.addonVersion && isNewerVersion(addon.installedVersion, game.addonVersion)
                                ? ` ${t('settings.addonRunning', { version: game.addonVersion })}`
                                : ''}
                            </span>
                          ) : null}
                        </>
                      ) : addon?.installedVersion ? (
                        <>
                          <strong>{t('settings.installedVersion', { version: addon.installedVersion })}</strong>
                          <span className="muted block">{t('settings.installedHint')}</span>
                        </>
                      ) : (
                        <>
                          <strong>{t('settings.notInstalled')}</strong>
                          <span className="muted block">{t('settings.notInstalledHint')}</span>
                        </>
                      )}
                    </span>
                  </div>
                  <div className="account-actions">
                    {!addon?.installedVersion || needsUpdate ? (
                      <button type="button" className="btn-primary" onClick={installAddon} disabled={installing}>
                        {installing
                          ? t('settings.installing')
                          : needsUpdate
                            ? t('settings.updateTo', { version: addon?.bundledVersion ?? '' })
                            : t('settings.install')}
                      </button>
                    ) : (
                      <button type="button" className="btn-secondary" onClick={installAddon} disabled={installing}>
                        {t('settings.reinstall')}
                      </button>
                    )}
                  </div>
                </div>
                {/* Si hay varias versiones del juego instaladas (WoW Forever y Retail), cómo está en cada una. */}
                {addon?.games && addon.games.length > 1 && addon.installedVersion ? (
                  <p className="hint">
                    {t('settings.addonGames', {
                      list: addon.games
                        .map((g) =>
                          g.version
                            ? t('settings.addonGameVersion', { game: g.name, version: g.version })
                            : t('settings.addonGameMissing', { game: g.name }),
                        )
                        .join(', '),
                    })}
                  </p>
                ) : null}
                {game?.error ? <p className="hint warn-text">{game.error}</p> : null}
                {game?.available && game.collapsedHeaders && game.collapsedHeaders.length ? (
                  <p className="hint warn-text">{t('settings.collapsed', { list: game.collapsedHeaders.join(', ') })}</p>
                ) : null}
                <p className="hint">{withCode(t('settings.addonCommands'), { sync: '/arky sync', status: t('settings.statusCommand') })}</p>
              </section>

              <section>
                <h2>{t('settings.gameData')}</h2>
                <SwitchRow title={t('settings.useGameData')} checked={useGameContext} onChange={setUseGameContext} />
                <label className="field">
                  <span>{t('settings.wowFolder')}</span>
                  <span className="field-with-btn">
                    <input
                      value={wowPath}
                      onChange={(e) => setWowPathDraft(e.target.value)}
                      spellCheck={false}
                      placeholder="C:\Program Files (x86)\World of Warcraft"
                    />
                    <button type="button" className="btn-secondary btn-small" onClick={pickFolder}>
                      {t('settings.pickFolder')}
                    </button>
                  </span>
                </label>
                {addon && !addon.wowFound ? <p className="hint warn-text">{t('settings.wowNotFound')}</p> : null}
                {/* El personaje sale siempre del addon; aquí solo se elige la versión del juego (y con ella, la carpeta). */}
                <label className="field">
                  <span>{t('settings.gameVersion')}</span>
                  <select value={settings.profile.gameVersion} onChange={(e) => pickGameVersion(e.target.value)}>
                    {GAME_VERSIONS.map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                </label>
                {/* Eligió una versión que no está junto a la carpeta de WoW: la carpeta se quedó en la que había. */}
                {addon?.wowFound && ctx?.wowVersion && ctx.wowVersion !== settings.profile.gameVersion ? (
                  <p className="hint warn-text">
                    {t('settings.versionMissing', { game: settings.profile.gameVersion, current: ctx.wowVersion })}
                  </p>
                ) : null}
                {/* Con datos del addon, la IA usa la versión del juego del personaje (main.cjs): esta queda para cuando no los hay. */}
                {useGameContext && game?.available && game.game ? (
                  <p className="hint">{t('settings.gameVersionFromChar', { game: game.game })}</p>
                ) : null}
              </section>

              <section>
                <AddonCheck game={game} wowPath={ctx?.wowPath ?? ''} />
              </section>
            </>
          ) : null}

          {page === 'apariencia' ? (
            <>
              <section>
                <h2>{t('settings.lookUi')}</h2>
                <div className="row">
                  <div className="rt">
                    <b>{t('settings.opacity')}</b>
                    <span>{t('settings.opacityHint')}</span>
                  </div>
                  <input
                    type="range"
                    min={60}
                    max={100}
                    value={opacity}
                    aria-label={t('settings.opacity')}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      setOpacity(v);
                      // Se ve al momento; se guarda con el resto al pulsar Guardar (o aquí mismo, que es inocuo).
                      window.arky.saveSettings({ opacity: v });
                    }}
                  />
                  <span className="range-val">{opacity} %</span>
                </div>
                <SwitchRow
                  title={t('settings.reduceMotion')}
                  hint={t('settings.reduceMotionHint')}
                  checked={reduceMotion}
                  onChange={async (v) => {
                    setReduceMotion(v);
                    // Se ve al momento: la interfaz lee la opción de los ajustes guardados.
                    const { settings: next } = await window.arky.saveSettings({ reduceMotion: v });
                    onSaved(next);
                  }}
                />
              </section>

              <section>
                <h2>{t('settings.skin')}</h2>
                <OptionCards
                  label={t('settings.skin')}
                  value={skin}
                  onPick={(v) => void pickSkin(v)}
                  options={SKINS.filter((v) => v !== 'juego' || settings.gameTextures || skin === 'juego').map((v) => ({
                    id: v,
                    title: t(SKIN_CARD[v]),
                    hint: t(SKIN_CARD_HINT[v]),
                    preview: <SkinSwatch skin={v} />,
                  }))}
                />
                <p className="hint">{t('settings.skinHint')}</p>
              </section>

              <section>
                <h2>{t('settings.mascot')}</h2>
                <OptionCards
                  label={t('settings.mascot')}
                  value={mascot}
                  onPick={(v) => void pickMascot(v)}
                  options={MASCOTS.map((m) => ({
                    id: m,
                    title: t(MASCOT_LABEL[m]),
                    hint: t(MASCOT_HINT[m][lookStyle]),
                    preview: m === 'oculta' ? <Ico name="ability_stealth" px={36} /> : <Companion size={34} variant={m} still={reduceMotion} />,
                  }))}
                />
                <p className="hint">{t('settings.mascotHint')}</p>
                <div className="field">
                  <span>{t('settings.mascotStyle')}</span>
                  <OptionCards
                    label={t('settings.mascotStyle')}
                    value={mascotStyle}
                    disabled={mascot === 'original' || mascot === 'oculta'}
                    onPick={(v) => void pickMascotStyle(v)}
                    options={(['auto', ...SKINS] as MascotStyle[])
                      .filter((v) => v !== 'juego' || settings.gameTextures || mascotStyle === 'juego')
                      .map((v) => {
                        // Se ve vestida o como botón (con «Oculta», el botón flotante), en cada estilo
                        const shown = v === 'auto' ? skin : v;
                        const as = mascot === 'boton' || mascot === 'oculta' ? 'boton' : 'tema';
                        return {
                          id: v,
                          title: v === 'auto' ? t('settings.mascotStyleAuto') : t(SKIN_CARD[v]),
                          hint: v === 'auto' ? t('settings.mascotStyleAutoHint', { skin: t(SKIN_CARD[skin]) }) : t(MASCOT_HINT[as][v]),
                          preview: <Companion size={34} variant={as} skinStyle={shown} still={reduceMotion} />,
                        };
                      })}
                  />
                </div>
                <p className="hint">{t('settings.mascotStyleHint')}</p>
              </section>
            </>
          ) : null}

          {page === 'general' ? (
            <>
              <section id="ventana">
                <h2>{t('settings.window')}</h2>
                <label className="field">
                  <span>{t('settings.hotkey')}</span>
                  <input value={hotkey} onChange={(e) => setHotkey(e.target.value)} spellCheck={false} />
                </label>
                {!settings.hotkeyActive && hotkey === settings.hotkey ? (
                  <p className="hint warn-text">{t('settings.sumHotkeyBusy', { key: settings.hotkey })}</p>
                ) : null}
                <p className="hint">{t('settings.hotkeyHint')}</p>
                {settings.canOpenAtLogin ? (
                  <SwitchRow
                    title={t('settings.openAtLogin')}
                    hint={t('settings.openAtLoginHint', { key: settings.hotkey })}
                    checked={openAtLogin}
                    onChange={async (v) => {
                      setOpenAtLogin(v);
                      // Se aplica al momento (sin esperar a Guardar).
                      const { settings: next } = await window.arky.saveSettings({ openAtLogin: v });
                      setOpenAtLogin(next.openAtLogin);
                    }}
                  />
                ) : null}
                <SwitchRow title={t('settings.hideOnBlur')} checked={hideOnBlur} onChange={setHideOnBlur} />
                <div className="field">
                  <span>{t('settings.bubbleShow')}</span>
                  <OptionCards
                    label={t('settings.bubbleShow')}
                    value={bubbleMode}
                    disabled={mascot === 'oculta'}
                    onPick={pickBubble}
                    options={(['juego', 'siempre', 'oculto'] as BubbleMode[]).map((v) => ({
                      id: v,
                      title: t(v === 'juego' ? 'settings.bubbleGame' : v === 'siempre' ? 'settings.bubbleAlways' : 'settings.bubbleOff'),
                      hint: t(v === 'juego' ? 'settings.bubbleGameHint' : v === 'siempre' ? 'settings.bubbleAlwaysHint' : 'settings.bubbleOffHint'),
                      preview:
                        v === 'oculto' ? (
                          <Ico name="ability_stealth" px={36} />
                        ) : (
                          <span className="opt-badged">
                            <Companion size={30} still={reduceMotion} />
                            <Ico name={v === 'juego' ? 'inv_sword_04' : 'inv_misc_pocketwatch_01'} px={18} className="opt-badge" />
                          </span>
                        ),
                    }))}
                  />
                </div>
                {/* Con la mascota oculta (Apariencia) no sale en ningún sitio, tampoco el botón flotante. */}
                {mascot === 'oculta' ? (
                  <p className="hint">
                    {t('settings.bubbleMascotHidden')}{' '}
                    <button type="button" className="link-btn" onClick={() => go('apariencia')}>
                      {t('settings.bubbleMascotHiddenGo')}
                    </button>
                  </p>
                ) : (
                  <p className="hint">{t('settings.bubbleShowHint')}</p>
                )}
              </section>

              <section>
                <h2>{t('settings.language')}</h2>
                <label className="field">
                  <span>{t('settings.languageLabel')}</span>
                  <select value={language} onChange={(e) => setLanguage(e.target.value as LangSetting)}>
                    <option value="auto">{t('settings.languageAuto')}</option>
                    {LANGS.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.label}
                      </option>
                    ))}
                  </select>
                </label>
                <p className="hint">{t('settings.languageHint')}</p>
              </section>

              <section>
                <h2>{t('settings.other')}</h2>
                {settings.trustedSites.length ? (
                  <p className="hint">
                    {t('settings.trustedSites', { list: settings.trustedSites.join(', ') })}{' '}
                    <button type="button" className="link-btn" onClick={forgetTrustedSites}>
                      {t('settings.forgetTrustedSites')}
                    </button>
                  </p>
                ) : null}
                <p className="hint w-again">
                  <button type="button" className="link-btn" onClick={onWelcome}>
                    {t('settings.welcomeAgain')}
                  </button>
                </p>
              </section>
            </>
          ) : null}
        </div>

        {notice ? <div className={`notice notice-${notice.kind}`}>{notice.text}</div> : null}

        <div className="settings-actions">
          <button type="submit" className="btn-primary" disabled={!!busy}>
            {busy === 'save' ? t('common.saving') : t('common.save')}
          </button>
        </div>
      </form>
    </div>
  );
}

/** Pone en <code> los comandos dentro de un texto traducido ({sync}, {status}…). */
function withCode(text: string, codes: Record<string, string>) {
  return text.split(/(\{\w+\})/).map((part, i) => {
    const m = /^\{(\w+)\}$/.exec(part);
    return m && codes[m[1]] ? <code key={i}>{codes[m[1]]}</code> : part;
  });
}

/** Fila de ajuste con interruptor (título, explicación opcional y el interruptor a la derecha). */
export function SwitchRow({ title, hint, checked, onChange }: { title: string; hint?: string; checked: boolean; onChange(v: boolean): void }) {
  return (
    <div className="row">
      <div className="rt">
        <b>{title}</b>
        {hint ? <span>{hint}</span> : null}
      </div>
      <button type="button" className="switch" role="switch" aria-checked={checked} aria-label={title} onClick={() => onChange(!checked)} />
    </div>
  );
}

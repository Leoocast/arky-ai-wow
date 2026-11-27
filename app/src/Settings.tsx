import { useEffect, useState } from 'react';
import MemorySection from './MemorySection';
import AddonCheck from './AddonCheck';
import Icon from './Icon';
import Seg from './Seg';
import { GAME_VERSIONS } from './wow';
import { addonInstallNotice, addonNeedsInstall } from './addon-notice';
import { LANGS, timeAgo, useT, type LangSetting, type TKey } from './i18n';
import { applySkin, cachedSkin } from './skin';
import { SKINS, type AuthMode, type ContextState, type ModelOption, type Profile, type PublicSettings, type Skin } from './types';

const SKIN_LABEL: Record<Skin, TKey> = { default: 'settings.skinDefault', moderno: 'settings.skinModerno', clasico: 'settings.skinClasico', juego: 'settings.skinJuego' };

interface Props {
  settings: PublicSettings;
  models: ModelOption[];
  ctx: ContextState | null;
  onCtx(c: ContextState): void;
  onSaved(s: PublicSettings): void;
  onDone(): void;
  /** Volver a mostrar la bienvenida del primer arranque. */
  onWelcome(): void;
  /** Sección a la que desplazarse al abrir (por ejemplo, 'memoria'). */
  focus?: string;
}

type Notice = { kind: 'ok' | 'warn'; text: string } | null;

/** Donde se crean las claves de Groq. Se abre en el navegador. */
export const GROQ_KEY_URL = 'https://console.groq.com/keys';

/**
 * Abre la página de claves de Groq. Arky AI se queda encima (hay que pegar la clave aquí), así que si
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

export default function Settings({ settings, models, ctx, onCtx, onSaved, onDone, onWelcome, focus }: Props) {
  const t = useT();
  useEffect(() => {
    if (focus) document.getElementById(focus)?.scrollIntoView({ block: 'start' });
  }, [focus]);
  const [wowPath, setWowPath] = useState(ctx?.wowPath ?? '');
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
  const [reduceMotion, setReduceMotion] = useState(settings.reduceMotion);
  const [skin, setSkin] = useState<Skin>(settings.skin ?? cachedSkin());
  const [webSearch, setWebSearch] = useState(settings.webSearch);
  const [language, setLanguage] = useState<LangSetting>(settings.language);
  const [opacity, setOpacity] = useState(settings.opacity);
  const [profile, setProfile] = useState<Profile>(settings.profile);
  const [openAtLogin, setOpenAtLogin] = useState(settings.openAtLogin);
  const [showAdvanced, setShowAdvanced] = useState(settings.authMode === 'apikey' || focus === 'avanzado');
  const [busy, setBusy] = useState<'' | 'save' | 'signin' | 'signout'>('');
  const [notice, setNotice] = useState<Notice>(null);

  const account = settings.account;
  // Lo que se muestra en el selector de modelo cuando la lista aún no llegó.
  const planModelValue = planModel || settings.planModel;
  // La clave de API (avanzado) va con la pestaña de ChatGPT/OpenAI.
  const provider = authMode === 'groq' ? 'groq' : 'chatgpt';
  // La lista de modelos que llega es la del modo guardado.
  const groqModels = settings.authMode === 'groq' ? models : [];

  const setField = (k: keyof Profile) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setProfile((p) => ({ ...p, [k]: e.target.value }));

  const save = async (close: boolean) => {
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
      wowPath,
      useGameContext,
      profile,
    });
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
    if (close && next.ready) onDone();
    else if (close && !next.ready) {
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
    // Guarda antes la carpeta por si el jugador la acaba de cambiar.
    await window.arky.saveSettings({ wowPath });
    const res = await window.arky.installAddon();
    setInstalling(false);
    onCtx(res.state);
    setNotice(addonInstallNotice(t, res));
  };

  const pickFolder = async () => {
    const res = await window.arky.pickWowFolder();
    onCtx(res.state);
    if (res.ok) setWowPath(res.state.wowPath);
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

  return (
    <form
      className="settings"
      onSubmit={(e) => {
        e.preventDefault();
        save(true);
      }}
    >
      <div className="settings-grid">
      <section>
        <h2>{t('settings.aiTitle')}</h2>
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
                <span className="muted block">
                  {account.planUsage ? t('settings.usingPlan') : t('settings.missingPlan')}
                </span>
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

      <MemorySection />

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
        {game?.error ? <p className="hint warn-text">{game.error}</p> : null}
        {game?.available && game.collapsedHeaders && game.collapsedHeaders.length ? (
          <p className="hint warn-text">{t('settings.collapsed', { list: game.collapsedHeaders.join(', ') })}</p>
        ) : null}
        <p className="hint">{withCode(t('settings.addonCommands'), { sync: '/arky sync', status: t('settings.statusCommand') })}</p>
        <SwitchRow title={t('settings.useGameData')} checked={useGameContext} onChange={setUseGameContext} />
        <label className="field">
          <span>{t('settings.wowFolder')}</span>
          <span className="field-with-btn">
            <input value={wowPath} onChange={(e) => setWowPath(e.target.value)} spellCheck={false} placeholder="C:\Program Files (x86)\World of Warcraft\_forever_" />
            <button type="button" className="btn-secondary btn-small" onClick={pickFolder}>
              {t('settings.pickFolder')}
            </button>
          </span>
        </label>
        {addon && !addon.wowFound ? <p className="hint warn-text">{t('settings.wowNotFound')}</p> : null}
        <AddonCheck game={game} wowPath={ctx?.wowPath ?? ''} />
        {/* El personaje sale siempre del addon; aquí solo se elige la versión del juego. */}
        <label className="field">
          <span>{t('settings.gameVersion')}</span>
          <select value={profile.gameVersion} onChange={setField('gameVersion')}>
            {GAME_VERSIONS.map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
      </section>

      <section id="ventana">
        <h2>{t('settings.window')}</h2>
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
        <label className="field">
          <span>{t('settings.skin')}</span>
          <select
            value={skin}
            onChange={async (e) => {
              const v = e.target.value as Skin;
              setSkin(v);
              applySkin(v);
              // Se ve al momento; se guarda con los ajustes (y en local, para el próximo arranque).
              const { settings: next } = await window.arky.saveSettings({ skin: v });
              onSaved(next);
            }}
          >
            {SKINS.filter((s) => s !== 'juego' || settings.gameTextures || skin === 'juego').map((s) => (
              <option key={s} value={s}>
                {t(SKIN_LABEL[s])}
              </option>
            ))}
          </select>
        </label>
        <p className="hint">{t('settings.skinHint')}</p>
        <label className="field">
          <span>{t('settings.hotkey')}</span>
          <input value={hotkey} onChange={(e) => setHotkey(e.target.value)} spellCheck={false} />
        </label>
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
        <SwitchRow
          title={t('settings.bubble')}
          hint={t('settings.bubbleHint')}
          checked={bubble}
          onChange={(v) => {
            setBubble(v);
            // Se aplica al momento (sin esperar a Guardar).
            window.arky.saveSettings({ bubble: v });
          }}
        />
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
      </div>

      {notice ? <div className={`notice notice-${notice.kind}`}>{notice.text}</div> : null}

      <div className="settings-actions">
        <button type="button" className="btn-secondary" onClick={() => save(false)} disabled={!!busy}>
          {t('common.save')}
        </button>
        <button type="submit" className="btn-primary" disabled={!!busy}>
          {busy === 'save' ? t('common.saving') : t('settings.saveAndChat')}
        </button>
      </div>
    </form>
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

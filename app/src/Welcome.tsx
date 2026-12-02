import { Fragment, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import Companion, { type CompanionMood } from './Companion';
import Icon from './Icon';
import MaximizeButton from './MaximizeButton';
import { GROQ_KEY_URL, openGroqKeys, SwitchRow } from './Settings';
import { addonInstallNotice, addonNeedsInstall } from './addon-notice';
import { LANGS, useT, type Lang, type TKey } from './i18n';
import type { ContextState, GameCharacter, PublicSettings } from './types';
import { CopyButton } from './WayButton';
import { Ico } from './WowIcon';
import { CLASS_FILE_COLORS } from './wow';

// Bienvenida del primer arranque, en cinco pasos:
// quién es Arky → cuenta (ChatGPT o Groq) → addon → probar el atajo de verdad → ver que llega el
// personaje. El resto de opciones se quedan en Ajustes; aquí solo lo imprescindible para empezar.

interface Props {
  settings: PublicSettings;
  ctx: ContextState | null;
  onCtx(c: ContextState): void;
  onSaved(s: PublicSettings): void;
  /** Abre Ajustes en una sección (p. ej. 'avanzado' para usar una clave de API). */
  onOpenSettings(focus: string): void;
  /** Termina la bienvenida; con `question`, la deja escrita en el chat para enviarla. */
  onDone(question?: string): void;
}

type Notice = { kind: 'ok' | 'warn'; text: string } | null;

const STEP = { intro: 0, account: 1, game: 2, hotkey: 3, ready: 4 } as const;
const STEP_LABELS: TKey[] = [
  'welcome.stepIntro',
  'welcome.stepAccount',
  'welcome.stepGame',
  'welcome.stepHotkey',
  'welcome.stepReady',
];

// Preguntas para estrenar el chat cuando ya se ve al personaje.
const TRY: TKey[] = ['welcome.try1', 'welcome.try2', 'welcome.try3'];

// Sin IA, en su lugar, lo que va a ver: cada pestaña con el icono de la app.
const WHAT: { icon: string; name: TKey; text: TKey }[] = [
  { icon: 'ability_tracking', name: 'panel.huellas', text: 'welcome.whatJournal' },
  { icon: 'inv_misc_note_01', name: 'panel.quests', text: 'welcome.whatQuests' },
  { icon: 'inv_misc_coin_02', name: 'market.title', text: 'welcome.whatMarket' },
];

// Cada cuánto se mira si WoW está abierto mientras se espera al personaje.
const WOW_POLL_MS = 3000;

// Las versiones del juego que se ofrecen tras el idioma: su «Versión del juego» de Ajustes y cómo se llama.
const VERSIONS = [
  { id: 'WoW Forever', label: 'WoW Forever' },
  { id: 'Retail (Midnight)', label: 'Retail' },
];

// «Retail (Midnight)» → «Retail».
const shortVersion = (v: string) => v.replace(/\s*\(.*\)$/, '');

export default function Welcome({ settings, ctx, onCtx, onSaved, onOpenSettings, onDone }: Props) {
  const t = useT();
  // Si ya tiene cuenta (p. ej. vuelve de Ajustes con una clave), empieza en el paso del juego.
  const [step, setStep] = useState<number>(settings.ready ? STEP.game : STEP.intro);
  const [busy, setBusy] = useState<'' | 'signin' | 'groq' | 'install' | 'pick' | 'finish' | 'version'>('');
  // Paso de la cuenta: con ChatGPT (principal) o con una clave de Groq.
  const [useGroq, setUseGroq] = useState(settings.authMode === 'groq');
  const [groqKey, setGroqKey] = useState('');
  const [notice, setNotice] = useState<Notice>(null);
  // Paso del atajo: ya lo probó (se escondió y volvió) y si tiene Alt pulsado ahora mismo (la tecla se hunde).
  const [hotkeyDone, setHotkeyDone] = useState(false);
  const [altDown, setAltDown] = useState(false);
  // ¿WoW está abierto? Decide qué comandos se enseñan mientras se espera al personaje (null: aún no se sabe).
  const [wowOpen, setWowOpen] = useState<boolean | null>(null);
  const [openAtLogin, setOpenAtLogin] = useState(settings.canOpenAtLogin ? true : settings.openAtLogin);
  // Lo primero: elegir idioma (si nunca lo eligió; "automático" es el valor de fábrica).
  const [langChosen, setLangChosen] = useState(settings.language !== 'auto');
  // Luego, a qué versión juega (WoW Forever o Retail): con ella se elige la carpeta del juego. Se pregunta junto con
  // el idioma; si ya lo eligió en otra vez, se cambia en Ajustes.
  const [versionChosen, setVersionChosen] = useState(settings.language !== 'auto');
  const advanceTimer = useRef<number | undefined>(undefined);

  const account = settings.account;
  const useAi = settings.useAi !== false;
  const addon = ctx?.addon;
  const wowFound = Boolean(addon?.wowFound);
  const addonReady = Boolean(addon?.installedVersion) && !addonNeedsInstall(addon);
  // La versión del juego de la carpeta encontrada («Retail»…) y si es la que eligió (si no, esa no está en este PC).
  const foundGame = addon?.games?.[0]?.name || '';
  const versionMissing = wowFound && Boolean(ctx?.wowVersion) && ctx?.wowVersion !== settings.profile.gameVersion;
  const gameChar = ctx?.summary?.available ? ctx.summary.character : undefined;
  const waitingChar = step === STEP.ready && Boolean(addon?.installedVersion) && !gameChar;

  useEffect(() => () => window.clearTimeout(advanceTimer.current), []);

  const go = (next: number) => {
    window.clearTimeout(advanceTimer.current);
    setNotice(null);
    setStep(next);
  };

  // Paso del juego: si aún no hay carpeta de WoW (o se instaló después), se busca otra vez.
  useEffect(() => {
    if (step === STEP.game && !wowFound) window.arky.detectWow().then(onCtx);
  }, [step]); // solo al entrar en el paso

  // Paso del atajo: se prueba el de verdad. Con Arky delante, el atajo lo esconde; al volver a
  // pulsarlo (o si estaba detrás del juego) llega "shown" después del aviso del atajo: ya sabe usarlo.
  useEffect(() => {
    if (step !== STEP.hotkey) return;
    let pressed = false;
    const offHotkey = window.arky.onHotkey(() => {
      pressed = true;
    });
    const offShown = window.arky.onShown(() => {
      if (pressed) setHotkeyDone(true);
      setAltDown(false);
    });
    const alt = (down: boolean) => (e: KeyboardEvent) => {
      if (e.key === 'Alt') setAltDown(down);
    };
    const onDown = alt(true);
    const onUp = alt(false);
    const onBlur = () => setAltDown(false);
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    window.addEventListener('blur', onBlur);
    return () => {
      offHotkey();
      offShown();
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [step]);

  // Último paso esperando al personaje: se mira cada poco si WoW está abierto, porque cambia lo que hay
  // que escribir (abierto: /reload y /arky sync; cerrado: al entrar, /arky sync).
  useEffect(() => {
    if (!waitingChar) return;
    let alive = true;
    const check = () =>
      window.arky.isWowRunning().then((open) => {
        if (alive) setWowOpen(open);
      });
    check();
    const timer = window.setInterval(check, WOW_POLL_MS);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [waitingChar]);

  const signIn = async (forceConsent: boolean) => {
    setBusy('signin');
    setNotice(null);
    // Conectar es querer el chat: vuelve a ser con IA aunque antes eligiera «Seguir sin IA».
    if (settings.authMode !== 'chatgpt' || !useAi) await window.arky.saveSettings({ authMode: 'chatgpt', useAi: true });
    const res = await window.arky.signIn({ forceConsent });
    setBusy('');
    onSaved(res.settings);
    if (!res.ok) setNotice({ kind: 'warn', text: res.error ?? t('settings.signInFailed') });
    else if (res.settings.ready) {
      // Un momento para que vea el "Conectado como…" y pasa solo al siguiente paso.
      advanceTimer.current = window.setTimeout(() => go(STEP.game), 900);
    }
  };

  const connectGroq = async () => {
    const key = groqKey.trim();
    if (!key) return;
    setBusy('groq');
    setNotice(null);
    await window.arky.saveSettings({ authMode: 'groq', groqKey: key, useAi: true });
    // Se comprueba la clave pidiendo la lista de modelos.
    const check = await window.arky.listModels();
    const next = await window.arky.getSettings();
    setBusy('');
    onSaved(next);
    if (!check.ok) {
      setNotice({ kind: 'warn', text: check.error ?? t('common.unknownError') });
      return;
    }
    setGroqKey('');
    advanceTimer.current = window.setTimeout(() => go(STEP.game), 900);
  };

  // «Seguir sin IA»: sin cuenta, sin chat; el resto de la bienvenida (addon y atajo) sigue igual. Se queda en el paso,
  // con la fila «Sin IA» en verde y «Siguiente» activo; «Cambiar» vuelve a enseñar las opciones (otra vez con IA).
  const setUseAi = async (on: boolean) => {
    setNotice(null);
    const { settings: next } = await window.arky.saveSettings({ useAi: on });
    onSaved(next);
  };

  const pickFolder = async () => {
    setBusy('pick');
    const res = await window.arky.pickWowFolder();
    setBusy('');
    onCtx(res.state);
    setNotice(res.ok || res.canceled ? null : { kind: 'warn', text: res.error ?? '' });
  };

  const install = async () => {
    setBusy('install');
    const res = await window.arky.installAddon();
    setBusy('');
    onCtx(res.state);
    // Bien instalado ya lo dice la fila "Addon instalado"; qué escribir en el juego va en el último paso.
    setNotice(res.ok ? null : addonInstallNotice(t, res));
  };

  const finish = async (question?: string) => {
    setBusy('finish');
    const { settings: next } = await window.arky.saveSettings({
      onboarded: true,
      ...(settings.canOpenAtLogin ? { openAtLogin } : {}),
    });
    setBusy('');
    onSaved(next);
    onDone(question);
  };

  const chooseLang = async (lang: Lang) => {
    const { settings: next } = await window.arky.saveSettings({ language: lang });
    onSaved(next);
    setLangChosen(true);
  };

  // Guarda la versión: la carpeta de WoW pasa a la suya (_retail_…) si está en este PC (main.cjs).
  const chooseVersion = async (gameVersion: string) => {
    setBusy('version');
    const { settings: next } = await window.arky.saveSettings({ profile: { gameVersion } });
    onSaved(next);
    onCtx(await window.arky.refreshContext());
    setBusy('');
    setVersionChosen(true);
  };

  if (!langChosen) {
    return (
      <div className="welcome-scrim">
        <WindowBar />
        <div className="w-center">
          <div className="welcome" role="dialog" aria-modal="true" aria-label={t('welcome.langTitle')}>
            <div className="w-hero">
              <Companion size={72} mood="idle" className="w-pal" />
              <h1>{t('welcome.langTitle')}</h1>
            </div>
            <div className="w-langs">
              {/* English primero, luego Español (en Ajustes se queda el orden de LANGS). */}
              {[...LANGS].sort((a, b) => Number(b.id === 'en') - Number(a.id === 'en')).map((l) => (
                <button key={l.id} type="button" className="btn-secondary w-lang" lang={l.id} onClick={() => chooseLang(l.id)}>
                  {l.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!versionChosen) {
    return (
      <div className="welcome-scrim">
        <WindowBar />
        <div className="w-center">
          <div className="welcome" role="dialog" aria-modal="true" aria-label={t('welcome.versionTitle')}>
            <div className="w-hero">
              <Companion size={72} mood={busy === 'version' ? 'thinking' : 'idle'} className="w-pal" />
              <h1>{t('welcome.versionTitle')}</h1>
              <p className="muted">{t('welcome.versionText')}</p>
            </div>
            <div className="w-langs">
              {VERSIONS.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  className="btn-secondary w-lang"
                  onClick={() => chooseVersion(v.id)}
                  disabled={!!busy}
                >
                  {v.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  const mood: CompanionMood =
    busy === 'signin' || busy === 'groq' || busy === 'install'
      ? 'thinking'
      : (step === STEP.hotkey && hotkeyDone) || (step === STEP.ready && gameChar)
        ? 'done'
        : 'idle';
  const keys = hotkeyKeys(settings.hotkey);
  const eyebrow = (
    <span className="w-eyebrow">{t('welcome.stepOf', { n: step + 1, total: STEP_LABELS.length })}</span>
  );

  return (
    <div className="welcome-scrim">
      <WindowBar />
      <div className="w-center">
        <div className="welcome" role="dialog" aria-modal="true" aria-label={t('welcome.title')}>
          <div className="w-hero">
            <Companion size={step === STEP.intro ? 72 : 52} mood={mood} className="w-pal" />
            {step === STEP.intro ? (
              <>
                <h1>{t('welcome.hello')}</h1>
                <p className="muted">{t('welcome.intro')}</p>
              </>
            ) : null}
          </div>

          {/* Pasos: puntos unidos por una línea que se va llenando. */}
          <ol
            className="w-steps"
            aria-label={t('welcome.title')}
            style={{ '--n': STEP_LABELS.length, '--p': step / (STEP_LABELS.length - 1) } as CSSProperties}
          >
            {STEP_LABELS.map((key, i) => (
              <li key={key} data-state={i < step ? 'done' : i === step ? 'on' : 'next'} aria-current={i === step ? 'step' : undefined}>
                <span className="w-num">{i < step ? <Icon name="check" size={12} /> : i + 1}</span>
                <span className="w-lbl">{t(key)}</span>
              </li>
            ))}
          </ol>

          {/* El primer paso es solo el saludo de arriba y el botón de empezar. */}
          {step === STEP.intro ? null : (
          <div className="w-card" key={step}>
            {step === STEP.account && useGroq && useAi ? (
              <>
                {eyebrow}
                <h2>{t('welcome.groqTitle')}</h2>
                {settings.ready && settings.authMode === 'groq' ? (
                  <StatusRow ok title={t('welcome.groqConnected')} />
                ) : (
                  <>
                    <ol className="key-steps">
                      <li>{t('settings.groqStep1')}</li>
                      <li>{t('settings.groqStep2')}</li>
                      <li>{t('settings.groqStep3')}</li>
                    </ol>
                    <a className="btn-secondary btn-link" href={GROQ_KEY_URL} target="_blank" rel="noreferrer" onClick={openGroqKeys}>
                      {t('settings.groqGetKey')}
                    </a>
                    <div className="field">
                      <form
                        className="field-with-btn"
                        onSubmit={(e) => {
                          e.preventDefault();
                          connectGroq();
                        }}
                      >
                        <input
                          type="password"
                          autoComplete="off"
                          spellCheck={false}
                          value={groqKey}
                          onChange={(e) => setGroqKey(e.target.value)}
                          placeholder="gsk_…"
                          aria-label={t('settings.groqKey')}
                        />
                        <button type="submit" className="btn-primary btn-small" disabled={!groqKey.trim() || !!busy}>
                          {busy === 'groq' ? t('welcome.keyChecking') : t('welcome.keyConnect')}
                        </button>
                      </form>
                    </div>
                  </>
                )}
                <p className="hint">
                  <button type="button" className="link-btn" onClick={() => setUseGroq(false)} disabled={!!busy}>
                    {t('welcome.useChatgpt')}
                  </button>
                </p>
              </>
            ) : step === STEP.account ? (
              <>
                {eyebrow}
                <h2>{t('welcome.accountTitle')}</h2>
                <p className="w-text">{t('welcome.accountText')}</p>
                {!useAi ? (
                  // Eligió «Seguir sin IA»: la fila en verde, sin los botones de cuenta ni la línea de privacidad
                  <StatusRow
                    ok
                    title={t('welcome.noAiTitle')}
                    sub={t('welcome.noAiHint')}
                    action={
                      <button type="button" className="link-btn" onClick={() => setUseAi(true)} disabled={!!busy}>
                        {t('welcome.change')}
                      </button>
                    }
                  />
                ) : (
                <>
                {settings.ready && settings.authMode !== 'groq' ? (
                  <StatusRow ok title={t('welcome.connectedAs', { email: account.email || account.name || t('settings.yourAccount') })} />
                ) : account.signedIn && !account.planUsage ? (
                  <>
                    <StatusRow title={t('welcome.needPlan')} />
                    <button type="button" className="btn-primary w-wide" onClick={() => signIn(true)} disabled={!!busy}>
                      {busy === 'signin' ? t('welcome.waiting') : t('welcome.givePermission')}
                    </button>
                  </>
                ) : (
                  <button type="button" className="btn-chatgpt" onClick={() => signIn(false)} disabled={!!busy}>
                    {busy === 'signin' ? t('welcome.waiting') : t('welcome.signIn')}
                  </button>
                )}
                {!(settings.ready && settings.authMode !== 'groq') ? (
                  <>
                    <button
                      type="button"
                      className="btn-secondary w-wide"
                      onClick={() => {
                        setNotice(null);
                        setUseGroq(true);
                      }}
                      disabled={!!busy}
                    >
                      {t('welcome.useGroq')}
                    </button>
                    {/* Sin cuenta: el Diario, las misiones y el Mercado, sin chat (se cambia luego en Ajustes) */}
                    <button type="button" className="btn-secondary w-wide" onClick={() => setUseAi(false)} disabled={!!busy}>
                      {t('welcome.noAi')}
                    </button>
                  </>
                ) : null}
                <p className="hint">
                  {t('welcome.privacy')}{' '}
                  <button type="button" className="link-btn" onClick={() => onOpenSettings('avanzado')}>
                    {t('welcome.apiKey')}
                  </button>
                </p>
                </>
                )}
              </>
            ) : step === STEP.game ? (
              <>
                {eyebrow}
                <h2>{t('welcome.gameTitle')}</h2>
                {wowFound ? (
                  <>
                    <StatusRow
                      ok
                      title={foundGame ? t('welcome.wowFoundGame', { game: foundGame }) : t('welcome.wowFound')}
                      sub={<span className="w-path">{ctx?.wowPath}</span>}
                      action={
                        <button type="button" className="link-btn" onClick={pickFolder} disabled={!!busy}>
                          {t('welcome.change')}
                        </button>
                      }
                    />
                    {versionMissing ? (
                      <p className="hint warn-text">
                        {t('welcome.versionMissing', { game: shortVersion(settings.profile.gameVersion) })}
                      </p>
                    ) : null}
                  </>
                ) : (
                  <StatusRow
                    title={t('welcome.wowNotFound')}
                    sub={t('welcome.wowNotFoundHint')}
                    action={
                      <button type="button" className="btn-secondary btn-small" onClick={pickFolder} disabled={!!busy}>
                        {t('settings.pickFolder')}
                      </button>
                    }
                  />
                )}
                {addonReady ? (
                  <StatusRow ok title={t('welcome.installed')} sub={t('welcome.installedVersion', { version: addon?.installedVersion ?? '' })} />
                ) : (
                  <button type="button" className="btn-primary w-wide" onClick={install} disabled={!wowFound || !!busy}>
                    {busy === 'install'
                      ? t('settings.installing')
                      : addon?.installedVersion
                        ? t('settings.updateTo', { version: addon.bundledVersion })
                        : t('welcome.install')}
                  </button>
                )}
              </>
            ) : step === STEP.hotkey ? (
              <>
                {eyebrow}
                <h2>{t('welcome.hotkeyTitle', { key: settings.hotkey })}</h2>
                <p className="w-text">{t('welcome.hotkeyText')}</p>
                <div className="w-caps" aria-hidden="true">
                  {keys.map((k, i) => (
                    <Fragment key={k}>
                      {i ? <span className="w-plus">+</span> : null}
                      <span
                        className="w-cap"
                        data-down={(altDown && /^alt$/i.test(k)) || undefined}
                        data-hit={(hotkeyDone && settings.hotkeyActive) || undefined}
                      >
                        {k}
                      </span>
                    </Fragment>
                  ))}
                </div>
                {!settings.hotkeyActive ? (
                  <StatusRow
                    title={t('welcome.hotkeyUnavailable', { key: settings.hotkey })}
                    action={
                      <button type="button" className="btn-secondary btn-small" onClick={() => onOpenSettings('ventana')}>
                        {t('welcome.change')}
                      </button>
                    }
                  />
                ) : hotkeyDone ? (
                  <StatusRow ok title={t('welcome.hotkeyDone')} />
                ) : (
                  <StatusRow waiting title={t('welcome.hotkeyWait')} />
                )}
                <ul className="w-tips">
                  {settings.bubble ? (
                    <li>
                      <Companion size={18} still className="w-tip-pal" />
                      <span>{t('welcome.tipBubble')}</span>
                    </li>
                  ) : null}
                  <li>
                    <Icon name="expand" />
                    <span>{t('welcome.tipWindowed')}</span>
                  </li>
                </ul>
              </>
            ) : gameChar ? (
              <>
                <span className="w-eyebrow">{t('welcome.allSet')}</span>
                <h2>{t('welcome.seeYou', { name: gameChar.name })}</h2>
                <CharCard c={gameChar} />
                {/* Con IA, preguntas para estrenar el chat; sin IA, lo que va a ver */}
                {useAi ? (
                  <>
                    <p className="w-text">{t('welcome.tryAsk')}</p>
                    <div className="w-try">
                      {TRY.map((key) => (
                        <button key={key} type="button" onClick={() => finish(t(key))} disabled={!!busy}>
                          {t(key)}
                        </button>
                      ))}
                    </div>
                  </>
                ) : (
                  <>
                    <p className="w-text">{t('welcome.whatTitle')}</p>
                    <ul className="w-tips w-what">
                      {WHAT.map((w) => (
                        <li key={w.text}>
                          <Ico name={w.icon} px={22} />
                          <span>{fill(t(w.text), { name: <b>{t(w.name)}</b> })}</span>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
                {settings.canOpenAtLogin ? (
                  <SwitchRow title={t('welcome.openAtLogin')} checked={openAtLogin} onChange={setOpenAtLogin} />
                ) : null}
              </>
            ) : (
              <>
                {eyebrow}
                <h2>{t('welcome.readyTitle')}</h2>
                {addon?.installedVersion ? (
                  <StatusRow
                    waiting
                    title={t('welcome.waitingTitle')}
                    sub={
                      wowOpen === null ? null : (
                        <>
                          {wowOpen ? t('welcome.waitingOpen') : t('welcome.waitingClosed')}
                          <span className="w-cmds">
                            {(wowOpen ? ['/reload', '/arky sync'] : ['/arky sync']).map((cmd, i, all) => (
                              <span key={cmd} className="way w-cmd">
                                {all.length > 1 ? <span className="w-cmd-n">{i + 1}</span> : null}
                                <code>{cmd}</code>
                                <CopyButton text={cmd} tip={t('welcome.copyCmd')} onCopy={() => copyText(cmd)} />
                              </span>
                            ))}
                          </span>
                        </>
                      )
                    }
                  />
                ) : (
                  <p className="hint">{t(useAi ? 'welcome.noAddon' : 'welcome.noAddonNoAi')}</p>
                )}
                {settings.canOpenAtLogin ? (
                  <SwitchRow title={t('welcome.openAtLogin')} checked={openAtLogin} onChange={setOpenAtLogin} />
                ) : null}
              </>
            )}
          </div>
          )}

          {notice ? <div className={`notice notice-${notice.kind} w-notice`}>{notice.text}</div> : null}

          <div className="w-actions">
            {step > STEP.intro ? (
              <button type="button" className="btn-secondary" onClick={() => go(step - 1)} disabled={!!busy}>
                {t('welcome.back')}
              </button>
            ) : null}
            <span className="w-gap" />
            {step === STEP.intro ? (
              <button type="button" className="btn-primary" onClick={() => go(settings.ready ? STEP.game : STEP.account)}>
                {t('welcome.begin')}
              </button>
            ) : step === STEP.account ? (
              <button type="button" className="btn-primary" onClick={() => go(STEP.game)} disabled={(useAi && !settings.ready) || !!busy}>
                {t('welcome.next')}
              </button>
            ) : step === STEP.game || step === STEP.hotkey ? (
              // Hecho (addon instalado / atajo probado): "Siguiente" destacado; si no, se puede dejar para luego.
              (step === STEP.game ? addonReady : hotkeyDone || !settings.hotkeyActive) ? (
                <button type="button" className="btn-primary" data-pulse={(step === STEP.hotkey && hotkeyDone) || undefined} onClick={() => go(step + 1)} disabled={!!busy}>
                  {t('welcome.next')}
                </button>
              ) : (
                <button type="button" className="btn-secondary" onClick={() => go(step + 1)} disabled={!!busy}>
                  {t('welcome.skip')}
                </button>
              )
            ) : (
              <button type="button" className="btn-primary" onClick={() => finish()} disabled={!!busy}>
                {t(useAi ? 'welcome.start' : 'welcome.startNoAi')}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Mientras dura la bienvenida no hay barra de título: maximizar y cerrar van en la esquina de la ventana
 * (fuera de la tarjeta), con las mismas clases que en la barra de arriba para que cada tema los vista igual.
 */
function WindowBar() {
  const t = useT();
  return (
    <div className="w-top">
      <MaximizeButton />
      <button type="button" className="ib win-btn close-btn" aria-label={t('titlebar.hide')} data-tip={t('titlebar.hide')} onClick={() => window.arky.hide()}>
        <Icon name="x" />
      </button>
    </div>
  );
}

/** El personaje que ya llega del juego: retrato, nombre y nivel, clase, facción y zona. */
function CharCard({ c }: { c: GameCharacter }) {
  const t = useT();
  const classFile = c.classFile || '';
  const classIcon = classFile ? `classicon_${classFile.toLowerCase()}` : null;
  const color = CLASS_FILE_COLORS[classFile] || 'var(--border-2)';
  const pills = [
    { text: t('header.levelShort', { level: c.level }) },
    { text: c.className, color: CLASS_FILE_COLORS[classFile] },
    { text: c.faction, color: /alian|allian/i.test(c.faction) ? 'var(--alliance)' : c.faction ? 'var(--horde)' : undefined },
    { text: c.zone },
  ].filter((p) => p.text);
  return (
    <div className="w-char" style={{ '--cls': color } as CSSProperties}>
      <Ico name={c.portrait || classIcon} px={52} />
      <div>
        <b>{c.name}</b>
        <div className="w-pills">
          {pills.map((p) => (
            <span key={p.text} className="w-pill" style={p.color ? { color: p.color } : undefined}>
              {p.text}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Fila de estado: punto verde (hecho), ámbar (falta algo) o que late (esperando). */
function StatusRow({
  ok,
  waiting,
  title,
  sub,
  action,
}: {
  ok?: boolean;
  waiting?: boolean;
  title: ReactNode;
  sub?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="account w-status" data-waiting={waiting || undefined}>
      <div className="account-row">
        <span className="account-dot" data-ok={Boolean(ok)} />
        <span className="account-text">
          <strong>{title}</strong>
          {sub ? <span className="muted block">{sub}</span> : null}
        </span>
        {action ? <span className="w-action">{action}</span> : null}
      </div>
    </div>
  );
}

/** "Alt+Q" → ['Alt', 'Q']. */
const hotkeyKeys = (hotkey: string) =>
  hotkey
    .split('+')
    .map((k) => k.trim())
    .filter(Boolean);

/** El atajo ("Alt+Q") dibujado como teclas: [Alt] + [Q]. */
export function HotkeyKeys({ hotkey }: { hotkey: string }) {
  return (
    <span className="w-keys">
      {hotkeyKeys(hotkey).map((k, i) => (
        <Fragment key={k}>
          {i ? '+' : null}
          <kbd>{k}</kbd>
        </Fragment>
      ))}
    </span>
  );
}

/** Copia un comando para pegarlo en el chat de WoW. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/** Mete elementos (teclas, comandos) en los {huecos} de un texto traducido. */
export function fill(text: string, parts: Record<string, ReactNode>): ReactNode {
  return text.split(/(\{\w+\})/).map((part, i) => {
    const m = /^\{(\w+)\}$/.exec(part);
    return m && m[1] in parts ? <Fragment key={i}>{parts[m[1]]}</Fragment> : part;
  });
}

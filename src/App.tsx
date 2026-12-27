import { lazy, Suspense, useEffect, useState } from 'react';
import { AppWindow, Target, TreePalm, Inbox, Menu, MessageCircle, PanelRight, FolderOpen } from 'lucide-react';
import { Condividi } from './components/Condividi';
import { ApprovazioniPython } from './components/ApprovazioniPython';
import { Comandi } from './components/Comandi';
import { Conversazione } from './components/Conversazione';
import { Impostazioni } from './components/Impostazioni';
import { Laterale, VISTE_ISOLA } from './components/Laterale';
import { AgentiPannello } from './components/pannelli/AgentiPannello';
import { File } from './components/pannelli/File';
import { ObiettivoPannello } from './components/pannelli/ObiettivoPannello';
import { WorkflowPannello } from './components/pannelli/WorkflowPannello';
import { Richieste } from './components/pannelli/Richieste';
import { Visore } from './components/pannelli/Visore';
import { Icona, Pagina } from './components/pannello';
import { LabContext, useLab } from './lab/contesto';
import type { Vista } from './lab/tipi';
import { mmss, useAdesso } from './lab/useAdesso';
import { useLaboratorio } from './lab/useLaboratorio';
import { AbilitaPannello } from './components/pannelli/AbilitaPannello';

// Tutto ciò che disegna in 3D si scarica solo se serve: un progetto di sola chat non lo carica mai.
const Palco = lazy(() => import('./components/Palco').then((m) => ({ default: m.Palco })));
const Registrazioni = lazy(() => import('./components/pannelli/Registrazioni').then((m) => ({ default: m.Registrazioni })));
const Progetti = lazy(() => import('./components/pannelli/Progetti').then((m) => ({ default: m.Progetti })));
const PannelloStanza = lazy(() => import('./components/pannelli/PannelloStanza').then((m) => ({ default: m.PannelloStanza })));
const BuildStudioPanel = lazy(() => import('./components/BuildStudioPanel').then((m) => ({ default: m.BuildStudioPanel })));

/** Vero finché lo schermo è largo: lì la stanza sta accanto alla conversazione. */
function useLargo() {
  const [largo, setLargo] = useState(() => matchMedia('(min-width: 1080px)').matches);
  useEffect(() => { const m = matchMedia('(min-width: 1080px)'); const h = () => setLargo(m.matches); m.addEventListener('change', h); return () => m.removeEventListener('change', h); }, []);
  return largo;
}
const ricorda = (k: string, v: boolean) => { try { localStorage.setItem(k, v ? '1' : '0'); } catch { /* solo per questa volta */ } };
const ricordato = (k: string, base: boolean) => { try { const v = localStorage.getItem(k); return v === null ? base : v === '1'; } catch { return base; } };

/**
 * Orb Lab. Qui c'è solo l'impalcatura: lo stato sta in src/lab (un file per argomento),
 * le pagine in src/components/pannelli.
 */
export default function App() {
  const lab = useLaboratorio();
  const { activeRoom, sguardo, buildFullscreen, builtObjects, daDecidere, editingBuiltObj, handleInteractBuiltObject, handleRemoveBuiltObject, handleRotateBuiltObject, handleUpdateBuiltObject, live, liveView, orbBusy, placeBuiltObjectInActiveRoom, runId, setBuildFullscreen, setBuiltObjects, setEditingBuiltObj, setLiveView, vai, vista: voluta, vita, progetti: { conIsola, soloChat } } = lab;
  const vista = soloChat && VISTE_ISOLA.includes(voluta) ? 'chat' : voluta;
  const largo = useLargo();
  const [stretto, setStretto] = useState(() => ricordato('orb-menu-stretto', false));
  const [stanzaAperta, setStanzaAperta] = useState(() => ricordato('orb-stanza-aperta', true));
  const [cassetto, setCassetto] = useState(false);
  const [cerca, setCerca] = useState(false);
  useEffect(() => ricorda('orb-menu-stretto', stretto), [stretto]);
  useEffect(() => ricorda('orb-stanza-aperta', stanzaAperta), [stanzaAperta]);
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setCerca((v) => !v); } };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, []);
  const inStanza = vista === 'stanza';
  // Il browser che lavora va visto: se è acceso si apre anche con la stanza chiusa.
  const guida = liveView === 'full' || Boolean(live?.manuale);
  const accanto = conIsola && vista === 'chat' && largo && stanzaAperta;
  const palco = inStanza || accanto || guida;

  return (
    <LabContext.Provider value={lab}>
      <div className="flex h-[100dvh] overflow-hidden bg-fondo font-sans text-slate-200">
        <Laterale stretto={stretto} onStretto={() => setStretto((v) => !v)} cassetto={cassetto} onChiudi={() => setCassetto(false)} onCerca={() => setCerca(true)} />

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="flex h-14 shrink-0 items-center gap-1 px-3 pt-[env(safe-area-inset-top)] lg:hidden">
            <Icona nome="Apri il menu" onClick={() => setCassetto(true)}><Menu /></Icona>
            <span className="font-voce text-xl font-medium text-slate-50">{vista === 'chat' ? 'Orb Lab' : ''}</span><span className="flex-1" />{vista === 'chat' && <Condividi />}
            {live?.attivo && <Icona nome="Browser di Orb" attiva={guida} onClick={() => setLiveView(guida ? 'pip' : 'full')}><AppWindow /></Icona>}
          </header>
          {vita.collegata && vita.stato.capo === 'altra' && <p className="mx-3 mb-2 rounded-xl bg-sky-500/10 px-4 py-2 text-center text-sm text-slate-200">Stai usando Orb da un'altra pagina. Tocca qui per continuare da questa.</p>}

          <div className={`flex min-h-0 flex-1 ${inStanza || guida ? 'flex-col-reverse lg:flex-row-reverse' : ''}`}>
            <main className={`relative flex min-h-0 min-w-0 flex-col ${inStanza && sguardo === 'io' ? 'max-lg:hidden' : ''} ${inStanza ? 'h-[46%] lg:h-auto lg:w-[372px] lg:shrink-0' : guida ? 'h-[45%] lg:h-auto lg:w-[430px] lg:shrink-0' : 'flex-1'}`}>
              {vista === 'chat' && !guida && (
                <div className="absolute right-3 top-3 z-20 hidden items-center gap-1 lg:flex">
                  {runId && <Registrazione />}
                  {live?.attivo && !accanto && <Icona nome="Guarda il browser" onClick={() => setLiveView('full')}><AppWindow /></Icona>}
                  {largo && conIsola && !stanzaAperta && <Icona nome="Mostra l'isola" onClick={() => setStanzaAperta(true)}><PanelRight /></Icona>}
                </div>
              )}
              {vista === 'chat' ? <Conversazione key={lab.chatAperta} conStanza={accanto} />
                : inStanza ? <Suspense fallback={null}><PannelloStanza /></Suspense>
                : ['impostazioni', 'diario', 'memoria', 'accessi', 'compiti'].includes(vista) ? <Impostazioni />
                : vista === 'file' ? <File />
                : vista === 'agenti' ? <AgentiPannello />
                : vista === 'progetti' ? <Suspense fallback={null}><Progetti /></Suspense>
                : vista === 'obiettivo' ? <ObiettivoPannello />
                : vista === 'workflow' ? <WorkflowPannello />
                : vista === 'registra' ? <Suspense fallback={null}><Registrazioni /></Suspense>
                : vista === 'abilita' ? <AbilitaPannello />
                : <Pagina titolo="Richieste" nota="Ciò che aspetta una tua decisione."><Richieste /></Pagina>}
            </main>
            {palco && <Suspense fallback={<div className="flex-1" />}><Palco accanto={accanto && !guida} onChiudi={() => (guida ? setLiveView(soloChat ? 'off' : 'pip') : setStanzaAperta(false))} /></Suspense>}
          </div>

          <nav aria-label="Sezioni principali" className="grid shrink-0 auto-cols-fr grid-flow-col border-t border-slate-800 bg-lato pb-[env(safe-area-inset-bottom)] lg:hidden">
            {([['obiettivo', 'Obiettivo', Target], ['chat', 'Orb', MessageCircle], ['stanza', 'Isola', TreePalm], ['richieste', 'Richieste', Inbox]] as Array<[Vista, string, typeof TreePalm]>).filter(([v]) => !soloChat || !VISTE_ISOLA.includes(v)).map(([v, n, I]) => (
              <button key={v} type="button" aria-current={vista === v ? 'page' : undefined} onClick={() => vai(v)} className={`relative flex flex-col items-center gap-1 py-2 text-xs cursor-pointer ${vista === v ? 'font-medium text-slate-50' : 'text-slate-400'}`}>
                <I className="h-[22px] w-[22px]" strokeWidth={vista === v ? 2.2 : 1.8} aria-hidden />{n}
                {v === 'richieste' && daDecidere > 0 && <span className="absolute left-1/2 top-1 ml-1.5 min-w-[18px] rounded-full bg-sky-500 px-1 text-center text-[11px] font-semibold leading-[18px] text-slate-950">{daDecidere}</span>}
              </button>
            ))}
            <button type="button" onClick={() => setCassetto(true)} className="flex flex-col items-center gap-1 py-2 text-xs text-slate-400 cursor-pointer"><Menu className="h-[22px] w-[22px]" strokeWidth={1.8} aria-hidden />Altro</button>
          </nav>
        </div>

        <ApprovazioniPython attivo={orbBusy} onPermessi={() => vai('impostazioni', 'permessi')} />
        <Visore />
        {cerca && <Comandi onChiudi={() => setCerca(false)} />}
        {buildFullscreen && (
          <div className="fixed inset-0 z-40 flex flex-col bg-fondo">
            <Suspense fallback={<p className="m-auto text-slate-400">Apro il laboratorio…</p>}>
              <BuildStudioPanel
                activeRoomName={activeRoom.name}
                builtObjects={builtObjects}
                editingObject={editingBuiltObj}
                onClearEditing={() => setEditingBuiltObj(null)}
                onPlaceObject={placeBuiltObjectInActiveRoom}
                onUpdateObject={handleUpdateBuiltObject}
                onActivateObject={handleInteractBuiltObject}
                onRotateObject={handleRotateBuiltObject}
                onRemoveObject={handleRemoveBuiltObject}
                onRemoveAllObjects={() => { setBuiltObjects([]); setEditingBuiltObj(null); }}
                onStartEditObject={(obj) => setEditingBuiltObj(obj)}
                onClose={() => setBuildFullscreen(false)}
              />
            </Suspense>
          </div>
        )}
      </div>
    </LabContext.Provider>
  );
}

/** Con l'orologio dentro: così ogni secondo si ridisegna solo lui. */
function Registrazione() {
  const { preset, runMinutes, runStart } = useLab();
  const ora = useAdesso();
  return <span className="mr-1 inline-flex items-center gap-2 rounded-full border border-red-500/30 px-3 py-1 text-sm tabular-nums text-red-300"><span className="respira h-2 w-2 rounded-full bg-red-500" />{preset.label} {mmss(runStart ? Math.max(0, (ora - runStart) / 1000) : 0)} / {runMinutes}:00</span>;
}

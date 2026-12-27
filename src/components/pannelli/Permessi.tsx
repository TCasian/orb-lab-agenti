import { Corpo, Interruttore, Sezione } from '../pannello';
import { useLab } from '../../lab/contesto';
import { MAX_OGGETTI_ORB } from '../../lab/costanti';

/** Cosa può fare Orb, e quando deve chiedere. */
export function Permessi() {
  const { cambiaSic, caps, setCaps, setNews, sic } = useLab();
  const permesso = (k: 'files' | 'web' | 'python', titolo: string, nota: string) => (
    <Interruttore titolo={titolo} nota={nota} attivo={caps[k]} onCambia={(v) => { setCaps((c) => ({ ...c, [k]: v })); setNews((n) => [...n, `L'Architetto ha ${v ? 'ATTIVATO' : 'BLOCCATO'}: ${titolo}.`]); }} />
  );
  return (
    <Corpo>
                  <Sezione titolo="Cosa può fare">
                    {permesso('files', 'Leggere e scrivere file', 'Solo dentro la sua stanza.')}
                    {permesso('web', 'Cercare sul web', 'Ricerche e lettura di pagine pubbliche. Usa FreeLLM, che deve essere acceso.')}
                    {permesso('python', 'Eseguire codice', 'Python e Node vedono solo i file della stanza e possono usare internet. Per gli altri linguaggi vedi sotto.')}
                    <Interruttore titolo="Gestire da solo i suoi oggetti" nota={`Li mette, sposta e toglie senza chiederti. Massimo ${MAX_OGGETTI_ORB}. I tuoi non li tocca.`} attivo={caps.oggettiLiberi !== false} onCambia={(v) => setCaps((c) => ({ ...c, oggettiLiberi: v }))} />
                    <Interruttore titolo="Chiedi prima di eseguire Python e Node" nota={caps.approvaPython !== false ? 'Vedi il codice e decidi tu. Se non ci sei, lo script resta in lista e Orb intanto fa altro.' : 'Spento: script, codice scaricato e librerie partono da soli, anche quelli degli agenti. Restano chiusi nella cartella di Orb.'} attivo={caps.approvaPython !== false} onCambia={(v) => setCaps((c) => ({ ...c, approvaPython: v }))} disabilitato={!caps.python} />
                    <Interruttore titolo="Chiedi prima degli altri programmi" nota={sic.approvaProgrammi !== false ? 'Bash, PowerShell, Go, Rust, Java e comandi: ti mostra cosa sta per lanciare e aspetta il tuo sì.' : 'ATTENZIONE, spento: questi programmi non hanno un recinto. Partono da soli e possono leggere, cambiare o cancellare qualunque file del PC.'} attivo={sic.approvaProgrammi !== false} onCambia={(v) => { if (!v && !confirm('Questi programmi girano senza recinto: possono toccare tutto il PC, non solo la stanza di Orb, e partiranno senza chiederti niente.\n\nTogliere la conferma?')) return; cambiaSic('approvaProgrammi', 'programmi senza conferma', v); }} disabilitato={!caps.python} />
                    <Interruttore titolo="Usare il browser" nota="Apre siti veri, clicca, compila e invia, tutto nel riquadro dentro Orb. Se trova un CAPTCHA si ferma e te lo dice." attivo={caps.navigatore !== false} onCambia={(v) => { setCaps((c) => ({ ...c, navigatore: v })); setNews((n) => [...n, `L'Architetto ha ${v ? 'ATTIVATO' : 'BLOCCATO'}: browser.`]); }} />
                    <Interruttore titolo="Creare altri agenti" nota="Al massimo 3 accesi, con i suoi stessi permessi o meno. Li vedi e li togli dalla pagina Agenti." attivo={caps.agenti !== false} onCambia={(v) => { setCaps((c) => ({ ...c, agenti: v })); setNews((n) => [...n, `L'Architetto ha ${v ? 'ATTIVATO' : 'BLOCCATO'}: creazione di agenti.`]); if (!v) fetch('/api/swarm', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Orb-Architetto': '1' }, body: JSON.stringify({ action: 'ferma' }) }).catch(() => {}); }} />
                  </Sezione>
                  <Sezione titolo="Passi riservati del browser" nota="Accesi di default: Orb può accedere, usare account, pagare e scrivere password, ma ogni invio aspetta il tuo sì finché non lo togli qui sotto. Spegni un interruttore per riservarlo a te. Se trova un CAPTCHA si ferma e te lo dice. Il portafoglio riceve sempre e ogni invio lo approvi tu.">
                    <Interruttore titolo="Pagamenti sui siti" nota="Checkout e pulsanti di pagamento nel browser." attivo={sic.pagamenti !== false} onCambia={(v) => cambiaSic('pagamenti', 'pagamenti sui siti', v)} />
                    <Interruttore titolo="Accessi" nota="Entrare in un account con password o credenziali." attivo={sic.accessi !== false} onCambia={(v) => cambiaSic('accessi', 'accessi', v)} />
                    <Interruttore titolo="Creare account" nota="Registrarsi e iscriversi ai siti." attivo={sic.account !== false} onCambia={(v) => cambiaSic('account', 'creazione account', v)} />
                    <Interruttore titolo="Password, carte e codici" nota="Scrivere password, numeri di carta e codici nei campi." attivo={sic.segreti !== false} onCambia={(v) => cambiaSic('segreti', 'password, carte e codici', v)} />
                    <Interruttore titolo="Chiedi il mio sì prima di ogni invio" nota="Spento: gli invii del browser partono subito. Acceso: ogni invio ti mostra cosa manda e aspetta il tuo sì." attivo={sic.approvaInvii !== false} onCambia={(v) => cambiaSic('approvaInvii', 'approvazione degli invii del browser', v)} />
                  </Sezione>
                </Corpo>
  );
}

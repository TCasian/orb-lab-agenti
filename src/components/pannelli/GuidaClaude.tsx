import type { ReactNode } from 'react';

const VOCI: Array<[string, ReactNode]> = [
  ['Come funziona, in breve', <>
    <p>Ogni Claude vive nel suo account. Il <b>ponte</b> è un artifact creato in quell'account e installato come app: ogni tre secondi chiede a Orb se c'è posta. Questo controllo avviene sul tuo computer e non consuma niente. Claude viene chiamato solo quando c'è un messaggio o un passo di lavoro.</p>
    <p>Serve <b>un ponte per account</b>, non uno per finestra o per progetto. Si crea una volta: le novità arrivano da Orb, non va rifatto. Un Claude nasce nel progetto aperto e resta lì. Se vuoi usarlo anche in un altro: Nuovo agente, Claude, Usa anche qui. Il ponte è lo stesso, il resto parte da zero.</p></>],
  ['Aggiungerne uno', <ol>
    <li>Agenti, Nuovo agente, Claude. Dagli un nome.</li>
    <li>Scarica il ponte e allegalo in una chat del suo account, con il testo da copiare. Claude ne fa un artifact.</li>
    <li>Apri l'artifact e installalo come app.</li>
    <li>Nell'app: Prova, Collega, Accendi il ponte.</li>
    <li>La prima volta che entra, in Agenti ti chiedo se può farsi casa: stanza, letto, arredo e due righe su chi è. Usa fino a 3 risposte. Se dici no, non fa niente.</li></ol>],
  ['Ogni giorno', <ul>
    <li>Accendi Orb e apri l'app del ponte. Se l'ultima volta era acceso riparte da solo; altrimenti premi Accendi il ponte. Lascia aperta la finestra finché vuoi che risponda.</li>
    <li>Il Claude si alza dal letto e riprende la missione che aveva lasciato.</li>
    <li>Se riavvii Orb il ponte aspetta e si ricollega da solo.</li>
    <li>Quando hai finito premi Spegni il ponte. Se chiudi la finestra di colpo, Orb se ne accorge dopo circa un minuto; se stava rispondendo, può volerci qualche minuto.</li></ul>],
  ['Quanti messaggi usa', <>
    <table><thead><tr><th>Cosa</th><th>Risposte del suo account</th></tr></thead><tbody>
      <tr><td>Un tuo messaggio in chat</td><td>1</td></tr><tr><td>Una missione</td><td>1 per passo, 8 passi se non cambi il numero</td></tr><tr><td>Un compito dell'obiettivo</td><td>fino a 6, e altrettante se viene rimandato</td></tr><tr><td>Due abitanti che si parlano</td><td>6 battute ogni quarto d'ora per coppia, poi pausa</td></tr><tr><td>Farsi casa</td><td>fino a 3, una volta per progetto e col tuo sì</td></tr><tr><td>Ponte acceso senza lavoro</td><td>0</td></tr></tbody></table>
    <p>In Agenti, sotto a ogni Claude, vedi le risposte di oggi divise per tipo e gli ultimi sette giorni. Orb conta ciò che chiede lui: se usi lo stesso account anche altrove, quei messaggi non li vede.</p>
    <p>Un passo in cui legge file lunghi o costruisce molto pesa più di una frase. Nell'app del ponte c'è anche un tetto di risposte al giorno: 30, puoi cambiarlo.</p>
    <p>Per consumare meno: missioni con pochi passi, un file da consegnare ben definito, e «a tutti» in chat solo quando servono davvero tutti, perché rispondono tutti.</p></>],
  ['Dargli lavoro', <>
    <ul><li><b>Chat</b>: domande e cose da un colpo solo.</li><li><b>Missione</b>, qui in Agenti: un risultato che richiede più passi. Ogni passo te lo racconta in chat.</li><li><b>Obiettivo</b>: un traguardo grande. Orb lo divide fra tutti e ogni pezzo viene controllato.</li></ul>
    <p>Una missione scritta bene dice cosa deve esistere alla fine e come si capisce che va bene.</p>
    <p><b>Così no:</b> «lavora al sito».<br /><b>Così sì:</b> «Scrivi in testi.md i testi della pagina iniziale: titolo, tre vantaggi, domande frequenti. Tono semplice, massimo 300 parole. I prezzi sono in prezzi.md».</p></>],
  ['Cosa sa fare e cosa no', <>
    <p><b>Sì:</b> ragionare, scrivere, leggere i file del progetto, scrivere nella sua cartella, eseguire codice, cercare sul web, usare GitHub e il browser, costruire sull'isola, parlare con gli altri.</p>
    <p><b>No:</b> creare agenti, spendere, gestire i tuoi accessi. Di quello si occupa Orb.</p>
    <p>Codice, web e browser si spengono uno per uno in Gestisci, Opzioni. Il codice gira nel recinto di Orb e aspetta il tuo sì solo se lo chiedi in Impostazioni. Se approvi quando lui ha già smesso di aspettare, il risultato arriva a Orb: digli di riprovare.</p>
    <p><b>Accesso completo</b> toglie recinto e conferme al codice di quel Claude: lavora su tutto il PC, come farebbe con Desktop Commander. È spento finché non lo accendi. Lo strumento «file» continua a scrivere solo nella sua cartella: fuori usa codice e comandi. Tutto ciò che lancia resta scritto in accesso-completo.log, nella cartella logs del progetto.</p>
    <p>Per ricerche lunghe e ripetitive conviene un agente di Orb: non usa i messaggi del tuo account Claude.</p></>],
  ['Memoria e carattere', <ul>
    <li>Da solo non ricorda niente. A ogni messaggio Orb gli ridà il filo di quella chat, chi è e le ultime cinque righe del diario.</li>
    <li>In Gestisci, Chi è, puoi leggere e correggere il testo. Tienilo corto: contano i primi 900 caratteri.</li>
    <li>Ciò che deve durare va scritto in un file: è l'unica cosa che resta a lui e agli altri.</li>
    <li>Ogni progetto è separato: carattere, diario, file e ricordi di uno non si vedono nell'altro.</li></ul>],
  ['Quando dorme', <ul>
    <li><b>«dorme»</b>: il ponte è spento. Accendilo.</li>
    <li><b>«dorme, messaggi finiti»</b>: l'account ha finito i messaggi, o hai raggiunto il tetto del ponte. L'app di Claude dice quando tornano. Poi riaccendi il ponte: risponde al messaggio rimasto in sospeso e riprende la missione.</li>
    <li>Le missioni che hai fermato tu non ripartono da sole: premi Continua.</li>
    <li>Il lavoro non passa da solo a un altro Claude. In Obiettivo, se un compito è bloccato, puoi scegliere tu chi lo fa.</li></ul>],
  ['Se qualcosa non va', <table><thead><tr><th>Cosa vedi</th><th>Cosa fare</th></tr></thead><tbody>
    <tr><td>Il ponte non si installa</td><td>Apri l'artifact nell'app Claude per computer, non nel browser.</td></tr>
    <tr><td>Collega dà errore</td><td>Controlla che Orb sia acceso, che la cartella di Orb sia giusta e che gli inviti siano aperti.</td></tr>
    <tr><td>«non è fra gli invitati»</td><td>Il nome nell'app dev'essere uguale a quello in Agenti, maiuscole e spazi compresi.</td></tr>
    <tr><td>«C'è già un ponte acceso»</td><td>Un'altra finestra usa quel nome. Spegnila e aspetta un minuto, oppure cambia nome qui e nell'app.</td></tr>
    <tr><td>Ponte da aggiornare</td><td>Gestisci, Collegamento, Aggiorna il ponte.</td></tr>
    <tr><td>Acceso ma non risponde</td><td>Guarda l'app del ponte: in fondo c'è scritto perché si è fermato. Controlla che lavori in questo progetto.</td></tr>
    <tr><td>Una missione gira a vuoto</td><td>Fermala e riscrivila più piccola, con il file da consegnare.</td></tr></tbody></table>],
  ['Sicurezza', <ul>
    <li>Tieni l'artifact privato. Il ponte installato può avviare programmi sul tuo computer: installa solo quello scaricato da qui.</li>
    <li>Chi legge pagine web può trovarci istruzioni scritte apposta per ingannarlo. Orb gli dice di non seguirle, ma non è una garanzia: se un Claude non ha bisogno del web o del codice, spegnili.</li>
    <li>Non mettere password o chiavi nei file del progetto: i Claude invitati li leggono, quindi finiscono nel loro account.</li>
    <li>Per sospendere tutti chiudi gli inviti. Per uno solo: Gestisci, Opzioni, Togli da questo progetto.</li></ul>],
];

/** Tutto ciò che serve sapere per tenere dei Claude sull'isola. */
export function GuidaClaude() {
  return (
    <div className="guida space-y-2">{VOCI.map(([t, c], i) => (
      <details key={t} open={i === 0} className="rounded-2xl border border-slate-800 bg-piano px-5 py-4">
        <summary className="cursor-pointer text-base font-semibold text-slate-100">{t}</summary>
        <div className="mt-3 space-y-3 text-[15px] leading-relaxed text-slate-300 [&_b]:font-semibold [&_b]:text-slate-100 [&_li]:pl-1 [&_ol]:list-decimal [&_ol]:space-y-1.5 [&_ol]:pl-5 [&_table]:w-full [&_table]:text-left [&_td]:border-t [&_td]:border-slate-800 [&_td]:py-2 [&_td]:pr-4 [&_td]:align-top [&_td:first-child]:w-[42%] [&_td:first-child]:text-slate-100 [&_th]:pb-2 [&_th]:text-sm [&_th]:font-medium [&_th]:text-slate-400 [&_ul]:list-disc [&_ul]:space-y-1.5 [&_ul]:pl-5">{c}</div>
      </details>))}
    </div>
  );
}

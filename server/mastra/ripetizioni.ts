/**
 * Freno alle ripetizioni dentro un turno.
 *
 * Caso vero, 23 dicembre 2026: in un turno Orb ha lanciato otto volte lo stesso
 * script identico. La chiamata uguale non riparte: torna il risultato di prima, con
 * l'avviso. Vale anche per quelle lanciate insieme, perché si ricorda la promessa.
 */
/** Cambiano i file: dopo, rileggere o rieseguire ha di nuovo senso. */
const CAMBIANO = new Set(['Write', 'Append', 'Edit', 'Pacchetti']);
/** Rifarli uguali può essere giusto: la pagina cambia, il lavoro avanza. */
const LIBERI = new Set(['Browser', 'Lavoro', 'Agenti', 'Guarda', 'Accessi']);
const CAMPI = ['output', 'message', 'content', 'nota', 'risultato'];
const AVVISO = 'GIÀ FATTO in questo turno, identico: non è stato rifatto. Il risultato è questo, usalo e passa ad altro.';

type Strumento = { execute?: (...a: any[]) => any };

export type Fatte = Map<string, { esito: Promise<any>; volte: number }>;

/** `fatte` si passa quando il turno continua con un altro modello: ciò che ha fatto il primo resta fatto. */
export function senzaRipetizioni<T extends Record<string, any>>(strumenti: T, fatte: Fatte = new Map()): T {
  for (const [nome, t] of Object.entries(strumenti) as Array<[string, Strumento]>) {
    if (LIBERI.has(nome) || !t.execute) continue;
    const esegui = t.execute;
    t.execute = async (...a: any[]) => {
      const chiave = `${nome}:${JSON.stringify(a[0] ?? {})}`;
      const prima = fatte.get(chiave);
      if (prima) {
        prima.volte++;
        const r = await prima.esito;
        const campo = CAMPI.find((c) => typeof r?.[c] === 'string');
        if (!campo) return r;
        // Dalla terza volta in poi il testo non si ripete: chi insiste non lo sta leggendo.
        return { ...r, [campo]: prima.volte > 2 ? 'GIÀ FATTO più volte in questo turno. Smetti di ripeterlo: cambia azione o chiudi il turno.' : `${AVVISO}\n${r[campo]}` };
      }
      const esito = Promise.resolve().then(() => esegui(...a));
      fatte.set(chiave, { esito, volte: 1 });
      try {
        const r = await esito;
        if (r?.ok === false) fatte.delete(chiave);
        // Un file cambiato rende vecchie le letture, ma la scrittura appena fatta resta "già fatta".
        else if (CAMBIANO.has(nome) || a[0]?.azione === 'scarica') for (const k of [...fatte.keys()]) if (k !== chiave) fatte.delete(k);
        // Ciò che si fa sull'isola la cambia: riguardarla ha di nuovo senso.
        if (nome === 'Mondo') for (const k of [...fatte.keys()]) if (k.startsWith('Mondo:{"azione":"guarda"') && k !== chiave) fatte.delete(k);
        // Uno script può aver cambiato qualunque file: si rilegge, ma lui non si rilancia uguale.
        if (nome === 'Esegui') for (const k of [...fatte.keys()]) if (/^(Read|Glob|Grep):/.test(k)) fatte.delete(k);
        return r;
      } catch (e) { fatte.delete(chiave); throw e; }
    };
  }
  return strumenti;
}

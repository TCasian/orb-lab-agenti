import { z } from 'zod';

/**
 * Il contratto JSON di Orb, come schema eseguibile.
 * Finora viveva solo come testo dentro prompt-orb.md e veniva ricostruito
 * a mano da freeAgentRunner con firstJsonObject() + quattro regex di riserva.
 * Qui è uno schema: Mastra lo fa rispettare al modello e lo valida da sé.
 */

/**
 * Le azioni restano volutamente larghe: 'build' porta parts/fnType,
 * 'write' porta name/content, 'pay' porta destinatario e importo.
 * Lo schema garantisce la forma minima; saveCreation() in orbServer
 * continua a interpretare il resto esattamente come prima.
 */
export const orbActionSchema = z.object({
  type: z.string().describe('write | append | write_file | vault_write | create_folder | run_python | build | request | pay | pubblica_sito | none'),
  name: z.string().optional().describe('Percorso relativo del file, o nome dell\'oggetto'),
  content: z.string().optional().describe('Contenuto del file o codice da eseguire'),
  description: z.string().optional(),
  dependencies: z.array(z.string()).optional().describe('Progetti o file che devono esistere prima'),
}).passthrough();

export const orbReplySchema = z.object({
  say: z.string().describe('Frase breve da dire all\'Architetto'),
  thought: z.string().optional().describe('Pensiero interno sintetico'),
  mood: z.enum(['calm', 'happy', 'curious', 'energetic', 'alert', 'angry', 'question', 'perplexed']).optional(),
  mouth: z.enum(['none', 'smile', 'talk', 'happy']).optional(),
  handPose: z.enum(['auto', 'open', 'grip', 'point', 'fist']).optional(),
  actions: z.array(orbActionSchema).default([]),
  wake_in_sec: z.number().optional().describe('Secondi prima del prossimo risveglio'),
  wake_reason: z.string().optional(),
});

export type OrbReply = z.infer<typeof orbReplySchema>;

/** Risposta usata quando il provider non produce nulla di valido: il turno fallisce in modo onesto. */
export const orbFallback: OrbReply = {
  say: 'Il modello non ha prodotto una risposta valida. Il turno non è stato eseguito: riprova.',
  thought: 'Risposta del provider vuota o non conforme allo schema.',
  actions: [],
  wake_in_sec: 90,
  wake_reason: 'riprovo dopo una risposta non valida',
};

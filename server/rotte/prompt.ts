import fs from 'fs';
import { ErroreHttp, get, post, type Rotta } from '../router.ts';
import { PROMPT_FILE } from '../config.ts';
import { leggiPromptSecondario, loadReminder, PROMPT_SECONDARIO_FILE, REMINDER_FILE } from '../orb/prompt.ts';

export const rottePrompt: Rotta[] = [
  get('/api/master-prompt', () => ({ prompt: fs.existsSync(PROMPT_FILE) ? fs.readFileSync(PROMPT_FILE, 'utf8') : '' })),
  post('/api/master-prompt', async ({ corpo }) => {
    const { prompt } = await corpo();
    if (typeof prompt !== 'string' || !prompt.trim()) throw new ErroreHttp(400, 'Il master prompt non può essere vuoto.');
    fs.writeFileSync(PROMPT_FILE, prompt, 'utf8');
    return { ok: true, length: prompt.length };
  }, "Solo la pagina dell'Architetto può cambiare i prompt."),
  get('/api/prompt-secondario', () => leggiPromptSecondario()),
  post('/api/prompt-secondario', async ({ corpo }) => {
    const { attivo, testo } = await corpo();
    const prima = leggiPromptSecondario();
    const dopo = { attivo: typeof attivo === 'boolean' ? attivo : prima.attivo, testo: typeof testo === 'string' ? testo : prima.testo };
    fs.writeFileSync(PROMPT_SECONDARIO_FILE, JSON.stringify(dopo), 'utf8');
    return { ok: true, ...dopo };
  }, "Solo la pagina dell'Architetto può cambiare i prompt."),
  get('/api/turn-reminder', () => ({ prompt: loadReminder() })),
  post('/api/turn-reminder', async ({ corpo }) => {
    const { prompt } = await corpo();
    const testo = typeof prompt === 'string' ? prompt : '';
    fs.writeFileSync(REMINDER_FILE, testo, 'utf8');
    return { ok: true, length: testo.length };
  }, "Solo la pagina dell'Architetto può cambiare i prompt."),
];

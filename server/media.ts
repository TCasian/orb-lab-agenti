import { execFile } from 'child_process';
import fs from 'fs';
import path from 'path';
import { STANZA_DIR } from './config.ts';
import { guardaImmagine } from './vista.ts';

/** Video, audio e immagini detti a parole: un modello che legge file non può aprirli, ma deve poterli giudicare. */
export const eMedia = (f: string) => /\.(mp4|webm|mov|mkv|mp3|wav|m4a|ogg|png|jpe?g|webp|gif)$/i.test(f);
const lancia = (cmd: string, args: string[]) => new Promise<{ out: string; err: string }>((si) => execFile(cmd, args, { timeout: 60_000, maxBuffer: 4_000_000, windowsHide: true }, (_e, out, err) => si({ out: String(out), err: String(err) })));
export async function descriviMedia(rel: string): Promise<string> {
  const f = path.resolve(STANZA_DIR, rel); if (!f.startsWith(STANZA_DIR + path.sep) || !fs.existsSync(f)) return `--- ${rel}: NON ESISTE`;
  const peso = fs.statSync(f).size, { out } = await lancia('ffprobe', ['-v', 'error', '-show_entries', 'format=duration:stream=codec_type,codec_name,width,height,avg_frame_rate', '-of', 'json', f]);
  let d: any = null; try { d = JSON.parse(out); } catch { /* sotto */ }
  if (!d?.streams?.length) return `--- ${rel} (${(peso / 1e6).toFixed(1)} MB): NON SI APRE, il file è rotto o vuoto`;
  const v = d.streams.find((s: any) => s.codec_type === 'video'), a = d.streams.find((s: any) => s.codec_type === 'audio'), dura = Number(d.format?.duration) || 0, film = Boolean(v && dura > 1 && !/\.(png|jpe?g|webp|gif)$/i.test(rel));
  const pezzi = [`${(peso / 1e6).toFixed(1)} MB`, dura > 1 ? `dura ${dura.toFixed(1)} secondi` : '', v ? `immagine ${v.width}x${v.height} ${v.codec_name}` : film ? '' : 'senza immagine', a ? `audio ${a.codec_name}` : /\.(mp4|webm|mov|mkv)$/i.test(rel) ? 'SENZA AUDIO' : ''];
  if (film || a) {
    // Un'occhiata vera: è muto? è nero? resta fermo?
    const args = ['-hide_banner', '-nostats', '-t', '240', '-i', f, ...(film ? ['-vf', 'scale=160:-2,blackdetect=d=1.5:pix_th=0.08,freezedetect=n=0.002:d=6'] : ['-vn']), ...(a ? ['-af', 'volumedetect'] : ['-an']), '-f', 'null', '-'], { err } = await lancia('ffmpeg', args), somma = (re: RegExp) => [...err.matchAll(re)].reduce((n, m) => n + Number(m[1]), 0);
    const nero = somma(/black_duration:([\d.]+)/g), fermo = somma(/freeze_duration: ([\d.]+)/g), vol = /mean_volume: (-?[\d.]+)/.exec(err)?.[1];
    if (vol) pezzi.push(Number(vol) < -50 ? `audio quasi muto (${vol} dB)` : `volume medio ${vol} dB`); if (nero > 1) pezzi.push(`schermo nero per ${nero.toFixed(0)} secondi`); if (fermo > 6) pezzi.push(`immagine ferma per ${fermo.toFixed(0)} secondi`);
  }
  return `--- ${rel}: ${pezzi.filter(Boolean).join(', ')}`;
}

export const eFilm = (f: string) => /\.(mp4|webm|mov|mkv)$/i.test(f);
export const DOMANDA_FILM = 'Sono sei momenti dello stesso video, in ordine da sinistra a destra e dall\'alto in basso. Dì in breve che cosa si vede e se cambia da un momento all\'altro. Poi giudica come farebbe chi lo trova su YouTube, dal difetto più grave: scritte tagliate, minuscole o illeggibili, quadratini al posto delle lettere, sfondo vuoto o a tinta unita, immagini che non c\'entrano, sempre la stessa inquadratura. Chiudi con una parola: GUARDABILE oppure DA RIFARE.';
/** Sei momenti del video in un foglio solo: così un modello che vede le immagini può guardarlo. */
export async function provino(rel: string): Promise<Buffer | null> {
  const f = path.resolve(STANZA_DIR, rel); if (!f.startsWith(STANZA_DIR + path.sep) || !fs.existsSync(f)) return null;
  const dura = Number((await lancia('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f])).out) || 0; if (!dura) return null;
  return new Promise((si) => execFile('ffmpeg', ['-v', 'error', '-i', f, '-vf', `fps=${(6 / dura).toFixed(5)},scale=640:-2,tile=3x2`, '-frames:v', '1', '-f', 'mjpeg', '-q:v', '4', '-'], { encoding: 'buffer', maxBuffer: 20_000_000, timeout: 60_000, windowsHide: true }, (_e, out) => si(out?.length ? (out as unknown as Buffer) : null)));
}
export async function guardaFilm(rel: string, domanda = '', signal?: AbortSignal): Promise<string> { const p = await provino(rel); return p ? guardaImmagine(p.toString('base64'), 'image/jpeg', `Il video è valido, si apre e l'audio è già controllato: non dire il contrario, qui vedi solo i fotogrammi. ${DOMANDA_FILM}${domanda.trim() ? `\nRispondi anche a: ${domanda.trim()}` : ''}`, signal) : ''; }

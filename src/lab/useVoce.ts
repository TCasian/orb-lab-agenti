import { useEffect, useRef, useState } from 'react';
import { daLeggere, PASSO_VOCE, TONO_ORB, tonoDi } from '../mondo/toni';
import { useCorpo } from './useCorpo';

/** Le voci più vivaci per prime: Isabella è la più giovane fra quelle italiane di Windows ed Edge. */
const PREFERITE = [/isabella/i, /(elsa|palmira|fiamma).*(natural|online)/i, /natural|online|neural/i, /google/i, /elsa/i, /cosimo|giuseppe|diego/i];
const posto = (n: string) => { const i = PREFERITE.findIndex((r) => r.test(n)); return i < 0 ? PREFERITE.length : i; };

/**
 * La voce e la nuvoletta. Nessuno parla da solo: ciò che dicono si legge, e si ascolta solo premendo il tasto sotto al messaggio.
 */
export function useVoce(corpo: ReturnType<typeof useCorpo>) {
  const { setMouth } = corpo;
  const [speech, setSpeech] = useState<string | null>(null);
  /** Chi sta parlando ad alta voce, e quale messaggio. */
  const [ascolto, setAscolto] = useState<{ chi: string; testo: string } | null>(null), giro = useRef(0);
  const [voiceURI, setVoiceURI] = useState<string>('');
  const [voiceRate, setVoiceRate] = useState(PASSO_VOCE);
  const [voicePitch, setVoicePitch] = useState(TONO_ORB);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  useEffect(() => {
    if (!('speechSynthesis' in window)) return;
    const load = () => setVoices(window.speechSynthesis.getVoices());
    load(); window.speechSynthesis.onvoiceschanged = load; return () => window.speechSynthesis.cancel();
  }, []);
  const italianVoices = voices.filter((v) => v.lang.toLowerCase().startsWith('it')).sort((a, b) => posto(a.name) - posto(b.name));
  /** Mostra la nuvoletta, in silenzio. */
  const speak = (text: string) => { window.setTimeout(() => setSpeech((cur) => (cur === text ? null : cur)), Math.max(4000, text.length * 70)); };
  const zitti = () => { giro.current++; window.speechSynthesis?.cancel(); setAscolto(null); setMouth('smile'); };
  /** Legge ad alta voce. Premuto di nuovo sullo stesso messaggio, smette. */
  const ascolta = (testo: string, chi = 'Orb', tutti: string[] = []) => {
    if (!('speechSynthesis' in window)) return; const stesso = ascolto?.testo === testo; zitti(); if (stesso) return;
    const frasi = daLeggere(testo), mio = giro.current, v = voices.find((x) => x.voiceURI === voiceURI) ?? italianVoices[0]; if (!frasi.length) return;
    setAscolto({ chi, testo }); if (chi === 'Orb') setMouth('talk');
    frasi.forEach((f, i) => {
      const u = new SpeechSynthesisUtterance(f); if (v) u.voice = v; u.lang = v?.lang ?? 'it-IT'; u.rate = voiceRate; u.pitch = chi === 'Orb' ? voicePitch : tonoDi(chi, tutti);
      u.onerror = () => { if (mio === giro.current) zitti(); }; if (i === frasi.length - 1) u.onend = () => { if (mio === giro.current) zitti(); };
      window.speechSynthesis.speak(u);
    });
  };
  return { speech, setSpeech, speaking: ascolto?.chi === 'Orb', chiParla: ascolto?.chi ?? null, ascolto, ascolta, zitti, voiceURI, setVoiceURI, voiceRate, setVoiceRate, voicePitch, setVoicePitch, voices, setVoices, italianVoices, speak };
}

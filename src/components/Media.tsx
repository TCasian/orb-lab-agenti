import { useState } from 'react';
import { FileText, Film, ImageIcon, Music, Play } from 'lucide-react';
import { indirizzo, tipoMedia } from '../lab/media';

const ICONE = { video: Film, foto: ImageIcon, audio: Music, pdf: FileText };
const scacchi = 'bg-[repeating-conic-gradient(#1b292f_0_25%,#223037_0_50%)] bg-[length:22px_22px]';

/** Il file aperto, grande. */
export function Media({ path, v }: { path: string; v?: number }) {
  const t = tipoMedia(path), [guasto, setGuasto] = useState(false), [vera, setVera] = useState(false), [misura, setMisura] = useState(''), src = indirizzo(path, v), nome = path.split('/').at(-1) ?? '';
  if (guasto) return <div className="grid h-full place-items-center p-6 text-center"><div><p className="text-[17px] font-semibold text-slate-100">Non riesco ad aprirlo</p><p className="mt-1 max-w-[44ch] text-slate-400">Il file è rotto, oppure il browser non conosce questo formato. Puoi sempre scaricarlo.</p></div></div>;
  if (t === 'video') return <div className="grid h-full place-items-center bg-black"><video key={src} src={src} controls autoPlay playsInline aria-label={nome} onError={() => setGuasto(true)} className="max-h-full max-w-full" /></div>;
  if (t === 'audio') return <div className="grid h-full place-items-center p-6"><div className="w-full max-w-xl text-center"><Music className="mx-auto h-14 w-14 text-sky-400" strokeWidth={1.3} aria-hidden /><p className="mb-6 mt-4 font-voce text-[24px] leading-tight text-slate-50">{nome}</p><audio key={src} src={src} controls autoPlay aria-label={nome} onError={() => setGuasto(true)} className="w-full" /></div></div>;
  if (t === 'pdf') return <iframe key={src} title={nome} src={src} className="h-full w-full bg-white" />;
  return <div className={`relative h-full overflow-auto ${scacchi} ${vera ? '' : 'grid place-items-center'}`}><img key={src} src={src} alt={nome} title={vera ? 'Adatta alla finestra' : 'Vedi a grandezza vera'} onClick={() => setVera((x) => !x)} onLoad={(e) => setMisura(`${e.currentTarget.naturalWidth} × ${e.currentTarget.naturalHeight}`)} onError={() => setGuasto(true)} className={vera ? 'max-w-none cursor-zoom-out' : 'max-h-full max-w-full cursor-zoom-in object-contain'} />{misura && <span className="pointer-events-none fixed bottom-24 left-1/2 -translate-x-1/2 rounded bg-black/70 px-2 py-0.5 text-[12px] tabular-nums text-white">{misura}</span>}</div>;
}
/** L'anteprima piccola: un fotogramma vero, l'immagine, o l'icona di ciò che è. */
export function Miniatura({ path, v }: { path: string; v?: number }) {
  const t = tipoMedia(path), [guasto, setGuasto] = useState(false), I = t ? ICONE[t] : FileText;
  if (guasto || !t || t === 'audio' || t === 'pdf') return <span className="grid h-full w-full place-items-center bg-slate-900"><I className={`h-9 w-9 ${t === 'audio' ? 'text-sky-400' : 'text-slate-500'}`} strokeWidth={1.4} aria-hidden /></span>;
  if (t === 'foto') return <span className={`block h-full w-full ${scacchi}`}><img src={indirizzo(path, v)} alt="" loading="lazy" onError={() => setGuasto(true)} className="h-full w-full object-cover" /></span>;
  return <span className="relative block h-full w-full bg-black"><video src={`${indirizzo(path, v)}#t=1.5`} muted playsInline preload="metadata" onError={() => setGuasto(true)} className="h-full w-full object-cover" /><span className="absolute inset-0 grid place-items-center"><span className="grid h-11 w-11 place-items-center rounded-md bg-black/65 text-white"><Play className="ml-0.5 h-5 w-5 fill-current" aria-hidden /></span></span></span>;
}

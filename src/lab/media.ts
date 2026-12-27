/** Tutto ciò che si guarda o si ascolta, invece di leggersi. */
export type TipoMedia = 'video' | 'foto' | 'audio' | 'pdf';
export const tipoMedia = (p: string): TipoMedia | null => (/\.(mp4|webm|mov|m4v|mkv|ogv)$/i.test(p) ? 'video' : /\.(png|jpe?g|webp|gif|svg|avif|bmp|ico)$/i.test(p) ? 'foto' : /\.(mp3|wav|m4a|ogg|oga|opus|flac|aac)$/i.test(p) ? 'audio' : /\.pdf$/i.test(p) ? 'pdf' : null);
export const indirizzo = (p: string, v = 0) => `/stanza/${p.split('/').map(encodeURIComponent).join('/')}${v ? `?v=${Math.round(v)}` : ''}`;
export const pesa = (n = 0) => (n >= 1e9 ? `${(n / 1e9).toFixed(1)} GB` : n >= 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1000))} KB`).replace('.', ',');

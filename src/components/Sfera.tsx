/** Orb in piccolo: una perla con la sua luce. Quando lavora, la luce respira. */
export function Sfera({ misura = 28, attiva, colore = '#8fb4ff' }: { misura?: number; attiva?: boolean; colore?: string }) {
  return (
    <span aria-hidden className="relative inline-block shrink-0 rounded-full" style={{ width: misura, height: misura }}>
      <span className={`absolute rounded-full ${attiva ? 'respira' : 'opacity-60'}`} style={{ inset: -misura * 0.16, background: `radial-gradient(circle, color-mix(in oklab, ${colore} 62%, transparent) 0%, transparent 70%)` }} />
      <span className="absolute inset-0 rounded-full" style={{ background: `radial-gradient(circle at 34% 28%, #fff 0 22%, #f1f4fb 42%, color-mix(in oklab, ${colore} 72%, #dfe6f4) 80%, ${colore} 100%)`, boxShadow: 'inset 0 -1px 3px rgb(40 60 120 / .22), 0 1px 2px rgb(0 0 0 / .18)' }} />
    </span>
  );
}

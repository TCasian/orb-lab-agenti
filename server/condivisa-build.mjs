// Prepara la pagina condivisa: tutto il codice in un file solo, senza server dietro. Gira a parte: mentre lavora l'isola non si ferma.
// uso: node server/condivisa-build.mjs <file da scrivere> [pagina di partenza]
import fs from 'fs'; import path from 'path'; import { build } from 'vite'; import tailwindcss from '@tailwindcss/vite';
const radice = path.resolve(import.meta.dirname, '..'), uscita = path.resolve(process.argv[2]);
const r = await build({ root: radice, configFile: false, logLevel: 'error', publicDir: false, plugins: [tailwindcss()], build: { write: false, minify: true, cssCodeSplit: false, assetsInlineLimit: 1e8, modulePreload: false, target: 'es2022', rollupOptions: { input: path.join(radice, process.argv[3] ?? 'src/condivisa.tsx'), output: { format: 'iife', inlineDynamicImports: true } } } });
const l = (Array.isArray(r) ? r : [r]).flatMap((x) => x.output), js = l.filter((x) => x.type === 'chunk').map((x) => x.code).join('\n'), css = l.filter((x) => x.type === 'asset' && x.fileName.endsWith('.css')).map((x) => String(x.source)).join('\n');
if (!js || !css) throw new Error('manca qualcosa nella pagina');
const pagina = `<!doctype html>
<html lang="it" data-tema="scuro"><head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" /><meta name="robots" content="noindex" /><title>%TITOLO%</title>
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin /><link href="https://fonts.googleapis.com/css2?family=Barlow:wght@400;500;600;700&family=Barlow+Semi+Condensed:wght@500;600;700&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet" />
<style>${css.replace(/<\/style/gi, '<\\/style')}</style></head><body><div id="root"></div>
<script type="application/json" id="dati">%DATI%</script>
<script>${js.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--')}</script></body></html>`;
// La vetrina va su siti di altri: niente font presi da fuori, chi la guarda non deve contattare nessuno.
const finale = process.argv[3] ? pagina.replace(/<link [^>]*fonts\.g[^>]*>/g, '') : pagina;
fs.mkdirSync(path.dirname(uscita), { recursive: true }); fs.writeFileSync(`${uscita}.nuovo`, finale); fs.renameSync(`${uscita}.nuovo`, uscita);

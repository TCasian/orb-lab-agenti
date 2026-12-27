/**
 * Guardia per gli script Node di Orb, caricata prima dello script con --import.
 *
 * I file li chiude Node stesso (--permission: solo la stanza e la sua cartella temporanea,
 * niente altri programmi, niente moduli nativi). Qui si chiude la rete di casa: senza questo,
 * uno script potrebbe chiamare Orb su localhost e approvarsi le richieste da solo.
 */
import net from 'node:net';
import dgram from 'node:dgram';
import dns from 'node:dns';

const privati = new net.BlockList();
for (const [ip, bit] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['224.0.0.0', 3]]) privati.addSubnet(ip, bit, 'ipv4');
for (const [ip, bit] of [['::', 127], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8], ['64:ff9b::', 96]]) privati.addSubnet(ip, bit, 'ipv6');
const privato = (ip) => {
  const m = ip.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i);
  if (m) return privati.check(m[1], 'ipv4');
  if (/^::ffff:/i.test(ip)) return true;
  return privati.check(ip, net.isIP(ip) === 6 ? 'ipv6' : 'ipv4');
};
const no = (cosa) => Object.assign(new Error(`GUARDIA: ${cosa}`), { code: 'ERR_GUARDIA' });
const cerca = dns.lookup;
/** Si controlla l'indirizzo vero a cui ci si sta collegando, non il nome: un nome può puntare a casa. */
const lookupSicura = (host, opzioni, fine) => {
  if (typeof opzioni === 'function') { fine = opzioni; opzioni = {}; }
  cerca(host, opzioni, (e, indirizzo, famiglia) => {
    if (e) return fine(e);
    const tutti = Array.isArray(indirizzo) ? indirizzo.map((x) => x.address) : [indirizzo];
    if (tutti.some(privato)) return fine(no(`rete locale non accessibile: ${host}`));
    fine(null, indirizzo, famiglia);
  });
};
const collega = net.Socket.prototype.connect;
const sicura = function (...a) {
  let arg = Array.isArray(a[0]) ? a[0] : a;
  let o = arg[0];
  const fine = arg.find((x) => typeof x === 'function');
  if (typeof o !== 'object' || o === null) o = /^\d+$/.test(String(o)) ? { port: Number(o), host: typeof arg[1] === 'string' ? arg[1] : 'localhost' } : { path: String(o) };
  if (o.path) throw no('socket locale non permesso');
  const host = String(o.host ?? 'localhost').replace(/^\[|\]$/g, '');
  if (net.isIP(host) ? privato(host) : /(^|\.)localhost$|\.local$/i.test(host)) throw no(`rete locale non accessibile: ${host}`);
  return collega.call(this, { ...o, host, lookup: lookupSicura }, ...(fine ? [fine] : []));
};
Object.defineProperty(net.Socket.prototype, 'connect', { value: sicura, writable: false, configurable: false });
for (const n of ['send', 'connect']) Object.defineProperty(dgram.Socket.prototype, n, { value() { throw no('UDP non permesso'); }, writable: false, configurable: false });
Object.defineProperty(net.Server.prototype, 'listen', { value() { throw no('non puoi aprire un server: per provare una pagina usa lo strumento Browser con il suo percorso'); }, writable: false, configurable: false });
Object.defineProperty(process, 'binding', { value() { throw no('accesso interno non permesso'); }, writable: false, configurable: false });

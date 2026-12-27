"""Guardia per gli script Python di Orb.

Uso: python guardia.py script.py   (cartella di lavoro = la stanza)

Installa un audit hook, che uno script non puo' togliere, e poi esegue lo script.
Lo script puo':
  - leggere e scrivere nella stanza e in una cartella temporanea tutta sua;
  - leggere Python e le sue librerie;
  - usare internet.
Non puo':
  - leggere o elencare il resto del disco (.env, chiave del portafoglio, documenti);
  - avviare altri programmi;
  - parlare con questo computer o con la rete di casa (quindi neanche con Orb).

E' una barriera seria ma non una cassaforte: chi conosce bene Windows e ctypes
potrebbe aggirarla. Per questo restano anche l'approvazione dell'Architetto e la
finestra di conferma dei pagamenti.
"""
import os
import sys


def _installa():
    import ipaddress
    import site
    import socket
    import tempfile

    norm = lambda p: os.path.normcase(os.path.realpath(p))
    stanza = norm(os.getcwd())
    temp = norm(tempfile.gettempdir())
    qui = norm(os.path.dirname(os.path.abspath(__file__)))
    librerie = {norm(sys.prefix), norm(sys.base_prefix), norm(sys.exec_prefix)}
    librerie |= {norm(p) for p in sys.path if p and norm(p) != qui}
    try:
        librerie.add(norm(site.getusersitepackages()))
    except Exception:
        pass
    if os.name == 'nt':
        librerie.add(norm(os.path.join(os.environ.get('SYSTEMROOT', r'C:\Windows'), 'Fonts')))
    else:
        librerie |= {'/usr', '/etc/ssl', '/etc/resolv.conf', '/etc/hosts', '/dev'}
    # Le librerie approvate dall'Architetto: si leggono, ma nessuno script le puo' cambiare.
    pacchetti = os.path.join(stanza, '.pacchetti')
    librerie.add(pacchetti)
    # Il progetto non diventa mai leggibile, nemmeno se finisse tra le librerie.
    progetto = os.path.dirname(stanza)
    librerie = {p for p in librerie if p != progetto and not progetto.startswith(p + os.sep)}
    coppia = getattr(socket, '_fallback_socketpair', None)
    coppia = getattr(coppia, '__code__', None)

    def dentro(p, radici):
        return any(p == r or p.startswith(r + os.sep) for r in radici)

    def no(cosa):
        raise PermissionError(f'GUARDIA: {cosa}')

    def controlla(p, scrive):
        if isinstance(p, int) or p is None:
            return
        testo = os.fsdecode(p)
        if testo.lower() in ('nul', os.devnull.lower()):
            return
        vero = norm(testo)
        if scrive and dentro(vero, (pacchetti,)):
            no('le librerie installate non si modificano')
        if dentro(vero, (stanza, temp)):
            return
        if not scrive and dentro(vero, librerie):
            return
        no(f"{'scrittura' if scrive else 'lettura'} fuori dalla stanza: {testo}")

    def privato(host):
        h = os.fsdecode(host).strip('[]').lower().split('%')[0]
        if h == '' or h == 'localhost' or h.endswith('.localhost') or h.endswith('.local'):
            return True
        try:
            ip = ipaddress.ip_address(h)
        except ValueError:
            try:
                ip = ipaddress.ip_address(socket.gethostbyname(h))
            except (OSError, ValueError):
                return False
        ip = getattr(ip, 'ipv4_mapped', None) or ip
        return not ip.is_global

    scritture = os.O_WRONLY | os.O_RDWR | os.O_CREAT | os.O_TRUNC | os.O_APPEND
    programmi = ('subprocess.Popen', 'os.system', 'os.exec', 'os.spawn', 'os.posix_spawn', 'os.startfile',
                 'os.startfile/2', 'os.fork', 'os.forkpty', '_winapi.CreateProcess', 'pty.spawn')
    un_percorso = ('os.remove', 'os.rmdir', 'os.mkdir', 'os.chmod', 'os.truncate', 'os.utime', 'shutil.rmtree', 'sqlite3.connect')
    due_percorsi = ('os.rename', 'os.link', 'os.symlink')
    registro = ('winreg.SetValue', 'winreg.CreateKey', 'winreg.DeleteKey', 'winreg.DeleteValue', 'winreg.SaveKey', 'winreg.LoadKey')

    def hook(evento, args):
        if evento == 'open':
            p, modo, flag = args
            scrive = any(c in modo for c in 'wax+') if isinstance(modo, str) else bool((flag or 0) & scritture)
            controlla(p, scrive)
        elif evento in ('os.listdir', 'os.scandir'):
            # Anche i soli nomi dei file dicono molto: fuori non si guarda.
            controlla(args[0] if args and args[0] is not None else '.', False)
        elif evento in programmi:
            no('non puoi avviare altri programmi')
        elif evento in un_percorso:
            if evento == 'sqlite3.connect' and os.fsdecode(args[0]).startswith(':memory:'):
                return
            controlla(args[0], True)
        elif evento in due_percorsi:
            controlla(args[0], True)
            controlla(args[1], True)
        elif evento in registro:
            no('registro di Windows non modificabile')
        elif evento in ('socket.connect', 'socket.sendto', 'socket.sendmsg'):
            indirizzo = args[1]
            if not isinstance(indirizzo, tuple):
                if indirizzo is None:
                    return
                no('socket locale non permesso')
            if privato(indirizzo[0]):
                # asyncio si crea una coppia di socket interna: e' l'unica eccezione.
                if coppia is not None and sys._getframe(1).f_code is coppia:
                    return
                no(f'rete locale non accessibile: {indirizzo[0]}')
        elif evento == 'import':
            # Codice nativo scritto o scaricato nella stanza aggirerebbe tutto il resto.
            dove = args[1]
            if dove and not dentro(norm(os.fsdecode(dove)), librerie):
                no(f'modulo compilato non permesso: {args[0]}')
        elif evento == 'ctypes.dlopen':
            nome = args[0]
            if nome and not dentro(norm(os.fsdecode(nome)), librerie):
                no(f'libreria di sistema non permessa: {nome}')

    sys.addaudithook(hook)


def main():
    import runpy
    script = os.path.abspath(sys.argv[1])
    sys.argv = sys.argv[1:]
    # Precarico qui cio' che le librerie comuni aprono al volo.
    import ctypes  # noqa: F401
    import mimetypes
    mimetypes.init()
    pacchetti = os.path.join(os.getcwd(), '.pacchetti')
    if os.path.isdir(pacchetti):
        sys.path.append(pacchetti)
    _installa()
    sys.path[0] = os.path.dirname(script)
    # Si importa per nome cio' che sta in stanza (strumenti.monta, monta): dopo _installa, quindi le regole non cambiano.
    sys.path += [os.getcwd(), os.path.join(os.getcwd(), 'strumenti')]
    runpy.run_path(script, run_name='__main__')


main()

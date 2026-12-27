"""Monta un video senza avviare ffmpeg: qui gli script non possono lanciare altri programmi, PyAV fa tutto da dentro.

    import sys; sys.path.append('strumenti')
    from monta import durata, monta

    monta([('a.png', 4), ('b.png', 6)], 'fuori.mp4', voce='voce.mp3')
    durata('voce.mp3')          # secondi

scene: lista di (immagine, secondi). L'immagine è un file, un'immagine Pillow, oppure una funzione f(t) che dà
       l'immagine Pillow del momento t (da 0 a 1): così si fanno le animazioni.
voce:  un file audio, oppure una lista di file messi in fila (una voce per scena).
musica: facoltativa, sotto alla voce. Il video dura quanto le scene, o quanto la voce se è più lunga.
"""
import av
import numpy as np
from PIL import Image

RATE = 44100


def durata(file):
    with av.open(file) as c:
        if c.duration:
            return c.duration / av.time_base
        return sum(f.samples for f in c.decode(audio=0)) / c.streams.audio[0].rate


def _audio(file):
    r = av.AudioResampler(format='fltp', layout='stereo', rate=RATE)
    pezzi = []
    with av.open(file) as c:
        for f in c.decode(audio=0):
            pezzi += [x.to_ndarray() for x in r.resample(f)]
        pezzi += [x.to_ndarray() for x in r.resample(None)]
    return np.concatenate(pezzi, axis=1) if pezzi else np.zeros((2, 1), 'float32')


def _adatta(im, w, h):
    im = im.convert('RGB')
    if im.size == (w, h):
        return im
    k = max(w / im.width, h / im.height)
    im = im.resize((max(w, round(im.width * k)), max(h, round(im.height * k))), Image.LANCZOS)
    x, y = (im.width - w) // 2, (im.height - h) // 2
    return im.crop((x, y, x + w, y + h))


def monta(scene, uscita, voce=None, musica=None, larghezza=1280, altezza=720, fps=25, zoom=0.06, dissolvenza=0.4, volume_musica=0.12):
    w, h = larghezza // 2 * 2, altezza // 2 * 2
    if not scene:
        raise ValueError('servono delle scene: [(immagine, secondi), ...]')
    voci = [voce] if isinstance(voce, str) else list(voce or [])
    suono = np.concatenate([_audio(v) for v in voci], axis=1) if voci else None
    scene = [(s, float(t)) for s, t in scene]
    totale = sum(t for _, t in scene)
    if suono is not None and suono.shape[1] / RATE > totale:  # mai tagliare la voce: si allunga l'ultima scena
        scene[-1] = (scene[-1][0], scene[-1][1] + suono.shape[1] / RATE - totale + 0.4)
        totale = sum(t for _, t in scene)
    campioni = int(totale * RATE)
    if suono is not None or musica:
        mix = np.zeros((2, campioni), 'float32')
        if suono is not None:
            mix[:, :suono.shape[1]] += suono[:, :campioni]
        if musica:
            m = _audio(musica)
            m = np.tile(m, (1, campioni // m.shape[1] + 1))[:, :campioni] * volume_musica
            coda = min(campioni, RATE * 2)
            m[:, -coda:] *= np.linspace(1, 0, coda)
            mix += m
        suono = np.clip(mix, -1, 1).astype('float32')

    with av.open(uscita, 'w', options={'movflags': '+faststart'}) as c:
        v = c.add_stream('libx264', rate=fps)
        v.width, v.height, v.pix_fmt = w, h, 'yuv420p'
        v.options = {'crf': '20', 'preset': 'veryfast'}
        a = c.add_stream('aac', rate=RATE) if suono is not None else None
        if a:
            a.layout = 'stereo'
        prima, n = None, 0
        for s, secondi in scene:
            anima = s if callable(s) else None
            base = None if anima else _adatta(Image.open(s) if isinstance(s, str) else s, w, h)
            quanti = max(1, round(secondi * fps))
            for i in range(quanti):
                t = i / max(1, quanti - 1)
                if anima:
                    im = _adatta(anima(t), w, h)
                elif zoom:
                    z = 1 + zoom * t
                    cw, ch = w / z, h / z
                    im = base.resize((w, h), Image.BILINEAR, box=((w - cw) / 2, (h - ch) / 2, (w + cw) / 2, (h + ch) / 2))
                else:
                    im = base
                if prima is not None and dissolvenza and i < dissolvenza * fps:
                    im = Image.blend(prima, im, (i + 1) / (dissolvenza * fps + 1))
                f = av.VideoFrame.from_image(im)
                f.pts = n
                n += 1
                for p in v.encode(f):
                    c.mux(p)
            prima = im
        for p in v.encode():
            c.mux(p)
        if a:
            for i in range(0, suono.shape[1], 1024):
                f = av.AudioFrame.from_ndarray(np.ascontiguousarray(suono[:, i:i + 1024]), format='fltp', layout='stereo')
                f.sample_rate, f.pts = RATE, i
                for p in a.encode(f):
                    c.mux(p)
            for p in a.encode():
                c.mux(p)
    return durata(uscita)

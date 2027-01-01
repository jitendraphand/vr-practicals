# Records the narration with Kokoro, an open voice model (Apache 2.0). It runs on GitHub: see .github/workflows/narration.yml.
#   python scripts/narration/record.py src/practicals/friction/narration.en.json out/
# Afterwards every clip is transcribed by a second model and compared with the script. A line with a wrong or lost word is said again a little differently.
import json
import pathlib
import re
import subprocess
import sys

import numpy as np
import soundfile as sf
from kokoro import KPipeline

SCRIPT, OUT = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2])
# The Indian voice, chosen by the teacher from three samples.
VOICE, SPEED, RATE = 'hf_alpha', 0.92, 24000
# Letters are written out the way a teacher says them. Indian and British voices use British sounds.
SAY = {
    'a': {'{mu}': '[mew](/mjˈu/)', '{theta}': '[theta](/θˈATə/)'},
    'b': {'{mu}': '[mew](/mjˈuː/)', '{theta}': '[theta](/θˈiːtə/)'},
}
PLAIN = {'{mu}': 'mew', '{theta}': 'theta'}
OUT.mkdir(parents=True, exist_ok=True)
pipes = {k: KPipeline(lang_code=k, repo_id='hexgrad/Kokoro-82M') for k in 'ab'}


# Said again in these ways, in turn, until the second model hears every word of the script.
SPEEDS = [SPEED, 0.95, 0.9, 0.98, 0.87]
BALL = [None, 'bˈɔl', 'bˈɒːl', 'bˈɑːl']
MEW = [None, 'mjˈu', 'mjˈuːʰ', 'mjuː']
# The moment of the slip cannot wait for a slow sentence.
QUICK = {'slipped': 1.06, 'race2': 0.9}
# Words that this voice blurs when they are left to the dictionary.
CLEAR = {'b': {'Lower it': '[Lower](/lˈQəɹ/) it', 'What stopped it': 'What [stopped](/stˈɒpt/) [it](/ˈɪt/)'}, 'a': {}}


def speak(text, voice=VOICE, speed=SPEED, mew=None, ball=None):
    accent = 'b' if voice[0] in 'bh' else 'a'
    for k, v in (SAY[accent] | ({'{mu}': f'[mew](/{mew}/)'} if mew else {}) | CLEAR[accent]).items():
        text = text.replace(k, v)
    if ball:
        text = re.sub(r'\b([Bb]all)\b(?!\')', lambda m: f'[{m[1]}](/{ball}/)', text)
        text = re.sub(r'\bballs\b', f'[balls](/{ball}z/)', text)
    # A breath between sentences keeps a soft voice easy to follow.
    parts = re.split(r'(?<=[.!?])\s+', text)
    out, heard = [np.zeros(int(RATE * 0.04))], []
    for i, p in enumerate(parts):
        for r in pipes[accent](p, voice=voice, speed=speed):
            a = r.audio.numpy()
            loud = np.flatnonzero(np.abs(a) > 0.002)
            # The breath of a K or a P comes before the voice, so a little quiet is kept in front.
            a = a[max(0, loud[0] - 1200) : loud[-1] + 2400] if len(loud) else a
            n = min(240, len(a) // 4)
            a[:n] *= np.linspace(0, 1, n)
            a[-n:] *= np.linspace(1, 0, n)
            out.append(a)
            heard.append(r.phonemes)
        if i < len(parts) - 1:
            out.append(np.zeros(int(RATE * 0.2)))
    return np.concatenate(out + [np.zeros(int(RATE * 0.08))]), ' '.join(heard)


def save(name, audio, folder=OUT, bits='40k'):
    folder.mkdir(parents=True, exist_ok=True)
    wav = folder / f'{name}.wav'
    sf.write(wav, audio, RATE)
    # Even loudness across clips, and a gentle softening of the sharpest sounds.
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', wav, '-af', 'loudnorm=I=-19:TP=-2:LRA=7,highshelf=f=6500:g=-2.5', '-ar', str(RATE), '-ac', '1', '-b:a', bits, '-map_metadata', '-1', folder / f'{name}.mp3'], check=True)
    wav.unlink()


from faster_whisper import WhisperModel  # noqa: E402

ears = WhisperModel('small.en', device='cpu', compute_type='int8')
ONES = {'mu': 'mew', 'centre': 'center', '50': 'fifty', '100': 'one hundred', '5': 'five', '6': 'six', '5%': 'five percent', '1': 'one', '2': 'two', '3': 'three', '10': 'ten', '0.2': 'zero point two', '0.8': 'zero point eight', '0.05': 'zero point zero five', 'airplanes': 'aeroplanes', 'questlearn': 'quest learn', '4': 'four', 'i': 'i'}


def words(t):
    t = t.lower().replace('%', ' percent').replace('-', ' ')
    t = t.replace('0.05', 'zero point zero five').replace('0.2', 'zero point two').replace('0.8', 'zero point eight').replace('’', "'")
    t = re.sub(r"[^a-z0-9' ]", ' ', t)
    out = ' '.join(ONES.get(w, w) for w in t.split())
    # Words that sound the same are the same to a listener.
    for a, b in {'brake': 'break', 'pull back': 'pullback', "ball's": 'balls', 'write': 'right'}.items():
        out = out.replace(a, b)
    return out.replace('setup', 'set up').split()


def listen(name):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', OUT / f'{name}.mp3', '-f', 'f32le', '-ac', '1', '-ar', '16000', '-'], check=True, capture_output=True).stdout
    # No hints are given, so that this is an honest listen.
    segs, _ = ears.transcribe(np.frombuffer(raw, np.float32), beam_size=5, word_timestamps=True)
    segs = list(segs)
    return ' '.join(s.text.strip() for s in segs), [[w.word.strip(), round(float(w.start), 2)] for s in segs for w in s.words]


lines = json.loads(SCRIPT.read_text())
# Lines that were recorded before and have not changed are kept as they are.
NOTES = OUT.parent / f'report-{OUT.name}.json'
old = json.loads(NOTES.read_text()) if NOTES.exists() else {}
report = {}
for name, text in lines.items():
    kept = old.get(name)
    if kept and kept['text'] == text and kept['same'] and kept.get('voice') == VOICE and (OUT / f'{name}.mp3').exists():
        report[name] = kept
        continue
    plain = text
    for k, v in PLAIN.items():
        plain = plain.replace(k, v)
    takes = [(QUICK.get(name, s) + (s - SPEED if name in QUICK else 0), m, b) for m in (MEW if '{mu}' in text else [None]) for b in (BALL if 'ball' in text else [None]) for s in SPEEDS]
    tried = []
    for speed, mew, ball in takes:
        audio, phonemes = speak(text, speed=speed, mew=mew, ball=ball)
        save(name, audio)
        heard, times = listen(name)
        tried.append(heard)
        if words(heard) == words(plain):
            break
    same = words(heard) == words(plain)
    if not same:
        # None was perfect, so the usual way of saying it stays, and a person should listen.
        audio, phonemes = speak(text, speed=takes[0][0])
        save(name, audio)
    report[name] = {'text': text, 'voice': VOICE, 'phonemes': phonemes, 'seconds': round(len(audio) / RATE, 2), 'speed': round(speed, 2), 'mew': mew, 'heard': heard, 'same': same, 'tried': tried, 'times': times}
    print('ok  ' if same else 'LOOK', name, len(tried), report[name]['seconds'], '|', heard, flush=True)

NOTES.write_text(json.dumps(report, indent=1, ensure_ascii=False))
print(sum(not r['same'] for r in report.values()), 'of', len(report), 'need a look;', round(sum(r['seconds'] for r in report.values())), 'seconds in all')


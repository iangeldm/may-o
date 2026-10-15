"""
Entrena el modelo de openWakeWord para «Hey Mayo» (public/voice/hey_mayo.onnx).

El escritorio corre tres modelos en cada trozo de 80 ms
(src/libs/audio/wake-word.ts): el melspectrograma y el embedding de
openWakeWord (iguales para cualquier palabra) y este clasificador, que mira
los últimos 16 embeddings (~1,3 s) y dice si ahí terminó «Mayo».

Solo datos libres (May-O es MIT):
  - Voz sintética de Piper (MIT; voces con licencias abiertas): las voces en
    español y las 904 personas de en_US-libritts_r leyendo con fonemas del
    español (espeak «es»). Dicen «Mayo», «Hey Mayo»… y también palabras
    parecidas y frases cualquiera (negativos).
  - Multilingual LibriSpeech en español (CC BY 4.0): horas de voz real que no
    dice «Mayo» (negativos).
  - Para medir (no para entrenar): el validation_set_features.npy de
    openWakeWord (~11 h).

Uso (ver README.md): python train.py --piper <piper.exe>
Cada paso guarda lo suyo en --work y se salta si ya está hecho.
"""

from __future__ import annotations

import argparse
import json
import math
import random
import shutil
import subprocess
import sys
import urllib.request
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
DESKTOP = HERE.parent.parent
SR = 16_000

OWW = "https://github.com/dscripka/openWakeWord/releases/download/v0.5.1"
OWW_VALIDATION = "https://huggingface.co/datasets/davidscripka/openwakeword_features/resolve/main/validation_set_features.npy"
PIPER_VOICES = "https://huggingface.co/rhasspy/piper-voices/resolve/main"
MLS = "https://huggingface.co/datasets/facebook/multilingual_librispeech/resolve/main/spanish"
MLS_TRAIN = ["train-00000-of-00030.parquet", "9_hours-00000-of-00001.parquet"]
MLS_TEST = "test-00000-of-00001.parquet"
# LibriSpeech (CC BY 4.0): la voz real en inglés.
LIBRISPEECH = "https://huggingface.co/datasets/openslr/librispeech_asr/resolve/main/clean"
LS_TRAIN = "train.100/0000.parquet"
LS_TEXTS = "validation/0000.parquet"
LS_TEST = "test/0000.parquet"

# (voz, hablantes, ¿se guarda para medir?). Solo voces con datos sin
# condiciones (CC0, dominio público, CC BY, Apache): es_AR-daniela no (CC BY-SA).
VOICES = [
    ("es/es_ES/davefx/medium/es_ES-davefx-medium", 1, False),
    ("es/es_ES/sharvard/medium/es_ES-sharvard-medium", 2, False),
    ("es/es_ES/carlfm/x_low/es_ES-carlfm-x_low", 1, False),
    ("es/es_ES/mls_10246/low/es_ES-mls_10246-low", 1, False),
    ("es/es_ES/mls_9972/low/es_ES-mls_9972-low", 1, False),
    ("es/es_MX/ald/medium/es_MX-ald-medium", 1, False),
    ("es/es_MX/claude/high/es_MX-claude-high", 1, True),
    ("en/en_US/libritts_r/medium/en_US-libritts_r-medium", 904, False),
]
# De libritts, estas personas no se usan para entrenar: miden.
LIBRITTS_TEST_FROM = 820

# El nombre se dice «Mayo» en español y «May-O» (/meɪ.oʊ/) en inglés: las 904
# personas de libritts lo dicen de las dos formas (fonemas de cada idioma).
WAKE_PREFIXES = {
    "es": ["", "Hey ", "Hey, ", "Oye ", "Oye, ", "Eh ", "Ey ", "Hola ", "Ei "],
    "en": ["", "Hey ", "Hey, ", "Hi ", "Hi, ", "Okay ", "Yo ", "Hello "],
}
# «en-alt»: otras formas de escribirlo para que espeak lo diga de corrido, como
# una persona («May-O» suelto sonaba a «May. O.»). Cuentan como inglés.
WAKE_PREFIXES["en-alt"] = WAKE_PREFIXES["en"]
WAKE_NAME = {"es": ["Mayo"], "en": ["May-O"], "en-alt": ["Mayo", "May oh", "Mayoh"]}
WAKE_ENDINGS = {
    "es": [("", "."), ("", ","), ("¡", "!"), ("¿", "?"), ("", "...")],
    "en": [("", "."), ("", ","), ("", "!"), ("", "?"), ("", "...")],
}
WAKE_ENDINGS["en-alt"] = WAKE_ENDINGS["en"]

# En inglés «mayo» (la salsa) no va: se pronuncia igual que «May-O».
CONFUSABLES_EN = [
    "Mayor", "May I", "Maybe", "Mayday", "Mario", "Ohio", "Rodeo", "Radio",
    "Video", "Patio", "Cameo", "Meow", "Hey Leo", "Hey you", "Hey man",
    "Hi mom", "Okay Google", "Hey Siri", "Alexa", "Hey Jarvis", "My oh my",
    "May", "Matt", "Mateo", "Hey Mia", "Make it", "Mail", "Hello", "Okay",
    "Hey there", "Hi there", "Hey, how are you?", "Oh no", "Amazing",
]
# Suenan parecido y no deben despertarlo. «Mallo» no: con yeísmo suena igual.
CONFUSABLES = [
    "Mayor", "Maya", "Rayo", "Bayo", "Payo", "Mamá", "Mario", "Mateo",
    "Mayonesa", "Mayoría", "Mayordomo", "Fallo", "Calló", "Mañana", "Malo",
    "Mago", "Meollo", "Amigo", "Mano", "Mayra", "Gallo", "Rayos", "Hay algo",
    "Hey amigo", "Oye mamá", "Hey mano", "Hola Mario", "Ey Maya", "Oye Mateo",
    "Eh malo", "Hey Mayra", "El mayor", "Ahí voy", "Oye, Rayo",
    "Hola, mamá", "Ay, mi madre", "Hey Siri", "Oye Siri", "Alexa", "Ok Google",
    "Hey Jarvis", "Medio", "Marzo", "Martes", "Mojo", "Majo", "Maíz", "Mía",
    "Hey, ¿cómo estás?", "Oye, mira", "Eh, oye", "Hola", "Bueno", "Vale",
]
# Pedidos sin el nombre: no despiertan, pero siguen a «Mayo,» en los positivos.
COMMANDS = [
    "abre Spotify", "¿qué hora es?", "pon música", "cierra la ventana",
    "busca el clima de mañana", "apaga la pantalla", "lee mis correos",
    "recuérdame llamar a mi mamá", "sube el volumen", "¿cómo estás?",
    "abre la carpeta de descargas", "toma una captura", "para", "gracias",
    "escribe un mensaje a Laura", "¿qué tengo hoy en el calendario?",
]
COMMANDS_EN = [
    "open Spotify", "what time is it?", "play some music", "close the window",
    "what's the weather tomorrow?", "turn off the screen", "read my email",
    "remind me to call mom", "turn up the volume", "how are you?",
    "open the downloads folder", "take a screenshot", "stop", "thanks",
    "send a message to Laura", "what's on my calendar today?",
]
TEXTS = {
    "es": {"confusable": CONFUSABLES, "command": COMMANDS},
    "en": {"confusable": CONFUSABLES_EN, "command": COMMANDS_EN},
}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("--piper", default=str(DESKTOP / "vendor" / "piper" / ("piper.exe" if sys.platform == "win32" else "piper")))
    parser.add_argument("--work", default=str(HERE / ".work"))
    parser.add_argument("--out", default=str(DESKTOP / "public" / "voice" / "hey_mayo.onnx"))
    parser.add_argument("--steps", type=int, default=40_000)
    parser.add_argument("--seed", type=int, default=7)
    parser.add_argument("--jobs", type=int, default=6)
    parser.add_argument("--from-step", choices=["download", "synth", "features", "train"], default="download")
    parser.add_argument("--until", choices=["download", "synth", "features", "train"], default="train")
    args = parser.parse_args()

    random.seed(args.seed)
    np.random.seed(args.seed)
    work = Path(args.work)
    work.mkdir(parents=True, exist_ok=True)
    order = ["download", "synth", "features", "train"]
    steps = order[order.index(args.from_step) : order.index(args.until) + 1]
    if "download" in steps:
        download(work)
    if "synth" in steps:
        synthesize(work, Path(args.piper), args.jobs)
    if "features" in steps:
        build_features(work, args.jobs)
    if "train" in steps:
        train(work, Path(args.out), args.steps)


# --- 1. Descargas -----------------------------------------------------------


def fetch(url: str, to: Path) -> Path:
    if to.exists():
        return to
    to.parent.mkdir(parents=True, exist_ok=True)
    print(f"  bajando {url}")
    partial = to.with_suffix(to.suffix + ".part")
    with urllib.request.urlopen(url) as response, open(partial, "wb") as file:
        shutil.copyfileobj(response, file, 1 << 20)
    partial.replace(to)
    return to


def download(work: Path) -> None:
    print("1. Descargas")
    jobs = [(f"{OWW}/{name}", work / "oww" / name) for name in ("melspectrogram.onnx", "embedding_model.onnx")]
    jobs.append((OWW_VALIDATION, work / "oww" / "validation_set_features.npy"))
    for voice, _, _ in VOICES:
        name = voice.split("/")[-1]
        jobs.append((f"{PIPER_VOICES}/{voice}.onnx", work / "voices" / f"{name}.onnx"))
        jobs.append((f"{PIPER_VOICES}/{voice}.onnx.json", work / "voices" / f"{name}.onnx.json"))
    for name in [*MLS_TRAIN, MLS_TEST]:
        jobs.append((f"{MLS}/{name}", work / "mls" / name))
    for name in (LS_TRAIN, LS_TEXTS, LS_TEST):
        jobs.append((f"{LIBRISPEECH}/{name}", work / "librispeech" / name.replace("/", "-")))
    with ThreadPoolExecutor(4) as pool:
        list(pool.map(lambda job: fetch(*job), jobs))
    # libritts con la fonetización del español: misma voz, otro idioma.
    config = json.loads((work / "voices" / "en_US-libritts_r-medium.onnx.json").read_text("utf-8"))
    config["espeak"]["voice"] = "es"
    (work / "voices" / "libritts-es.onnx.json").write_text(json.dumps(config), "utf-8")


# --- 2. Voz sintética -------------------------------------------------------


def voice_runs(work: Path):
    """(modelo, config, nombre, hablante, ¿para medir?, idioma) de cada voz/persona."""
    for voice, speakers, held in VOICES:
        name = voice.split("/")[-1]
        model = work / "voices" / f"{name}.onnx"
        if speakers == 1:
            yield model, model.with_suffix(".onnx.json"), name, None, held, "es"
        elif name.startswith("en_US-libritts"):
            config = work / "voices" / "libritts-es.onnx.json"
            for speaker in range(speakers):
                yield model, config, f"libritts-{speaker}", speaker, speaker >= LIBRITTS_TEST_FROM, "es"
        else:
            for speaker in range(speakers):
                yield model, model.with_suffix(".onnx.json"), f"{name}-{speaker}", speaker, held, "es"
    # Al final (no cambia el orden de lo ya sintetizado): libritts en inglés.
    for voice, speakers, _ in VOICES:
        name = voice.split("/")[-1]
        if name.startswith("en_US-libritts"):
            model = work / "voices" / f"{name}.onnx"
            for speaker in range(speakers):
                yield model, model.with_suffix(".onnx.json"), f"libritts-en-{speaker}", speaker, speaker >= LIBRITTS_TEST_FROM, "en"
            # Más «May-O» en inglés, dicho de corrido (solo positivos).
            for speaker in range(speakers):
                yield model, model.with_suffix(".onnx.json"), f"libritts-enb-{speaker}", speaker, speaker >= LIBRITTS_TEST_FROM, "en-alt"


def wake_texts(language: str) -> list[str]:
    said = lambda name, prefix: name.lower() if prefix and language == "es" else name  # noqa: E731
    return [
        f"{open_}{prefix}{said(name, prefix)}{close}"
        for name in WAKE_NAME[language]
        for prefix in WAKE_PREFIXES[language]
        for open_, close in WAKE_ENDINGS[language]
    ]


def transcripts(path: Path, column: str, count: int, rng: random.Random | None = None) -> list[str]:
    """Frases cualquiera para que las voces sintéticas digan algo que no es el nombre."""
    import pyarrow.parquet as pq

    table = pq.read_table(path, columns=[column])
    texts = [text.lower().capitalize() for text in table.column(column).to_pylist() if not mentions_name(text) and 20 < len(text) < 160]
    (rng or random).shuffle(texts)
    return texts[:count]


def mentions_name(text: str) -> bool:
    lower = text.lower()
    return "mayo" in lower or "may-o" in lower or "may o" in lower


def synthesize(work: Path, piper: Path, jobs: int) -> None:
    print("2. Voz sintética (Piper)")
    if not piper.exists():
        sys.exit(f"No encontré Piper en {piper} (corre `node scripts/prepare-voice.mjs`).")
    runs = list(voice_runs(work))
    generic = {
        "es": transcripts(work / "mls" / MLS_TRAIN[1], "transcript", 1500),
        # Con su propio azar: así lo que ya se sintetizó en español sale igual.
        "en": transcripts(work / "librispeech" / LS_TEXTS.replace("/", "-"), "text", 1500, random.Random(11)),
    }
    plan: dict[tuple, list[dict]] = {}
    manifest = work / "clips" / "manifest.jsonl"
    manifest.parent.mkdir(parents=True, exist_ok=True)
    previous = [json.loads(line) for line in manifest.read_text("utf-8").splitlines()] if manifest.exists() else []
    # Lo ya hecho se cuenta por (tipo, voz): sumar voces o cambiar las listas
    # de frases no vuelve a sintetizar lo que ya está.
    pending = Counter((item["kind"], item["voice"]) for item in previous)
    next_index = 1 + max((int(Path(item["path"]).stem) for item in previous), default=-1)

    def add(kind: str, run, text: str, scale: float, noise: float) -> None:
        nonlocal next_index
        model, config, name, speaker, held, language = run
        if pending[(kind, name)] > 0:
            pending[(kind, name)] -= 1
            return
        key = (str(model), str(config), scale, noise)
        out = work / "clips" / kind / f"{next_index:06d}.wav"
        next_index += 1
        plan.setdefault(key, []).append({"kind": kind, "text": text, "voice": name, "speaker": speaker, "held": held, "language": language.split("-")[0], "path": str(out)})

    for run in runs:
        language = run[5]
        if language == "en-alt":
            # Solo el nombre: los negativos en inglés ya los dicen esas mismas voces.
            scale, noise = random.uniform(0.8, 1.3), random.uniform(0.4, 0.9)
            for text in random.sample(wake_texts(language), 6):
                add("wake", run, text, scale, noise)
            continue
        wake, texts = wake_texts(language), TEXTS[language]
        many = run[3] is None or not run[2].startswith("libritts")
        # Una voz sola dice todo con varias velocidades; libritts, un poco cada persona.
        scales = [(0.8, 0.5), (1.0, 0.667), (1.25, 0.8)] if many else [(random.uniform(0.8, 1.3), random.uniform(0.4, 0.9))]
        for scale, noise in scales:
            for text in (wake if many else random.sample(wake, 6)):
                add("wake", run, text, scale, noise)
            for text in (texts["confusable"] if many else random.sample(texts["confusable"], 5)):
                add("confusable", run, f"{text}.", scale, noise)
            for text in (texts["command"] if many else random.sample(texts["command"], 2)):
                add("command", run, f"{text[0].upper()}{text[1:]}", scale, noise)
            for text in random.sample(generic[language], 40 if many else 2):
                add("generic", run, text, scale, noise)

    todo = list(plan.items())
    total = sum(len(items) for _, items in todo)
    print(f"  {total} frases por sintetizar ({len(previous)} ya estaban)")

    def run_piper(job) -> list[dict]:
        (model, config, scale, noise), items = job
        for item in items:
            Path(item["path"]).parent.mkdir(parents=True, exist_ok=True)
        lines = "".join(json.dumps({"text": item["text"], "output_file": item["path"], **({"speaker_id": item["speaker"]} if item["speaker"] is not None else {})}, ensure_ascii=False) + "\n" for item in items)
        subprocess.run(
            [str(piper), "--model", model, "--config", config, "--json-input", "--quiet", "--length_scale", f"{scale:.3f}", "--noise_scale", f"{noise:.3f}", "--noise_w", "0.8"],
            input=lines.encode("utf-8"),
            check=True,
            cwd=piper.parent,
        )
        return [item for item in items if Path(item["path"]).exists()]

    finished = 0
    with ThreadPoolExecutor(jobs) as pool, open(manifest, "a", encoding="utf-8") as out:
        for items in pool.map(run_piper, todo):
            for item in items:
                out.write(json.dumps(item, ensure_ascii=False) + "\n")
            out.flush()
            finished += len(items)
            print(f"\r  {finished}/{total}", end="", flush=True)
    print()


# --- 3. Embeddings ----------------------------------------------------------


class Features:
    """Los dos modelos de openWakeWord, como en src/libs/audio/wake-word.ts."""

    def __init__(self, work: Path, threads: int = 4):
        import onnxruntime as ort

        options = ort.SessionOptions()
        options.intra_op_num_threads = threads
        self.mel = ort.InferenceSession(str(work / "oww" / "melspectrogram.onnx"), options, providers=["CPUExecutionProvider"])
        self.embedding = ort.InferenceSession(str(work / "oww" / "embedding_model.onnx"), options, providers=["CPUExecutionProvider"])

    def mels(self, audio: np.ndarray) -> np.ndarray:
        x = (audio * 32767).astype(np.float32)[None]
        spec = self.mel.run(None, {"input": x})[0].squeeze()
        return spec / 10 + 2

    def embeddings(self, audio: np.ndarray) -> np.ndarray:
        """Un embedding cada 80 ms; el i-ésimo termina en (76 + 8i) × 10 ms."""
        mel = self.mels(audio)
        starts = range(0, mel.shape[0] - 76 + 1, 8)
        windows = np.stack([mel[start : start + 76] for start in starts])[..., None].astype(np.float32)
        out = [self.embedding.run(None, {"input_1": windows[i : i + 256]})[0] for i in range(0, len(windows), 256)]
        return np.concatenate(out).reshape(-1, 96)


def read_wav(path: str) -> np.ndarray:
    import soundfile as sf
    from scipy.signal import resample_poly

    audio, rate = sf.read(path, dtype="float32", always_2d=False)
    if audio.ndim > 1:
        audio = audio.mean(axis=1)
    if rate != SR:
        divisor = math.gcd(rate, SR)
        audio = resample_poly(audio, SR // divisor, rate // divisor).astype(np.float32)
    return audio


def trim(audio: np.ndarray) -> np.ndarray:
    """Quita el silencio de los bordes (para saber dónde termina la palabra)."""
    frame = 160
    energy = np.array([np.sqrt(np.mean(audio[i : i + frame] ** 2)) for i in range(0, max(len(audio) - frame, 1), frame)])
    voiced = np.where(energy > max(energy.max() * 0.05, 1e-4))[0]
    if len(voiced) == 0:
        return audio
    return audio[max(voiced[0] - 2, 0) * frame : (voiced[-1] + 2) * frame]


class Augment:
    """Micrófono, cuarto y ruido distintos en cada ejemplo."""

    def __init__(self, babble: list[np.ndarray]):
        self.babble = babble

    def noise(self, length: int) -> np.ndarray:
        white = np.random.randn(length).astype(np.float32)
        color = random.choice(["white", "pink", "brown"])
        if color == "white":
            return white
        spectrum = np.fft.rfft(white)
        freqs = np.maximum(np.fft.rfftfreq(length), 1 / length)
        spectrum /= np.sqrt(freqs) if color == "pink" else freqs
        out = np.fft.irfft(spectrum, length).astype(np.float32)
        return out / (np.std(out) + 1e-8)

    def background(self, length: int) -> np.ndarray:
        """Lo que suena alrededor: ruido suave y, a veces, gente hablando lejos."""
        out = self.noise(length) * 10 ** (random.uniform(-70, -40) / 20)
        if self.babble and random.random() < 0.35:
            out += self.speech(length) * 10 ** (random.uniform(-40, -22) / 20)
        return out

    def speech(self, length: int) -> np.ndarray:
        source = random.choice(self.babble)
        if len(source) < length:
            source = np.tile(source, length // len(source) + 1)
        start = random.randint(0, len(source) - length)
        piece = source[start : start + length]
        return piece / (np.sqrt(np.mean(piece**2)) + 1e-8)

    def __call__(self, audio: np.ndarray) -> np.ndarray:
        from scipy.signal import butter, fftconvolve, sosfilt

        out = audio.astype(np.float32)
        if random.random() < 0.5:
            rt60 = random.uniform(0.15, 0.7)
            n = int(rt60 * SR)
            ir = np.random.randn(n) * np.exp(-6.9 * np.arange(n) / n)
            ir[0] = random.uniform(2, 6)
            out = fftconvolve(out, ir / np.abs(ir).sum() * 3)[: len(out)].astype(np.float32)
        if random.random() < 0.7:
            low, high = random.uniform(60, 300), random.uniform(3400, 7800)
            out = sosfilt(butter(2, [low, high], "bandpass", fs=SR, output="sos"), out).astype(np.float32)
        rms = np.sqrt(np.mean(out**2)) + 1e-8
        if random.random() < 0.8:
            snr = random.uniform(3, 30)
            noise = self.noise(len(out)) if random.random() < 0.6 or not self.babble else self.speech(len(out))
            out = out + noise * rms / 10 ** (snr / 20)
        out = out / (np.abs(out).max() + 1e-8) * 10 ** (random.uniform(-30, -1) / 20)
        return out.astype(np.float32)


def real_speech(path: Path, limit: int, skip: int = 0):
    """Las grabaciones de un archivo de MLS o LibriSpeech, de a una (no caben todas en memoria)."""
    import io

    import pyarrow.parquet as pq
    import soundfile as sf

    file = pq.ParquetFile(path)
    column = "transcript" if "transcript" in file.schema_arrow.names else "text"
    seen = 0
    for batch in file.iter_batches(batch_size=64, columns=["audio", column]):
        for row, text in zip(batch.column("audio").to_pylist(), batch.column(column).to_pylist()):
            if mentions_name(text):
                continue
            seen += 1
            if seen <= skip:
                continue
            if seen > skip + limit:
                return
            audio, rate = sf.read(io.BytesIO(row["bytes"]), dtype="float32")
            if rate == SR:
                yield audio


def windows_ending(emb: np.ndarray, end_s: float, jitter: list[int]) -> list[np.ndarray]:
    """Las ventanas de 16 embeddings que terminan justo después de `end_s`."""
    last = math.ceil((end_s * 100 - 76) / 8)
    out = []
    for shift in jitter:
        stop = last + shift + 1
        if stop - 16 >= 0 and stop <= len(emb):
            out.append(emb[stop - 16 : stop])
    return out


def all_windows(emb: np.ndarray, stride: int) -> list[np.ndarray]:
    return [emb[i : i + 16] for i in range(0, len(emb) - 16 + 1, stride)]


# Cada proceso de `build_features` tiene sus modelos y su ruido (ver `_start_worker`).
_WORKER: dict = {}
# Grabaciones reales por tarea: cada proceso lee las suyas del parquet.
REAL_CHUNK = 100


def _start_worker(work: Path, babble: list[np.ndarray], commands: list[np.ndarray], seed: int) -> None:
    import os

    random.seed(seed + os.getpid())
    np.random.seed((seed + os.getpid()) % 2**32)
    _WORKER.update(features=Features(work, threads=2), augment=Augment(babble), commands=commands)


def _scene(clip: np.ndarray, follow: bool) -> tuple[np.ndarray, float]:
    """Silencio o ruido, la frase, y a veces un pedido después («Mayo, abre…»)."""
    augment, commands = _WORKER["augment"], _WORKER["commands"]
    pre = int(random.uniform(2.2, 3.0) * SR)
    gap = int(random.uniform(0.05, 0.3) * SR)
    after = random.choice(commands) if follow and commands else np.zeros(int(random.uniform(0.2, 0.8) * SR), np.float32)
    audio = np.concatenate([np.zeros(pre, np.float32), clip, np.zeros(gap, np.float32), after])
    audio = audio + augment.background(len(audio))
    return augment(audio), (pre + len(clip)) / SR


def _synthetic(item: dict) -> list[tuple[str, np.ndarray]]:
    """Las ventanas de una frase sintética, con el conjunto al que van."""
    features = _WORKER["features"]
    clip = trim(read_wav(item["path"]))
    positive = item["kind"] == "wake"
    repeats = (3 if positive else 1) if not item["held"] else 2
    out = []
    for _ in range(repeats):
        audio, end = _scene(clip, positive and random.random() < 0.5)
        emb = features.embeddings(audio).astype(np.float16)
        target = ("pos" if positive else "neg") + ("_test" if item["held"] else "")
        if positive and item["held"]:
            # Los positivos de prueba, por idioma: «Mayo» (es) y «May-O» (en).
            target += f"_{item.get('language', 'es')}"
        if positive:
            windows = windows_ending(emb, end, [random.choice([0, 1, 2])] if item["held"] else [0, 1, 2])
        else:
            windows = windows_ending(emb, end, [0, 1, 2, 4]) + all_windows(emb, 4)
        out.extend((target, window) for window in windows)
    return out


def _real(task: tuple[str, int, bool]) -> list[np.ndarray]:
    """Negativos de voz real: un pedazo del parquet, a veces con ruido y eco."""
    path, skip, augmented = task
    features, augment = _WORKER["features"], _WORKER["augment"]
    out = []
    for audio in real_speech(Path(path), limit=REAL_CHUNK, skip=skip):
        if augmented and random.random() < 0.5:
            audio = augment(audio)
        out.extend(all_windows(features.embeddings(audio).astype(np.float16), 4))
    return out


def _stream(task: tuple[str, int]) -> list[np.ndarray]:
    """Grabaciones completas para medir falsas alarmas por hora."""
    path, skip = task
    return [_WORKER["features"].embeddings(audio).astype(np.float16) for audio in real_speech(Path(path), limit=REAL_CHUNK, skip=skip)]


def _noise(_: int) -> list[np.ndarray]:
    """Ruido solo (ventilador, calle, nada)."""
    augment = _WORKER["augment"]
    audio = augment(augment.background(int(random.uniform(3, 8) * SR)))
    return all_windows(_WORKER["features"].embeddings(audio).astype(np.float16), 4)


def build_features(work: Path, jobs: int) -> None:
    from concurrent.futures import ProcessPoolExecutor

    print("3. Embeddings")
    out = work / "features"
    out.mkdir(exist_ok=True)
    items = [json.loads(line) for line in (work / "clips" / "manifest.jsonl").read_text("utf-8").splitlines()]
    # Las que ya no están en la lista (sacadas por sonar igual que «Mayo»).
    confusables = {f"{text}." for text in [*CONFUSABLES, *CONFUSABLES_EN]}
    items = [item for item in items if item["kind"] != "confusable" or item["text"] in confusables]
    voices = {voice.split("/")[-1] for voice, _, _ in VOICES}
    items = [item for item in items if item["voice"].startswith("libritts") or item["voice"].rsplit("-", 1)[0] in voices or item["voice"] in voices]
    librispeech = lambda name: str(work / "librispeech" / name.replace("/", "-"))  # noqa: E731
    mls = lambda name: str(work / "mls" / name)  # noqa: E731
    # Unas grabaciones reales hacen de «gente hablando lejos»; las siguientes, de negativos.
    babble = [*real_speech(Path(mls(MLS_TRAIN[0])), limit=200), *real_speech(Path(librispeech(LS_TRAIN)), limit=150)]
    commands = [trim(read_wav(item["path"])) for item in items if item["kind"] == "command" and not item["held"]]
    commands = random.sample(commands, min(len(commands), 1500))

    sets: dict[str, list[np.ndarray]] = {"pos": [], "pos_test_es": [], "pos_test_en": [], "neg": [], "neg_test": []}
    real_tasks = [(mls(MLS_TRAIN[0]), 200 + i, True) for i in range(0, 3000, REAL_CHUNK)]
    real_tasks += [(librispeech(LS_TRAIN), 150 + i, True) for i in range(0, 2500, REAL_CHUNK)]
    test_tasks = {name: [(path, i) for i in range(0, 2500, REAL_CHUNK)] for name, path in (("mls_test", mls(MLS_TEST)), ("librispeech_test", librispeech(LS_TEST)))}

    with ProcessPoolExecutor(jobs, initializer=_start_worker, initargs=(work, babble, commands, random.randint(0, 10**6))) as pool:
        for count, windows in enumerate(pool.map(_synthetic, items, chunksize=32), 1):
            for target, window in windows:
                sets[target].append(window)
            if count % 500 == 0:
                print(f"\r  frases sintéticas {count}/{len(items)}", end="", flush=True)
        print()
        for count, windows in enumerate(pool.map(_real, real_tasks), 1):
            sets["neg"].extend(windows)
            print(f"\r  voz real {count * REAL_CHUNK}/{len(real_tasks) * REAL_CHUNK}", end="", flush=True)
        print()
        for windows in pool.map(_noise, range(600), chunksize=20):
            sets["neg"].extend(windows)

        for name, windows in sets.items():
            np.save(out / f"{name}.npy", np.stack(windows))
            print(f"  {name}: {len(windows)} ventanas")
        sets.clear()

        # Para medir falsas alarmas por hora: voz real que nunca se vio, completa.
        for name, tasks in test_tasks.items():
            print(f"  {name}…")
            streams = [stream for chunk in pool.map(_stream, tasks) for stream in chunk]
            np.save(out / f"{name}.npy", np.array(streams, dtype=object), allow_pickle=True)


# --- 4. Entrenar ------------------------------------------------------------


def train(work: Path, out: Path, steps: int) -> None:
    import torch
    from torch import nn

    print("4. Entrenamiento")
    device = "cuda" if torch.cuda.is_available() else "cpu"
    data = work / "features"
    # En float16 para que quepan en la GPU; cada lote se pasa a float32.
    load = lambda name: torch.from_numpy(np.load(data / f"{name}.npy")).to(device)  # noqa: E731
    pos, neg, neg_test = load("pos"), load("neg"), load("neg_test")
    pos_test = {language: load(f"pos_test_{language}") for language in ("es", "en")}
    print(f"  positivos {len(pos)}, negativos {len(neg)} ({device})")

    model = nn.Sequential(
        nn.Flatten(),
        nn.Linear(16 * 96, 128),
        nn.LayerNorm(128),
        nn.ReLU(),
        nn.Dropout(0.2),
        nn.Linear(128, 128),
        nn.LayerNorm(128),
        nn.ReLU(),
        nn.Linear(128, 1),
    ).to(device)
    optimizer = torch.optim.AdamW(model.parameters(), lr=1e-3, weight_decay=1e-2)
    schedule = torch.optim.lr_scheduler.OneCycleLR(optimizer, max_lr=1e-3, total_steps=steps)
    loss_fn = nn.BCEWithLogitsLoss(reduction="none")

    for step in range(1, steps + 1):
        model.train()
        p = pos[torch.randint(len(pos), (256,), device=device)].float()
        n = neg[torch.randint(len(neg), (1024,), device=device)].float()
        # Un poco de ruido en los embeddings: menos memoria de las voces sintéticas.
        x = torch.cat([p, n]) + torch.randn(1280, 16, 96, device=device) * 0.05
        y = torch.cat([torch.ones(256, device=device), torch.zeros(1024, device=device)])
        # Las falsas alarmas pesan cada vez más (como openWakeWord).
        weight = torch.cat([torch.ones(256, device=device), torch.full((1024,), 1 + 9 * step / steps, device=device)])
        loss = (loss_fn(model(x).squeeze(1), y) * weight).mean()
        optimizer.zero_grad()
        loss.backward()
        optimizer.step()
        schedule.step()
        if step % 5000 == 0 or step == steps:
            print(f"  paso {step}: pérdida {loss.item():.4f}")
            report(model, pos_test, neg_test, work, device, quick=step != steps)

    export(model.cpu().eval(), out)
    metrics = report(model.to(device), pos_test, neg_test, work, device, quick=False)
    # Con LF y salto final, como lo deja Prettier (el repo lo revisa).
    out.with_suffix(".json").write_text(json.dumps(metrics, indent=2) + "\n", "utf-8", newline="\n")
    print(f"  listo: {out}")


def scores(model, x, device) -> np.ndarray:
    import torch

    model.eval()
    with torch.no_grad():
        out = [torch.sigmoid(model(x[i : i + 8192].to(device).float())).squeeze(1).cpu() for i in range(0, len(x), 8192)]
    return torch.cat(out).numpy()


def false_alarms_per_hour(model, streams, device, threshold: float) -> float:
    """Activaciones (con 1 s de pausa entre una y otra) por hora de audio."""
    import torch

    alarms, frames = 0, 0
    for stream in streams:
        if len(stream) < 16:
            continue
        # De a trozos: 11 h de ventanas en float32 no caben en memoria.
        s = np.concatenate([
            scores(model, torch.from_numpy(np.lib.stride_tricks.sliding_window_view(stream[start : start + 20_015], (16, 96)).reshape(-1, 16, 96).astype(np.float32)), device)
            for start in range(0, len(stream) - 15, 20_000)
        ])
        frames += len(stream)
        cooldown = 0
        for value in s:
            cooldown -= 1
            if value >= threshold and cooldown <= 0:
                alarms += 1
                cooldown = 13
    return alarms / max(frames * 0.08 / 3600, 1e-9)


def report(model, pos_test: dict, neg_test, work: Path, device, quick: bool) -> dict:
    pos_scores = {language: scores(model, windows, device) for language, windows in pos_test.items()}
    neg_scores = scores(model, neg_test, device)
    real = {name: np.load(work / "features" / f"{name}.npy", allow_pickle=True) for name in ("mls_test", "librispeech_test")}
    metrics = {}
    for threshold in (0.1, 0.2, 0.3, 0.5):
        row = {f"recall_{language}": float((values >= threshold).mean()) for language, values in pos_scores.items()}
        row["confusables_false_rate"] = float((neg_scores >= threshold).mean())
        for name, streams in real.items():
            row[f"{name.split('_')[0]}_false_per_hour"] = false_alarms_per_hour(model, streams[:400] if quick else streams, device, threshold)
        if not quick:
            oww = np.load(work / "oww" / "validation_set_features.npy").astype(np.float32)
            row["oww_false_per_hour"] = false_alarms_per_hour(model, [oww], device, threshold)
        metrics[str(threshold)] = row
        print(f"    umbral {threshold}: " + ", ".join(f"{key} {value:.3f}" for key, value in row.items()))
    return metrics


def export(model, out: Path) -> None:
    import torch
    from torch import nn

    # El escritorio espera la probabilidad (0 a 1) en [1, 1], como los de openWakeWord.
    wrapped = nn.Sequential(model, nn.Sigmoid()).eval()
    out.parent.mkdir(parents=True, exist_ok=True)
    torch.onnx.export(wrapped, (torch.zeros(1, 16, 96),), str(out), input_names=["input"], output_names=["score"], opset_version=17, dynamo=False)


if __name__ == "__main__":
    main()

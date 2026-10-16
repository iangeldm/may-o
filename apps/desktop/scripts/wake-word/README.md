# Modelo de «Hey Mayo» / «Hey May-O» (openWakeWord)

Un solo modelo para los dos nombres: «Mayo» en español y «May-O»
(/meɪ.oʊ/) en inglés.

`public/voice/hey_mayo.onnx` es el detector ligero de la palabra de
activación. El escritorio lo corre en cada trozo de 80 ms junto con los dos
modelos base de [openWakeWord](https://github.com/dscripka/openWakeWord)
(`melspectrogram.onnx` y `embedding_model.onnx`, Apache-2.0) desde
`src/libs/audio/wake-word.ts`. Solo las frases donde «suena Mayo» pasan a
whisper, que confirma y transcribe (`libs/assistant-engine.ts`).

Por eso el umbral (`SITE.assistant.wakeModelThreshold`) es bajo: perder un
«Mayo» es peor que transcribir una frase de más.

## Volver a entrenarlo

Hace falta Python 3.12+ y, para que tarde minutos y no horas, una GPU NVIDIA.
En Windows el entorno debe ir en una ruta corta (torch no cabe en las rutas
largas de Windows).

```bash
py -m venv %LOCALAPPDATA%\mww\venv
%LOCALAPPDATA%\mww\venv\Scripts\python -m pip install numpy scipy onnxruntime onnx onnxscript pyarrow soundfile
%LOCALAPPDATA%\mww\venv\Scripts\python -m pip install torch --index-url https://download.pytorch.org/whl/cu128
node scripts/prepare-voice.mjs          # trae Piper a vendor/piper/
%LOCALAPPDATA%\mww\venv\Scripts\python scripts/wake-word/train.py
```

Pasos (cada uno guarda lo suyo en `scripts/wake-word/.work/`, ignorada por
git; `--from-step` / `--until` corren solo una parte):

> **Memoria:** `--jobs` reparte las features en procesos; cada uno carga
> unos cientos de MB de audio. Con 16 GB o menos usa `--jobs 3` o `4` y
> cierra lo pesado (con `--jobs 7` y otras apps abiertas, el sistema se
> quedó sin memoria a mitad de un entrenamiento).

1. **download** (~1,5 GB): voces de Piper, los modelos base, MLS en español y
   el `validation_set_features.npy` de openWakeWord.
2. **synth** (~1,5 h con 8 procesos): Piper dice «Mayo», «Hey Mayo», «Oye
   Mayo»… con 7 voces en español y las 904 personas de `en_US-libritts_r`
   leyendo con fonemas del español, y «May-O», «Hey May-O», «Hi May-O»…
   con esas mismas 904 personas en inglés. También palabras parecidas
   («Mayor», «Maya», «Rayo», «Maybe», «Radio»…), pedidos sueltos y frases de
   MLS y LibriSpeech (negativos). Lo ya sintetizado se cuenta por tipo y voz:
   agregar voces o frases no repite lo hecho.
3. **features**: cada frase entra en una escena (silencio o ruido, a veces
   gente hablando lejos, eco de cuarto, filtro de micrófono) y se pasa por
   los modelos base; los positivos son las ventanas que terminan justo
   después del nombre. Se suman horas de voz real de MLS (español) y
   LibriSpeech (inglés) como negativos.
4. **train**: una red pequeña (16 × 96 → 128 → 128 → 1) en la GPU; las
   falsas alarmas pesan cada vez más. Escribe `public/voice/hey_mayo.onnx` y
   `hey_mayo.json` con lo medido.

## Qué se mide

`hey_mayo.json`, por umbral:

- `recall_es` / `recall_en`: «Mayo» y «May-O» dichos por voces que no se
  usaron para entrenar (`es_MX-claude` y las personas 820+ de libritts).
- `confusables_false_rate`: palabras parecidas de esas mismas voces.
- `mls_false_per_hour` / `librispeech_false_per_hour`: activaciones por
  hora sobre voz real que no se vio (español e inglés).
- `oww_false_per_hour`: lo mismo sobre las ~11 h de openWakeWord (casi todo
  inglés).

Lo que no mide: tu voz y tu micrófono. Si cuesta despertarlo, sube la
sensibilidad o apaga «Detector ligero de «Mayo»» en Configuración →
Asistente (vuelve a revisar cada frase con whisper).

## Datos y licencias

Solo datos sin condiciones, porque May-O es MIT: Piper (MIT), las voces
entrenadas con datos CC0, de dominio público, CC BY o Apache (no las CC
BY-SA), Multilingual LibriSpeech y LibriSpeech (CC BY 4.0). El set de validación de
openWakeWord solo se usa para medir. Los modelos ya entrenados de
openWakeWord (CC BY-NC-SA) no se usan.

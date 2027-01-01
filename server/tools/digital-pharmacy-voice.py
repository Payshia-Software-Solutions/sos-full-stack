"""Records the Sinhala sentences of the Digital Pharmacy patients.

Browsers have no Sinhala voice, so each sentence is made once here and served as a small MP3.
Run it again after a new patient or a changed Sinhala sentence. Sentences that are already recorded are kept.

The voices are open models of Dialog Axiata and the University of Moratuwa (MPL-2.0):
  male    https://huggingface.co/dialoglk/SinhalaVITS-TTS-M1
  female  https://huggingface.co/dialoglk/SinhalaVITS-TTS-F1
  student https://huggingface.co/dialoglk/SinhalaVITS-TTS-M2  (the student behind the counter)
Download the .pth, the _config.json and romanizer.py of one of them into a folder. Then, with Python 3.11:
  pip install torch==2.5.1 torchaudio==2.5.1 coqui-tts==0.25.3 "transformers<4.50" click lameenc

Get the sentences of the patients with that voice, one on each line, as UTF-8:
  mysql --default-character-set=utf8mb4 -N DATABASE -e "
    SELECT greeting_si FROM dp_cases WHERE gender = 'male' UNION
    SELECT question_si FROM dp_questions q JOIN dp_cases c ON c.id = q.case_id WHERE gender = 'male' UNION
    SELECT reply_si FROM dp_question_options o JOIN dp_questions q ON q.id = o.question_id
      JOIN dp_cases c ON c.id = q.case_id WHERE gender = 'male'" > sentences.txt
  python server/tools/digital-pharmacy-voice.py male MODEL_FOLDER sentences.txt

The student says only what is in STUDENT below:
  python server/tools/digital-pharmacy-voice.py student MODEL_FOLDER
"""
import hashlib
import json
import re
import sys
from pathlib import Path

import lameenc
import numpy as np
import torch

CLIENT = Path(__file__).resolve().parents[2] / "client"
FOLDER = CLIENT / "public" / "digital-pharmacy" / "voice"
LIST = CLIENT / "src" / "lib" / "digital-pharmacy-voice.json"

# What every patient says at the till and about the time. Same words as in client/src/lib/digital-pharmacy-text.ts.
TILL = [f"මෙන්න රුපියල් {cash}ක්." for cash in (100, 500, 1000, 5000)] + [
    "බොහොම ස්තුතියි. සුබ දවසක්!",
    "ඉතුරු සල්ලි හරි නැහැ. කරුණාකරලා නැවත ගණන් කරන්න.",
    "මම මුදලින් ගෙවන්නම්.",
    "මම කාඩ් එකෙන් ගෙවන්නම්.",
    "තව ගොඩක් වෙලා යයිද?",
    "දැන් ගොඩක් වෙලා ගියා. මට තවත් ඉන්න වෙලාවක් නැහැ. මම යනවා.",
]
# What the student says. Same words as in client/src/lib/digital-pharmacy-text.ts.
STUDENT = [f"ස්තුතියි {who}. කරදර වෙන්න එපා. මම මේක බලලා ඔබේ බෙහෙත් ටික ගන්නම්. පොඩ්ඩක් ඉන්න." for who in ("මහත්තයා", "නෝනා")] + [
    "ඔබේ බෙහෙත් ලෑස්තියි. ගන්න විදිහ මම පැහැදිලි කරන්නම්.",
    "ඔබේ බිල ලෑස්තියි. ඔබ ගෙවන්නේ මුදලින්ද, කාඩ් එකෙන්ද?",
    "බොහොම ස්තුතියි.",
    "ආවාට ස්තුතියි. ඉක්මනට සනීප වෙන්න!",
]
# The model reads letters only
NUMBERS = {"100ක්": "සීයක්", "500ක්": "පන්සීයක්", "1000ක්": "දාහක්", "5000ක්": "පන්දාහක්"}


def spoken(text):
    text = re.sub(r"\d+ක්", lambda found: NUMBERS[found.group()], text)
    if re.search(r"\d", text):
        raise ValueError(f"Write this number in words in NUMBERS: {text}")
    return text


def trimmed(wave, rate):
    """Without the silence at both ends, and as loud as the other sentences"""
    loud = np.flatnonzero(np.abs(wave) > 0.01 * np.abs(wave).max())
    edge = int(rate * 0.06)
    wave = wave[max(0, loud[0] - edge): loud[-1] + 2 * edge]
    level = np.sqrt(np.mean(wave ** 2))
    return np.clip(wave * min(0.11 / level, 0.97 / np.abs(wave).max()), -1, 1)


def main(speaker, model, sentences=None):
    from TTS.utils.synthesizer import Synthesizer
    sys.path.insert(0, model)
    from romanizer import sinhala_to_roman

    model = Path(model)
    voice = Synthesizer(tts_checkpoint=str(next(model.glob("*.pth"))), tts_config_path=str(next(model.glob("*_config.json"))))
    rate = voice.output_sample_rate
    made = json.loads(LIST.read_text(encoding="utf-8"))
    made.setdefault(speaker, {})
    FOLDER.mkdir(parents=True, exist_ok=True)
    if speaker == "student":
        texts = STUDENT
    else:
        texts = [line.strip() for line in Path(sentences).read_text(encoding="utf-8").splitlines() if line.strip()] + TILL
    for text in dict.fromkeys(texts):
        name = f"{speaker}-{hashlib.sha1(text.encode()).hexdigest()[:10]}.mp3"
        if made[speaker].get(text) == name and (FOLDER / name).exists():
            continue
        torch.manual_seed(7)
        # Each sentence on its own, with a short breath between them
        parts = re.findall(r"[^.?!]+[.?!]*", spoken(text))
        pause = np.zeros(int(rate * 0.28), dtype=np.float32)
        waves = [trimmed(np.asarray(voice.tts(sinhala_to_roman(part.strip()), split_sentences=False), dtype=np.float32), rate) for part in parts if part.strip()]
        wave = np.concatenate([piece for one in waves for piece in (one, pause)][:-1])
        encoder = lameenc.Encoder()
        encoder.set_bit_rate(56)
        encoder.set_in_sample_rate(rate)
        encoder.set_channels(1)
        encoder.set_quality(2)
        (FOLDER / name).write_bytes(encoder.encode((wave * 32767).astype("<i2").tobytes()) + encoder.flush())
        made[speaker][text] = name
        print(name, f"{len(wave) / rate:.1f}s", flush=True)
    LIST.write_text(json.dumps(made, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main(*sys.argv[1:4])

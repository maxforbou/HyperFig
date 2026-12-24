#!/usr/bin/env python3
"""Synthesize independent tutorial cues with one loaded Piper voice."""
import argparse
import json
import wave
from pathlib import Path

from piper import PiperVoice
from piper_tts.config import SynthesisConfig

parser = argparse.ArgumentParser()
parser.add_argument('--model', required=True)
parser.add_argument('--config', required=True)
parser.add_argument('--plan', required=True)
parser.add_argument('--length-scale', type=float, default=1.0)
args = parser.parse_args()

plan = json.loads(Path(args.plan).read_text())
voice = PiperVoice.load(args.model, args.config)
config = SynthesisConfig(length_scale=args.length_scale, sentence_silence=0.0)
durations = {}
for scene in plan:
    for cue in scene['cues']:
        destination = Path(cue['audio'])
        destination.parent.mkdir(parents=True, exist_ok=True)
        if not destination.exists():
            with wave.open(str(destination), 'wb') as wav_file:
                voice.synthesize_wav(cue['text'], wav_file, syn_config=config)
        with wave.open(str(destination), 'rb') as wav_file:
            durations[cue['key']] = wav_file.getnframes() / wav_file.getframerate()
        print(f"{cue['key']}: {durations[cue['key']]:.3f} s", flush=True)
Path(args.plan).with_name('durations.json').write_text(json.dumps(durations, indent=2) + '\n')

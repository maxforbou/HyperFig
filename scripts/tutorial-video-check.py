#!/usr/bin/env python3
"""Numeric startup/ending checks for the tutorial recording; never displays images."""
import argparse
import json
import subprocess
from pathlib import Path

import numpy as np
from PIL import Image

parser = argparse.ArgumentParser()
parser.add_argument('mode', choices=['start', 'endpoints'])
parser.add_argument('--video', required=True)
parser.add_argument('--work', required=True)
args = parser.parse_args()
work = Path(args.work)
work.mkdir(parents=True, exist_ok=True)
for old in work.glob('check-*.png'):
    old.unlink()


def frames(video, start=None, duration=None):
    command = ['ffmpeg', '-v', 'error', '-y']
    if start is not None:
        command += ['-ss', str(start)]
    command += ['-i', str(video)]
    if duration is not None:
        command += ['-t', str(duration)]
    command += ['-vf', 'fps=30,scale=160:90', str(work / 'check-%03d.png')]
    subprocess.run(command, check=True)
    return sorted(work.glob('check-*.png'))


def stats(file):
    rgb = np.asarray(Image.open(file).convert('RGB'), dtype=np.uint8)
    dark = np.any(rgb < 235, axis=2)
    ys, xs = np.where(dark)
    coverage = [0.0, 0.0]
    if len(xs):
        coverage = [float((xs.max() - xs.min() + 1) / dark.shape[1]), float((ys.max() - ys.min() + 1) / dark.shape[0])]
    return {'mean': float(rgb.mean()), 'darkFraction': float(dark.mean()), 'coverage': coverage}


if args.mode == 'start':
    files = frames(args.video, duration=2)
    values = [stats(file) for file in files]
    start = None
    for index, value in enumerate(values):
        loaded = value['darkFraction'] >= 0.06 and min(value['coverage']) >= 0.85
        next_loaded = index + 1 < len(values) and values[index + 1]['darkFraction'] >= 0.05 and min(values[index + 1]['coverage']) >= 0.85
        if loaded and (index + 1 >= len(values) or next_loaded):
            start = index / 30
            break
    if start is None:
        raise SystemExit('No loaded app frame found in the first two seconds: ' + json.dumps(values))
    print(json.dumps({'start': start, 'frame': values[int(round(start * 30))]}))
else:
    duration = float(subprocess.check_output([
        'ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of',
        'default=noprint_wrappers=1:nokey=1', str(args.video)
    ], text=True).strip())
    first_files = frames(args.video, duration=1 / 30)
    first = stats(first_files[0])
    for file in first_files:
        file.unlink()
    last_files = frames(args.video, start=max(0, duration - 0.5), duration=0.5)
    if not last_files:
        raise SystemExit('No frames decoded from the final half-second')
    last = stats(last_files[-1])
    result = {'duration': duration, 'first': first, 'last': last}
    result['ok'] = first['darkFraction'] >= 0.06 and min(first['coverage']) >= 0.85 and last['darkFraction'] >= 0.06 and min(last['coverage']) >= 0.80
    print(json.dumps(result))
    if not result['ok']:
        raise SystemExit(2)

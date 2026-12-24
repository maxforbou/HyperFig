#!/usr/bin/env python3
"""Build timestamped tutorial contact sheets and visual evidence."""
import argparse
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

parser = argparse.ArgumentParser()
parser.add_argument('--root', required=True)
args = parser.parse_args()
root = Path(args.root)
out = root / 'results/round144c-prep'
work = root / '.scratch/tutorial-c'
timing = json.loads((work / 'timing.json').read_text())
frames = sorted((out / 'frames').glob('t-*.png'))
sheets = out / 'sheets'
sheets.mkdir(parents=True, exist_ok=True)
for old in sheets.glob('sheet-*'):
    old.unlink()
try:
    font = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 20)
except OSError:
    font = ImageFont.load_default()


def scene_at(seconds):
    for scene in timing:
        if scene['start'] <= seconds < scene['end']:
            return scene
    return timing[-1]


def evidence_at(seconds):
    scene = scene_at(seconds)
    cues = scene['cues']
    if seconds < cues[0]['start']:
        return scene, cues[0], '(no narration — scene lead-in)', True
    cue = cues[-1]
    for candidate in cues:
        if candidate['start'] <= seconds:
            cue = candidate
        else:
            break
    if seconds > cues[-1]['end']:
        return scene, cue, '(no narration — finished figure)', True
    narration = cue['text'] if seconds <= cue['end'] else '(brief pause) ' + cue['text']
    visual = cue.get('visual') or {}
    ready = visual.get('ready', float('inf'))
    yes = bool(visual.get('ok')) and seconds + 0.5 >= ready
    return scene, cue, narration, yes


def unchanged(first, second):
    a = np.asarray(first.convert('RGB'), dtype=np.int16)
    b = np.asarray(second.convert('RGB'), dtype=np.int16)
    difference = np.abs(a - b)
    return float(difference.mean()) < 0.02 and float((difference > 2).mean()) < 0.001


scene_metrics = []
for scene in timing:
    longest = longest_narrated = current = 0
    times = [t for t in range(int(np.ceil(scene['start'])), int(scene['end']) + 1) if 0 <= t < len(frames)]
    for first, second in zip(times, times[1:]):
        with Image.open(frames[first]) as a, Image.open(frames[second]) as b:
            if unchanged(a, b):
                current += 1
                longest = max(longest, current)
                midpoint = second - 0.5
                if any(cue['start'] <= midpoint <= cue['end'] for cue in scene['cues']):
                    longest_narrated = max(longest_narrated, current)
            else:
                current = 0
    scene_metrics.append({
        'id': scene['id'],
        'longestUnchanged': float(longest),
        'longestNarratedUnchanged': float(longest_narrated),
    })

records = []
sheet_names = []
total = timing[-1]['end']
for sheet_index, first_time in enumerate(range(0, int(total) + 1, 24), 1):
    times = [seconds for seconds in range(first_time, min(first_time + 24, int(total) + 1), 2) if seconds < len(frames)]
    canvas = Image.new('RGB', (1440, 4 * 300), 'white')
    rows = []
    for index, seconds in enumerate(times):
        with Image.open(frames[seconds]) as frame:
            tile = frame.convert('RGB').resize((480, 270), Image.Resampling.LANCZOS)
        x, y = (index % 3) * 480, (index // 3) * 300
        canvas.paste(tile, (x, y + 30))
        draw = ImageDraw.Draw(canvas)
        stamp = f'{seconds // 60}:{seconds % 60:02d}  ({seconds}s)'
        draw.text((x + 8, y + 4), stamp, fill='black', font=font)
        scene, cue, narration, yes = evidence_at(seconds)
        visual = (cue.get('visual') or {}).get('details', cue['shot'])
        rows.append((seconds, scene['id'], narration, visual, yes))
        records.append({'time': seconds, 'scene': scene['id'], 'narration': narration, 'picture': visual, 'yes': yes})
    name = f'sheet-{sheet_index:02d}'
    canvas.save(sheets / f'{name}.jpg', quality=90, optimize=True)
    sheet_names.append(name)
    lines = [f'# {name}', '', '| Time | Scene | Narration | Picture assertion | Shows it? |', '| ---: | ---: | --- | --- | --- |']
    for seconds, scene_id, narration, visual, yes in rows:
        escape = lambda text: str(text).replace('|', '\\|')
        lines.append(f'| {seconds // 60}:{seconds % 60:02d} | {scene_id} | {escape(narration)} | {escape(visual)} | {"yes" if yes else "no"} |')
    (sheets / f'{name}.md').write_text('\n'.join(lines) + '\n')

no_count = sum(not record['yes'] for record in records)
report = {'scenes': scene_metrics, 'sheets': sheet_names, 'noCount': no_count, 'frames': records}
(out / 'visual-report.json').write_text(json.dumps(report, indent=2, ensure_ascii=False) + '\n')
print(json.dumps({'sheets': len(sheet_names), 'framesChecked': len(records), 'noCount': no_count, 'scenes': scene_metrics}, indent=2))
hold_failures = [scene for scene in scene_metrics if scene['longestNarratedUnchanged'] > 4.01 or scene['longestUnchanged'] > 6.01]
if no_count or hold_failures:
    if hold_failures:
        print('Excessive unchanged stretches:', json.dumps(hold_failures))
    raise SystemExit(2)

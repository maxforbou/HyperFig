#!/usr/bin/env python3
"""Normalize the tutorial's PDF and SVG renders to identical square pixels."""
import argparse
import json
from pathlib import Path

from PIL import Image

parser = argparse.ArgumentParser()
parser.add_argument('--pdf', required=True)
parser.add_argument('--svg', required=True)
parser.add_argument('--pdf-out', required=True)
parser.add_argument('--svg-out', required=True)
parser.add_argument('--size', type=int, default=900)
args = parser.parse_args()
outputs = {}
for kind, source, destination in [('pdf', args.pdf, args.pdf_out), ('svg', args.svg, args.svg_out)]:
    image = Image.open(source).convert('RGB')
    if abs(image.width - image.height) > 2:
        raise SystemExit(f'{kind} render is not square: {image.size}')
    image = image.resize((args.size, args.size), Image.Resampling.LANCZOS)
    image.save(destination, optimize=True)
    outputs[kind] = {'source': source, 'output': destination, 'pixels': image.size}
print(json.dumps(outputs))

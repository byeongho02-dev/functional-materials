#!/usr/bin/env python3
"""Reproduce graph coordinate conversion from an explicitly supplied public PDF.

No network, model fitting or EPC prediction. Original PDF/images stay outside git.
Requires already-installed PyMuPDF; no dependency is added to the website.
"""
import argparse
import hashlib
import json
from pathlib import Path


def axis_value(pixel, spec):
    (p0, v0), (p1, v1) = spec['anchors']
    if p0 == p1:
        raise ValueError('Distinct labelled axis anchors required')
    return round(v0 + (pixel - p0) * (v1 - v0) / (p1 - p0), spec['decimals'])


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('pdf', type=Path, help='Original public Jung & Kim PDF')
    parser.add_argument('--coordinates', type=Path, default=Path(__file__).resolve().parents[2] / 'data/benchmarks/extraction/jung2023-markers.json')
    args = parser.parse_args()
    spec = json.loads(args.coordinates.read_text())
    if hashlib.sha256(args.pdf.read_bytes()).hexdigest() != spec['pdfSHA256']:
        raise ValueError('PDF bytes differ from the reviewed version; re-review before extracting')
    import fitz
    pdf = fitz.open(args.pdf)
    result = []
    for series in spec['series']:
        image = pdf.extract_image(series['pdfImageXref'])
        if hashlib.sha256(image['image']).hexdigest() != series['imageSHA256']:
            raise ValueError('Original figure image differs: ' + series['id'])
        if [image['width'], image['height']] != series['dimensions']:
            raise ValueError('Figure dimensions differ: ' + series['id'])
        result.append({
            'seriesId': series['id'],
            'points': [dict(pixel=[x, y], x=axis_value(x, series['x']), y=axis_value(y, series['y'])) for x, y in series['points']],
            'xUnit': series['x']['unit'], 'yUnit': series['y']['unit'],
            'measurementUncertainty': None, 'kind': 'Graph-extracted value',
            'modelCoefficients': [], 'calibrationEligible': False,
        })
    print(json.dumps(result, ensure_ascii=False, indent=2))


if __name__ == '__main__':
    main()

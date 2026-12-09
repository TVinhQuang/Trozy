"""Boundary cases for local contract OCR and the physical meter input pipeline."""
import io
import sys
import unittest
import warnings
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import Mock, patch

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'src/ai'))
import paper_contract_ocr
from meter_wheels import validate_frame, wheel_cells, wheel_decode


def read_contract(raw, recognizer):
    with warnings.catch_warnings(), patch.object(Image, 'MAX_IMAGE_PIXELS'), \
            patch.object(sys, 'stdin', SimpleNamespace(buffer=io.BytesIO(raw))), \
            patch('meter_paddle.create_ocr', return_value=recognizer) as create:
        return paper_contract_ocr.run(), create.call_count


class ContractImages(unittest.TestCase):
    def test_non_image_is_rejected_before_ocr(self):
        self.assertEqual(read_contract(b'not an image', Mock()), ({'error': 'image'}, 0))

    def test_size_above_five_mebibytes_is_rejected_before_ocr(self):
        self.assertEqual(read_contract(b'x' * (5 * 1024**2 + 1), Mock()), ({'error': 'image'}, 0))

    def test_accepted_photo_returns_only_recognized_text_with_bounded_length(self):
        image = io.BytesIO()
        Image.new('RGB', (8, 8), (1, 2, 3)).save(image, 'PNG')
        recognizer = Mock()
        recognizer.predict.return_value = [{'rec_texts': ['Phòng 101', 'a' * 301] + ['line'] * 301}]
        result, calls = read_contract(image.getvalue(), recognizer)
        self.assertEqual(calls, 1)
        self.assertEqual(result['lines'][:2], ['Phòng 101', 'a' * 300])
        self.assertEqual(len(result['lines']), 300)
        self.assertEqual(recognizer.predict.call_args.kwargs['input'][0, 0].tolist(), [3, 2, 1])

    def test_no_detected_text_returns_empty_list(self):
        image = io.BytesIO()
        Image.new('RGB', (8, 8)).save(image, 'JPEG')
        recognizer = Mock()
        recognizer.predict.return_value = []
        self.assertEqual(read_contract(image.getvalue(), recognizer)[0], {'lines': []})


class MeterInputs(unittest.TestCase):
    def test_entire_row_may_touch_the_bottom_and_right_edges(self):
        validate_frame(Image.new('RGB', (24, 12)), (0, 0, 24, 12), 12)

    def test_row_must_fit_original_image_and_wheel_count(self):
        image = Image.new('RGB', (24, 12))
        for box, count in [((0, 0, 24, 12), 0), ((0, 0, 24, 12), 13),
                           ((1, 1, 2, 4), 3), ((1, 1, 25, 4), 2), ((0, 0, 0, 2), 1)]:
            with self.subTest(box=box, count=count), self.assertRaises(ValueError):
                validate_frame(image, box, count)

    def test_normalization_keeps_dark_and_light_wheels_separate(self):
        image = Image.new('RGB', (60, 30), 'black')
        image.paste('white', (30, 0, 60, 30))
        cells = wheel_cells(image, 2)
        self.assertEqual(cells.shape, (2, 48, 32))
        self.assertEqual(float(cells[0].max()), 0)
        self.assertEqual(float(cells[1].min()), 1)

    def test_incomplete_or_nonfinite_scores_do_not_produce_a_reading(self):
        for scores in (np.ones((2, 99)), np.full((1, 100), np.nan)):
            with self.assertRaises(ValueError):
                wheel_decode(scores)

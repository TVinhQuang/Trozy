"""Input and runtime safety checks for paper contracts."""
import io
import sys
import unittest
import warnings
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import Mock, patch

from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'src/ai'))
import paper_contract_ocr


def read_contract(raw, recognizer):
    with warnings.catch_warnings(), patch.object(Image, 'MAX_IMAGE_PIXELS'), \
            patch.object(sys, 'stdin', SimpleNamespace(buffer=io.BytesIO(raw))), \
            patch('paper_contract_ocr.create_ocr', return_value=recognizer) as create:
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

    def test_unsupported_image_is_rejected(self):
        image = io.BytesIO()
        Image.new('RGB', (8, 8)).save(image, 'GIF')
        self.assertEqual(read_contract(image.getvalue(), Mock()), ({'error': 'image'}, 0))

    def test_contract_reader_checks_model_and_config_before_starting(self):
        with patch.object(paper_contract_ocr, '_OCR', None), \
                patch.object(Path, 'is_file', return_value=False):
            with self.assertRaisesRegex(RuntimeError, 'model'):
                paper_contract_ocr.create_ocr()
        with patch.object(paper_contract_ocr, '_OCR', None), \
                patch.object(Path, 'is_file', return_value=True), \
                patch.object(Path, 'read_bytes', return_value=b'fixture'), \
                patch.object(paper_contract_ocr.hashlib, 'sha256') as digest:
            digest.return_value.hexdigest.side_effect = [
                paper_contract_ocr.DET_HASH, paper_contract_ocr.REC_HASH, 'bad']
            with self.assertRaisesRegex(RuntimeError, 'Cấu hình'):
                paper_contract_ocr.create_ocr()

    def test_verified_contract_reader_is_cached(self):
        factory = Mock()
        with patch.object(paper_contract_ocr, '_OCR', None), \
                patch.dict(sys.modules, paddleocr=SimpleNamespace(PaddleOCR=factory)), \
                patch.dict(paper_contract_ocr.os.environ), \
                patch.object(Path, 'is_file', return_value=True), \
                patch.object(Path, 'read_bytes', return_value=b'fixture'), \
                patch.object(paper_contract_ocr.hashlib, 'sha256') as digest:
            digest.return_value.hexdigest.side_effect = [
                paper_contract_ocr.DET_HASH, paper_contract_ocr.REC_HASH,
                *paper_contract_ocr.CONFIG_HASHES.values()]
            self.assertIs(paper_contract_ocr.create_ocr(), paper_contract_ocr.create_ocr())
            factory.assert_called_once()

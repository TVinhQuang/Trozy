"""Read a submitted paper contract in memory with project-local PaddleOCR."""
import contextlib
import io
import json
from pathlib import Path
import sys
import warnings

import os
import hashlib
root = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(root / '.runtime/paddleocr/site-packages'))
ROOT = root
RUNTIME = ROOT / '.runtime/paddleocr'
DET_HASH = '5269b6bf7ed33c30591a23a3bde495f3a71f25a6a725e48c5f65b85681be58e1'
REC_HASH = '97d8a25dfa5b2feff8ca23c87f05e41948bc04bedcdd97ac4634241a74f93036'
CONFIG_HASHES = {
    'electric/PP-OCRv6_small_det_trozy_onnx_infer/inference.yml': '193f435274bf9f0b5f71a929bbfbcf148282df7e633b34e7c373e8f44741b516',
    'electric/PP-OCRv6_small_det_trozy_onnx_infer/inference.json': '89240f689a4a77aad75ef55a8df0a15c8e1d4980a327d17e58f24bbadde5aeab',
    'electric/PP-OCRv6_small_rec_trozy_onnx_infer/inference.yml': 'ab078671bb49f06228eadccd34f1bb501e157f7a047095ffb943ba81512c77d1',
    'electric/PP-OCRv6_small_rec_trozy_onnx_infer/inference.json': 'f0bf53c853937a917affdd74467472167727f8ab0f0f7bded01c4a16c27e46e6',
}
_OCR = None


def create_ocr():
    global _OCR
    if _OCR is not None:
        return _OCR
    for name, expected in [('PP-OCRv6_small_det', DET_HASH), ('PP-OCRv6_small_rec', REC_HASH)]:
        model = (RUNTIME / 'models' / 'electric' / (name + '_trozy_onnx_infer') / 'inference.onnx').resolve()
        if not model.is_relative_to(ROOT) or not model.is_file() or hashlib.sha256(model.read_bytes()).hexdigest() != expected:
            raise RuntimeError('PaddleOCR model chưa được chuẩn bị hoặc không khớp hash.')
    for name, expected in CONFIG_HASHES.items():
        configuration = (RUNTIME / 'models' / name).resolve()
        if not configuration.is_relative_to(ROOT) or not configuration.is_file() or hashlib.sha256(configuration.read_bytes()).hexdigest() != expected:
            raise RuntimeError('Cấu hình hoặc bảng ký tự PaddleOCR không khớp hash.')
    packages = (RUNTIME / 'site-packages').resolve()
    if not packages.is_relative_to(ROOT):
        raise RuntimeError('PaddleOCR runtime phải nằm trong dự án.')
    os.environ.update({'PADDLE_PDX_CACHE_HOME': str(RUNTIME / 'cache'),
                       'PADDLE_PDX_DISABLE_MODEL_SOURCE_CHECK': 'True',
                       'PADDLEOCR_HOME': str(RUNTIME / 'cache')})
    from paddleocr import PaddleOCR
    _OCR = PaddleOCR(text_detection_model_name='PP-OCRv6_small_det',
                     text_detection_model_dir=str(RUNTIME / 'models/electric/PP-OCRv6_small_det_trozy_onnx_infer'),
                     text_recognition_model_name='PP-OCRv6_small_rec',
                     text_recognition_model_dir=str(RUNTIME / 'models/electric/PP-OCRv6_small_rec_trozy_onnx_infer'),
                     use_doc_orientation_classify=False, use_doc_unwarping=False,
                     use_textline_orientation=False, device='cpu', engine='onnxruntime',
                     engine_config={'providers': ['CPUExecutionProvider'], 'intra_op_num_threads': 2,
                                    'inter_op_num_threads': 1})
    return _OCR

def run():
    from PIL import Image, ImageOps
    Image.MAX_IMAGE_PIXELS = 16_000_000
    warnings.simplefilter('error', Image.DecompressionBombWarning)
    raw = sys.stdin.buffer.read(5 * 1024 * 1024 + 1)
    if len(raw) > 5 * 1024 * 1024:
        return {'error': 'image'}
    try:
        with Image.open(io.BytesIO(raw)) as source:
            if source.format not in ('JPEG', 'PNG', 'WEBP'):
                return {'error': 'image'}
            image = ImageOps.exif_transpose(source).convert('RGB')
    except (ValueError, OSError, Image.DecompressionBombWarning, Image.DecompressionBombError):
        return {'error': 'image'}
    import numpy as np
    with contextlib.redirect_stdout(sys.stderr):
        result = next(iter(create_ocr().predict(input=np.ascontiguousarray(np.asarray(image)[:, :, ::-1]))), {})
    return {'lines': [str(text)[:300] for text in result.get('rec_texts', [])[:300]]}

if __name__ == '__main__':
    try:
        output = run()
    except Exception:
        output = {'error': 'unavailable'}
    sys.stdout.buffer.write(json.dumps(output, ensure_ascii=False).encode('utf-8'))

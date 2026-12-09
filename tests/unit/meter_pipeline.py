"""Exercise the meter input and inference adapters with deterministic model output."""
import base64
import contextlib
import hashlib
import io
import json
import sys
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import Mock, patch

import numpy as np
from PIL import Image, ImageDraw

import meter_geometry as geometry
import meter_paddle as paddle
import meter_reader_worker as worker
import meter_wheels as wheels


def image_request(mode='locate', fmt='PNG', **options):
    stream = io.BytesIO()
    Image.new('RGB', (240, 100)).save(stream, fmt)
    return dict(protocol=1, mode=mode, utility='water',
                image=base64.b64encode(stream.getvalue()).decode()) | options


class WaterMeterInputs(unittest.TestCase):
    def test_locate_returns_source_coordinates_without_predicting_digits(self):
        window = {'corners': [[24, 10], [216, 10], [216, 80], [24, 80]], 'confidence': .95}
        detector = Mock()
        detector.detect.return_value = {'windows': [window], 'status': 'selected'}
        with patch.object(worker, '_DETECTOR', detector):
            result = worker.process_request(image_request())
        self.assertEqual(result['status'], 'selected')
        self.assertEqual(result['candidates'], [{'corners': [[.1, .1], [.9, .1], [.9, .8], [.1, .8]], 'confidence': .95}])
        self.assertNotIn('reading', result)

    def test_invalid_requests_return_a_single_machine_readable_error(self):
        for request in (None, image_request(fmt='JPEG'), image_request(utility='gas'),
                        image_request(image=''), image_request(image=None)):
            with self.subTest(request=type(request)), patch.object(sys, 'stdin', SimpleNamespace(
                    buffer=io.BytesIO(json.dumps(request).encode()))), contextlib.redirect_stdout(io.StringIO()) as output:
                worker.main()
                self.assertEqual(json.loads(output.getvalue())['code'], 'invalid_image')

    def test_model_failure_at_entry_point_preserves_manual_fallback(self):
        with patch.object(worker, 'detect', side_effect=RuntimeError('offline')), patch.object(
                sys, 'stdin', SimpleNamespace(buffer=io.BytesIO(json.dumps(image_request()).encode()))), \
                contextlib.redirect_stdout(io.StringIO()) as output:
            worker.main()
        self.assertEqual(json.loads(output.getvalue())['code'], 'unavailable')

    def test_manual_region_formats_describe_the_same_source_pixels(self):
        frame = Image.new('RGB', (240, 100))
        corners = [[40, 25], [190, 25], [190, 75], [40, 75]]
        for region in ({'polygon': corners}, {'box': [40, 25, 190, 75]},
                       dict(left=40, top=25, width=150, height=50),
                       dict(left=40, top=25, right=190, bottom=75)):
            with self.subTest(region=region):
                actual = geometry.rectify_manual(frame, region, 4)
                self.assertEqual(actual['geometry']['source_corners'], corners)
        for region in ({'width': 10}, [0, 0, -2, 30], [0, 0, 2, float('nan')]):
            with self.subTest(region=region), self.assertRaises(ValueError):
                geometry.rectify_manual(frame, region, 4)

    def test_zoom_on_a_rotated_window_maps_the_digits_back_to_the_original_photo(self):
        frame = Image.new('RGB', (240, 100))
        window = {'corners': [[80, 20], [100, 20], [100, 70], [80, 70]]}
        found = {'status': 'selected', 'selected': window, 'detections': [window]}
        crop_window = {'corners': [[2, 3], [20, 3], [20, 9], [2, 9]]}
        crop = {'status': 'selected', 'selected': crop_window, 'detections': [crop_window]}
        with patch.object(worker, 'detect', return_value=crop):
            candidates = list(worker.zoomed_candidates(frame, found))
        # Original crop bounds are x=71..109 and y=10..80. A 90-degree
        # view maps (x,y) back to (crop width - y, x) before adding the origin.
        self.assertEqual(candidates[0]['selected']['corners'][0], [106, 12])
        self.assertEqual(candidates[1]['selected']['corners'][0], [74, 78])
        self.assertEqual(candidates[2]['selected']['corners'][0], [73, 13])
        for candidate in candidates:
            self.assertEqual(candidate['selected'], candidate['detections'][0])


class WaterPhotoAgreement(unittest.TestCase):
    def automatic(self, *, second='001234', red_decimals=1, profile=None, ends=True,
                  initial_status='selected', grid=True, first_status='ready'):
        frame = Image.new('RGB', (240, 100))
        window = {'corners': [[35, 30], [195, 30], [195, 70], [35, 70]]}
        located = {'status': 'selected', 'selected': window, 'detections': [window]}
        geometry_result = {'status': 'selected', 'corners': window['corners']}
        reading = {'status': first_status, 'confidence': .95, 'reading': {'digits': '001234'},
                   'quality': {'canRead': True}, 'warnings': []}
        unclear = {'status': 'retake', 'confidence': .2, 'reading': None,
                   'quality': {'canRead': False}, 'warnings': ['Ảnh không rõ']}
        evidence = {'decimals': red_decimals}
        with contextlib.ExitStack() as stack:
            def substitute(name, **options):
                return stack.enter_context(patch.object(worker, name, **options))
            substitute('detect', return_value=located if initial_status == 'selected' else {'status': initial_status})
            substitute('_detect_in_crop', return_value=located)
            substitute('zoomed_candidates', return_value=[located])
            substitute('detected_grid', return_value=(6, geometry_result) if grid else None)
            substitute('refine_row', return_value=geometry_result)
            substitute('_get_wheel_reader', return_value=Mock())
            substitute('red_suffix', return_value=evidence)
            substitute('visible_row_ends', return_value=ends)
            reads = substitute('read_prepared', side_effect=[reading if first_status == 'ready' else unclear,
                               unclear, dict(reading, reading={'digits': second})])
            result = worker.automatic({'utility': 'water', 'profile': profile,
                'guideBox': {'left': .1, 'top': .1, 'width': .8, 'height': .8}}, frame)
            return result, reads.call_count

    def test_camera_guide_recovers_row_and_two_independent_crops_agree(self):
        result, reads = self.automatic(initial_status='no_window')
        self.assertEqual(reads, 3)
        self.assertEqual(result['status'], 'ready')
        self.assertEqual(result['profileSource'], 'image')
        self.assertEqual(result['reading'], {'digits': '001234', 'integerDigits': '00123',
            'integerValue': 123, 'fractionalDigits': '4', 'displayText': '00123.4'})
        first, second = result['waterEvidence']['observations']
        self.assertEqual(first['digits'], second['digits'])
        self.assertNotEqual(first['corners'], second['corners'])

    def test_disagreeing_crops_never_return_a_water_reading(self):
        result, reads = self.automatic(second='001224')
        self.assertEqual(reads, 3)
        self.assertEqual(result['status'], 'needs_review')
        self.assertIsNone(result['reading'])
        self.assertNotIn('waterEvidence', result)

    def test_uncertain_geometry_or_cut_off_wheels_stop_before_verification_crop(self):
        for options, expected_reads in [({'grid': False}, 0), ({'ends': False}, 2)]:
            with self.subTest(options=options):
                result, reads = self.automatic(**options)
                self.assertEqual(reads, expected_reads)
                self.assertEqual(result['status'], 'needs_review')
                self.assertIsNone(result['reading'])

    def test_saved_profile_disagreeing_with_fractional_markings_requests_review(self):
        result, reads = self.automatic(profile={'digits': 6, 'decimals': 2}, red_decimals=1)
        self.assertEqual(reads, 2)
        self.assertEqual(result['status'], 'needs_review')
        self.assertIsNone(result['reading'])
        self.assertIn('Phần lẻ', result['warnings'][0])

    def test_both_orientations_require_a_retake(self):
        result, reads = self.automatic(first_status='retake')
        self.assertEqual(reads, 2)
        self.assertEqual(result['status'], 'retake')
        self.assertFalse(result['quality']['canRead'])
        self.assertIsNone(result['reading'])


class WheelInference(unittest.TestCase):
    def setUp(self):
        self.session = Mock()
        self.session.get_inputs.return_value = [SimpleNamespace(name='cells'), SimpleNamespace(name='context')]
        self.session.get_outputs.return_value = [SimpleNamespace(name='positions')]
        runtime = SimpleNamespace(SessionOptions=SimpleNamespace, InferenceSession=Mock(return_value=self.session))
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        path = Path(folder.name) / 'fixture.onnx'
        path.write_bytes(b'fixture')
        with patch.dict(sys.modules, onnxruntime=runtime), patch.object(
                wheels, 'MODEL_SHA256', hashlib.sha256(path.read_bytes()).hexdigest()):
            self.reader = wheels.WheelReader(path)
        self.assertEqual(runtime.InferenceSession.call_args.kwargs['providers'], ['CPUExecutionProvider'])
        pixels = np.tile(np.array([40, 40, 200, 200], dtype=np.uint8), (60, 48))
        self.frame = Image.fromarray(pixels).convert('RGB')
        self.prepared = {'image': self.frame, 'row_box': (0, 0, 192, 60),
                         'geometry': {'context_crosses_source_boundary': False}}
        self.request = {'digits': 4, 'decimals': 1, 'utility': 'water'}

    def predict(self, logits):
        self.session.run.return_value = [logits]
        return worker.read_prepared(self.request, self.frame, self.prepared, self.reader)

    def test_confident_wheels_preserve_leading_zero_and_fractional_place(self):
        logits = np.full((4, 100), -100.)
        logits[np.arange(4), [0, 10, 20, 30]] = 0
        result = self.predict(logits)
        self.assertEqual(result['status'], 'ready')
        self.assertEqual(result['reading']['displayText'], '012.3')
        self.assertEqual(result['reading']['integerValue'], 12)
        self.assertEqual(result['reading']['unit'], 'm3')
        feeds = self.session.run.call_args.args[1]
        self.assertEqual(feeds['cells'].shape, (4, 1, 48, 32))
        self.assertEqual(feeds['context'].shape, (4, 1, 48, 64))
        self.prepared['geometry']['context_crosses_source_boundary'] = True
        self.assertIsNone(self.predict(logits)['reading'])

    def test_ambiguous_or_invalid_output_cannot_propose_a_meter_value(self):
        result = self.predict(np.zeros((4, 100)))
        self.assertEqual(result['status'], 'needs_review')
        self.assertIsNone(result['reading'])
        for logits in (np.full((4, 100), np.nan), np.zeros((4, 99))):
            with self.assertRaises(ValueError):
                self.predict(logits)


class ElectricObservations(unittest.TestCase):
    # The word kWh is joined to the OCR text. Only the pixel groups may supply
    # the count and extent of the candidate row.
    corners = [[.125, .2], [.875, .2], [.875, .8], [.125, .8]]

    def register_frame(self, red_centers=(155,), white_centers=(55, 80, 105, 130)):
        frame = Image.new('RGB', (240, 100), 'black')
        draw = ImageDraw.Draw(frame)
        for color, centers in [('white', white_centers), ('red', red_centers)]:
            for x in centers:
                draw.rectangle((x - 4, 40, x + 4, 58), fill=color)
        return frame

    def observation(self, text, source='full', confidence=.96):
        return {'text': text, 'confidence': confidence, 'pass': source, 'corners': self.corners}

    def test_find_five_wheels_from_pixels_when_label_is_joined_to_digits(self):
        regions = paddle.recovery_regions([self.observation('0123kWh')], self.register_frame())
        self.assertEqual(len(regions), 1)
        self.assertEqual((regions[0]['digits'], regions[0]['prefix']), (5, '0123'))
        np.testing.assert_allclose(regions[0]['corners'], [[43, 38], [168, 38], [168, 61], [43, 61]], atol=2)
        self.assertNotIn('reading', regions[0])

    def test_missing_or_ambiguous_terminal_wheel_and_irregular_spacing_need_review(self):
        row = self.observation('0123kWh')
        for frame in [self.register_frame(red_centers=()), self.register_frame(red_centers=(145, 170)),
                      self.register_frame(white_centers=(55, 67, 105, 130))]:
            with self.subTest(frame=frame):
                self.assertEqual(paddle.recovery_regions([row], frame), [])

    def test_second_recognition_must_match_recovered_prefix_and_length(self):
        frame = self.register_frame()
        for region_text in ['91234', '0123']:
            with self.subTest(text=region_text), patch.object(paddle, 'create_ocr'), patch.object(
                    paddle, 'observations', side_effect=[[self.observation('0123kWh')], [self.observation(region_text, 'region')]]) as recognize:
                result = paddle.electric_request({'mode': 'auto'}, frame)
                self.assertEqual(result['status'], 'needs_review')
                self.assertIsNone(result['reading'])
                self.assertEqual([call.args[2] for call in recognize.call_args_list], ['full', 'region'])

    def test_locator_returns_only_region_hints_and_marks_multiple_windows_ambiguous(self):
        request = {'mode': 'locate', 'profile': {'digits': 5, 'decimals': 1}}
        for hints, status, count in [(['0123kWh'], 'selected', 1), (['0123kWh', '2345?'], 'ambiguous_window', 2),
                                     (['12kWh', '999999kWh'], 'no_window', 0)]:
            with self.subTest(hints=hints), patch.object(paddle, 'create_ocr'), patch.object(
                    paddle, 'observations', return_value=[self.observation(text, confidence=.8) for text in hints]):
                result = paddle.electric_request(request, self.register_frame())
                self.assertEqual(result['status'], status)
                self.assertEqual(len(result['candidates']), count)
                self.assertTrue(all(set(hint) == {'corners', 'confidence'} for hint in result['candidates']))
                self.assertNotIn('reading', result)

    def test_bad_saved_profile_and_unreadable_owner_selection_stop_before_inference(self):
        with patch.object(paddle, 'create_ocr') as initialize:
            with self.assertRaises(ValueError):
                paddle.electric_request({'mode': 'auto', 'profile': {'digits': 5}}, self.register_frame())
            result = paddle.electric_request({'mode': 'read', 'digits': 5, 'decimals': 1, 'corners': self.corners},
                                             Image.new('RGB', (240, 100), 'black'))
            self.assertEqual(result['status'], 'retake')
            self.assertIsNone(result['reading'])
            initialize.assert_not_called()

    def test_crop_translation_keeps_only_confidently_located_polygons_in_source(self):
        frame = Image.new('RGB', (100, 40))
        poly = [[0, 0], [30, 0], [30, 10], [0, 10]]
        recognizer = Mock()
        recognizer.predict.return_value = [dict(rec_texts=['0123', 'wrong', 'outside', ''],
            rec_polys=[poly, poly[::-1], (np.asarray(poly) + 400).tolist(), poly], rec_scores=[.92] * 4)]
        inverse = np.array([[1., 0., 20.], [0., 1., 10.], [0., 0., 1.]])
        result = paddle.observations(recognizer, frame, 'crop', (200, 100), inverse)
        self.assertEqual(result, [
            {'text': '0123', 'confidence': .92, 'pass': 'crop',
             'corners': [[.1, .1], [.25, .1], [.25, .2], [.1, .2]]}])

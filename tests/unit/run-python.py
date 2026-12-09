"""Run the existing isolated OCR unit cases and export named outcomes and coverage."""
import importlib.util
import json
import sys
import unittest
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUTPUT = ROOT / 'pa/PA5/Unit'
sys.path.insert(0, str(ROOT / '.runtime/pa5-unit/python-tools'))
import coverage


class RecordedResult(unittest.TextTestResult):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.cases = []

    def record(self, test, status, detail=''):
        self.cases.append(dict(test=test.id(), status=status, detail=detail))

    def addSuccess(self, test):
        super().addSuccess(test)
        self.record(test, 'Passed')

    def addFailure(self, test, err):
        super().addFailure(test, err)
        self.record(test, 'Failed', self.failures[-1][1])

    def addError(self, test, err):
        super().addError(test, err)
        self.record(test, 'Error', self.errors[-1][1])

    def addSkip(self, test, reason):
        super().addSkip(test, reason)
        self.record(test, 'Skipped', reason)

    def addSubTest(self, test, subtest, err):
        super().addSubTest(test, subtest, err)
        if err:
            status = 'Failed' if issubclass(err[0], test.failureException) else 'Error'
            self.record(subtest, status, self._exc_info_to_string(err, test))


def main():
    OUTPUT.mkdir(exist_ok=True, parents=True)
    reports = OUTPUT / 'coverage'
    reports.mkdir(exist_ok=True)
    cov = coverage.Coverage(branch=True, source=[str(ROOT / 'src/ai')], data_file=None, config_file=False)
    cov.start()
    suite = unittest.TestSuite()
    sources = [ROOT / 'tests' / (name + '.test.py') for name in
               ('meter-layout', 'meter-paddle', 'meter-automatic', 'meter-reader-production')]
    sources.append(ROOT / 'tests/unit/ocr_inputs.py')
    sources.append(ROOT / 'tests/unit/meter_pipeline.py')
    # These geometry contracts also apply to the implementations used by the
    # production worker. The standalone trial commands retain their own target.
    production_targets = {
        'meter-trial-wheel.test.py': ('reader', 'meter_wheels'),
        'meter-trial-row.test.py': ('row_geometry', 'meter_row_geometry'),
        'meter-trial-yolo.test.py': ('yolo', 'meter_geometry'),
    }
    sys.path.insert(0, str(ROOT / 'src/ai'))
    sources.extend(ROOT / 'tests' / filename for filename in production_targets)
    for filename in sources:
        name = filename.name.split('.')[0].replace('-', '_')
        if filename.name in production_targets:
            name = name.replace('trial', 'production')
        spec = importlib.util.spec_from_file_location(name, filename)
        module = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(module)
        if filename.name in production_targets:
            subject, target = production_targets[filename.name]
            setattr(module, subject, importlib.import_module(target))
        suite.addTests(unittest.defaultTestLoader.loadTestsFromModule(module))
    result = unittest.TextTestRunner(resultclass=RecordedResult).run(suite)
    cov.stop()
    summary_path = reports / 'python.json'
    cov.json_report(outfile=str(summary_path))
    source = json.loads(summary_path.read_text(encoding='utf-8'))
    totals = source['totals']
    statements = totals['covered_lines'] / totals['num_statements'] * 100
    branches = totals['covered_branches'] / totals['num_branches'] * 100
    functions = [region for file in source['files'].values() for name, region in file['functions'].items() if name]
    hit_functions = sum(bool(region['executed_lines']) for region in functions)
    payload = {
        'executedAt': datetime.now(timezone.utc).isoformat(), 'python': sys.version.split()[0],
        'coverageVersion': coverage.__version__, 'source': 'src/ai/*.py',
        'statementPercent': round(statements, 2), 'branchPercent': round(branches, 2),
        'functionsHit': hit_functions, 'functionsTotal': len(functions), 'cases': result.cases,
    }
    (OUTPUT / 'python-results.json').write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding='utf-8')
    print(f'Python OCR: statements {statements:.2f}%, branches {branches:.2f}%, functions {hit_functions}/{len(functions)}')
    if statements < 80:
        print('Python statement coverage is below the PA5 target (80%).')
    return int(not result.wasSuccessful() or not result.testsRun or statements < 80)


if __name__ == '__main__':
    sys.exit(main())

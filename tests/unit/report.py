"""Summarize only evidence written by this complete PA5 unit run."""
import json
import sys
import xml.etree.ElementTree as ET
from collections import Counter
from datetime import datetime, timedelta, timezone
from pathlib import Path

OUTPUT = Path(__file__).resolve().parents[2] / 'pa/PA5/Unit'


def main(started_at):
    paths = [OUTPUT / name for name in
             ('results.xml', 'coverage/coverage-summary.json', 'python-results.json', 'coverage/python.json')]
    missing = [path.name for path in paths if not path.is_file() or path.stat().st_mtime_ns // 1_000_000 < started_at]
    time = datetime.fromtimestamp(started_at / 1000, timezone(timedelta(hours=7)))
    lines = ['# Kết quả chạy unit PA5', '', f'Lượt chạy lúc {time:%H:%M:%S ngày %d/%m/%Y} (GMT+7).', '']
    report = OUTPUT / 'Ket-qua.md'
    if missing:
        lines.append('Lượt chạy thiếu bằng chứng mới cho ' + ', '.join(missing) + '. Xem lỗi khởi động trong terminal.')
        report.write_text('\n'.join(lines) + '\n', encoding='utf-8')
        return 1

    suites = ET.parse(paths[0]).getroot()
    coverage = json.loads(paths[1].read_text(encoding='utf-8'))
    js = coverage['total']
    py = json.loads(paths[2].read_text(encoding='utf-8'))
    py_cov = json.loads(paths[3].read_text(encoding='utf-8'))['totals']
    rows = []
    for suite in suites.findall('testsuite'):
        cases = suite.findall('testcase')
        failed = sum(c.find('failure') is not None or c.find('error') is not None for c in cases)
        skipped = sum(c.find('skipped') is not None for c in cases)
        rows.append((suite.get('name'), len(cases) - failed - skipped, failed, skipped))
    py_modules = {}
    for case in py['cases']:
        module = case['test'].split('.')[0]
        py_modules.setdefault(module, Counter())[case['status']] += 1
    for name, counts in py_modules.items():
        rows.append((name, counts['Passed'], counts['Failed'] + counts['Error'], counts['Skipped']))

    passed, failed, skipped = (sum(row[i] for row in rows) for i in (1, 2, 3))
    lines += [f'**{passed + failed + skipped} ca · {passed} đạt · {failed} thất bại · {skipped} bỏ qua.**',
              '', '| Bộ test | Đạt | Thất bại | Bỏ qua |', '| --- | ---: | ---: | ---: |']
    lines += [f'| {name} | {p} | {f} | {s} |' for name, p, f, s in rows]
    lines += ['', '## Độ phủ mã nguồn', '', '| Phạm vi | Câu lệnh | Nhánh | Hàm |',
              '| --- | ---: | ---: | ---: |']
    def metric(hit, total):
        return f'{100 * hit / total:.2f}% ({hit}/{total})' if total else '—'
    cells = [f"{js[key]['pct']:.2f}% ({js[key]['covered']}/{js[key]['total']})"
             for key in ('statements', 'branches', 'functions')]
    lines.append('| JavaScript/TypeScript trong src | ' + ' | '.join(cells) + ' |')
    root = Path(__file__).resolve().parents[2]
    files = [(Path(name), stats) for name, stats in coverage.items() if name != 'total']
    for label, is_frontend in [('JS/TS ngoài frontend', False), ('JS/TS frontend', True)]:
        group = [stats for path, stats in files if path.is_relative_to(root / 'src/frontend') == is_frontend]
        cells = [metric(sum(row[key]['covered'] for row in group), sum(row[key]['total'] for row in group))
                 for key in ('statements', 'branches', 'functions')]
        lines.append('| ' + label + ' | ' + ' | '.join(cells) + ' |')
    cells = [metric(py_cov['covered_lines'], py_cov['num_statements']),
             metric(py_cov['covered_branches'], py_cov['num_branches']),
             metric(py['functionsHit'], py['functionsTotal'])]
    lines.append('| Python trong src/ai | ' + ' | '.join(cells) + ' |')
    lines += ['', 'Ngưỡng câu lệnh 80% áp dụng cho toàn bộ JS/TS và riêng cho Python. Mục tiêu bổ sung cho nhánh JS/TS và nhánh Python là 80%. Hai dòng phân tách frontend dùng để theo dõi. Python đếm hàm có dòng thân hàm được thực thi.',
              '', '## Ca cần kiểm tra lại', '']
    if js['statements']['covered'] < 0.8 * js['statements']['total']:
        lines.append(f"JavaScript/TypeScript chưa đạt ngưỡng câu lệnh 80% ({js['statements']['pct']:.2f}%).")
        lines.append('')
    if js['branches']['covered'] < 0.8 * js['branches']['total']:
        lines.append(f"JavaScript/TypeScript chưa đạt mục tiêu 80% nhánh ({js['branches']['pct']:.2f}%).")
        lines.append('')
    if py_cov['covered_branches'] < 0.8 * py_cov['num_branches']:
        lines.append('Python chưa đạt mục tiêu 80% nhánh (' + metric(py_cov['covered_branches'], py_cov['num_branches']) + ').')
        lines.append('')
    if py_cov['covered_lines'] < 0.8 * py_cov['num_statements']:
        lines.append('Python chưa đạt ngưỡng câu lệnh 80% (' + metric(py_cov['covered_lines'], py_cov['num_statements']) + ').')
        lines.append('')
    for case in suites.iter('testcase'):
        if case.find('failure') is not None or case.find('error') is not None:
            lines.append(f"- {case.get('name')} ({case.get('classname')})")
    lines += [f"- {case['test']} ({case['status']})" for case in py['cases'] if case['status'] in ('Failed', 'Error')]
    if not failed:
        lines.append('Tất cả các ca đã chạy đều đạt.' if not skipped else 'Các ca đã thực thi đều đạt.')
    lines += ['', 'Xem điều kiện thử, kỳ vọng và các phần còn thiếu trong [hướng dẫn kiểm thử](README.md).']
    report.write_text('\n'.join(lines) + '\n', encoding='utf-8')
    return 0


if __name__ == '__main__':
    sys.exit(main(int(sys.argv[1])))

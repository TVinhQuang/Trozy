import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

const [selection = '--all'] = process.argv.slice(2);
if (!['--all', '--js', '--python', '--setup-python'].includes(selection)) {
  throw new Error('Use --all, --js, --python or --setup-python.');
}
const portable = resolve('.runtime/meter-digits/visionstate-yolo/python', process.platform === 'win32' ? 'python.exe' : 'bin/python3');
const python = process.env.PA5_PYTHON || (existsSync(portable) ? portable : 'python');
const reports = resolve('pa/PA5/Unit');
mkdirSync(reports, { recursive: true });
function run(program, args) {
  const result = spawnSync(program, args, { stdio: 'inherit', windowsHide: true });
  if (result.error) console.error(result.error.message);
  return result.status ?? 1;
}
let status = 0;
const startedAt = Date.now();
if (selection === '--setup-python') {
  process.exit(run(python, ['-B', '-X', 'utf8', 'tests/unit/setup-python.py']));
}
if (selection !== '--python') {
  status = run(process.execPath, ['node_modules/vitest/vitest.mjs', 'run', '--config', 'tests/unit/vitest.config.mjs']);
}
if (selection !== '--js') {
  const pythonStatus = run(python, ['-B', '-X', 'utf8', 'tests/unit/run-python.py']);
  status = Math.max(status, pythonStatus);
  if (selection === '--all') {
    status = Math.max(status, run(python, ['-B', '-X', 'utf8', 'tests/unit/report.py', String(startedAt)]));
  }
}
process.exitCode = status;

import { spawnSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { projectPython } from './project-runtime.mjs';

const [selection = '--all'] = process.argv.slice(2);
if (!['--all', '--js', '--python', '--setup-python'].includes(selection)) {
  throw new Error('Use --all, --js, --python or --setup-python.');
}
const python = projectPython();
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

"""Install missing unit test dependencies in the repository's local runtime."""
import importlib.util
import subprocess
import sys
from pathlib import Path

root = Path(__file__).resolve().parents[2]
target = root / '.runtime/pa5-unit/python-tools'
sys.path.insert(0, str(target))
packages = {'coverage': 'coverage==7.10.7', 'numpy': 'numpy==2.5.4',
            'PIL': 'pillow==13.0.0', 'cv2': 'opencv-python==5.0.0.93'}
missing = [package for name, package in packages.items() if importlib.util.find_spec(name) is None]
if missing:
    subprocess.run([sys.executable, '-B', '-m', 'pip', 'install', '--no-compile', '--disable-pip-version-check',
                    '--cache-dir', str(root / '.cache/pip'), '--target', str(target), *missing], check=True)
else:
    print('Python unit test dependencies are available.')

"""Package the complete portable website with Python's standard library."""
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / 'release' / 'Last_Chance_Site.zip'
INCLUDE = ['index.html', 'README.md', 'package.json', 'assets', 'licenses', 'scripts', 'worker']
OUTPUT.parent.mkdir(parents=True, exist_ok=True)
files = []
for name in INCLUDE:
    source = ROOT / name
    files.extend([source] if source.is_file() else sorted(p for p in source.rglob('*') if p.is_file() and '__pycache__' not in p.parts))
with ZipFile(OUTPUT, 'w', compression=ZIP_DEFLATED, compresslevel=9) as archive:
    for path in files:
        archive.write(path, 'last-chance-site/' + path.relative_to(ROOT).as_posix())
with ZipFile(OUTPUT) as archive:
    assert archive.testzip() is None
print(f'Created {OUTPUT.name}: {len(files)} files, {OUTPUT.stat().st_size} bytes')

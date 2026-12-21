import json
from pathlib import Path
base = Path('/Users/wuzijun/Documents/engineering-mechanics-quiz')
files = [
    './',
    './index.html',
    './styles.css',
    './app.js',
    './data/questions.js',
    './manifest.webmanifest',
    './assets/icons/apple-touch-icon.png',
    './assets/icons/icon-192.png',
    './assets/icons/icon-512.png',
    './assets/icons/icon-maskable-512.png',
    './assets/icons/favicon.png',
]
for p in sorted((base / 'assets' / 'questions').glob('*.jpg')):
    files.append('./' + p.relative_to(base).as_posix())
(base / 'data' / 'precache.json').write_text(json.dumps(files, ensure_ascii=False, indent=1), encoding='utf-8')
print('precache', len(files))

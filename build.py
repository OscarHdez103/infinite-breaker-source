"""Bundle the modular source (index.html + js/*.js) into one self-contained page: dist/index.html.
Each module keeps its own marked section, so the bundle stays readable and editable."""
import re, os, hashlib
ROOT = os.path.dirname(os.path.abspath(__file__))
html = open(os.path.join(ROOT, 'index.html')).read()
def inline(m):
    src = m.group(1); code = open(os.path.join(ROOT, src)).read()
    return f'<script>/* ==== module: {src} ==== */\n{code}\n</script>'
out = re.sub(r'<script src="(js/[^"]+)"></script>', inline, html)
assert '<script src=' not in out
os.makedirs(os.path.join(ROOT, 'dist'), exist_ok=True)
open(os.path.join(ROOT, 'dist', 'index.html'), 'w').write(out)
print('dist/index.html', len(out) // 1024, 'KB', hashlib.md5(out.encode()).hexdigest()[:8])

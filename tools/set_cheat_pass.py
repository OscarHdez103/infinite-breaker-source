"""Set the developer/cheat-menu passphrase.  Usage:  python3 tools/set_cheat_pass.py "my secret phrase"
Only the SHA-256 hash is written into js/cheats.js, so the phrase itself never appears in the repository.
Run python3 build.py afterwards if you use the single-file build in dist/."""
import hashlib, pathlib, re, sys
if len(sys.argv) != 2 or not sys.argv[1].strip():
    sys.exit('Usage: python3 tools/set_cheat_pass.py "my secret phrase"')
h = hashlib.sha256(sys.argv[1].strip().encode()).hexdigest()
p = pathlib.Path(__file__).resolve().parent.parent / 'js' / 'cheats.js'
s = p.read_text(encoding='utf-8')
s2 = re.sub(r"const HASH = '[0-9a-f]{64}';", f"const HASH = '{h}';", s)
if s2 == s and h not in s: sys.exit('Could not find the HASH line in js/cheats.js')
p.write_text(s2, encoding='utf-8')
print('Passphrase updated. Anyone who unlocked with the old one stays unlocked only if you keep the same phrase.')

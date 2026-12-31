"""Generate a no-redirect project homepage with content-versioned script URLs."""
from pathlib import Path
import hashlib
import re

root = Path(__file__).resolve().parents[1]
web = root/'web'
def version(match):
    path = match[2]
    digest = hashlib.sha256((web/path).read_bytes()).hexdigest()[:12]
    return match[1]+path+'?v='+digest+'"'
html=(web/'index.html').read_text(encoding='utf-8')
html=html.replace('<head>','<head>\n<base href="./web/">')
html=re.sub(r'((?:src|href)=")([^"]+\.(?:js|css|svg))"',version,html)
(root/'index.html').write_text(html,encoding='utf-8')

"""Compare every public Pages game asset with local bytes after deployment."""
import concurrent.futures
import hashlib
from pathlib import Path
import sys
import time
import urllib.request

ROOT = Path(__file__).resolve().parents[1]
BASE = "https://nilesthump.github.io/FoundryTide/"
ref = sys.argv[1] if len(sys.argv)>1 else str(int(time.time()))
paths = ["index.html", "web/index.html"]+[p.relative_to(ROOT).as_posix() for p in sorted((ROOT/"web").rglob("*"))
                                      if p.is_file() and p.name!="index.html"]
paths += [p.relative_to(ROOT).as_posix() for p in sorted((ROOT/"site").rglob("*")) if p.is_file()]
def check(path):
    url=BASE+path+"?v="+ref
    try:
        with urllib.request.urlopen(url,timeout=30) as reply:
            data=reply.read()
        if data!=(ROOT/path).read_bytes():
            return "DIFF "+path+" "+hashlib.sha256(data).hexdigest()
        return "OK "+path
    except OSError as e:
        return "FAIL "+path+" "+str(e)
with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
    results = list(pool.map(check,paths))
print(*results,sep="\n")
if any(not r.startswith("OK") for r in results):
    sys.exit(1)

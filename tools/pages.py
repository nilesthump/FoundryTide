"""Check the authored Pages landing page and its local assets without changing them."""
import json
from pathlib import Path
from html.parser import HTMLParser
import subprocess
from urllib.parse import urlsplit
import xml.etree.ElementTree as ET
root=Path(__file__).resolve().parents[1]
manifest=ET.parse(root/'native/android/AndroidManifest.xml')
version=manifest.getroot().get('{http://schemas.android.com/apk/res/android}versionName')
class Links(HTMLParser):
    def __init__(self,entry):
        super().__init__()
        self.urls=[]
        self.chapters=[]
        self.base=entry.parent
        self.feed(entry.read_text(encoding='utf-8'))
    def handle_starttag(self,tag,attrs):
        obj=dict(attrs)
        if 'data-t' in obj:self.chapters.append(int(obj['data-t']))
        for key in ('src','href','poster'):
            if key not in obj:continue
            url=obj[key]
            self.urls.append(url)
            parts=urlsplit(url)
            if not parts.scheme and parts.path:
                resource=(self.base/parts.path).resolve()
                assert resource.is_relative_to(root) and resource.is_file() and resource.stat().st_size>0,url
                if resource.suffix in ('.js','.css'):assert parts.query=='v='+version,url
assert (root/'.nojekyll').is_file()
portal=Links(root/'index.html')
game=Links(root/'web/index.html')
assert all(not urlsplit(uri).scheme for uri in game.urls)
assert portal.chapters==[0,5,10,16,24]
for slot in ('sandbox','campaign'):
    assert f'web/index.html?v={version}&mode={slot}' in portal.urls
for level in (1,6):
    assert f'web/index.html?v={version}&drill={level}' in portal.urls
for suffix in ('Android.apk','Windows-x64.zip','Web.zip'):
    assert f'https://github.com/nilesthump/FoundryTide/releases/download/v{version}/FoundryTide-{version}-{suffix}' in portal.urls
for name,duration in [('repair',30),('hydro',30),('dispatch',30),('voyages',28),('commerce',24),('gameplay',39)]:
    movie=f'site/{name}.mp4'
    assert movie in portal.urls
    streams=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_streams','-of','json',str(root/movie)]))['streams']
    video=next(t for t in streams if t['codec_type']=='video')
    assert (video['width'],video['height'],video['codec_name'],int(video['nb_frames']))==(1280,720,'h264',16*duration)
    assert float(video['duration'])==duration and any(t['codec_name']=='aac' for t in streams)
print(f'PASS Pages v{version}, local links, two game modes, 3 downloads, 5 chapters, 30s + 30s + 30s + 28s + 24s + 39s 720p + AAC')

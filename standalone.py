"""Build a network-free viewer for the committed recordings."""
from pathlib import Path
import json

root=Path('web')
page=(root/'index.html').read_text()
css=(root/'style.css').read_text()
js=(root/'app.js').read_text()
recordings={f.stem:json.loads(f.read_text()) for f in root.glob('*.json')}
start=js.index("$('new').onclick")
end=js.index("$('example').onchange",start)
js=js[:start]+"""$('new').innerHTML=icon('pulse')+'Replay guide'
$('new').onclick=()=>document.querySelector('dialog').showModal()
$('close').onclick=()=>document.querySelector('dialog').close()
async function load(name){return saved[name]}
"""+js[end:]
js='const saved='+json.dumps(recordings,separators=(',',':')).replace('<',r'\u003c')+';\n'+js
page=page[:page.index('<dialog>')]+"""<dialog><div class="row"><h2>Replay guide</h2><button id="close" aria-label="Close">×</button></div>
<p>1. Open Replay lab and choose Delay injected. Every batch crossed the limit. Inspect cancellations to find the largest delays.</p>
<p>2. Select Clean rerun. The same 1,024 messages now pass with the synthetic delay removed.</p>
<p>3. To measure your code, run <code>python3 serve.py</code> on Linux from the <a href="https://github.com/kevin17-kdb/LatencyBreaker">repository</a>. Open 127.0.0.1:8042 or import a report from the command line.</p>
</dialog><select id="fault" hidden></select>"""+page[page.index('<script src='):]
page=page.replace('<link rel="stylesheet" href="style.css">','<style>'+css+'</style>')
bundle=(root/'analysis.js').read_text()+'\n'+js+'\n'+(root/'capture.js').read_text()
page=page[:page.index('<script src=')]+'<script>'+bundle+'</script></body></html>'
Path('LatencyBreaker.html').write_text(page)

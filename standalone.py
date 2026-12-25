"""Build a network-free viewer for the committed recordings."""
from pathlib import Path
import json

root=Path('web')
page=(root/'index.html').read_text()
css=(root/'style.css').read_text()
js=(root/'app.js').read_text()
recordings={f.stem:json.loads(f.read_text()) for f in root.glob('*.json')}
start=js.index("$('new').onclick")
end=js.index("load('demo').then",start)
js=js[:start]+"""$('new').textContent='Reset demo'
$('new').onclick=()=>render(saved.demo,'Saved run')
async function load(name){return saved[name]}
"""+js[end:]
js='const saved='+json.dumps(recordings,separators=(',',':')).replace('<',r'\u003c')+';\n'+js
page=page.replace('<link rel="stylesheet" href="style.css">','<style>'+css+'</style>')
page=page.replace('<script src="app.js"></script>','<script>'+js+'</script>')
Path('LatencyBreaker.html').write_text(page)

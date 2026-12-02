// A window a dashboard.blooket.com tab opens (window.open) on this machine,
// through exe.dev's proxy (https://<vm>.exe.xyz:4400/). It hands the tab the
// sets build.ts wrote, and saves the print pages the tab posts back.
//
//   bun scripts/blooket-print/receiver.ts <sets.json> <saved-html-dir>
const [setsFile, dir] = process.argv.slice(2) as [string, string]
const ORIGIN = 'https://dashboard.blooket.com'
const page = `<!doctype html><meta charset=utf-8><title>receiver</title><pre id=log>ready</pre><script>
const log = (line) => { document.getElementById('log').textContent += '\\n' + line };
addEventListener('message', async (e) => {
  if (e.origin !== '${ORIGIN}') return;
  if (e.data === 'sets?') {
    const sets = await (await fetch('/sets')).json();
    e.source.postMessage({ sets }, e.origin);
    log('sent ' + sets.length + ' sets');
    return;
  }
  const r = await fetch('/save', { method: 'POST', body: JSON.stringify(e.data) });
  const text = await r.text();
  log(e.data.name + ' ' + text);
  e.source.postMessage({ saved: e.data.name, text }, e.origin);
});
if (opener) opener.postMessage('receiver-ready', '${ORIGIN}');
</script>`
Bun.serve({
  port: 4400,
  async fetch(req) {
    const url = new URL(req.url)
    if (url.pathname === '/sets') return new Response(Bun.file(setsFile), { headers: { 'content-type': 'application/json' } })
    if (url.pathname === '/save' && req.method === 'POST') {
      const { name, html } = await req.json()
      if (!/^[a-z0-9-]+(\.[a-z0-9-]+)*$/.test(name)) return new Response('bad name', { status: 400 })
      await Bun.write(`${dir}/${name}.html`, html)
      return new Response(`saved ${html.length}`)
    }
    return new Response(page, { headers: { 'content-type': 'text/html' } })
  },
})
console.log('receiver on :4400')

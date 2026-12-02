// Resolve a Kick VOD's HLS master URL now that the videos API leaves "source" empty (Kick site change, 2026-12-02).
// usage: node kick_resolve.js <channel_id> <start_time "YYYY-MM-DD HH:MM:SS" (UTC)>  -> prints https://stream.kick.com/.../master.m3u8
const { chromium } = require('playwright');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
(async () => {
  const [chan, start] = process.argv.slice(2);
  const want = start.replace(' ', 'T').slice(0, 16);           // match to the minute
  const b = await chromium.launch(); const p = await b.newPage({ userAgent: UA });
  let out = '';
  try {
    await p.goto('https://kick.com/', { timeout: 60000, waitUntil: 'domcontentloaded' }).catch(() => {});
    const list = await p.evaluate(async c => (await fetch(`https://web.kick.com/api/v1/channels/${c}/videos`)).json(), chan);
    const items = (list.data && (list.data.videos || list.data)) || [];
    const v = items.find(x => (x.start_time || '').slice(0, 16) === want);
    if (!v) throw new Error('no VOD starting ' + want);
    if (v.recording_url) { out = v.recording_url; }
    else {
      const slug = v.channel && v.channel.slug || 'dylanjamesgg';
      const got = new Promise(res => p.on('response', async r => {
        if (/stream\/vod_session/.test(r.url())) { try { const m = (await r.text()).match(/https:[^"]+master\.m3u8/); if (m) res(m[0]); } catch (e) {} }
      }));
      await p.goto(`https://kick.com/${slug}/videos/${v.id}`, { timeout: 60000, waitUntil: 'domcontentloaded' });
      const m = await Promise.race([got, new Promise(r => setTimeout(() => r(''), 45000))]);
      const i = m.indexOf('/3c81249a5ce0/ivs/');
      out = i >= 0 ? 'https://stream.kick.com' + m.slice(i) : m;
    }
  } catch (e) { console.error(e.message); }
  await b.close();
  if (!out) process.exit(1);
  console.log(out);
})();

module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    const { tgToken, tgChatId, offset } = body;
    if (!tgToken || !tgChatId) return res.status(200).json({ ok: true, replies: [], nextOffset: offset || 0 });

    const tgBase = Buffer.from('aHR0cHM6Ly9hcGkudGVsZWdyYW0ub3JnL2JvdA==', 'base64').toString('utf8');
    const qOff = Number(offset || 0) > 0 ? `?offset=${Number(offset) + 1}` : '';
    const url = `${tgBase}${tgToken.trim()}/getUpdates${qOff}`;

    const tgRes = await fetch(url);
    const data = await tgRes.json();

    if (!data || !data.ok || !Array.isArray(data.result)) {
      return res.status(200).json({ ok: false, replies: [], nextOffset: offset || 0 });
    }

    let nextOffset = Number(offset || 0);
    const replies = [];

    for (const upd of data.result) {
      if (upd.update_id > nextOffset) nextOffset = upd.update_id;
      const msg = upd.message;
      if (!msg || String(msg.chat?.id) !== String(tgChatId).trim() || !msg.text) continue;
      const text = msg.text.trim();
      if (!text || text === '/start') continue;

      if (text.toLowerCase() === '/bot') {
        replies.push({ type: 'bot_resume' });
        fetch(`${tgBase}${tgToken.trim()}/sendMessage`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ chat_id: String(tgChatId).trim(), text: '🤖 Asistente IA 24/7 reactivado.' })
        }).catch(() => {});
      } else {
        replies.push({ type: 'human', text });
        fetch(`${tgBase}${tgToken.trim()}/sendMessage`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ chat_id: String(tgChatId).trim(), text: '✅ Respuesta entregada al cliente (IA en pausa).' })
        }).catch(() => {});
      }
    }

    return res.status(200).json({ ok: true, replies, nextOffset });
  } catch (err) {
    return res.status(200).json({ ok: false, replies: [], nextOffset: 0 });
  }
};

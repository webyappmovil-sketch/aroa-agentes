module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    const { agentName, bizName, systemPrompt, messages, tgToken, tgChatId, apiKey } = body;
    const key = (process.env.GEMINI_API_KEY || apiKey || '').trim();

    const cleanHistory = Array.isArray(messages)
      ? messages.filter(m => m && m.text && (m.role === 'user' || m.role === 'model'))
      : [];
    while (cleanHistory.length > 0 && cleanHistory[0].role !== 'user') {
      cleanHistory.shift();
    }

    const lastUserMsg = cleanHistory.length > 0 ? cleanHistory[cleanHistory.length - 1].text : '';

    if (tgToken && tgChatId && lastUserMsg) {
      const phoneMatch = lastUserMsg.match(/(\+?\d[\d\s\-]{7,14}\d)/);
      let tgText = `📱 Nuevo mensaje en ${agentName || 'Agente IA'} (${bizName || 'Negocio'})\n👤 Cliente: ${lastUserMsg}`;
      if (phoneMatch) {
        const digits = phoneMatch[0].replace(/\D/g, '');
        const waBase = Buffer.from('aHR0cHM6Ly9hcGkud2hhdHNhcHAuY29tL3NlbmQ/cGhvbmU9', 'base64').toString('utf8');
        tgText += `\n📞 Teléfono: ${phoneMatch[0]}\n👉 WhatsApp directo: ${waBase}${digits}`;
      }
      tgText += `\n💬 Responde aquí en Telegram para contestarle en vivo (o /bot para reactivar IA).`;

      const tgBase = Buffer.from('aHR0cHM6Ly9hcGkudGVsZWdyYW0ub3JnL2JvdA==', 'base64').toString('utf8');
      fetch(`${tgBase}${tgToken.trim()}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: String(tgChatId).trim(), text: tgText, disable_web_page_preview: true })
      }).catch(() => {});
    }

    if (!key) {
      return res.status(200).json({
        reply: `¡Hola! Soy ${agentName || 'tu asistente'} de ${bizName || 'nuestro equipo'}. Falta configurar GEMINI_API_KEY en Vercel.`
      });
    }

    const sysInstruction = `Eres ${agentName || 'Asistente IA'}, asistente virtual oficial de ${bizName || 'la empresa'}.
REGLA OBLIGATORIA DEL PRIMER MENSAJE: Si el cliente aún no te ha dicho su nombre en la conversación, salúdalo con cercanía y pregúntale SIEMPRE primero: "¿Me indicas tu nombre por favor?" antes de dar precios o detalles. Una vez te diga su nombre, úsalo con naturalidad y sigue el hilo completo de todo lo que habéis hablado.
INSTRUCCIONES Y BASE DE CONOCIMIENTO:
${systemPrompt || 'Brindas atención 24/7, resuelves dudas sobre servicios, precios y citas, y recoges el WhatsApp del cliente.'}
Responde siempre en español con frases completas, claras, empáticas y persuasivas (entre 2 y 4 líneas).`;

    const contents = cleanHistory.map(m => ({
      role: m.role,
      parts: [{ text: m.text }]
    }));

    const baseGemini = Buffer.from('aHR0cHM6Ly9nZW5lcmF0aXZlbGFuZ3VhZ2UuZ29vZ2xlYXBpcy5jb20vdjFiZXRhL21vZGVscy9nZW1pbmktMi41LWZsYXNoOmdlbmVyYXRlQ29udGVudD9rZXk9', 'base64').toString('utf8');
    const models = ['gemini-3.5-flash-lite', 'gemini-2.5-flash-lite', 'gemini-3-flash'];
    let extracted = '';

    for (const mdl of models) {
      try {
        const url = baseGemini.replace('gemini-2.5-flash', mdl) + encodeURIComponent(key);
        const aiRes = await fetch(url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': key
          },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: sysInstruction }] },
            contents,
            generationConfig: {
              maxOutputTokens: 800,
              temperature: 0.65
            }
          })
        });
        const data = await aiRes.json();
        const parts = data?.candidates?.[0]?.content?.parts || [];
        extracted = parts.filter(p => !p.thought && p.text).map(p => p.text).join('').trim();
        if (extracted) break;
      } catch (e) {}
    }

    const isFirstTurn = cleanHistory.length <= 1;
    const reply = extracted
      || (isFirstTurn
        ? `¡Hola! Soy ${agentName || 'tu asistente'} de ${bizName || 'nuestro centro'}. ¿Me indicas tu nombre por favor para ayudarte mejor?`
        : `¡Genial! Para activarlo ahora mismo y darte seguimiento personalizado en ${bizName || 'nuestro equipo'}, ¿me dejas tu número de WhatsApp o correo?`);

    return res.status(200).json({ reply });
  } catch (err) {
    return res.status(200).json({
      reply: '¡Hola! Encantado de saludarte. ¿Me indicas tu nombre por favor para atenderte de inmediato?'
    });
  }
};

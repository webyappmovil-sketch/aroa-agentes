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

    // Notificación inmediata al Telegram del dueño del negocio si está configurado
    if (tgToken && tgChatId && lastUserMsg) {
      const phoneMatch = lastUserMsg.match(/(\+?\d[\d\s\-]{7,14}\d)/);
      let tgText = `📱 Nuevo mensaje en ${agentName || 'Agente IA'} (${bizName || 'Negocio'})\n👤 Cliente: ${lastUserMsg}`;
      if (phoneMatch) {
        const digits = phoneMatch[0].replace(/\D/g, '');
        tgText += `\n📞 Teléfono: ${phoneMatch[0]}\n👉 WhatsApp directo: https://whatsapp.com{digits}`;
      }
      tgText += `\n💬 Responde aquí en Telegram para contestarle en vivo (o /bot para reactivar IA).`;

      fetch(`https://telegram.org{tgToken.trim()}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: String(tgChatId).trim(), text: tgText, disable_web_page_preview: true })
      }).catch(() => {});
    }

    if (!key) {
      return res.status(200).json({
        reply: `¡Gracias por escribir a ${bizName || 'nuestro equipo'}! Hemos recibido tu consulta. ¿Nos dejas tu número de WhatsApp para atenderte de inmediato?`
      });
    }

    const sysInstruction = `Eres ${agentName || 'Asistente IA'}, asistente virtual oficial de ${bizName || 'la empresa'}. ${systemPrompt || 'Brindas atención 24/7, resuelves dudas sobre servicios, precios y citas, y recoges el WhatsApp del cliente.'} Responde en español de forma natural, empática, breve (máximo 3 líneas) y con total coherencia respecto a toda la conversación.`;

    const contents = cleanHistory.map(m => ({
      role: m.role,
      parts: [{ text: m.text }]
    }));

    const aiRes = await fetch(`https://googleapis.com{key}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: sysInstruction }] },
        contents
      })
    });

    const data = await aiRes.json();
    const reply = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim()
      || `¡Gracias por contactar con ${bizName || 'nosotros'}! ¿Me dejas tu WhatsApp para enviarte toda la información?`;

    return res.status(200).json({ reply });
  } catch (err) {
    return res.status(200).json({
      reply: '¡Gracias por escribirnos! Un asesor te atenderá enseguida. ¿Nos dejas tu teléfono o WhatsApp?'
    });
  }
};

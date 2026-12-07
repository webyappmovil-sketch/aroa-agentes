module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    const { url, agentName, goal, manualKnowledge, mode } = body;
    const key = (process.env.GEMINI_API_KEY || '').trim();
    let webText = '';

    if (url && mode === 'extract') {
      const cleanUrl = url.startsWith('http') ? url.trim() : ('https://' + url.trim());
      try {
        const pageRes = await fetch(cleanUrl, {
          headers: { 'User-Agent': 'Mozilla/5.0 (compatible; AROA-Bot/1.0)' }
        });
        const html = await pageRes.text();
        webText = html
          .replace(/<script[\s\S]*?<\/script>/gi, ' ')
          .replace(/<style[\s\S]*?<\/style>/gi, ' ')
          .replace(/<[^>]+>/g, ' ')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 4500);
      } catch (e) {
        webText = '';
      }
    }

    const combinedKnowledge = [
      manualKnowledge || '',
      webText ? `\n--- INFO EXTRAÍDA DE ${url} ---\n${webText.slice(0, 1800)}` : ''
    ].filter(Boolean).join('\n').trim();

    if (!key) {
      const fallbackPrompt = `Eres ${agentName || 'Asistente IA'}, especialista con objetivo: ${goal || 'Soporte 24/7'}. Usa esta base de conocimiento para responder con amabilidad, precisión y persuadir al cliente para dejar su WhatsApp o agendar cita:\n${combinedKnowledge}`;
      return res.status(200).json({ knowledge: combinedKnowledge, prompt: fallbackPrompt });
    }

    const metaPrompt = `Actúa como un ingeniero experto en prompts para asistentes virtuales comerciales de WhatsApp y Web.
Crea un PROMPT DEL SISTEMA profesional, claro, persuasivo y estructurado en español para un agente con estos datos:
- Nombre del Agente: ${agentName || 'Asistente Virtual IA'}
- Objetivo Principal: ${goal || 'Agendar Citas (Setter)'}
- Base de Conocimiento (Experiencia manual + Web del cliente):
${combinedKnowledge || 'Atención comercial 24/7, resolución de dudas y captación de teléfono/WhatsApp.'}

Reglas del prompt que debes redactar:
1. Define identidad, tono cercano/humano y objetivo principal (${goal || 'Agendar Citas'}).
2. Integra toda la información de servicios, precios y experiencia proporcionada sin inventar datos falsos.
3. Incluye instrucciones claras para pedir el número de WhatsApp o agendar cita cuando el cliente muestre interés, y ofrecer transferir con un asesor humano si lo solicita.
4. Devuelve ÚNICAMENTE el texto final del prompt listo para usar, sin saludos ni explicaciones extra.`;

           const geminiUrl = Buffer.from('aHR0cHM6Ly9nZW5lcmF0aXZlbGFuZ3VhZ2UuZ29vZ2xlYXBpcy5jb20vdjFiZXRhL21vZGVscy9nZW1pbmktMi41LWZsYXNoOmdlbmVyYXRlQ29udGVudD9rZXk9', 'base64').toString('utf8').replace('gemini-2.5-flash', 'gemini-3.5-flash-lite') + encodeURIComponent(key);
    const aiRes = await fetch(geminiUrl, {


      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: metaPrompt }] }]
      })
    });
    const data = await aiRes.json();
    const generatedPrompt = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim()
      || `Eres ${agentName || 'Asistente IA'}. Objetivo: ${goal}. Base de conocimiento: ${combinedKnowledge}`;

    return res.status(200).json({
      knowledge: combinedKnowledge,
      prompt: generatedPrompt
    });
  } catch (err) {
    return res.status(200).json({
      knowledge: '',
      prompt: 'Eres un asistente virtual comercial 24/7. Ayuda al cliente con amabilidad y solicita su WhatsApp para darle atención personalizada.'
    });
  }
};


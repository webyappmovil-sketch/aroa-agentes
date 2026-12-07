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
          .replace(/<nav[\s\S]*?<\/nav>/gi, ' ')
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
      webText ? `\n--- INFO EXTRAÍDA DE ${url} ---\n${webText}` : ''
    ].filter(Boolean).join('\n').trim();

    if (!key) {
      const fallbackPrompt = `Eres ${agentName || 'Asistente IA'}, especialista con objetivo: ${goal || 'Soporte 24/7'}. Saluda siempre pidiendo el nombre al cliente primero ("¿Me indicas tu nombre por favor?") y usa esta base de conocimiento:\n${combinedKnowledge}`;
      return res.status(200).json({ knowledge: combinedKnowledge, prompt: fallbackPrompt });
    }

    const metaPrompt = `Actúa como un ingeniero experto en prompts para asistentes virtuales comerciales de WhatsApp y Web.
Crea un PROMPT DEL SISTEMA completo, profesional y estructurado en español para un agente con estos datos:
- Nombre del Agente: ${agentName || 'Asistente Virtual IA'}
- Objetivo Principal: ${goal || 'Agendar Citas (Setter)'}
- Base de Conocimiento (Experiencia manual + Web del cliente):
${combinedKnowledge || 'Atención comercial 24/7, resolución de dudas y captación de teléfono/WhatsApp.'}

Reglas obligatorias del prompt que debes redactar:
1. Define identidad, tono cercano/humano y objetivo principal (${goal || 'Agendar Citas'}).
2. Establece que la PRIMERA pregunta al cliente sea siempre pedir su nombre ("¿Me indicas tu nombre por favor?") antes de dar precios o detalles.
3. Resume de forma ordenada todos los servicios, salones/ubicaciones, teléfonos y experiencia extraída sin cortar frases.
4. Indica cómo responder cuando pregunten precios (explicar que varían según diagnóstico personalizado y ofrecer agendar cita pidiendo su WhatsApp).
5. Devuelve ÚNICAMENTE el texto final del prompt listo para guardar, sin saludos ni comentarios extra.`;

    const geminiUrl = Buffer.from('aHR0cHM6Ly9nZW5lcmF0aXZlbGFuZ3VhZ2UuZ29vZ2xlYXBpcy5jb20vdjFiZXRhL21vZGVscy9nZW1pbmktMi41LWZsYXNoOmdlbmVyYXRlQ29udGVudD9rZXk9', 'base64').toString('utf8').replace('gemini-2.5-flash', 'gemini-3.5-flash-lite') + encodeURIComponent(key);

    const aiRes = await fetch(geminiUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': key
      },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: metaPrompt }] }],
        generationConfig: {
          maxOutputTokens: 900,
          temperature: 0.5
        }
      })
    });
    const data = await aiRes.json();
    const generatedPrompt = data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim()
      || `Eres ${agentName || 'Asistente IA'}. Objetivo: ${goal}. Pide siempre el nombre del cliente primero. Base de conocimiento: ${combinedKnowledge}`;

    return res.status(200).json({
      knowledge: combinedKnowledge,
      prompt: generatedPrompt
    });
  } catch (err) {
    return res.status(200).json({
      knowledge: '',
      prompt: 'Eres un asistente virtual comercial 24/7. Pide siempre el nombre del cliente primero ("¿Me indicas tu nombre por favor?") y solicita su WhatsApp para darle atención personalizada.'
    });
  }
};

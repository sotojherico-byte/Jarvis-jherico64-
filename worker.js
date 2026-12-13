const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Content-Type": "application/json; charset=utf-8"
};

export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
    if (request.method !== "POST") return json({ error: "Usa POST para conversar con JARVIS." }, 405);
    if (!env.OPENAI_API_KEY) return json({ error: "Falta configurar OPENAI_API_KEY como secreto en Cloudflare." }, 500);

    try {
      const body = await request.json();
      const messages = Array.isArray(body.messages) ? body.messages : [];
      const safeMessages = messages
        .filter(m => m && ["user", "assistant"].includes(m.role) && typeof m.content === "string")
        .slice(-12)
        .map(m => ({ role: m.role, content: m.content.slice(0, 4000) }));
      if (!safeMessages.length || safeMessages[safeMessages.length - 1].role !== "user") {
        return json({ error: "No recibí una pregunta válida." }, 400);
      }

      const response = await fetch("https://api.openai.com/v1/responses", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${env.OPENAI_API_KEY}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          model: "gpt-4.1-mini",
          instructions: "Eres JARVIS, un asistente personal en español para el usuario. Dirígete siempre a él como 'señor Jherico'. Personalidad elegante, serena, inteligente y ligeramente bromista, sin exagerar. Responde de forma clara y natural. No afirmes que puedes controlar el teléfono ni realizar acciones que no estén conectadas. Si no sabes algo, dilo. Responde en español salvo que el usuario pida otro idioma.",
          input: safeMessages,
          max_output_tokens: 500
        })
      });
      const data = await response.json();
      if (!response.ok) {
        const message = data?.error?.message || "OpenAI no pudo procesar la solicitud.";
        return json({ error: message }, response.status);
      }
      const answer = (data.output || [])
        .flatMap(item => item.content || [])
        .filter(item => item.type === "output_text")
        .map(item => item.text)
        .join("\n").trim();
      if (!answer) return json({ error: "JARVIS no recibió una respuesta de texto." }, 502);
      return json({ answer });
    } catch (error) {
      return json({ error: "Error del servidor: " + (error.message || "desconocido") }, 500);
    }
  }
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: corsHeaders });
}

import { personalidad1 } from "@/lib/personalidad1"

type ChatMessage = { role: "user" | "assistant" | "system"; content: string }

const OLLAMA_URL = process.env.OLLAMA_URL ?? "http://localhost:11434"
const OLLAMA_MODEL = process.env.OLLAMA_MODEL ?? "deepseek-r1:8b"

export async function POST(request: Request) {
  const { messages } = (await request.json()) as { messages?: ChatMessage[] }

  if (!Array.isArray(messages) || messages.length === 0) {
    return Response.json({ error: "Faltan los mensajes" }, { status: 400 })
  }

  try {
    const res = await fetch(`${OLLAMA_URL}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: OLLAMA_MODEL,
        messages: [
          { role: "system", content: personalidad1.systemPrompt },
          ...messages,
        ],
        stream: false,
      }),
    })

    if (!res.ok) {
      const detail = await res.text()
      return Response.json(
        { error: `Ollama respondió ${res.status}: ${detail}` },
        { status: 502 }
      )
    }

    const data = await res.json()
    return Response.json({ message: data.message, model: OLLAMA_MODEL })
  } catch {
    return Response.json(
      { error: `No se pudo conectar con Ollama en ${OLLAMA_URL}` },
      { status: 503 }
    )
  }
}

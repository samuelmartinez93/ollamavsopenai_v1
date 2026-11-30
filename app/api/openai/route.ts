import { personalidad2 } from "@/lib/personalidad2"

type ChatMessage = { role: "user" | "assistant" | "system"; content: string }

const OPENAI_API_KEY = process.env.OPENAI_API_KEY
const OPENAI_MODEL = process.env.OPENAI_MODEL ?? "gpt-5.4-mini"

export async function POST(request: Request) {
  const { messages } = (await request.json()) as { messages?: ChatMessage[] }

  if (!Array.isArray(messages) || messages.length === 0) {
    return Response.json({ error: "Faltan los mensajes" }, { status: 400 })
  }

  if (!OPENAI_API_KEY) {
    return Response.json(
      { error: "Falta OPENAI_API_KEY en .env.local" },
      { status: 500 }
    )
  }

  try {
    const res = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${OPENAI_API_KEY}`,
      },
      body: JSON.stringify({
        model: OPENAI_MODEL,
        messages: [
          { role: "system", content: personalidad2.systemPrompt },
          ...messages,
        ],
      }),
    })

    if (!res.ok) {
      const detail = await res.text()
      return Response.json(
        { error: `OpenAI respondió ${res.status}: ${detail}` },
        { status: 502 }
      )
    }

    const data = await res.json()
    return Response.json({ message: data.choices[0].message, model: OPENAI_MODEL })
  } catch {
    return Response.json(
      { error: "No se pudo conectar con OpenAI" },
      { status: 503 }
    )
  }
}

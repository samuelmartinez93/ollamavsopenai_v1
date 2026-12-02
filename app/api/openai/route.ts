import { aplicarEstilo } from "@/lib/estilos"
import { leerPeticion } from "@/lib/peticion"
import { personalidad2 } from "@/lib/personalidad2"

const OPENAI_API_KEY = process.env.OPENAI_API_KEY
const OPENAI_MODEL = process.env.OPENAI_MODEL ?? "gpt-5.4-mini"

export async function POST(request: Request) {
  const peticion = await leerPeticion(request)
  if (peticion instanceof Response) return peticion
  const { messages, estilo } = peticion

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
          {
            role: "system",
            content: aplicarEstilo(personalidad2.systemPrompt, estilo),
          },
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
    return Response.json({
      message: data.choices[0].message,
      model: OPENAI_MODEL,
    })
  } catch {
    return Response.json(
      { error: "No se pudo conectar con OpenAI" },
      { status: 503 }
    )
  }
}

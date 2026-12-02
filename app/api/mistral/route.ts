import { aplicarEstilo } from "@/lib/estilos"
import { leerPeticion, type ChatMessage } from "@/lib/peticion"
import { personalidad1 } from "@/lib/personalidad1"

// "ollama" = Mistral en local, gratis. "api" = API de pago de Mistral.
const MISTRAL_PROVIDER = process.env.MISTRAL_PROVIDER ?? "ollama"

const OLLAMA_URL = process.env.OLLAMA_URL ?? "http://localhost:11434"
const MISTRAL_OLLAMA_MODEL = process.env.MISTRAL_OLLAMA_MODEL ?? "mistral"

const MISTRAL_API_KEY = process.env.MISTRAL_API_KEY
const MISTRAL_MODEL = process.env.MISTRAL_MODEL ?? "mistral-small-latest"

async function chatOllama(messages: ChatMessage[]) {
  let res: Response
  try {
    res = await fetch(`${OLLAMA_URL}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: MISTRAL_OLLAMA_MODEL,
        messages,
        stream: false,
      }),
    })
  } catch {
    return Response.json(
      { error: `No se pudo conectar con Ollama en ${OLLAMA_URL}` },
      { status: 503 }
    )
  }

  if (!res.ok) {
    const detail = await res.text()
    return Response.json(
      { error: `Ollama respondió ${res.status}: ${detail}` },
      { status: 502 }
    )
  }

  const data = await res.json()
  return Response.json({ message: data.message, model: MISTRAL_OLLAMA_MODEL })
}

async function chatApi(messages: ChatMessage[]) {
  if (!MISTRAL_API_KEY) {
    return Response.json(
      { error: "Falta MISTRAL_API_KEY en .env.local" },
      { status: 500 }
    )
  }

  let res: Response
  try {
    res = await fetch("https://api.mistral.ai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${MISTRAL_API_KEY}`,
      },
      body: JSON.stringify({ model: MISTRAL_MODEL, messages }),
    })
  } catch {
    return Response.json(
      { error: "No se pudo conectar con Mistral" },
      { status: 503 }
    )
  }

  if (!res.ok) {
    const detail = await res.text()
    return Response.json(
      { error: `Mistral respondió ${res.status}: ${detail}` },
      { status: 502 }
    )
  }

  const data = await res.json()
  return Response.json({
    message: data.choices[0].message,
    model: MISTRAL_MODEL,
  })
}

export async function POST(request: Request) {
  const peticion = await leerPeticion(request)
  if (peticion instanceof Response) return peticion
  const { messages, estilo } = peticion

  // Mistral es Dr. Mistri, con la personalidad que haya elegido el usuario.
  const conPersonalidad: ChatMessage[] = [
    {
      role: "system",
      content: aplicarEstilo(personalidad1.systemPrompt, estilo),
    },
    ...messages,
  ]

  return MISTRAL_PROVIDER === "api"
    ? chatApi(conPersonalidad)
    : chatOllama(conPersonalidad)
}

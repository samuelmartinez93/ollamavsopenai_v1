import { personalidad1 } from "@/lib/personalidad1"

export type ChatMessage = { role: "user" | "assistant"; content: string }

// "ollama": el navegador llama directamente al Ollama del ordenador del usuario.
// "openai" y "mistral": pasan por las rutas del servidor, que guardan las API keys.
export type Provider = "ollama" | "openai" | "mistral"

// Se leen de forma literal para que Next.js las incruste en el bundle al hacer build.
const OLLAMA_URL = (
  process.env.NEXT_PUBLIC_OLLAMA_URL ?? "http://localhost:11434"
).replace(/\/+$/, "")
const OLLAMA_MODEL = process.env.NEXT_PUBLIC_OLLAMA_MODEL ?? "deepseek-r1:8b"

const SERVER_ENDPOINT: Record<Exclude<Provider, "ollama">, string> = {
  openai: "/api/openai",
  mistral: "/api/mistral",
}

export async function* streamReply(
  provider: Provider,
  messages: ChatMessage[],
  signal?: AbortSignal
): AsyncGenerator<string> {
  if (provider === "ollama") {
    yield* streamOllama(messages, signal)
  } else {
    yield* fetchServer(SERVER_ENDPOINT[provider], messages, signal)
  }
}

async function* streamOllama(
  messages: ChatMessage[],
  signal?: AbortSignal
): AsyncGenerator<string> {
  let res: Response
  try {
    res = await fetch(`${OLLAMA_URL}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: OLLAMA_MODEL,
        messages: [
          { role: "system", content: personalidad1.systemPrompt },
          ...messages,
        ],
        stream: true,
      }),
      signal,
    })
  } catch (err) {
    if (signal?.aborted) throw err
    // El navegador no distingue "Ollama apagado" de "CORS rechazado": ambos son
    // un TypeError sin más detalle, así que listamos todo lo que hay que revisar.
    const origen = typeof window === "undefined" ? "" : window.location.origin
    throw new Error(
      `No se pudo conectar con Ollama en ${OLLAMA_URL}. Revisa:\n` +
        `1) Que Ollama esté abierto en este ordenador (ollama serve).\n` +
        `2) Que OLLAMA_ORIGINS incluya ${origen || "el origen de esta web"} y que hayas reiniciado Ollama después de cambiarla.\n` +
        `3) Que el navegador permita a esta web acceder a la red local (Chrome pide permiso; Safari y Brave lo bloquean).`
    )
  }

  if (!res.ok) {
    const detail = await res.text()
    const pista =
      res.status === 404
        ? ` ¿Tienes el modelo descargado? Ejecuta: ollama pull ${OLLAMA_MODEL}`
        : ""
    throw new Error(`Ollama respondió ${res.status}: ${detail}.${pista}`)
  }
  if (!res.body) throw new Error("Ollama no devolvió ninguna respuesta")

  // Ollama responde en NDJSON: un objeto JSON por línea, cada uno con un trozo
  // del mensaje. Un chunk de red puede cortar una línea, así que guardamos el resto.
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader()
  let buffer = ""
  try {
    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      buffer += value

      const lineas = buffer.split("\n")
      buffer = lineas.pop() ?? ""
      for (const linea of lineas) {
        const texto = parseLinea(linea)
        if (texto) yield texto
      }
    }
    const texto = parseLinea(buffer)
    if (texto) yield texto
  } finally {
    reader.releaseLock()
  }
}

function parseLinea(linea: string): string | undefined {
  if (!linea.trim()) return undefined
  const data = JSON.parse(linea) as {
    message?: { content?: string }
    error?: string
  }
  if (data.error) throw new Error(`Ollama: ${data.error}`)
  // deepseek-r1 puede mandar su razonamiento en message.thinking; solo mostramos content.
  return data.message?.content
}

async function* fetchServer(
  endpoint: string,
  messages: ChatMessage[],
  signal?: AbortSignal
): AsyncGenerator<string> {
  const res = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ messages }),
    signal,
  })
  const data = await res.json()
  if (!res.ok) throw new Error(data.error ?? "Error desconocido")
  // Estas rutas no hacen streaming: devolvemos la respuesta entera de una vez.
  yield data.message.content as string
}

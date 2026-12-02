import { esEstiloId, type EstiloId } from "@/lib/estilos"

export type ChatMessage = { role: "user" | "assistant" | "system"; content: string }

// Valida el cuerpo que mandan /api/openai y /api/mistral: { messages, estilo }.
// Devuelve los datos o la Response de error lista para devolver.
export async function leerPeticion(
  request: Request
): Promise<{ messages: ChatMessage[]; estilo: EstiloId } | Response> {
  let body: { messages?: unknown; estilo?: unknown }
  try {
    body = await request.json()
  } catch {
    return Response.json({ error: "El cuerpo no es JSON válido" }, { status: 400 })
  }

  const { messages, estilo } = body
  if (!Array.isArray(messages) || messages.length === 0) {
    return Response.json({ error: "Faltan los mensajes" }, { status: 400 })
  }
  if (!esEstiloId(estilo)) {
    return Response.json(
      { error: `Personalidad no válida: ${String(estilo)}` },
      { status: 400 }
    )
  }

  return { messages: messages as ChatMessage[], estilo }
}

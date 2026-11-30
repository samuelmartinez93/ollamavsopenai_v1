"use client"

import { useRef, useState } from "react"

type ChatMessage = { role: "user" | "assistant"; content: string }

export type Debatiente = {
  id: "pipo" | "facundo"
  nombre: string
  modelo: string
  endpoint: string
}

export type Intervencion = {
  autor: Debatiente["id"]
  ronda: number
  content: string
}

export const PIPO: Debatiente = {
  id: "pipo",
  nombre: "Dr. Pipo",
  modelo: "DeepSeek",
  endpoint: "/api/ollama",
}
export const FACUNDO: Debatiente = {
  id: "facundo",
  nombre: "Don Facundo",
  modelo: "OpenAI",
  endpoint: "/api/openai",
}
export const RONDAS = 2

const TURNOS = [PIPO, FACUNDO]

export function getDebatiente(id: Debatiente["id"]) {
  return id === PIPO.id ? PIPO : FACUNDO
}

// Construye la conversación desde el punto de vista de `yo`: sus intervenciones
// son "assistant" y las del rival le llegan como mensajes "user".
function construirMensajes(
  yo: Debatiente,
  rival: Debatiente,
  tema: string,
  historial: Intervencion[],
  ronda: number
): ChatMessage[] {
  const mensajes: ChatMessage[] = []
  let pendiente = `Tema del debate propuesto por el público: "${tema}"
Estás debatiendo cara a cara con ${rival.nombre}, que piensa exactamente lo contrario que tú. Tenéis ${RONDAS} intervenciones cada uno.`

  for (const intervencion of historial) {
    if (intervencion.autor === yo.id) {
      mensajes.push({ role: "user", content: pendiente })
      mensajes.push({ role: "assistant", content: intervencion.content })
      pendiente = ""
    } else {
      pendiente += `\n\n${rival.nombre} dice: ${intervencion.content}`
    }
  }

  const instruccion =
    ronda === RONDAS
      ? `Esta es tu intervención ${ronda} de ${RONDAS}, la ÚLTIMA: cierra el debate con tu opinión final, a modo de epílogo.`
      : historial.length === 0
        ? `Intervención ${ronda} de ${RONDAS}: abre el debate defendiendo TU postura según tu personalidad e ideología.`
        : `Intervención ${ronda} de ${RONDAS}: responde a ${rival.nombre}.`
  mensajes.push({ role: "user", content: `${pendiente.trim()}\n\n${instruccion}` })

  return mensajes
}

export function useDebate() {
  const [tema, setTema] = useState<string | null>(null)
  const [intervenciones, setIntervenciones] = useState<Intervencion[]>([])
  const [turno, setTurno] = useState<{ autor: Debatiente; ronda: number } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const abortRef = useRef<AbortController | null>(null)

  async function iniciar(nuevoTema: string) {
    if (abortRef.current) return

    const controller = new AbortController()
    abortRef.current = controller
    let historial: Intervencion[] = []

    setTema(nuevoTema)
    setIntervenciones([])
    setError(null)

    try {
      for (let ronda = 1; ronda <= RONDAS; ronda++) {
        for (const yo of TURNOS) {
          const rival = yo === PIPO ? FACUNDO : PIPO
          setTurno({ autor: yo, ronda })

          const res = await fetch(yo.endpoint, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              messages: construirMensajes(yo, rival, nuevoTema, historial, ronda),
            }),
            signal: controller.signal,
          })
          const data = await res.json()
          if (!res.ok) throw new Error(`${yo.nombre}: ${data.error ?? "Error desconocido"}`)

          historial = [
            ...historial,
            { autor: yo.id, ronda, content: data.message.content.trim() },
          ]
          setIntervenciones(historial)
        }
      }
    } catch (err) {
      if (!controller.signal.aborted) {
        setError(err instanceof Error ? err.message : String(err))
      }
    } finally {
      setTurno(null)
      abortRef.current = null
    }
  }

  function detener() {
    abortRef.current?.abort()
  }

  return { tema, intervenciones, turno, error, iniciar, detener }
}

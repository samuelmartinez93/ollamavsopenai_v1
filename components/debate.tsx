"use client"

import { useRef, useState } from "react"

import { streamReply, type ChatMessage, type Provider } from "@/lib/stream-reply"

export type Participante = {
  id: "pipo" | "facundo" | "mistri"
  nombre: string
  modelo: string
  provider: Provider
  rol: "debatiente" | "mediador"
}

export type Intervencion = {
  autor: Participante["id"]
  ronda: number
  content: string
}

export const PIPO: Participante = {
  id: "pipo",
  nombre: "Dr. Pipo",
  modelo: "DeepSeek",
  provider: "ollama",
  rol: "debatiente",
}
export const FACUNDO: Participante = {
  id: "facundo",
  nombre: "Don Facundo",
  modelo: "OpenAI",
  provider: "openai",
  rol: "debatiente",
}
export const MISTRI: Participante = {
  id: "mistri",
  nombre: "Mistri",
  modelo: "Mistral",
  provider: "mistral",
  rol: "mediador",
}
export const RONDAS = 5

// Orden de palabra en cada ronda: los dos debatientes y cierra la mediadora.
const TURNOS = [PIPO, FACUNDO, MISTRI]

export function getParticipante(id: Participante["id"]) {
  return TURNOS.find((p) => p.id === id)!
}

function presentacion(yo: Participante, tema: string) {
  const base = `Tema del debate propuesto por el público: "${tema}"`
  if (yo.rol === "mediador") {
    return `${base}
Moderas el debate entre ${PIPO.nombre} (independentista catalán de izquierdas) y ${FACUNDO.nombre} (nacionalista español de derechas). Hay ${RONDAS} rondas; en cada una hablan ellos dos y después intervienes tú.`
  }
  const rival = yo === PIPO ? FACUNDO : PIPO
  return `${base}
Estás debatiendo cara a cara con ${rival.nombre}, que piensa exactamente lo contrario que tú. Modera ${MISTRI.nombre}, una mediadora neutral. Hay ${RONDAS} rondas.`
}

function instruccion(yo: Participante, ronda: number, esPrimero: boolean) {
  const ultima = ronda === RONDAS
  if (yo.rol === "mediador") {
    return ultima
      ? `Ronda ${ronda} de ${RONDAS}, la ÚLTIMA: cierra el debate con una conclusión neutral que busque la paz y el entendimiento entre ambos.`
      : `Ronda ${ronda} de ${RONDAS}: media entre los dos, rebaja la tensión, señala algún punto en común y reconduce el debate.`
  }
  if (ultima) {
    return `Ronda ${ronda} de ${RONDAS}, la ÚLTIMA: cierra con tu opinión final, a modo de epílogo.`
  }
  return esPrimero
    ? `Ronda ${ronda} de ${RONDAS}: abre el debate defendiendo TU postura según tu personalidad e ideología.`
    : `Ronda ${ronda} de ${RONDAS}: responde.`
}

// Construye la conversación desde el punto de vista de `yo`: sus intervenciones
// son "assistant" y las de los demás le llegan, con su nombre, como "user".
function construirMensajes(
  yo: Participante,
  tema: string,
  historial: Intervencion[],
  ronda: number
): ChatMessage[] {
  const mensajes: ChatMessage[] = []
  let pendiente = presentacion(yo, tema)

  for (const intervencion of historial) {
    if (intervencion.autor === yo.id) {
      mensajes.push({ role: "user", content: pendiente.trim() })
      mensajes.push({ role: "assistant", content: intervencion.content })
      pendiente = ""
    } else {
      const autor = getParticipante(intervencion.autor)
      pendiente += `\n\n${autor.nombre} dice: ${intervencion.content}`
    }
  }

  const texto = `${pendiente.trim()}\n\n${instruccion(yo, ronda, historial.length === 0)}`
  mensajes.push({ role: "user", content: texto })

  return mensajes
}

export function useDebate() {
  const [tema, setTema] = useState<string | null>(null)
  const [intervenciones, setIntervenciones] = useState<Intervencion[]>([])
  const [turno, setTurno] = useState<{
    autor: Participante
    ronda: number
    texto: string
  } | null>(null)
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
          let texto = ""
          setTurno({ autor: yo, ronda, texto })

          try {
            for await (const trozo of streamReply(
              yo.provider,
              construirMensajes(yo, nuevoTema, historial, ronda),
              controller.signal
            )) {
              texto += trozo
              setTurno({ autor: yo, ronda, texto })
            }
          } catch (err) {
            if (controller.signal.aborted) throw err
            throw new Error(
              `${yo.nombre}: ${err instanceof Error ? err.message : String(err)}`
            )
          }

          historial = [...historial, { autor: yo.id, ronda, content: texto.trim() }]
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

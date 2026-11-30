"use client"

import { useState } from "react"

import { ChatInput } from "@/components/chat-input"
import { getDebatiente, PIPO, RONDAS, useDebate } from "@/components/debate"
import { cn } from "@/lib/utils"

export function Chat() {
  const { tema, intervenciones, turno, error, iniciar, detener } = useDebate()
  const [input, setInput] = useState("")

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const nuevoTema = input.trim()
    if (!nuevoTema || turno) return

    setInput("")
    iniciar(nuevoTema)
  }

  return (
    <>
      <div className="flex flex-1 flex-col gap-4 overflow-y-auto px-2 pb-6">
        {tema && (
          <div className="neumorphic-inset self-center rounded-3xl px-5 py-3 text-center text-slate-700">
            <span className="block text-xs font-semibold tracking-wide text-slate-500 uppercase">
              Tema del debate
            </span>
            {tema}
          </div>
        )}

        {intervenciones.map((intervencion, i) => {
          const autor = getDebatiente(intervencion.autor)
          return (
            <div
              key={i}
              className={cn(
                "neumorphic-sm max-w-[80%] rounded-3xl px-5 py-3 whitespace-pre-wrap text-slate-700",
                autor === PIPO ? "self-start" : "self-end"
              )}
            >
              <span
                className={cn(
                  "mb-1 block text-xs font-semibold",
                  autor === PIPO ? "text-amber-600" : "text-red-700"
                )}
              >
                {autor.nombre} · {autor.modelo} ·{" "}
                {intervencion.ronda === RONDAS
                  ? "Epílogo"
                  : `${intervencion.ronda}/${RONDAS}`}
              </span>
              {intervencion.content}
            </div>
          )
        })}

        {turno && (
          <p
            className={cn(
              "px-5 text-slate-500",
              turno.autor === PIPO ? "self-start" : "self-end"
            )}
          >
            {turno.autor.nombre} está pensando... ({turno.ronda}/{RONDAS})
          </p>
        )}
        {error && <p className="self-center px-5 text-red-600">{error}</p>}
      </div>

      {turno && (
        <button
          type="button"
          onClick={detener}
          className="mb-3 self-center text-sm text-slate-500 underline hover:text-slate-700"
        >
          Detener debate
        </button>
      )}

      <form onSubmit={handleSubmit}>
        <ChatInput
          placeholder="Propón un tema u opinión para el debate..."
          value={input}
          onChange={(e) => setInput(e.target.value)}
          disabled={!!turno}
        />
      </form>
    </>
  )
}

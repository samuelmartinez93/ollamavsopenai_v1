"use client"

import { useEffect, useRef, useState } from "react"
import type { BoopFace, BoopFaceAction } from "boopface"

// "esperando": su modelo está generando. "pensando": DeepSeek razona.
// "hablando": DeepSeek ya está escribiendo su respuesta.
export type EstadoAvatar = "inactivo" | "esperando" | "pensando" | "hablando"

export function Avatar({
  skin,
  size = 72,
  estado,
  accion,
  clave,
  retraso = 0,
  ciclo = [],
  cadaMs = 7000,
}: {
  skin: number
  size?: number
  estado: EstadoAvatar
  // Gesto que se reproduce cuando el avatar está inactivo; cambiar `clave`
  // lo vuelve a reproducir aunque la acción sea la misma.
  accion: BoopFaceAction | null
  clave: string
  // Milisegundos de espera antes del gesto, para que se vea bien y los
  // avatares reaccionen uno detrás de otro.
  retraso?: number
  // Gestos que repite en bucle, uno cada `cadaMs`, para mantener su actitud:
  // mientras espera alterna la espera con ellos y, inactivo, los va repitiendo.
  ciclo?: readonly BoopFaceAction[]
  cadaMs?: number
}) {
  const contenedorRef = useRef<HTMLDivElement>(null)
  const avatarRef = useRef<BoopFace | null>(null)
  const [listo, setListo] = useState(false)

  // El componente registra un custom element, así que solo se carga en el navegador.
  useEffect(() => {
    let vivo = true
    import("boopface")
      .then(() => customElements.whenDefined("boop-face"))
      .then(() => {
        if (vivo) setListo(true)
      })
    return () => {
      vivo = false
    }
  }, [])

  // Creamos <boop-face> a mano en lugar de con JSX: React 19 asigna las props
  // de un custom element ya registrado como propiedades (avatar.view = "3d") y
  // `view` es de solo lectura. Además BoopFace solo lee `view` y `skin` al
  // montarse, así que los atributos tienen que estar puestos antes de añadirlo.
  useEffect(() => {
    const contenedor = contenedorRef.current
    if (!listo || !contenedor) return

    const avatar = document.createElement("boop-face")
    avatar.setAttribute("view", "3d")
    avatar.setAttribute("skin", String(skin))
    avatar.setAttribute("size", String(size))
    avatar.setAttribute("auto-sleep", "0")
    contenedor.appendChild(avatar)
    avatarRef.current = avatar

    return () => {
      avatar.remove()
      avatarRef.current = null
    }
  }, [listo, skin, size])

  // El array cambia en cada render; lo comparamos por contenido.
  const cicloClave = ciclo.join("|")

  useEffect(() => {
    const avatar = avatarRef.current
    if (!listo || !avatar) return

    const gestos = cicloClave ? (cicloClave.split("|") as BoopFaceAction[]) : []
    let cancelado = false
    const timers: ReturnType<typeof setTimeout>[] = []
    const esperar = (ms: number) =>
      new Promise<void>((resolve) => timers.push(setTimeout(resolve, ms)))

    async function animar(avatar: BoopFace) {
      if (estado === "pensando") {
        avatar.startWaiting({ variant: "bloom" })
        return
      }
      if (estado === "hablando") {
        avatar.startSpeaking()
        return
      }

      if (estado === "esperando") avatar.startWaiting()
      else if (accion) {
        await esperar(retraso)
        if (cancelado) return
        await avatar.play(accion)
      } else avatar.stopWaiting().reset()

      for (let n = 0; gestos.length > 0; n++) {
        await esperar(cadaMs)
        if (cancelado) return
        await avatar.play(gestos[n % gestos.length])
        if (cancelado) return
        if (estado === "esperando") avatar.startWaiting()
      }
    }

    animar(avatar)
    return () => {
      cancelado = true
      timers.forEach(clearTimeout)
    }
  }, [listo, skin, size, estado, accion, clave, retraso, cicloClave, cadaMs])

  return <div ref={contenedorRef} style={{ width: size, height: size }} />
}

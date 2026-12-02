"use client"

import { useRef, useState } from "react"

import { ESTILOS, getEstilo, type EstiloId } from "@/lib/estilos"
import {
  streamReply,
  type ChatMessage,
  type Provider,
} from "@/lib/stream-reply"

export type Participante = {
  id: "mistral" | "openai" | "deepseek"
  nombre: string
  modelo: string
  provider: Provider
  rol: "debatiente" | "moderador"
  // Skin de su avatar de BoopFace (https://boopface.com).
  skin: number
}

export type Debatiente = "mistral" | "openai"

export type TipoTurno = "intervencion" | "moderacion" | "sintesis"

export type Intervencion = {
  autor: Participante["id"]
  ronda: number
  tipo: TipoTurno
  // Solo los debatientes tienen personalidad.
  estilo?: EstiloId
  content: string
  // Solo DeepSeek razona antes de responder.
  razonamiento?: string
}

export type ConfigDebate = {
  tema: string
  // Personalidad de cada debatiente en cada ronda (posición 0 = ronda 1).
  estilos: Record<Debatiente, EstiloId[]>
}

export const MISTRAL: Participante = {
  id: "mistral",
  nombre: "Dr. Mistri",
  modelo: "Mistral",
  provider: "mistral",
  rol: "debatiente",
  skin: 1102, // Wood · Oak
}
export const OPENAI: Participante = {
  id: "openai",
  nombre: "Ailvaro",
  modelo: "OpenAI",
  provider: "openai",
  rol: "debatiente",
  skin: 1401, // Fabric · Denim
}
export const DEEPSEEK: Participante = {
  id: "deepseek",
  nombre: "David Seco",
  modelo: "DeepSeek",
  provider: "ollama",
  rol: "moderador",
  skin: 1606, // Nature · Galaxy
}
export const PARTICIPANTES = [MISTRAL, OPENAI, DEEPSEEK]
export const RONDAS = 3

type Paso = { autor: Participante; ronda: number; tipo: TipoTurno }

// En cada ronda hablan los dos debatientes y después modera DeepSeek.
// Su última intervención es la síntesis final.
const PLAN: Paso[] = Array.from({ length: RONDAS }, (_, i) => i + 1).flatMap(
  (ronda): Paso[] => [
    { autor: MISTRAL, ronda, tipo: "intervencion" },
    { autor: OPENAI, ronda, tipo: "intervencion" },
    {
      autor: DEEPSEEK,
      ronda,
      tipo: ronda === RONDAS ? "sintesis" : "moderacion",
    },
  ]
)
export const TOTAL_TURNOS = PLAN.length

// Con la rotación activada, cada debatiente cambia de personalidad cada
// RONDAS_POR_PERSONALIDAD rondas. Pon 2 para que cambie cada dos rondas.
const RONDAS_POR_PERSONALIDAD = 1

// Decide de antemano la personalidad de cada ronda: la primera es la elegida y,
// si se rota, las siguientes son otras al azar. Se guarda en la configuración
// para que un reintento siga con las mismas.
export function planificarEstilos(inicial: EstiloId, rotar: boolean) {
  const estilos: EstiloId[] = [inicial]
  for (let ronda = 2; ronda <= RONDAS; ronda++) {
    const anterior = estilos[estilos.length - 1]
    if (!rotar || (ronda - 1) % RONDAS_POR_PERSONALIDAD !== 0) {
      estilos.push(anterior)
      continue
    }
    const otros = ESTILOS.filter((e) => e.id !== anterior)
    estilos.push(otros[Math.floor(Math.random() * otros.length)].id)
  }
  return estilos
}

export function estiloEnRonda(
  config: ConfigDebate,
  id: Debatiente,
  ronda: number
) {
  return config.estilos[id][ronda - 1]
}

export function getParticipante(id: Participante["id"]) {
  return PARTICIPANTES.find((p) => p.id === id)!
}

const DESCRIPCION: Record<Debatiente, string> = {
  mistral: "independentista catalán de izquierdas",
  openai: "nacionalista español de derechas",
}

// --- Mensajes para los debatientes -----------------------------------------

function presentacion(yo: Participante, config: ConfigDebate) {
  const rival = yo === MISTRAL ? OPENAI : MISTRAL
  return `Tema del debate propuesto por el público: "${config.tema}"
Estás debatiendo cara a cara con ${rival.nombre}, que piensa lo contrario que tú. Modera ${DEEPSEEK.nombre}, un moderador neutral. Hay ${RONDAS} rondas.
Habla solo como ${yo.nombre}: no escribas las intervenciones de ${rival.nombre} ni de ${DEEPSEEK.nombre}.`
}

function instruccion(
  yo: Participante,
  config: ConfigDebate,
  ronda: number,
  esPrimero: boolean
) {
  const id = yo.id as Debatiente
  const estilo = estiloEnRonda(config, id, ronda)
  const cambio =
    ronda > 1 && estilo !== estiloEnRonda(config, id, ronda - 1)
      ? `ATENCIÓN: en esta ronda cambias de personalidad y ahora eres ${getEstilo(estilo).nombre.toUpperCase()}. Que se note en cómo argumentas.\n`
      : ""

  if (ronda === RONDAS) {
    return `${cambio}Ronda ${ronda} de ${RONDAS}, la ÚLTIMA: cierra con tu opinión final sobre el tema. No le pongas título ni etiqueta.`
  }
  return esPrimero
    ? `${cambio}Ronda ${ronda} de ${RONDAS}: abre el debate defendiendo TU postura sobre el tema según tu personalidad e ideología.`
    : `${cambio}Ronda ${ronda} de ${RONDAS}: responde, sin salirte del tema.`
}

// Construye la conversación desde el punto de vista de `yo`: sus intervenciones
// son "assistant" y las de los demás le llegan, con su nombre, como "user".
function mensajesDebatiente(
  yo: Participante,
  config: ConfigDebate,
  historial: Intervencion[],
  ronda: number
): ChatMessage[] {
  const mensajes: ChatMessage[] = []
  let pendiente = presentacion(yo, config)

  for (const intervencion of historial) {
    if (intervencion.autor === yo.id) {
      mensajes.push({ role: "user", content: pendiente.trim() })
      mensajes.push({ role: "assistant", content: intervencion.content })
      pendiente = ""
    } else {
      const autor = getParticipante(intervencion.autor)
      const etiqueta =
        autor === DEEPSEEK ? `${autor.nombre} (moderador)` : autor.nombre
      pendiente += `\n\n${etiqueta} dice: ${intervencion.content}`
    }
  }

  const texto = `${pendiente.trim()}\n\n${instruccion(yo, config, ronda, historial.length === 0)}`
  mensajes.push({ role: "user", content: texto })

  return mensajes
}

// --- Mensajes para el moderador --------------------------------------------

// A el moderador le damos el debate como una transcripción cerrada dentro de un
// único mensaje, en lugar de como conversación: así no se confunde de papel ni
// se pone a continuar el diálogo como si fuera uno de los debatientes.
function mensajesModerador(
  config: ConfigDebate,
  historial: Intervencion[],
  paso: Paso
): ChatMessage[] {
  const participantes = ([MISTRAL, OPENAI] as const)
    .map((p) => {
      const id = p.id as Debatiente
      const estilos = [...new Set(config.estilos[id])].map((e) => {
        const estilo = getEstilo(e)
        return `${estilo.nombre.toLowerCase()} (${estilo.descripcion.toLowerCase()})`
      })
      return `- ${p.nombre} (${DESCRIPCION[id]}). Personalidad al argumentar: ${estilos.join("; después, ")}`
    })
    .join("\n")

  // Cada intervención lleva la personalidad con la que se dijo, porque puede
  // cambiar de una ronda a otra.
  const transcripcion = historial
    .map((i) => {
      const autor = getParticipante(i.autor)
      const nombre =
        autor === DEEPSEEK
          ? `${autor.nombre} (tú)`
          : `${autor.nombre} (${getEstilo(i.estilo!).nombre.toLowerCase()})`
      return `[Ronda ${i.ronda}] ${nombre}: ${i.content}`
    })
    .join("\n\n")

  const tarea =
    paso.tipo === "sintesis"
      ? `El debate ha terminado. Escribe la síntesis final del debate sobre el tema, con EXACTAMENTE este formato y nada más:

ACUERDOS:
- (puntos sobre el tema en los que ambos coinciden; si no hay ninguno real, dilo)
DESACUERDOS:
- (puntos sobre el tema en los que chocan, indicando qué defiende cada uno)
CUESTIÓN ABIERTA:
(una sola pregunta sobre el tema que haya quedado sin resolver)`
      : `Acaba la ronda ${paso.ronda} de ${RONDAS}. Modera en 2 a 4 frases: resume con neutralidad qué ha defendido cada uno sobre el tema en esta ronda, señala un punto de choque o un punto en común y lanza una pregunta concreta sobre el tema para la siguiente ronda. Si alguno se ha desviado del tema o ha insultado, recondúcelo con serenidad.`

  const contenido = `Tema del debate: "${config.tema}"

Participantes:
${participantes}
Tú eres ${DEEPSEEK.nombre}, el moderador neutral. No participas en el debate.

TRANSCRIPCIÓN DEL DEBATE (solo para que la leas; no la continúes):
${transcripcion}
FIN DE LA TRANSCRIPCIÓN

TU TAREA:
${tarea}

Recuerda: escribe solo como moderador y solo sobre el tema. No escribas como ${MISTRAL.nombre} ni como ${OPENAI.nombre}, no imites su tono, no insultes, no des tu opinión ni tomes partido, y no empieces con tu nombre.`

  return [{ role: "user", content: contenido }]
}

// --- Limpieza de respuestas -------------------------------------------------

function escapar(texto: string) {
  return texto.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
}

// Versiones antiguas de Ollama no separan el razonamiento y lo mandan entre
// etiquetas <think> dentro del contenido. Lo separamos aquí también.
function separarRazonamiento(texto: string) {
  const inicio = texto.indexOf("<think>")
  if (inicio === -1) return { razonamiento: "", respuesta: texto }
  const fin = texto.indexOf("</think>", inicio)
  if (fin === -1) {
    return {
      razonamiento: texto.slice(inicio + 7),
      respuesta: texto.slice(0, inicio),
    }
  }
  return {
    razonamiento: texto.slice(inicio + 7, fin),
    respuesta: texto.slice(0, inicio) + texto.slice(fin + 8),
  }
}

// Etiquetas con las que algunos modelos encabezan la respuesta: "Epíleg:",
// "Respuesta contundente:", "Conclusión final:"...
const ETIQUETA_INICIAL =
  /^(ep[íi]l[eo]g[oa]?|conclusi[óo]n?|resposta|respuesta|r[eè]plica|contrarr[eé]plica|intervenci[óo]n?|opini[óo]n?|cierre|tancament)\b[^:\n]{0,40}:\s*/i

// Quita el Markdown y las acotaciones que no queremos en la burbuja.
function quitarFormato(texto: string) {
  return (
    texto
      // **negrita**, __negrita__, *cursiva* y _cursiva_
      .replace(/\*\*([\s\S]+?)\*\*/g, "$1")
      .replace(/__([\s\S]+?)__/g, "$1")
      .replace(/(^|[^\w*])\*(?!\s)([^*\n]+?)\*(?!\w)/g, "$1$2")
      .replace(/(^|[^\w])_(?!\s)([^_\n]+?)_(?!\w)/g, "$1$2")
      // Asteriscos sueltos y viñetas con asterisco
      .replace(/^(\s*)\*\s+/gm, "$1- ")
      .replace(/\*+/g, "")
      // Títulos de Markdown
      .replace(/^#{1,6}\s*/gm, "")
      // Acotaciones en una línea propia: "(Epíleg)", "[resposta contundent]"
      .replace(/^\s*[([][^)\]\n]{1,60}[)\]]\s*[:.\-–—]?\s*$/gm, "")
      // ...o al principio del texto
      .replace(/^\s*[([][^)\]\n]{1,60}[)\]]\s*[:.\-–—]?\s*/, "")
      .replace(ETIQUETA_INICIAL, "")
      .replace(/\n{3,}/g, "\n\n")
      .trim()
  )
}

// Quita el "Nombre dice:" con el que a veces empiezan los modelos, el formato
// Markdown y las acotaciones, y corta la respuesta si se pone a escribir lo que
// dicen los demás.
function limpiar(texto: string, yo: Participante) {
  const nombres = PARTICIPANTES.map((p) => escapar(p.nombre)).join("|")
  const prefijoPropio = new RegExp(
    `^[\\s*_#]*${escapar(yo.nombre)}[\\s*_]*(\\(.*?\\))?[\\s*_]*(dice)?[\\s*_]*:[\\s*_]*`,
    "i"
  )
  const suplantacion = new RegExp(
    `\\n[\\s*_#]*(\\[Ronda \\d|(${nombres})[\\s*_]*(\\(.*?\\))?[\\s*_]*dice[\\s*_]*:)`,
    "i"
  )

  let limpio = texto.trim().replace(prefijoPropio, "")
  const corte = limpio.search(suplantacion)
  if (corte > 0) limpio = limpio.slice(0, corte)
  return quitarFormato(limpio)
}

// --- Síntesis ---------------------------------------------------------------

export type Sintesis = {
  acuerdos: string
  desacuerdos: string
  cuestion: string
}

const SECCIONES: [keyof Sintesis, RegExp][] = [
  ["acuerdos", /^ACUERDOS$/i],
  ["desacuerdos", /^DESACUERDOS$/i],
  ["cuestion", /^CUESTI[ÓO]N(ES)? ABIERTAS?$/i],
]

// Parte la síntesis de DeepSeek en sus tres apartados. Si el modelo no ha
// respetado el formato, devuelve null y se muestra el texto tal cual.
export function parsearSintesis(texto: string): Sintesis | null {
  const sintesis: Sintesis = { acuerdos: "", desacuerdos: "", cuestion: "" }
  let actual: keyof Sintesis | null = null
  let encontradas = 0

  for (const linea of texto.split("\n")) {
    const cabecera = linea.match(/^[\s*_#]*([^:*_#]+?)[\s*_]*:[\s*_]*(.*)$/)
    const seccion = cabecera
      ? SECCIONES.find(([, re]) => re.test(cabecera[1].trim()))
      : undefined
    if (cabecera && seccion) {
      actual = seccion[0]
      encontradas++
      if (cabecera[2].trim()) sintesis[actual] += `${cabecera[2].trim()}\n`
    } else if (actual) {
      sintesis[actual] += `${linea}\n`
    }
  }

  if (encontradas < 2) return null
  sintesis.acuerdos = sintesis.acuerdos.trim()
  sintesis.desacuerdos = sintesis.desacuerdos.trim()
  sintesis.cuestion = sintesis.cuestion.trim()
  return sintesis
}

// --- Hook -------------------------------------------------------------------

export type TurnoEnCurso = {
  paso: number
  autor: Participante
  ronda: number
  tipo: TipoTurno
  estilo?: EstiloId
  texto: string
  razonamiento: string
}

export function useDebate() {
  const [config, setConfig] = useState<ConfigDebate | null>(null)
  const [intervenciones, setIntervenciones] = useState<Intervencion[]>([])
  const [turno, setTurno] = useState<TurnoEnCurso | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [autorError, setAutorError] = useState<Participante["id"] | null>(null)
  const abortRef = useRef<AbortController | null>(null)

  // Ejecuta el plan a partir del turno `desde.length`, así un reintento retoma
  // el debate donde falló en lugar de empezarlo otra vez.
  async function ejecutar(cfg: ConfigDebate, desde: Intervencion[]) {
    if (abortRef.current) return

    const controller = new AbortController()
    abortRef.current = controller
    let historial = desde
    let hablando: Participante | null = null

    setConfig(cfg)
    setIntervenciones(historial)
    setError(null)
    setAutorError(null)

    try {
      for (let paso = historial.length; paso < PLAN.length; paso++) {
        const { autor, ronda, tipo } = PLAN[paso]
        hablando = autor
        const estilo =
          autor.rol === "debatiente"
            ? estiloEnRonda(cfg, autor.id as Debatiente, ronda)
            : undefined
        let bruto = ""
        let razonamiento = ""
        setTurno({
          paso,
          autor,
          ronda,
          tipo,
          estilo,
          texto: "",
          razonamiento: "",
        })

        const mensajes =
          autor.rol === "moderador"
            ? mensajesModerador(cfg, historial, PLAN[paso])
            : mensajesDebatiente(autor, cfg, historial, ronda)

        try {
          for await (const trozo of streamReply(autor.provider, mensajes, {
            signal: controller.signal,
            estilo,
          })) {
            if (trozo.tipo === "razonamiento") razonamiento += trozo.texto
            else bruto += trozo.texto

            const separado = separarRazonamiento(bruto)
            setTurno({
              paso,
              autor,
              ronda,
              tipo,
              estilo,
              texto: separado.respuesta,
              razonamiento: razonamiento + separado.razonamiento,
            })
          }
        } catch (err) {
          if (controller.signal.aborted) throw err
          throw new Error(
            `${autor.nombre} (${autor.modelo}): ${err instanceof Error ? err.message : String(err)}`
          )
        }

        const separado = separarRazonamiento(bruto)
        const content = limpiar(separado.respuesta, autor)
        if (!content) {
          throw new Error(
            `${autor.nombre} (${autor.modelo}) no ha respondido nada`
          )
        }

        historial = [
          ...historial,
          {
            autor: autor.id,
            ronda,
            tipo,
            estilo,
            content,
            razonamiento:
              (razonamiento + separado.razonamiento).trim() || undefined,
          },
        ]
        setIntervenciones(historial)
      }
    } catch (err) {
      if (!controller.signal.aborted) {
        setError(err instanceof Error ? err.message : String(err))
        setAutorError(hablando?.id ?? null)
      }
    } finally {
      setTurno(null)
      abortRef.current = null
    }
  }

  function iniciar(cfg: ConfigDebate) {
    return ejecutar(cfg, [])
  }

  // Conserva la pregunta, las personalidades y los turnos ya generados.
  function reintentar() {
    if (config) return ejecutar(config, intervenciones)
  }

  function detener() {
    abortRef.current?.abort()
  }

  const completo = intervenciones.length === TOTAL_TURNOS

  return {
    config,
    intervenciones,
    turno,
    error,
    autorError,
    completo,
    iniciar,
    reintentar,
    detener,
  }
}

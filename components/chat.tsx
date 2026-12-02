"use client"

import { useEffect, useRef, useState, useSyncExternalStore } from "react"
import type { BoopFaceAction } from "boopface"
import {
  RiArrowLeftSLine,
  RiArrowRightSLine,
  RiPauseFill,
  RiPlayFill,
  RiRefreshLine,
  RiStopFill,
} from "@remixicon/react"

import { Avatar, type EstadoAvatar } from "@/components/avatar"
import { ChatInput } from "@/components/chat-input"
import {
  OPENAI,
  getParticipante,
  DEEPSEEK,
  PARTICIPANTES,
  parsearSintesis,
  MISTRAL,
  planificarEstilos,
  RONDAS,
  TOTAL_TURNOS,
  useDebate,
  type Intervencion,
  type Participante,
  type TurnoEnCurso,
} from "@/components/debate"
import { EstiloSelect } from "@/components/estilo-select"
import { getEstilo, type EstiloId } from "@/lib/estilos"
import { actitudDe, reaccionAlEscuchar, reaccionPara } from "@/lib/reacciones"
import { cn } from "@/lib/utils"

// Tiempo que se queda cada turno en pantalla al reproducir el debate.
const MS_POR_TURNO = 5000
// Al marcar un turno, primero reacciona quien habla y un poco después le
// contesta con un gesto el avatar del turno anterior.
const RETRASO_HABLA = 400
const RETRASO_ESCUCHA = 1600

type Gesto = { accion: BoopFaceAction | null; clave: string; retraso: number }
const SIN_GESTO: Gesto = { accion: null, clave: "", retraso: 0 }

// Cada cuánto repite cada avatar su actitud. Son distintos para que no se
// muevan todos a la vez.
const CICLO_MS: Record<Participante["id"], number> = {
  mistral: 6500,
  openai: 7300,
  deepseek: 8100,
}
// Mientras escribe, el gesto de su personalidad sale más a menudo.
const CICLO_ESCRIBIENDO_MS = 3500

function idTurno(i: Intervencion) {
  return `${i.autor}-${i.ronda}-${i.tipo}`
}

function reaccionDe(i: Intervencion) {
  return reaccionPara({ ...i, rol: getParticipante(i.autor).rol })
}

// Colores a juego con la skin de cada avatar.
const COLOR: Record<Participante["id"], string> = {
  mistral: "text-amber-800",
  openai: "text-blue-800",
  deepseek: "text-violet-700",
}

type Filtro = "todos" | Participante["id"]

export function Chat() {
  const {
    config,
    intervenciones,
    turno,
    error,
    autorError,
    completo,
    iniciar,
    reintentar,
    detener,
  } = useDebate()

  const [input, setInput] = useState("")
  const [estiloMistral, setEstiloMistral] = useState<EstiloId>("esceptica")
  const [estiloOpenai, setEstiloOpenai] = useState<EstiloId>("estratega")
  const [rotar, setRotar] = useState(true)

  // null = seguir siempre el último turno recibido.
  const [indice, setIndice] = useState<number | null>(null)
  const [filtro, setFiltro] = useState<Filtro>("todos")
  const [reproduciendo, setReproduciendo] = useState(false)

  const generando = !!turno
  const tema = input.trim()

  const visibles =
    filtro === "todos"
      ? intervenciones
      : intervenciones.filter((i) => i.autor === filtro)
  const ultimo = visibles.length - 1
  const posicion = indice === null ? ultimo : Math.min(indice, ultimo)

  // La última burbuja de cada participante mantiene su actitud (la reacción a
  // su mensaje y el gesto de su personalidad) mientras espera su siguiente
  // turno. Si ya está escribiendo otro, se encarga el avatar del turno en curso.
  const ultimaDe = new Map<Participante["id"], Intervencion>()
  for (const i of intervenciones) ultimaDe.set(i.autor, i)

  function cicloPara(intervencion: Intervencion): BoopFaceAction[] {
    if (ultimaDe.get(intervencion.autor) !== intervencion) return []
    if (turno?.autor.id === intervencion.autor) return []
    return [reaccionDe(intervencion), actitudDe(intervencion.estilo)]
  }

  // Turnos en los que el debatiente estrena personalidad.
  const cambiosDeEstilo = new Set<Intervencion>()
  const estiloAnterior = new Map<Participante["id"], EstiloId | undefined>()
  for (const i of intervenciones) {
    if (
      estiloAnterior.has(i.autor) &&
      estiloAnterior.get(i.autor) !== i.estilo
    ) {
      cambiosDeEstilo.add(i)
    }
    estiloAnterior.set(i.autor, i.estilo)
  }

  function gestoPara(i: number): Gesto {
    const foco = visibles[posicion]
    const intervencion = visibles[i]
    if (!foco) return SIN_GESTO
    if (i === posicion) {
      return {
        accion: reaccionDe(foco),
        clave: `habla-${idTurno(foco)}`,
        retraso: RETRASO_HABLA,
      }
    }
    if (i === posicion - 1 && intervencion.autor !== foco.autor) {
      return {
        accion: reaccionAlEscuchar(
          reaccionDe(foco),
          getParticipante(intervencion.autor).rol
        ),
        clave: `escucha-${idTurno(foco)}`,
        retraso: RETRASO_ESCUCHA,
      }
    }
    return SIN_GESTO
  }

  // Todos los turnos se ven en una sola lista; navegar o reproducir solo marca
  // el turno actual y lo lleva a la vista.
  const actualRef = useRef<HTMLDivElement>(null)
  const debateRef = useRef<HTMLElement>(null)
  useEffect(() => {
    // No usamos scrollIntoView: desplaza también los contenedores de fuera
    // (incluida la página) y la tarjeta entera se movía hacia arriba.
    const panel = debateRef.current
    const actual = actualRef.current
    if (!panel || !actual) return
    const arriba =
      actual.getBoundingClientRect().top -
      panel.getBoundingClientRect().top +
      panel.scrollTop -
      16
    panel.scrollTo({ top: Math.max(arriba, 0), behavior: "smooth" })
  }, [posicion, filtro])

  function irA(nueva: number) {
    // Al llegar al final volvemos a seguir los turnos que vayan llegando.
    setIndice(nueva >= ultimo ? null : nueva)
  }

  // Reproducción automática: avanza un turno cada MS_POR_TURNO y se para al
  // llegar al último.
  useEffect(() => {
    if (!reproduciendo) return
    const timer = setTimeout(() => {
      const siguiente = posicion + 1
      setIndice(siguiente >= ultimo ? null : siguiente)
      if (siguiente >= ultimo) setReproduciendo(false)
    }, MS_POR_TURNO)
    return () => clearTimeout(timer)
  }, [reproduciendo, posicion, ultimo])

  function alternarReproduccion() {
    if (reproduciendo) {
      setReproduciendo(false)
      return
    }
    if (posicion >= ultimo) setIndice(0)
    setReproduciendo(true)
  }

  function cambiarFiltro(nuevo: Filtro) {
    setFiltro(nuevo)
    setIndice(null)
    setReproduciendo(false)
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!tema || generando) return

    // Nuevo debate: volvemos al primer estado de navegación. La pregunta pasa
    // a mostrarse arriba como tema, así que vaciamos el campo.
    setInput("")
    setIndice(null)
    setFiltro("todos")
    setReproduciendo(false)
    iniciar({
      tema,
      estilos: {
        mistral: planificarEstilos(estiloMistral, rotar),
        openai: planificarEstilos(estiloOpenai, rotar),
      },
    })
  }

  return (
    <>
      <header className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-1">
        <h1 className="text-lg font-bold text-slate-800">Debate entre IAs</h1>
        {intervenciones.length > 0 && (
          <nav
            aria-label="Navegación del debate"
            className="flex flex-wrap items-center justify-end gap-x-4 gap-y-2"
          >
            <div
              role="group"
              aria-label="Filtrar por participante"
              className="flex flex-wrap justify-end gap-2"
            >
              {(["todos", ...PARTICIPANTES.map((p) => p.id)] as Filtro[]).map(
                (opcion) => (
                  <button
                    key={opcion}
                    type="button"
                    aria-pressed={filtro === opcion}
                    onClick={() => cambiarFiltro(opcion)}
                    className={cn(
                      "rounded-full px-3 py-1.5 text-xs font-semibold",
                      filtro === opcion
                        ? "neumorphic-inset text-violet-800"
                        : "neumorphic-sm text-slate-600 hover:text-slate-900"
                    )}
                  >
                    {opcion === "todos"
                      ? "Todos"
                      : getParticipante(opcion).nombre}
                  </button>
                )
              )}
            </div>

            <div className="flex items-center gap-2">
              <BotonRedondo
                label="Anterior"
                onClick={() => {
                  setReproduciendo(false)
                  irA(posicion - 1)
                }}
                disabled={posicion <= 0}
              >
                <RiArrowLeftSLine className="size-5" />
              </BotonRedondo>
              <BotonRedondo
                label={reproduciendo ? "Pausar" : "Reproducir"}
                onClick={alternarReproduccion}
                disabled={visibles.length < 2}
              >
                {reproduciendo ? (
                  <RiPauseFill className="size-5" />
                ) : (
                  <RiPlayFill className="size-5" />
                )}
              </BotonRedondo>
              <span
                aria-live="polite"
                className="min-w-24 text-center text-sm font-semibold text-slate-700"
              >
                {visibles.length > 0
                  ? `Turno ${posicion + 1} de ${visibles.length}`
                  : "Sin turnos"}
              </span>
              <BotonRedondo
                label="Siguiente"
                onClick={() => {
                  setReproduciendo(false)
                  irA(posicion + 1)
                }}
                disabled={posicion >= ultimo}
              >
                <RiArrowRightSLine className="size-5" />
              </BotonRedondo>
            </div>
          </nav>
        )}
      </header>

      <section
        ref={debateRef}
        aria-label="Debate"
        className="neumorphic-inset flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto rounded-3xl px-3 pt-4 pb-6 sm:px-4"
      >
        {!config && (
          <p className="m-auto max-w-sm py-6 text-center text-slate-600">
            Elige cómo argumenta cada participante y propón una pregunta.{" "}
            {MISTRAL.nombre} ({MISTRAL.modelo}) y {OPENAI.nombre} (
            {OPENAI.modelo}) debatirán {RONDAS} rondas y {DEEPSEEK.nombre} (
            {DEEPSEEK.modelo}) moderará y sacará las conclusiones.
          </p>
        )}

        {config && (
          <div className="neumorphic-sm self-center rounded-3xl px-5 py-3 text-center text-slate-800">
            <span className="block text-[11px] font-bold tracking-wider text-violet-700 uppercase">
              Tema del debate
            </span>
            {config.tema}
          </div>
        )}

        {visibles.map((intervencion, i) => (
          <FilaConAvatar
            key={idTurno(intervencion)}
            ref={i === posicion ? actualRef : undefined}
            autor={getParticipante(intervencion.autor)}
            ancha={intervencion.tipo === "sintesis"}
            gesto={gestoPara(i)}
            ciclo={cicloPara(intervencion)}
            className={cn(
              "scroll-mt-4",
              i !== posicion && "opacity-85 hover:opacity-100"
            )}
          >
            {/* Cada burbuja se puede seleccionar con el ratón o con el teclado. */}
            <div
              role="button"
              tabIndex={0}
              aria-current={i === posicion ? "step" : undefined}
              aria-label={`Turno ${i + 1} de ${visibles.length}: ${getParticipante(intervencion.autor).nombre}`}
              onClick={() => {
                setReproduciendo(false)
                irA(i)
              }}
              onKeyDown={(e) => {
                if (e.key !== "Enter" && e.key !== " ") return
                e.preventDefault()
                setReproduciendo(false)
                irA(i)
              }}
              className={cn(
                "cursor-pointer rounded-[1.75rem] transition",
                i === posicion &&
                  "ring-2 ring-violet-500/70 ring-offset-4 ring-offset-[#ece6f8]"
              )}
            >
              <TarjetaIntervencion
                intervencion={intervencion}
                cambioEstilo={cambiosDeEstilo.has(intervencion)}
              />
            </div>
          </FilaConAvatar>
        ))}

        {filtro !== "todos" && visibles.length === 0 && (
          <p className="self-center text-sm text-slate-600">
            {getParticipante(filtro).nombre} todavía no ha intervenido.
          </p>
        )}

        {turno && <TurnoActual turno={turno} />}

        {error && (
          <div
            role="alert"
            className="neumorphic-sm flex flex-col items-center gap-2 self-center rounded-3xl px-5 py-4 text-center"
          >
            {autorError && (
              <Avatar
                skin={getParticipante(autorError).skin}
                size={AVATAR_PEQUENO}
                estado="inactivo"
                accion="failure"
                clave={error}
                retraso={RETRASO_HABLA}
              />
            )}
            <p className="whitespace-pre-wrap text-red-700">{error}</p>
            <button
              type="button"
              onClick={reintentar}
              className="neu-primary flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold"
            >
              <RiRefreshLine className="size-4" /> Reintentar
            </button>
          </div>
        )}

        {!generando && !error && config && !completo && (
          <button
            type="button"
            onClick={reintentar}
            className="neu-primary flex items-center gap-2 self-center rounded-full px-4 py-2 text-sm font-semibold"
          >
            <RiPlayFill className="size-4" /> Continuar debate
          </button>
        )}
      </section>

      {generando && (
        <button
          type="button"
          onClick={detener}
          className="neumorphic-sm mt-3 flex items-center gap-2 self-center rounded-full px-4 py-2 text-sm font-semibold text-red-700"
        >
          <RiStopFill className="size-4" /> Detener debate
        </button>
      )}

      <section
        aria-labelledby="titulo-configuracion"
        className="neumorphic-sm mt-3 rounded-3xl px-3 py-2.5 sm:px-4"
      >
        <form onSubmit={handleSubmit} className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-1">
            <h2
              id="titulo-configuracion"
              className="text-[11px] font-bold tracking-wider text-violet-700 uppercase"
            >
              Configuración del debate
            </h2>
            <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={rotar}
                onChange={(e) => setRotar(e.target.checked)}
                disabled={generando}
                className="size-4 accent-violet-600"
              />
              Cambiar de personalidad cada ronda
            </label>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:gap-3">
            <EstiloSelect
              id="estilo-mistral"
              etiqueta={`${MISTRAL.nombre} · ${MISTRAL.modelo}`}
              color={COLOR.mistral}
              value={estiloMistral}
              onChange={setEstiloMistral}
              disabled={generando}
            />
            <EstiloSelect
              id="estilo-openai"
              etiqueta={`${OPENAI.nombre} · ${OPENAI.modelo}`}
              color={COLOR.openai}
              value={estiloOpenai}
              onChange={setEstiloOpenai}
              disabled={generando}
            />
          </div>
          <ChatInput
            etiqueta="Escribe aquí la pregunta del debate"
            resaltar={!config && !input}
            placeholder="Por ejemplo: ¿Debería prohibirse la IA en los exámenes?"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={generando}
            canSubmit={!!tema}
          />
        </form>
      </section>
    </>
  )
}

// Tamaño de los avatares: más grandes en pantallas anchas y algo menores en el
// móvil para no quitarle sitio al texto. El corte coincide con `sm` de Tailwind,
// que es el que usa la cola del bocadillo para recolocarse.
const AVATAR_GRANDE = 84
const AVATAR_PEQUENO = 64
const PANTALLA_ANCHA = "(min-width: 640px)"

function useTamanoAvatar() {
  const ancha = useSyncExternalStore(
    (avisar) => {
      const consulta = window.matchMedia(PANTALLA_ANCHA)
      consulta.addEventListener("change", avisar)
      return () => consulta.removeEventListener("change", avisar)
    },
    () => window.matchMedia(PANTALLA_ANCHA).matches,
    () => true
  )
  return ancha ? AVATAR_GRANDE : AVATAR_PEQUENO
}

// Burbuja con el avatar de quien habla al lado: Dr. Mistri a la izquierda,
// Ailvaro a la derecha y el moderador en el centro.
function FilaConAvatar({
  autor,
  gesto = SIN_GESTO,
  estado = "inactivo",
  ciclo,
  cadaMs,
  ancha,
  className,
  children,
  ...props
}: React.ComponentProps<"div"> & {
  autor: Participante
  gesto?: Gesto
  estado?: EstadoAvatar
  ciclo?: BoopFaceAction[]
  cadaMs?: number
  ancha?: boolean
}) {
  const tamano = useTamanoAvatar()
  return (
    <div
      className={cn(
        "flex animate-in items-end gap-5 duration-500 fade-in slide-in-from-bottom-3",
        ancha ? "w-full" : "max-w-[min(90%,52rem)]",
        autor === MISTRAL && "self-start",
        autor === OPENAI && "flex-row-reverse self-end",
        autor === DEEPSEEK && "self-center",
        className
      )}
      {...props}
    >
      <div className="shrink-0">
        <Avatar
          skin={autor.skin}
          size={tamano}
          estado={estado}
          accion={gesto.accion}
          clave={gesto.clave}
          retraso={gesto.retraso}
          ciclo={ciclo}
          cadaMs={cadaMs ?? CICLO_MS[autor.id]}
        />
      </div>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  )
}

function BotonRedondo({
  label,
  children,
  ...props
}: React.ComponentProps<"button"> & { label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className="neumorphic-sm flex size-10 items-center justify-center rounded-full text-violet-700"
      {...props}
    >
      {children}
    </button>
  )
}

function Cabecera({
  autor,
  intervencion,
  cambioEstilo,
  claro,
}: {
  autor: Participante
  intervencion: Pick<Intervencion, "ronda" | "tipo" | "estilo">
  cambioEstilo?: boolean
  // Texto claro para el bocadillo oscuro del moderador.
  claro?: boolean
}) {
  const papel = intervencion.estilo
    ? getEstilo(intervencion.estilo).nombre
    : "Moderador"
  const momento =
    intervencion.tipo === "sintesis"
      ? "Síntesis final"
      : `Ronda ${intervencion.ronda}/${RONDAS}`

  return (
    <span
      className={cn(
        "mb-1 block text-xs font-semibold",
        claro ? "text-violet-200" : COLOR[autor.id]
      )}
    >
      {autor.nombre} · {autor.modelo} · {papel} · {momento}
      {cambioEstilo && (
        <span className="ml-2 rounded-full bg-violet-600/10 px-2 py-0.5 text-[10px] text-violet-800">
          ↻ nueva personalidad
        </span>
      )}
    </span>
  )
}

function TarjetaIntervencion({
  intervencion,
  cambioEstilo,
}: {
  intervencion: Intervencion
  cambioEstilo?: boolean
}) {
  const autor = getParticipante(intervencion.autor)

  if (intervencion.tipo === "sintesis") {
    const sintesis = parsearSintesis(intervencion.content)
    return (
      <Bocadillo
        autor={autor}
        fondo="linear-gradient(135deg, #ece3ff 0%, #f7e8fb 55%, #fde4f1 100%)"
        colaFondo="#f2e6fd"
        className="border-[3px] py-4"
      >
        <Cabecera autor={autor} intervencion={intervencion} />
        <h3 className="mb-3 text-lg font-bold text-violet-800">
          Conclusión del moderador
        </h3>
        {sintesis ? (
          <dl className="flex flex-col gap-3">
            <Apartado titulo="Acuerdos" texto={sintesis.acuerdos} />
            <Apartado titulo="Desacuerdos" texto={sintesis.desacuerdos} />
            <Apartado titulo="Cuestión abierta" texto={sintesis.cuestion} />
          </dl>
        ) : (
          <p className="whitespace-pre-wrap">{intervencion.content}</p>
        )}
      </Bocadillo>
    )
  }

  return (
    <Bocadillo
      autor={autor}
      className="text-[15px] leading-relaxed whitespace-pre-wrap sm:text-base"
    >
      <Cabecera
        autor={autor}
        intervencion={intervencion}
        cambioEstilo={cambioEstilo}
        claro={BOCADILLO[autor.id].oscuro}
      />
      {intervencion.content}
    </Bocadillo>
  )
}

// Colores de los bocadillos: borde del color de cada participante. El
// moderador va en índigo oscuro con texto blanco (a juego con su skin galaxia)
// para que la moderación no se confunda con los debatientes ni con el panel.
const BOCADILLO: Record<
  Participante["id"],
  { borde: string; fondo: string; cola: string; oscuro?: boolean }
> = {
  mistral: { borde: "#f59e0b", fondo: "#fffdf8", cola: "#fffdf8" },
  openai: { borde: "#3b82f6", fondo: "#fbfcff", cola: "#fbfcff" },
  deepseek: {
    borde: "#a78bfa",
    fondo: "linear-gradient(135deg, #43358a 0%, #2f2a6e 100%)",
    cola: "#3a3080",
    oscuro: true,
  },
}

// Bocadillo de cómic con una cola que sale hacia la cara del avatar: a la
// izquierda para Dr. Mistri y David Seco, a la derecha para Ailvaro. Mientras el
// mensaje se está escribiendo el bocadillo es bajito, así que va sin cola.
function Bocadillo({
  autor,
  fondo,
  colaFondo,
  discontinuo,
  cola = true,
  className,
  children,
}: {
  autor: Participante
  fondo?: string
  colaFondo?: string
  discontinuo?: boolean
  cola?: boolean
  className?: string
  children: React.ReactNode
}) {
  const colores = BOCADILLO[autor.id]
  // Si se le pasa otro fondo (síntesis, turno en curso) vuelve al texto oscuro.
  const oscuro = colores.oscuro && !fondo
  return (
    <div
      className={cn(
        "relative rounded-[1.75rem] border-[2.5px] px-5 py-3 shadow-[4px_5px_0_rgba(59,51,85,0.14),-6px_-6px_14px_rgba(255,255,255,0.85)]",
        oscuro ? "text-white" : "text-slate-800",
        discontinuo && "border-dashed",
        // Altura mínima para que la cola nunca sobresalga por arriba.
        cola && "min-h-[72px] sm:min-h-[84px]",
        className
      )}
      style={{ borderColor: colores.borde, background: fondo ?? colores.fondo }}
    >
      {cola && (
        <Cola
          lado={autor === OPENAI ? "derecha" : "izquierda"}
          borde={colores.borde}
          fondo={colaFondo ?? fondo ?? colores.cola}
        />
      )}
      {children}
    </div>
  )
}

function Cola({
  lado,
  borde,
  fondo,
}: {
  lado: "izquierda" | "derecha"
  borde: string
  fondo: string
}) {
  // El trazo queda abierto por el lado del bocadillo y el relleno tapa su
  // borde, así la cola parece salir del propio bocadillo.
  return (
    <svg
      aria-hidden="true"
      width="30"
      height="26"
      viewBox="0 0 30 26"
      className={cn(
        "pointer-events-none absolute bottom-[24px] drop-shadow-[2px_3px_0_rgba(59,51,85,0.12)] sm:bottom-[32px]",
        lado === "izquierda" ? "-left-[27px]" : "-right-[27px] -scale-x-100"
      )}
    >
      <path
        d="M30 3 C21 10 11 17 1 24 C13 22 22 19 30 16"
        fill={fondo}
        stroke={borde}
        strokeWidth="2.5"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </svg>
  )
}

function Apartado({ titulo, texto }: { titulo: string; texto: string }) {
  return (
    <div className="rounded-2xl border border-white/80 bg-white/60 px-4 py-3">
      <dt className="text-xs font-bold tracking-wide text-violet-700 uppercase">
        {titulo}
      </dt>
      <dd className="mt-1 whitespace-pre-wrap">{texto || "—"}</dd>
    </div>
  )
}

function TurnoActual({ turno }: { turno: TurnoEnCurso }) {
  const { autor } = turno
  const accion =
    autor === DEEPSEEK
      ? turno.texto
        ? "escribiendo"
        : "razonando"
      : "escribiendo"
  const tarea =
    turno.tipo === "sintesis"
      ? "Preparando la conclusión del debate"
      : `Generando turno ${turno.paso + 1} de ${TOTAL_TURNOS}`

  const estado: EstadoAvatar =
    autor.provider === "ollama"
      ? turno.texto
        ? "hablando"
        : "pensando"
      : "esperando"

  return (
    <FilaConAvatar
      autor={autor}
      estado={estado}
      ciclo={turno.estilo ? [actitudDe(turno.estilo)] : []}
      cadaMs={CICLO_ESCRIBIENDO_MS}
      ancha={turno.tipo === "sintesis"}
    >
      <Bocadillo autor={autor} discontinuo cola={false} fondo="#fbf9ff">
        <div aria-live="polite" className="flex flex-col gap-2 text-slate-700">
          <p className="flex items-center gap-2 text-sm">
            <span className="size-2 animate-pulse rounded-full bg-violet-600" />
            <span>
              <span className={cn("font-semibold", COLOR[autor.id])}>
                {autor.nombre} ({autor.modelo})
                {turno.estilo && ` · ${getEstilo(turno.estilo).nombre}`}
              </span>{" "}
              está {accion}... · {tarea}
            </span>
          </p>
          {turno.texto && (
            <p className="whitespace-pre-wrap text-slate-700">
              {turno.texto.trimStart()}
            </p>
          )}
        </div>
      </Bocadillo>
    </FilaConAvatar>
  )
}

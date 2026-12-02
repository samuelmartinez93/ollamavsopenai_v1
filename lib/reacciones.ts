import type { BoopFaceAction } from "boopface"
import type { EstiloId } from "@/lib/estilos"

type Regla = [RegExp, BoopFaceAction]

// Cada regla busca en el texto señales de una reacción. Gana la que más veces
// aparece; en caso de empate, la que va antes en la lista.
const DEBATIENTE: Regla[] = [
  [
    /\b(puta|collons|me cago|co[ñn]o|fuck|merda|joder|h[òo]stia|cabr[óo]n|imb[èe]cil|idiota|fatxa|facha|verg[üu]enza|vergonya)/gi,
    "angry",
  ],
  [
    /\b(mentira|fals[oa]?\b|absurd|rid[íi]cul|ni de broma|ni parlar|tonter[íi]a|bestiesa|disbarat)/gi,
    "shake",
  ],
  [/\b(de acuerdo|d'acord|tiene[s]? raz[óo]n|tens ra[óo]|coincid)/gi, "affirm"],
  [/\b(visca|viva|arriba espa[ñn]a)/gi, "bounce"],
  [/\b(ja(ja)+|je(je)+|ha(ha)+)/gi, "smug"],
  [/(incre[íi]ble|en serio|de veritat)\s*[?!]/gi, "surprise"],
  [/\?\s*$/g, "ponder"],
]

const MODERADORA: Regla[] = [
  [/\b(insult|descalific|respeto|respecte|calma|serenidad|tono)/gi, "wary"],
  [/\?\s*$/g, "ponder"],
]

function elegir(texto: string, reglas: Regla[], porDefecto: BoopFaceAction) {
  let mejor = porDefecto
  let maximo = 0
  for (const [patron, accion] of reglas) {
    const veces = texto.match(patron)?.length ?? 0
    if (veces > maximo) {
      maximo = veces
      mejor = accion
    }
  }
  return mejor
}

// Cara que pone el avatar al terminar una intervención, según lo que ha escrito.
export function reaccionPara({
  rol,
  tipo,
  content,
}: {
  rol: "debatiente" | "moderadora"
  tipo: "intervencion" | "moderacion" | "sintesis"
  content: string
}): BoopFaceAction {
  if (tipo === "sintesis") return "bow"
  return rol === "moderadora"
    ? elegir(content, MODERADORA, "affirm")
    : elegir(content, DEBATIENTE, "smug")
}

// Cómo reacciona el avatar del turno anterior a lo que acaba de decir el
// siguiente: así los avatares se "contestan" entre ellos.
const RESPUESTA: Partial<Record<BoopFaceAction, BoopFaceAction>> = {
  angry: "surprise",
  shake: "angry",
  affirm: "wink",
  bounce: "shake",
  smug: "shake",
  surprise: "smug",
  ponder: "think",
  wary: "bow",
  bow: "bow",
}

export function reaccionAlEscuchar(
  reaccionDelQueHabla: BoopFaceAction,
  rolDelQueEscucha: "debatiente" | "moderadora"
): BoopFaceAction {
  if (rolDelQueEscucha === "moderadora") {
    return reaccionDelQueHabla === "bow" ? "bow" : "inspect"
  }
  return RESPUESTA[reaccionDelQueHabla] ?? "observe"
}

// Gesto que define la actitud de cada personalidad. El avatar lo repite
// mientras escribe y mientras espera su siguiente turno.
const ACTITUD: Record<EstiloId, BoopFaceAction> = {
  analitica: "inspect",
  esceptica: "wary",
  pragmatica: "affirm",
  creativa: "wink",
  empatica: "love",
  estratega: "ponder",
  pedagogica: "observe",
  conciliadora: "bow",
}

// La moderadora no tiene personalidad: observa el debate.
export function actitudDe(estilo: EstiloId | undefined): BoopFaceAction {
  return estilo ? ACTITUD[estilo] : "observe"
}

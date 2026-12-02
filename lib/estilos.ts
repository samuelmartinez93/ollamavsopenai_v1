// Personalidades de argumentación que el usuario elige para cada debatiente.
// El cliente solo envía el `id`; las instrucciones se aplican en el servidor.
export const ESTILOS = [
  {
    id: "analitica",
    nombre: "Analítica",
    descripcion:
      "Divide el problema en partes y explica los supuestos de su argumento.",
    instrucciones:
      'Divide la cuestión en dos o tres partes y trata cada una por separado. Explica de forma explícita los supuestos en los que se apoya tu argumento ("parto de que...").',
  },
  {
    id: "esceptica",
    nombre: "Escéptica",
    descripcion:
      "Cuestiona las afirmaciones, pide evidencias y busca contraejemplos.",
    instrucciones:
      "Cuestiona las afirmaciones de tu rival: pide evidencias, señala lo que no está demostrado y busca un contraejemplo concreto que las ponga en duda.",
  },
  {
    id: "pragmatica",
    nombre: "Pragmática",
    descripcion:
      "Propone soluciones aplicables y explica cómo llevarlas a la práctica.",
    instrucciones:
      "Propón soluciones concretas y aplicables y explica cómo se llevarían a la práctica: quién lo haría, cómo y con qué medios.",
  },
  {
    id: "creativa",
    nombre: "Creativa",
    descripcion:
      "Explora alternativas poco habituales y las ilustra con ejemplos.",
    instrucciones:
      "Explora alternativas poco habituales en las que nadie ha pensado e ilústralas con un ejemplo o una imagen concreta.",
  },
  {
    id: "empatica",
    nombre: "Empática",
    descripcion:
      "Examina cómo afectaría cada decisión a las personas implicadas.",
    instrucciones:
      "Examina cómo afectaría cada decisión a las personas implicadas: quién sale ganando, quién sale perdiendo y cómo lo viviría cada uno.",
  },
  {
    id: "estratega",
    nombre: "Estratega",
    descripcion:
      "Compara las consecuencias a corto y largo plazo y establece prioridades.",
    instrucciones:
      "Compara las consecuencias a corto y a largo plazo de cada opción y establece prioridades claras: qué va primero y por qué.",
  },
  {
    id: "pedagogica",
    nombre: "Pedagógica",
    descripcion:
      "Explica las ideas con ejemplos sencillos y preguntas que ayudan a entenderlas.",
    instrucciones:
      "Explica tus ideas con ejemplos sencillos y cotidianos y lanza alguna pregunta que ayude a entenderlas.",
  },
  {
    id: "conciliadora",
    nombre: "Conciliadora",
    descripcion:
      "Busca puntos en común y propone acuerdos entre posturas distintas.",
    instrucciones:
      "Busca puntos en común con tu rival y propón algún acuerdo entre las dos posturas, sin renunciar a tu ideología.",
  },
] as const

export type Estilo = (typeof ESTILOS)[number]
export type EstiloId = Estilo["id"]

export function esEstiloId(id: unknown): id is EstiloId {
  return ESTILOS.some((e) => e.id === id)
}

export function getEstilo(id: EstiloId): Estilo {
  return ESTILOS.find((e) => e.id === id)!
}

// Añade al system prompt del personaje las instrucciones de su personalidad.
export function aplicarEstilo(systemPrompt: string, id: EstiloId) {
  const estilo = getEstilo(id)
  return `${systemPrompt}

PERSONALIDAD AL ARGUMENTAR: ${estilo.nombre.toUpperCase()}
${estilo.instrucciones}
Esta personalidad marca CÓMO argumentas en todas tus intervenciones del debate; tu ideología, tu carácter y tu idioma no cambian. Puedes alargarte hasta 4 o 5 frases si tu personalidad lo necesita.

FORMATO (obligatorio):
- Escribe como si hablaras en voz alta: texto normal, en uno o dos párrafos.
- Sin Markdown: nada de asteriscos, negritas, cursivas, títulos ni listas numeradas o con guiones.
- Sin etiquetas ni acotaciones: no pongas cosas como "(Epílogo)", "Respuesta contundente:", "Estratégicamente hablando:" ni describas el tono de tu respuesta. Di directamente lo que piensas.`
}

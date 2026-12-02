import { RiQuillPenLine, RiSendPlane2Fill } from "@remixicon/react"

import { cn } from "@/lib/utils"

export function ChatInput({
  className,
  disabled,
  canSubmit = true,
  etiqueta,
  resaltar,
  id = "pregunta",
  ...props
}: React.ComponentProps<"input"> & {
  canSubmit?: boolean
  // Título visible encima del campo.
  etiqueta?: string
  // Halo suave que llama la atención mientras no se ha empezado ningún debate.
  resaltar?: boolean
}) {
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      {etiqueta && (
        <label
          htmlFor={id}
          className="flex items-center gap-1.5 px-2 text-sm font-bold text-violet-800"
        >
          <RiQuillPenLine className="size-4" aria-hidden="true" />
          {etiqueta}
        </label>
      )}
      <div className="relative">
        <input
          id={id}
          type="text"
          placeholder="Escribe un mensaje..."
          disabled={disabled}
          className={cn(
            "campo-pregunta w-full rounded-full py-4 pr-16 pl-6 text-base text-slate-900 placeholder:text-slate-500 sm:pr-36",
            resaltar && "campo-pregunta-resaltado"
          )}
          {...props}
        />
        <button
          type="submit"
          disabled={disabled || !canSubmit}
          aria-label="Empezar debate"
          title="Empezar debate"
          className="neu-primary absolute top-1/2 right-2 flex h-11 min-w-11 -translate-y-1/2 items-center justify-center gap-2 rounded-full px-3 text-sm font-semibold sm:px-5"
        >
          <span className="hidden sm:inline">Debatir</span>
          <RiSendPlane2Fill className="size-5" aria-hidden="true" />
        </button>
      </div>
    </div>
  )
}

import { ESTILOS, type EstiloId } from "@/lib/estilos"
import { cn } from "@/lib/utils"

export function EstiloSelect({
  id,
  etiqueta,
  color,
  value,
  onChange,
  disabled,
}: {
  id: string
  etiqueta: string
  color: string
  value: EstiloId
  onChange: (estilo: EstiloId) => void
  disabled?: boolean
}) {
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-1">
      <label htmlFor={id} className={cn("px-3 text-xs font-semibold", color)}>
        {etiqueta}
      </label>
      <select
        id={id}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value as EstiloId)}
        className="neumorphic-inset w-full cursor-pointer rounded-full px-4 py-2 text-sm text-slate-800"
      >
        {ESTILOS.map((estilo) => (
          <option key={estilo.id} value={estilo.id}>
            {estilo.nombre}
          </option>
        ))}
      </select>
    </div>
  )
}

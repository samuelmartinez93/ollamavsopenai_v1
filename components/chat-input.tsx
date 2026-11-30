import { RiSendPlane2Fill } from "@remixicon/react"

import { cn } from "@/lib/utils"

export function ChatInput({
  className,
  disabled,
  ...props
}: React.ComponentProps<"input">) {
  return (
    <div className={cn("relative", className)}>
      <input
        type="text"
        placeholder="Escribe un mensaje..."
        disabled={disabled}
        className="neumorphic-inset w-full rounded-full py-4 pr-16 pl-6 text-slate-700 outline-none placeholder:text-slate-500/70"
        {...props}
      />
      <button
        type="submit"
        disabled={disabled}
        aria-label="Enviar"
        className="neumorphic-sm absolute top-1/2 right-2 flex size-11 -translate-y-1/2 items-center justify-center rounded-full text-sky-700 transition active:shadow-[inset_4px_4px_8px_#a3c4d9,inset_-4px_-4px_8px_#f2faff] disabled:opacity-50"
      >
        <RiSendPlane2Fill className="size-5" />
      </button>
    </div>
  )
}

import { Chat } from "@/components/chat"

export default function Page() {
  return (
    <main className="flex min-h-dvh w-full items-center justify-center bg-[var(--neu-page)] p-2 sm:p-4">
      <div className="neumorphic flex h-[calc(100dvh-1rem)] w-full max-w-5xl flex-col rounded-[2rem] p-3 sm:h-[calc(100dvh-2rem)] sm:rounded-[2.5rem] sm:p-5">
        <Chat />
      </div>
    </main>
  )
}

import { Chat } from "@/components/chat"

export default function Page() {
  return (
    <main className="flex h-screen w-screen items-center justify-center bg-[#cfe8f7]">
      <div className="neumorphic flex h-[80vh] w-[90vw] max-w-2xl flex-col rounded-4xl p-6">
        <Chat />
      </div>
    </main>
  )
}

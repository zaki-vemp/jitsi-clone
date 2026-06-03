/**
 * ChatPanel  –  slide-in right side panel.
 * Shows the full message history and an input to send messages.
 */

import { useEffect, useRef, useState } from 'react'
import { X, Send } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useJitsiStore } from '@/jitsi/store'

export function ChatPanel() {
  const isChatOpen = useJitsiStore((s) => s.isChatOpen)
  const messages = useJitsiStore((s) => s.messages)
  const toggleChat = useJitsiStore((s) => s.actions.toggleChat)
  const markChatRead = useJitsiStore((s) => s.actions.markChatRead)
  const sendMessage = useJitsiStore((s) => s.actions.sendMessage)

  const [text, setText] = useState('')
  const bottomRef = useRef<HTMLDivElement>(null)

  // Mark as read when open
  useEffect(() => {
    if (isChatOpen) markChatRead()
  }, [isChatOpen, messages.length, markChatRead])

  // Scroll to bottom on new message
  useEffect(() => {
    if (isChatOpen) {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
    }
  }, [messages, isChatOpen])

  const handleSend = () => {
    const trimmed = text.trim()
    if (!trimmed) return
    sendMessage(trimmed)
    setText('')
  }

  return (
    <div
      className={cn(
        'fixed right-0 top-0 z-30 flex h-full w-80 flex-col border-l border-border/50 bg-background/95 shadow-2xl backdrop-blur-md transition-transform duration-300',
        isChatOpen ? 'translate-x-0' : 'translate-x-full',
      )}
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-border/50 px-4 py-3">
        <h2 className="text-sm font-semibold text-foreground">Chat</h2>
        <button
          type="button"
          onClick={toggleChat}
          className="rounded-md p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
          aria-label="Close chat"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3">
        {messages.length === 0 ? (
          <p className="py-8 text-center text-xs text-muted-foreground">
            No messages yet. Say hello!
          </p>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={cn(
                'flex flex-col gap-0.5',
                msg.isLocal ? 'items-end' : 'items-start',
              )}
            >
              {/* Sender label */}
              {!msg.isLocal && (
                <span className="ml-1 text-[10px] font-medium text-muted-foreground">
                  {msg.displayName}
                  {msg.isPrivate && (
                    <span className="ml-1 text-yellow-500">(private)</span>
                  )}
                </span>
              )}

              {/* Bubble */}
              <div
                className={cn(
                  'max-w-[90%] rounded-2xl px-3 py-2 text-sm leading-snug',
                  msg.isLocal
                    ? 'rounded-br-sm bg-primary text-primary-foreground'
                    : 'rounded-bl-sm bg-muted text-foreground',
                  msg.isPrivate && !msg.isLocal && 'ring-1 ring-yellow-500/40',
                )}
              >
                {msg.text}
              </div>

              {/* Timestamp */}
              <span className="mx-1 text-[10px] text-muted-foreground/60">
                {new Date(msg.timestamp).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
            </div>
          ))
        )}
        <div ref={bottomRef} />
      </div>

      {/* Input */}
      <div className="border-t border-border/50 px-3 py-3">
        <form
          onSubmit={(e) => {
            e.preventDefault()
            handleSend()
          }}
          className="flex gap-2"
        >
          <Input
            placeholder="Message…"
            value={text}
            onChange={(e) => setText(e.target.value)}
            className="h-9 flex-1 text-sm"
            autoComplete="off"
          />
          <Button
            type="submit"
            size="icon"
            className="h-9 w-9 shrink-0"
            disabled={!text.trim()}
          >
            <Send className="h-4 w-4" />
          </Button>
        </form>
      </div>
    </div>
  )
}

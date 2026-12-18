import { useEffect, useRef, useState } from 'react'
import { Send, MessageSquare, Hash } from 'lucide-react'
import { api } from '@shared/api/client'
import { Button, Input, Empty } from '../components/ui'
import { useAuth } from '../App'

type Thread = { id: string; title: string; case_id?: string; last_message?: string; last_at?: string }
type Msg = { id: string; thread_id: string; sender_id: string; content: string; created_at: string; visibility?: string }

export default function MessagesPage() {
  const { me } = useAuth() as any
  const [threads, setThreads] = useState<Thread[]>([])
  const [threadId, setThreadId] = useState('')
  const [messages, setMessages] = useState<Msg[]>([])
  const [content, setContent] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const bottomRef = useRef<HTMLDivElement>(null)

  const loadThreads = async () => {
    try {
      const t = await api.get<Thread[]>('/collaboration/chat/threads')
      setThreads(t || [])
      if (!threadId && t?.length) { setThreadId(t[0].id); void loadMessages(t[0].id) }
    } catch (e: any) { /* ignore */ }
  }
  const loadMessages = async (id: string) => {
    if (!id) return
    setLoading(true); setError('')
    try { setMessages(await api.get<Msg[]>(`/collaboration/chat/threads/${id}/messages`)) }
    catch (e: any) { setError(e.message) } finally { setLoading(false) }
  }
  useEffect(() => { void loadThreads() }, [])
  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }) }, [messages])

  const openThread = (id: string) => { setThreadId(id); void loadMessages(id) }
  const send = async (e: React.FormEvent) => {
    e.preventDefault(); if (!content.trim()) return
    setError('')
    try {
      const res = await api.post<any>('/collaboration/chat/messages', { thread_id: threadId || undefined, content, visibility: 'internal' })
      const tid = threadId || res.thread_id
      if (!threadId) { setThreadId(tid); await loadThreads() }
      setContent('')
      setMessages(await api.get<Msg[]>(`/collaboration/chat/threads/${tid}/messages`))
    } catch (e: any) { setError(e.message) }
  }

  const active = threads.find(t => t.id === threadId)

  return (
    <div className="space-y-6 fade-in-up">
      <div><h1 className="page-title">Messages</h1><p className="page-subtitle">Secure case and client communication within your institution.</p></div>
      {error && <div className="rounded-lg border border-red-200 bg-red-50 text-red-700 px-4 py-3 text-sm">{error}</div>}
      <div className="surface-card overflow-hidden" style={{height: '72vh', minHeight: 520}}>
        <div className="grid grid-cols-1 md:grid-cols-[320px_1fr] h-full">
          {/* Thread list */}
          <div className="border-r border-[var(--border)] bg-[var(--muted)]/30 flex flex-col min-h-0">
            <div className="px-4 py-4 border-b border-[var(--border)]">
              <div className="font-semibold text-[var(--text-main)]">Conversations</div>
              <div className="text-xs text-[var(--text-secondary)] mt-1">{threads.length} thread(s)</div>
            </div>
            <div className="overflow-y-auto flex-1">
              {threads.length === 0 ? (
                <div className="p-6 text-sm text-[var(--text-secondary)] text-center">No threads yet. Send a message to start.</div>
              ) : threads.map(t => (
                <button key={t.id} onClick={() => openThread(t.id)} className={`w-full text-left px-4 py-3 border-b border-[var(--border)] hover:bg-[var(--card)] transition ${threadId===t.id ? 'bg-[var(--card)] border-l-4 border-l-[var(--primary)]' : ''}`}>
                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-full bg-[var(--green-tint)] text-[var(--primary)] flex items-center justify-center shrink-0"><Hash size={16} /></div>
                    <div className="min-w-0 flex-1">
                      <div className="font-medium text-sm text-[var(--text-main)] truncate">{t.title || 'Conversation'}</div>
                      <div className="text-xs text-[var(--text-secondary)] truncate mt-0.5">{t.last_message || 'No messages yet'}</div>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Chat area */}
          <div className="flex flex-col min-h-0 bg-[var(--background)]">
            <div className="px-5 py-4 border-b border-[var(--border)] bg-[var(--card)]">
              <div className="font-semibold text-[var(--text-main)]">{active?.title || 'Select a conversation'}</div>
              <div className="text-xs text-[var(--text-secondary)] mt-1">{active ? 'Case-linked secure chat' : 'Choose a thread from the left'}</div>
            </div>
            <div className="flex-1 overflow-y-auto p-5 space-y-3">
              {loading ? <div className="text-sm text-[var(--text-secondary)]">Loading messages...</div> :
               messages.length === 0 ? <Empty message="No messages yet. Say hello to start the conversation." /> :
               messages.map(m => {
                 const mine = m.sender_id === me?.id
                 return (
                   <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                     <div className={`max-w-[78%] rounded-2xl px-4 py-3 shadow-sm ${mine ? 'bg-[var(--primary)] text-white rounded-br-md' : 'bg-[var(--card)] border border-[var(--border)] text-[var(--text-main)] rounded-bl-md'}`}>
                       {!mine && <div className="text-[11px] font-semibold mb-1 text-[var(--primary)]">Participant</div>}
                       <div className="text-sm whitespace-pre-wrap leading-relaxed">{m.content}</div>
                       <div className={`text-[10px] mt-2 ${mine ? 'text-white/75 text-right' : 'text-[var(--text-secondary)]'}`}>{new Date(m.created_at).toLocaleString()}</div>
                     </div>
                   </div>
                 )
               })}
              <div ref={bottomRef} />
            </div>
            <form onSubmit={send} className="p-4 border-t border-[var(--border)] bg-[var(--card)] flex gap-3">
              <Input value={content} onChange={e => setContent(e.target.value)} placeholder={threadId ? 'Type a message...' : 'Select a thread or type to start...'} className="flex-1" />
              <Button type="submit"><Send size={16} /> Send</Button>
            </form>
          </div>
        </div>
      </div>
    </div>
  )
}

import { useState } from 'react'
import { Send } from 'lucide-react'
import { api } from '@shared/api/client'
import { Card, CardHeader, Button, Input, Empty } from '../components/ui'

export default function MessagesPage() {
  const [threadId, setThreadId] = useState('')
  const [messages, setMessages] = useState<any[]>([])
  const [content, setContent] = useState('')
  const [error, setError] = useState('')
  const [loadedThread, setLoadedThread] = useState('')

  const load = async () => {
    if (!threadId) return
    setError('')
    try { const data = await api.get<any[]>(`/collaboration/chat/threads/${threadId}/messages`); setMessages(data); setLoadedThread(threadId) }
    catch (e: any) { setError(e.message) }
  }
  const send = async (e: React.FormEvent) => {
    e.preventDefault(); if (!content.trim()) return
    setError('')
    try {
      const res = await api.post<any>('/collaboration/chat/messages', { thread_id: loadedThread || undefined, content, visibility: 'internal' })
      if (!loadedThread) { setLoadedThread(res.thread_id); setThreadId(res.thread_id) }
      setContent(''); if (loadedThread || res.thread_id) {
        const data = await api.get<any[]>(`/collaboration/chat/threads/${loadedThread || res.thread_id}/messages`)
        setMessages(data)
      }
    } catch (e: any) { setError(e.message) }
  }

  return (
    <div className="space-y-6 fade-in-up">
      <div><h1 className="page-title">Messages</h1><p className="page-subtitle">Secure case and client communication within your institution.</p></div>
      {error && <div className="rounded-lg border border-red-200 bg-red-50 text-red-700 px-4 py-3 text-sm">{error}</div>}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-1">
          <CardHeader title="Open a thread" subtitle="Enter a thread ID or start a new message." />
          <div className="p-5 space-y-3">
            <label className="form-label">Thread ID</label>
            <Input value={threadId} onChange={e => setThreadId(e.target.value)} placeholder="Paste thread UUID" />
            <Button variant="secondary" onClick={load} className="w-full justify-center">Load messages</Button>
            <p className="text-xs text-[var(--text-secondary)]">Tip: send a first message with no thread to create a new conversation.</p>
          </div>
        </Card>
        <Card className="lg:col-span-2">
          <CardHeader title="Conversation" subtitle={loadedThread ? `Thread: ${loadedThread}` : 'New conversation'} />
          <div className="p-5 min-h-[320px] max-h-[420px] overflow-y-auto space-y-3 bg-[var(--muted)]/30">
            {messages.length === 0 ? <Empty message="No messages loaded. Send a message to start." /> : messages.map(m => (
              <div key={m.id} className="max-w-[85%] rounded-2xl px-4 py-3 bg-[var(--card)] border border-[var(--border)] shadow-sm">
                <div className="text-sm text-[var(--text-main)] whitespace-pre-wrap">{m.content}</div>
                <div className="text-[11px] text-[var(--text-secondary)] mt-2">{new Date(m.created_at).toLocaleString()}</div>
              </div>
            ))}
          </div>
          <form onSubmit={send} className="p-4 border-t border-[var(--border)] flex gap-3">
            <Input value={content} onChange={e => setContent(e.target.value)} placeholder="Type a message..." className="flex-1" />
            <Button type="submit"><Send size={16} /> Send</Button>
          </form>
        </Card>
      </div>
    </div>
  )
}

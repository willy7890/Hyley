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
  const load = async () => { if (!threadId) return; setError(''); try { setMessages(await api.get<any[]>(`/collaboration/chat/threads/${threadId}/messages`)); setLoadedThread(threadId) } catch (e: any) { setError(e.message) } }
  const send = async (e: React.FormEvent) => { e.preventDefault(); if (!content.trim()) return; setError(''); try { const res = await api.post<any>('/collaboration/chat/messages', { thread_id: loadedThread || undefined, content, visibility: 'published' }); const tid = loadedThread || res.thread_id; setLoadedThread(tid); setThreadId(tid); setContent(''); setMessages(await api.get<any[]>(`/collaboration/chat/threads/${tid}/messages`)) } catch (e: any) { setError(e.message) } }
  return (
    <div className="space-y-6 fade-in-up">
      <div><h1 className="page-title">Messages</h1><p className="page-subtitle">Communicate with your legal institution.</p></div>
      {error && <div className="rounded-lg border border-red-200 bg-red-50 text-red-700 px-4 py-3 text-sm">{error}</div>}
      <Card><CardHeader title="Conversation" subtitle={loadedThread ? `Thread ${loadedThread}` : 'Start or open a conversation'} />
        <div className="p-5 border-b border-[var(--border)] flex gap-3"><Input value={threadId} onChange={e => setThreadId(e.target.value)} placeholder="Thread ID (optional)" /><Button variant="secondary" onClick={() => void load()}>Load</Button></div>
        <div className="p-5 min-h-[260px] space-y-3 bg-[var(--muted)]/30">{messages.length === 0 ? <Empty message="No messages yet." /> : messages.map(m => (<div key={m.id} className="max-w-[85%] rounded-2xl px-4 py-3 bg-[var(--card)] border border-[var(--border)]"><div className="text-sm whitespace-pre-wrap">{m.content}</div><div className="text-[11px] text-[var(--text-secondary)] mt-2">{new Date(m.created_at).toLocaleString()}</div></div>))}</div>
        <form onSubmit={send} className="p-4 border-t border-[var(--border)] flex gap-3"><Input value={content} onChange={e => setContent(e.target.value)} placeholder="Type a message..." className="flex-1" /><Button type="submit"><Send size={16} /> Send</Button></form>
      </Card>
    </div>
  )
}

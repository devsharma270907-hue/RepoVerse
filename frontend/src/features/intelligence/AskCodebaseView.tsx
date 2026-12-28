import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'framer-motion';
import { MessageSquareCode, Plus, Send, Trash2 } from 'lucide-react';
import { chatMessageVariants } from '@/animations/variants';
import {
  createConversation,
  deleteConversation,
  getConversation,
  listConversations,
  sendConversationMessage,
} from '@/api/intelligenceApi';
import { Button, Input, Spinner } from '@/components/ui';

const SUGGESTED_QUESTIONS = [
  'How is this repository structured?',
  'Where is authentication handled?',
  'Explain the database connection flow',
  'Which modules are most coupled?',
];

/** Renders inline `code` segments cleanly as styled monospace chips instead of raw backticks. */
function renderFormattedText(text: string) {
  const parts = text.split(/(`[^`]+`)/g);
  return parts.map((part, idx) =>
    part.startsWith('`') && part.endsWith('`') ? (
      <code
        key={idx}
        className="rv-mono"
        style={{
          padding: '1px 5px',
          borderRadius: 4,
          background: 'rgba(114, 188, 235, 0.16)',
          color: '#18578a',
          fontSize: '0.9em',
        }}
      >
        {part.slice(1, -1)}
      </code>
    ) : (
      <span key={idx}>{part}</span>
    )
  );
}

export function AskCodebaseView({
  analysisId,
  onSelectFile,
}: {
  analysisId: string;
  onSelectFile: (path: string) => void;
}) {
  const [activeId, setActiveId] = useState<string | null>(null);
  const [question, setQuestion] = useState('');

  const convos = useQuery({
    queryKey: ['conversations', analysisId],
    queryFn: () => listConversations(analysisId),
  });

  const active = useQuery({
    queryKey: ['conversation', activeId],
    queryFn: () => getConversation(activeId!),
    enabled: Boolean(activeId),
  });

  const create = useMutation({
    mutationFn: () => createConversation(analysisId, 'New codebase conversation'),
    onSuccess: (convo) => {
      setActiveId(convo.id);
      void convos.refetch();
    },
  });

  const remove = useMutation({
    mutationFn: (id: string) => deleteConversation(id),
    onSuccess: (_d, id) => {
      if (activeId === id) setActiveId(null);
      void convos.refetch();
    },
  });

  const send = useMutation({
    mutationFn: async (q: string) => {
      let id = activeId;
      if (!id) {
        const created = await createConversation(analysisId, q.slice(0, 60));
        id = created.id;
        setActiveId(id);
      }
      return sendConversationMessage(id, q);
    },
    onSuccess: () => {
      setQuestion('');
      void active.refetch();
      void convos.refetch();
    },
  });

  const messages = active.data?.messages ?? [];

  return (
    <div className="rv-panel">
      <div className="rv-split">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, borderRight: '1px solid var(--border-subtle)', paddingRight: 12 }}>
          <Button variant="primary" size="sm" loading={create.isPending} onClick={() => create.mutate()}>
            <Plus size={14} /> New thread
          </Button>
          {(convos.data ?? []).map((c) => (
            <div
              key={c.id}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '8px 10px',
                borderRadius: 6,
                background: activeId === c.id ? 'var(--surface-elevated)' : 'transparent',
                border: activeId === c.id ? '1px solid var(--accent-red)' : '1px solid transparent',
                transition: 'background-color var(--motion-fast) var(--ease-out), border-color var(--motion-fast) var(--ease-out)',
                cursor: 'pointer',
              }}
              onClick={() => setActiveId(c.id)}
            >
              <span style={{ fontSize: 12, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {c.title}
              </span>
              <button
                type="button"
                className="link-button"
                aria-label="Delete conversation"
                onClick={(e) => {
                  e.stopPropagation();
                  remove.mutate(c.id);
                }}
              >
                <Trash2 size={12} />
              </button>
            </div>
          ))}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <h3 className="rv-section-title" style={{ marginBottom: 0 }}>
            <MessageSquareCode size={15} color="var(--accent-red)" /> Ask Your Codebase
          </h3>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, minHeight: 280, maxHeight: 460, overflowY: 'auto' }}>
            {active.isLoading ? (
              <Spinner label="Loading thread…" />
            ) : messages.length === 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, paddingTop: 20 }}>
                <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: 0 }}>
                  Ask a grounded question about this analyzed repository. Every answer cites retrieved evidence.
                </p>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {SUGGESTED_QUESTIONS.map((q) => (
                    <button
                      key={q}
                      type="button"
                      className="rv-pill"
                      style={{ cursor: 'pointer' }}
                      onClick={() => send.mutate(q)}
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <AnimatePresence initial={false}>
                {messages.map((m) => (
                  <motion.div
                    key={m.id}
                    className={`rv-chat-msg rv-chat-msg--${m.role}`}
                    variants={chatMessageVariants}
                    initial="initial"
                    animate="animate"
                  >
                    <div style={{ fontSize: 11, fontWeight: 500, color: 'var(--text-muted)', marginBottom: 4 }}>
                      {m.role === 'user' ? 'You' : m.aiUsed ? 'RepoVerse AI' : 'RepoVerse Static Retrieval'}
                    </div>
                    <div style={{ whiteSpace: 'pre-wrap', lineHeight: 1.65 }}>
                      {renderFormattedText(m.content)}
                    </div>
                    {m.citations.length > 0 ? (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
                        {m.citations.map((c) => (
                          <button
                            key={c.nodeKey}
                            type="button"
                            className="rv-pill rv-pill--cyan rv-mono"
                            style={{ cursor: 'pointer' }}
                            onClick={() => onSelectFile(c.path)}
                          >
                            {c.path}{c.symbol ? `#${c.symbol}` : ''}{c.startLine ? `:${c.startLine}` : ''}
                          </button>
                        ))}
                      </div>
                    ) : null}
                    {m.executionFlow.length > 0 ? (
                      <div style={{ marginTop: 10, fontSize: 12, color: 'var(--text-secondary)' }}>
                        <strong>Execution flow:</strong>{' '}
                        {m.executionFlow.map((s) => `${s.step}. ${s.path}`).join(' → ')}
                      </div>
                    ) : null}
                    {m.insufficientEvidence ? (
                      <div className="rv-pill rv-pill--warn" style={{ marginTop: 8 }}>
                        Insufficient evidence in repository graph
                      </div>
                    ) : null}
                  </motion.div>
                ))}
                {send.isPending ? (
                  <motion.div
                    key="pending-indicator"
                    className="rv-chat-msg rv-chat-msg--assistant"
                    variants={chatMessageVariants}
                    initial="initial"
                    animate="animate"
                    exit={{ opacity: 0 }}
                    aria-label="Waiting for response"
                  >
                    <div className="rv-typing-dots">
                      <span />
                      <span />
                      <span />
                    </div>
                  </motion.div>
                ) : null}
              </AnimatePresence>
            )}
          </div>

          <div style={{ display: 'flex', gap: 8 }}>
            <Input
              placeholder="Ask about auth, dependencies, endpoints, or architecture…"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && question.trim()) {
                  send.mutate(question.trim());
                }
              }}
            />
            <Button
              variant="primary"
              loading={send.isPending}
              disabled={!question.trim()}
              onClick={() => send.mutate(question.trim())}
            >
              <Send size={14} /> Send
            </Button>
          </div>
          {send.error ? (
            <div className="rv-pill rv-pill--danger">
              {send.error instanceof Error ? send.error.message : 'Failed to send question'}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

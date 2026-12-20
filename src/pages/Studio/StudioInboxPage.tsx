import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Trash2 } from 'lucide-react';
import { clsx } from 'clsx';
import {
  deleteAdminMessage,
  deleteAdminSubscriber,
  fetchAdminMessages,
  fetchAdminSubscribers,
  updateAdminMessageStatus,
  updateAdminSubscriberStatus,
} from '@/services/api';
import { SeoHead } from '@/components/editorial/SeoHead';
import { PageLoader } from '@/components/ui/LoadingStates';
import { EmptyState } from '@/components/ui/EmptyState';
import type { ContactMessage } from '@/types';

export function StudioInboxPage() {
  const qc = useQueryClient();
  const [tab, setTab] = useState<'messages' | 'subscribers'>('messages');

  const { data: messages = [], isLoading: loadingMsgs } = useQuery({
    queryKey: ['admin', 'messages'],
    queryFn: fetchAdminMessages,
  });

  const { data: subscribers = [], isLoading: loadingSubs } = useQuery({
    queryKey: ['admin', 'subscribers'],
    queryFn: fetchAdminSubscribers,
  });

  if (loadingMsgs || loadingSubs) return <PageLoader label="Loading inbox…" />;

  return (
    <>
      <SeoHead title="Inbox & Dispatch — THREADZZ Studio" description="Contact messages and subscribers" noIndex />

      <div className="space-y-8">
        <div className="flex flex-col justify-between gap-4 border-b border-[#D8D1C5] pb-6 sm:flex-row sm:items-end">
          <div>
            <p className="editorial-label text-[#898680]">COMMUNICATIONS</p>
            <h1 className="mt-2 font-editorial text-4xl text-[#171717]">Inbox &amp; Subscribers</h1>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setTab('messages')}
              className={clsx(
                'border px-4 py-2 font-mono text-xs uppercase tracking-[0.14em]',
                tab === 'messages' ? 'border-[#171717] bg-[#171717] text-[#F5F2EC]' : 'border-[#D8D1C5]'
              )}
            >
              Contact Messages ({messages.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('subscribers')}
              className={clsx(
                'border px-4 py-2 font-mono text-xs uppercase tracking-[0.14em]',
                tab === 'subscribers' ? 'border-[#171717] bg-[#171717] text-[#F5F2EC]' : 'border-[#D8D1C5]'
              )}
            >
              Newsletter ({subscribers.length})
            </button>
          </div>
        </div>

        {tab === 'messages' ? (
          messages.length === 0 ? (
            <EmptyState
              label="INBOX CLEAR"
              title="No contact submissions yet."
              description="Messages sent via the public Contact page will appear here securely."
            />
          ) : (
            <div className="space-y-4">
              {messages.map((msg) => (
                <div key={msg.id} className="border border-[#D8D1C5] bg-[#F5F2EC] p-5 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#D8D1C5] pb-3">
                    <div>
                      <h3 className="font-editorial text-2xl text-[#171717]">{msg.subject}</h3>
                      <p className="text-xs text-[#30302E]">
                        From <strong>{msg.name}</strong> ({msg.email}) ·{' '}
                        {new Date(msg.created_at).toLocaleDateString()}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <select
                        aria-label="Message status"
                        value={msg.status}
                        onChange={(e) =>
                          void updateAdminMessageStatus(
                            msg.id,
                            e.target.value as ContactMessage['status']
                          ).then(() => qc.invalidateQueries({ queryKey: ['admin', 'messages'] }))
                        }
                        className="border border-[#D8D1C5] bg-[#F5F2EC] px-2.5 py-1 font-mono text-[10px] uppercase"
                      >
                        <option value="new">New</option>
                        <option value="read">Read</option>
                        <option value="replied">Replied</option>
                        <option value="archived">Archived</option>
                      </select>
                      <button
                        type="button"
                        onClick={() =>
                          void deleteAdminMessage(msg.id).then(() =>
                            qc.invalidateQueries({ queryKey: ['admin', 'messages'] })
                          )
                        }
                        aria-label="Delete message"
                        className="p-1.5 text-[#6E2530]"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                  <p className="whitespace-pre-line text-sm leading-relaxed text-[#30302E]">
                    {msg.message}
                  </p>
                </div>
              ))}
            </div>
          )
        ) : subscribers.length === 0 ? (
          <EmptyState
            label="DISPATCH LIST"
            title="No newsletter subscribers yet."
            description="Signups from the homepage or footer dispatch form are recorded here. Connect an email provider (e.g. Resend) when ready to broadcast issues."
          />
        ) : (
          <div className="divide-y divide-[#D8D1C5] border border-[#D8D1C5] bg-[#F5F2EC]">
            {subscribers.map((sub) => (
              <div key={sub.id} className="flex flex-wrap items-center justify-between gap-4 p-4">
                <div>
                  <p className="font-mono text-sm text-[#171717]">{sub.email}</p>
                  <p className="font-mono text-[10px] uppercase text-[#898680]">
                    Consented {new Date(sub.consent_at).toLocaleDateString()} · Status: {sub.status}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() =>
                      void updateAdminSubscriberStatus(
                        sub.id,
                        sub.status === 'active' ? 'unsubscribed' : 'active'
                      ).then(() => qc.invalidateQueries({ queryKey: ['admin', 'subscribers'] }))
                    }
                    className="border border-[#D8D1C5] px-3 py-1 font-mono text-[10px] uppercase"
                  >
                    {sub.status === 'active' ? 'Mark Unsubscribed' : 'Reactivate'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void deleteAdminSubscriber(sub.id).then(() =>
                        qc.invalidateQueries({ queryKey: ['admin', 'subscribers'] })
                      )
                    }
                    aria-label={`Delete ${sub.email}`}
                    className="p-1.5 text-[#6E2530]"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}

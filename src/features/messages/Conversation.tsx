'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Icon } from '@/components/Icon';
import { Pattern } from '@/components/Pattern';
import { MESSAGE_MAX_LENGTH, validateMessage } from '@/lib/message-rules';
import { markReadAction, sendMessageAction } from '@/server/actions/messages';
import { chatTime } from './time';

/** A message ready to show: the server works out names and times. */
export interface ShownMessage {
  id: string;
  mine: boolean;
  body: string;
  /** "14:02" or "14:10, Read". */
  meta: string;
  /** Sender's name on group chats, or "Maskan". */
  sender?: string;
  /** From Maskan itself: shown as a card in the middle, not a bubble. */
  system?: boolean;
  /** The date chip it falls under: "Today", "Yesterday", "Mon 12 Jan". */
  day: string;
}

interface Pending {
  key: string;
  body: string;
  sentAt: string;
  state: 'sending' | 'failed';
}

/**
 * The chat log, quick replies and the box to write in. Sent messages come back from the
 * server on refresh; this keeps only messages still sending or that failed.
 */
export function Conversation({
  threadId,
  messages,
  placeholder,
  canSend,
  today,
}: {
  threadId: string;
  messages: ShownMessage[];
  placeholder: string;
  canSend: boolean;
  /** The chip for messages she sends now. */
  today: string;
}) {
  const t = useTranslations('messages');
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<Pending[]>([]);
  const [offline, setOffline] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    void markReadAction(threadId);
  }, [threadId, messages.length]);

  // The log opens at the newest message (it is laid out bottom up); keep the newest in
  // view as messages arrive.
  const seen = useRef(messages.length + pending.length);
  useEffect(() => {
    const count = messages.length + pending.length;
    if (count > seen.current) end.current?.scrollIntoView({ block: 'nearest' });
    seen.current = count;
  }, [messages.length, pending.length]);

  async function deliver(item: Pending) {
    // Offline: keep it as "Not sent"; it goes when she is back online.
    if (!navigator.onLine) {
      setOffline(true);
      setPending((list) =>
        list.some((p) => p.key === item.key)
          ? list.map((p) => (p.key === item.key ? { ...p, state: 'failed' } : p))
          : [...list, { ...item, state: 'failed' }],
      );
      return;
    }
    setPending((list) =>
      list.some((p) => p.key === item.key)
        ? list.map((p) => (p.key === item.key ? { ...p, state: 'sending' } : p))
        : [...list, item],
    );
    try {
      const result = await sendMessageAction(threadId, item.body);
      if (result.ok) {
        setPending((list) => list.filter((p) => p.key !== item.key));
        return;
      }
      if (result.reason === 'blocked') setError(t('errors.blocked'));
    } catch {
      // Network or server error: the message stays, marked "Not sent".
    }
    setPending((list) => list.map((p) => (p.key === item.key ? { ...p, state: 'failed' } : p)));
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const problem = validateMessage(text);
    if (problem) {
      setError(t(`errors.${problem}`));
      return;
    }
    setError(null);
    const body = text.trim();
    setText('');
    void deliver({
      key: `${Date.now()}`,
      body,
      sentAt: new Date().toISOString(),
      state: 'sending',
    });
  }

  function quick(value: string, send: boolean) {
    if (send) {
      void deliver({
        key: `${Date.now()}`,
        body: value,
        sentAt: new Date().toISOString(),
        state: 'sending',
      });
      return;
    }
    setText(value);
    input.current?.focus();
  }

  const failed = pending.filter((p) => p.state === 'failed');
  const now = new Date();

  // Back online: send what waited, in order.
  const waiting = useRef(failed);
  useEffect(() => {
    waiting.current = failed;
  });
  useEffect(() => {
    const goOffline = () => setOffline(true);
    const goOnline = () => {
      setOffline(false);
      waiting.current.forEach((p) => void deliver(p));
    };
    window.addEventListener('offline', goOffline);
    window.addEventListener('online', goOnline);
    return () => {
      window.removeEventListener('offline', goOffline);
      window.removeEventListener('online', goOnline);
    };
    // `deliver` only reads stable setters and the thread id.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [threadId]);

  // Date chips go between days; Maskan's own messages are cards, not bubbles.
  const items: ReactNode[] = [];
  let lastDay = '';
  for (const m of messages) {
    if (m.day !== lastDay) {
      items.push(
        <div key={`day-${m.id}`} className="datechip">
          {m.day}
        </div>,
      );
      lastDay = m.day;
    }
    items.push(
      m.system ? (
        <div key={m.id} className="sysmsg">
          <span className="lab">
            <Icon name="shield" size={14} />
            {m.sender}
          </span>
          <p>{m.body}</p>
          <span className="meta">{m.meta}</span>
        </div>
      ) : (
        <div key={m.id} className={m.mine ? 'bub me' : 'bub'}>
          {m.sender && <span className="from">{m.sender}</span>}
          <p>{m.body}</p>
          <span className="meta">{m.meta}</span>
        </div>
      ),
    );
  }
  if (pending.length > 0 && lastDay !== today) {
    items.push(
      <div key="day-pending" className="datechip">
        {today}
      </div>,
    );
  }

  return (
    <>
      <div className="mx-bg">
        <Pattern />
        <div className="mx-body" role="log" aria-label={t('conversation')}>
          <div className="mx-stack">
            {items}
            {pending.map((p) => (
              <div key={p.key} className={p.state === 'sending' ? 'bub me sending' : 'bub me'}>
                <p>{p.body}</p>
                <span className="meta">
                  {p.state === 'sending'
                    ? t('sending')
                    : t('notSent', { time: chatTime(p.sentAt, now) })}
                </span>
              </div>
            ))}
            <div ref={end} />
          </div>
        </div>
      </div>
      {(canSend || failed.length > 0) && (
        <div className="mx-compose">
          {failed.length > 0 && (
            <div className="row" role="status">
              <div className="toast">
                <i>
                  <Icon name="flag" size={14} />
                </i>
                <span>{offline ? t('offlineToast') : t('notSentToast')}</span>
                <button
                  type="button"
                  className="btn btn-gold btn-sm"
                  onClick={() => failed.forEach((p) => void deliver(p))}
                >
                  {t('tryAgain')}
                </button>
              </div>
            </div>
          )}
          {canSend && (
            <>
              <div className="qr" role="group" aria-label={t('quickLabel')}>
                <button
                  type="button"
                  className="chip"
                  onClick={() => quick(t('quick.arriveText'), false)}
                >
                  {t('quick.arrive')}
                </button>
                <button
                  type="button"
                  className="chip"
                  onClick={() => quick(t('quick.masjid'), true)}
                >
                  {t('quick.masjid')}
                </button>
                <button
                  type="button"
                  className="chip"
                  onClick={() => quick(t('quick.thanks'), true)}
                >
                  {t('quick.thanks')}
                </button>
              </div>
              <form className="col-s" onSubmit={submit} noValidate>
                <div className="cbox">
                  {/* Photos and files in chat come later; the button is shown but off. */}
                  <button type="button" className="icobtn" disabled aria-label={t('attach')}>
                    <Icon name="plus" size={20} />
                  </button>
                  <input
                    ref={input}
                    type="text"
                    autoComplete="off"
                    maxLength={MESSAGE_MAX_LENGTH}
                    aria-label={t('message')}
                    placeholder={placeholder}
                    value={text}
                    aria-invalid={error ? true : undefined}
                    aria-describedby={error ? 'chat-error' : undefined}
                    onChange={(e) => setText(e.target.value)}
                  />
                  <button type="submit" className="btn btn-teal">
                    {t('send')}
                  </button>
                </div>
                {error && (
                  <div className="err" id="chat-error" role="alert">
                    {error}
                  </div>
                )}
              </form>
            </>
          )}
        </div>
      )}
    </>
  );
}

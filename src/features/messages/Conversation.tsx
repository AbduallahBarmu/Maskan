'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Icon } from '@/components/Icon';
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
  /** Sender's name on group chats. */
  sender?: string;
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
}: {
  threadId: string;
  messages: ShownMessage[];
  placeholder: string;
  canSend: boolean;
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

  // Keep the newest message in view as messages arrive, but not on first load,
  // so the page opens at the top with the back link and safety notes.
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

  return (
    <>
      <div className="col" role="log" aria-label={t('conversation')}>
        {messages.map((m) => (
          <div key={m.id} className={m.mine ? 'msg me' : 'msg them'}>
            {m.sender && <span className="strong">{m.sender}</span>}
            <p>{m.body}</p>
            <span>{m.meta}</span>
          </div>
        ))}
        {pending.map((p) => (
          <div
            key={p.key}
            className="msg me"
            style={p.state === 'sending' ? { opacity: 0.7 } : undefined}
          >
            <p>{p.body}</p>
            <span>
              {p.state === 'sending'
                ? t('sending')
                : t('notSent', { time: chatTime(p.sentAt, now) })}
            </span>
          </div>
        ))}
        <div ref={end} />
      </div>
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
          <div className="row" role="group" aria-label={t('quickLabel')}>
            <button
              type="button"
              className="btn btn-line"
              onClick={() => quick(t('quick.arriveText'), false)}
            >
              {t('quick.arrive')}
            </button>
            <button
              type="button"
              className="btn btn-line"
              onClick={() => quick(t('quick.masjid'), true)}
            >
              {t('quick.masjid')}
            </button>
            <button
              type="button"
              className="btn btn-line"
              onClick={() => quick(t('quick.thanks'), true)}
            >
              {t('quick.thanks')}
            </button>
          </div>
          <form className="col-s" onSubmit={submit} noValidate>
            <div className="row" style={{ flexWrap: 'nowrap', alignItems: 'flex-end' }}>
              <div style={{ flex: 1 }}>
                <div className="fld">
                  <label htmlFor="chat-message">{t('message')}</label>
                  <input
                    ref={input}
                    id="chat-message"
                    type="text"
                    autoComplete="off"
                    maxLength={MESSAGE_MAX_LENGTH}
                    placeholder={placeholder}
                    value={text}
                    aria-invalid={error ? true : undefined}
                    aria-describedby={error ? 'chat-error' : undefined}
                    onChange={(e) => setText(e.target.value)}
                  />
                </div>
              </div>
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
    </>
  );
}

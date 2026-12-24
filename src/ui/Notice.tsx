import { useEffect, useRef, type ReactNode } from 'react';

interface Props {
  tone: 'error' | 'info' | 'success';
  children: ReactNode;
}

/** A message about something that just happened. Errors interrupt a screen reader, others wait. */
export function Notice({ tone, children }: Props) {
  return (
    <div className={`notice notice-${tone}`} role={tone === 'error' ? 'alert' : 'status'}>
      {children}
    </div>
  );
}

/**
 * The result of the user's own action. It takes the focus, because the button they pressed is
 * often gone from the page by then. Give it a new key for each message.
 */
export function ResultNotice({ tone, children }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => ref.current?.focus(), []);
  return (
    <div ref={ref} tabIndex={-1}>
      <Notice tone={tone}>{children}</Notice>
    </div>
  );
}

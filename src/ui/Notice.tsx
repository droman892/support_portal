import type { ReactNode } from 'react';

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

'use client';

import * as Sentry from '@sentry/nextjs';
import { useEffect } from 'react';

export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => { Sentry.captureException(error); }, [error]);
  return <html lang="en"><body style={{ background: '#050508', color: '#F5F7FB', fontFamily: 'sans-serif', padding: 32 }}><main><h1>NEXI is temporarily unavailable</h1><p>Try again to recover the application.</p><button type="button" onClick={retry} style={{ marginTop: 24, minHeight: 44, paddingInline: 16, border: '1px solid #8B5CF6', borderRadius: 10, background: '#2A1742', color: '#F8F6FF', font: 'inherit', fontWeight: 600, cursor: 'pointer' }}>Try again</button></main></body></html>;
}

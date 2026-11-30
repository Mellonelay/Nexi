import { Suspense } from 'react';
import { PageHeader, PageShell, Panel, DataStatePanel } from '../../components/PagePrimitives';
import LearnContent from './LearnContent';

export default function LearnPage() {
  return (
    <PageShell>
      <PageHeader eyebrow="Education" title="Learn" description="Browse published articles and topics." />
      <Suspense fallback={<Panel><DataStatePanel state="LOADING" title="Loading articles" /></Panel>}>
        <LearnContent />
      </Suspense>
    </PageShell>
  );
}

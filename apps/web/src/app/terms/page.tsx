import type { Metadata } from 'next';

import { LegalPage } from '@/components/legal-page';
import { copy } from '@/lib/copy';

export const metadata: Metadata = {
  title: `${copy.terms.heading} · ${copy.product.name}`,
  description: copy.terms.lead,
};

export default function TermsPage() {
  return <LegalPage page={copy.terms} />;
}

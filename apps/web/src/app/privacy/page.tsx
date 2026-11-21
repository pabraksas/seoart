import type { Metadata } from 'next';

import { LegalPage } from '@/components/legal-page';
import { copy } from '@/lib/copy';

export const metadata: Metadata = {
  title: `${copy.privacy.heading} · ${copy.product.name}`,
  description: copy.privacy.lead,
};

export default function PrivacyPage() {
  return <LegalPage page={copy.privacy} />;
}

import { title } from '@/components/basic/primitives';
import { PageConfigProvider } from '@/components/context/PageConfigContext';
import { AppShell } from '@/components/layout/AppShell';
import { getConfig, toPublicConfig } from '@/config/api';
import { getPageIcon } from '@/utils/kuma-icon';

export default function AboutPage() {
  const pageConfig = getConfig();

  if (!pageConfig) {
    throw new Error('Failed to resolve default status page configuration');
  }

  return (
    <PageConfigProvider initialConfig={toPublicConfig(pageConfig)}>
      <AppShell>
        <link rel="icon" href={getPageIcon(pageConfig.pageId, pageConfig.siteMeta.icon)} />
        <div>
          <h1 className={title()}>About</h1>
        </div>
      </AppShell>
    </PageConfigProvider>
  );
}

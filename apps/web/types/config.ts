import type { GeneratedConfig, GeneratedPageConfig } from '@/config/types';

export type {
  GlobalConfig,
  Maintenance,
  PreloadData,
  SiteConfig,
  TimeObject,
  TimeSlot,
} from '@kuma-mieru/core';

export interface Config extends Omit<GeneratedConfig, 'pageId' | 'siteMeta'> {
  defaultPageId: string;
  pageId: string;
  siteMeta: GeneratedPageConfig['siteMeta'];
  htmlEndpoint: string;
  apiEndpoint: string;
}

export type PublicPageConfig = Omit<GeneratedPageConfig, 'baseUrl'>;

export interface PublicConfig extends Omit<
  Config,
  'baseUrl' | 'htmlEndpoint' | 'apiEndpoint' | 'pages'
> {
  pages: PublicPageConfig[];
}

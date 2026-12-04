import { storage } from './storage';
import type { HotNewsConfig } from '../utils/hotNews';
import type {
  AboutPageSettings,
  HeaderSettings,
  HomeSettings,
  NewsPageSettings,
  ProjectsPageSettings
} from './settings';
import {
  isCachedAboutPageSettings,
  isCachedHeaderSettings,
  isCachedHomeSettings,
  isCachedHotNewsSettings,
  isCachedNewsPageSettings,
  isCachedProjectsPageSettings
} from './settingsCacheValidators';

export function getCachedHomeSettings(): Omit<HomeSettings, 'updatedAt'> | null {
  try {
    return storage.getJSON<Omit<HomeSettings, 'updatedAt'>>('homeSettings', isCachedHomeSettings);
  } catch {
    return null;
  }
}

export function getCachedHeaderSettings(): Omit<HeaderSettings, 'updatedAt'> | null {
  try {
    return storage.getJSON<Omit<HeaderSettings, 'updatedAt'>>('headerSettings', isCachedHeaderSettings);
  } catch {
    return null;
  }
}

export function getCachedNewsPageSettings(): Omit<NewsPageSettings, 'updatedAt'> | null {
  try {
    return storage.getJSON<Omit<NewsPageSettings, 'updatedAt'>>('newsPageSettings', isCachedNewsPageSettings);
  } catch {
    return null;
  }
}

export function getCachedProjectsPageSettings(): Omit<ProjectsPageSettings, 'updatedAt'> | null {
  try {
    return storage.getJSON<Omit<ProjectsPageSettings, 'updatedAt'>>('projectsPageSettings', isCachedProjectsPageSettings);
  } catch {
    return null;
  }
}

export function getCachedAboutPageSettings(): Omit<AboutPageSettings, 'updatedAt'> | null {
  try {
    return storage.getJSON<Omit<AboutPageSettings, 'updatedAt'>>('aboutPageSettings', isCachedAboutPageSettings);
  } catch {
    return null;
  }
}

export function getCachedHotNewsSettings(): HotNewsConfig | null {
  try {
    return storage.getJSON<HotNewsConfig>('hotNewsSettings', isCachedHotNewsSettings);
  } catch {
    return null;
  }
}

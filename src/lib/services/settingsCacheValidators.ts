import {
  BlocksSchema,
  CtaConfigSchema,
  DebugPanelConfigSchema,
  GalleryWidgetConfigSchema,
  HotNewsConfigSchema,
  MenuConfigOverrideSchema,
  NewsWidgetConfigSchema,
  ProjectsWidgetConfigSchema,
  TickerConfigSchema
} from '../schemas/settings';
import type { HotNewsConfig } from '../utils/hotNews';
import type {
  AboutPageSettings,
  HeaderSettings,
  HomeSettings,
  NewsPageSettings,
  ProjectsPageSettings
} from './settings';

type RuntimeSchema = {
  safeParse: (value: unknown) => { success: true; data: unknown } | { success: false };
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function hasSameShape(left: unknown, right: unknown): boolean {
  if (Object.is(left, right)) return true;
  if (Array.isArray(left) || Array.isArray(right)) {
    return Array.isArray(left)
      && Array.isArray(right)
      && left.length === right.length
      && left.every((item, index) => hasSameShape(item, right[index]));
  }
  if (!isRecord(left) || !isRecord(right)) return false;
  const leftKeys = Object.keys(left);
  const rightKeys = Object.keys(right);
  return leftKeys.length === rightKeys.length
    && leftKeys.every((key) => Object.hasOwn(right, key) && hasSameShape(left[key], right[key]));
}

function matchesSchema(schema: RuntimeSchema, value: unknown): boolean {
  const parsed = schema.safeParse(value);
  return parsed.success && hasSameShape(parsed.data, value);
}

function matchesOptionalSchema(schema: RuntimeSchema, value: unknown): boolean {
  return value === undefined || matchesSchema(schema, value);
}

export function isCachedHomeSettings(value: unknown): value is Omit<HomeSettings, 'updatedAt'> {
  return isRecord(value)
    && matchesSchema(BlocksSchema, value.blocks)
    && matchesOptionalSchema(BlocksSchema, value.mobileBlocks)
    && matchesOptionalSchema(NewsWidgetConfigSchema, value.newsWidget)
    && matchesOptionalSchema(NewsWidgetConfigSchema, value.mobileNewsWidget)
    && matchesOptionalSchema(ProjectsWidgetConfigSchema, value.projectsWidget)
    && matchesOptionalSchema(ProjectsWidgetConfigSchema, value.mobileProjectsWidget)
    && matchesOptionalSchema(GalleryWidgetConfigSchema, value.galleryWidget)
    && matchesOptionalSchema(GalleryWidgetConfigSchema, value.mobileGalleryWidget);
}

export function isCachedNewsPageSettings(value: unknown): value is Omit<NewsPageSettings, 'updatedAt'> {
  return isRecord(value)
    && matchesSchema(NewsWidgetConfigSchema, value.newsWidget)
    && matchesOptionalSchema(NewsWidgetConfigSchema, value.mobileNewsWidget);
}

export function isCachedProjectsPageSettings(value: unknown): value is Omit<ProjectsPageSettings, 'updatedAt'> {
  return isRecord(value)
    && matchesSchema(ProjectsWidgetConfigSchema, value.projectsWidget)
    && matchesOptionalSchema(ProjectsWidgetConfigSchema, value.mobileProjectsWidget);
}

export function isCachedAboutPageSettings(value: unknown): value is Omit<AboutPageSettings, 'updatedAt'> {
  return isRecord(value)
    && matchesSchema(GalleryWidgetConfigSchema, value.galleryWidget)
    && matchesOptionalSchema(GalleryWidgetConfigSchema, value.mobileGalleryWidget);
}

export function isCachedHeaderSettings(value: unknown): value is Omit<HeaderSettings, 'updatedAt'> {
  return isRecord(value)
    && matchesSchema(CtaConfigSchema, value.cta)
    && matchesSchema(TickerConfigSchema, value.ticker)
    && matchesSchema(MenuConfigOverrideSchema, value.headerBar)
    && matchesSchema(MenuConfigOverrideSchema, value.navDropdown)
    && matchesSchema(MenuConfigOverrideSchema, value.mobileOverlay)
    && matchesSchema(DebugPanelConfigSchema, value.debugPanel);
}

export function isCachedHotNewsSettings(value: unknown): value is HotNewsConfig {
  return matchesSchema(HotNewsConfigSchema, value);
}

import { accountClient } from '@/api/common/client';

import type {
  BrowseTemplatesParams,
  BrowseTemplatesResponse,
  ClonedApp,
  CodeTemplateDetail,
  CodeTemplatesResponse,
  CreateTenantResponse,
  LayoutDetail,
  TemplateCategory,
  TemplateComment,
  TemplateListItem,
  TemplateReview,
} from './types';

export async function fetchTemplateCategories(): Promise<TemplateCategory[]> {
  const { data } = await accountClient.get<
    { data?: TemplateCategory[] } | TemplateCategory[]
  >('builder/layouts/browse-categories/');
  return Array.isArray(data) ? data : (data?.data ?? []);
}

export async function fetchBrowseTemplates(
  params: BrowseTemplatesParams
): Promise<BrowseTemplatesResponse> {
  const { category, search, limit = 12, offset = 0 } = params;
  const query: Record<string, string | number> = { limit, offset };
  if (category) query.category = category;
  if (search) query.search = search;

  const { data } = await accountClient.get<
    { results?: TemplateListItem[]; count?: number } | TemplateListItem[]
  >('builder/layouts/browse-portfolios/', { params: query });
  if (Array.isArray(data)) {
    return { count: data.length, next: null, previous: null, results: data };
  }
  const results = data?.results ?? [];
  return {
    count: data?.count ?? results.length,
    next: null,
    previous: null,
    results,
  };
}

export async function fetchLayoutById(id: number): Promise<LayoutDetail> {
  const { data } = await accountClient.get<LayoutDetail>(
    `builder/layouts/${id}/`
  );
  return data;
}

/** Unique-enough subdomain slug for a new tenant. The Vite reference this
 * flow is ported from hardcodes this to the literal string "Test35235" at
 * every call site, which would collide on every use — generate one instead. */
export function buildSubdomain(name: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-+|-+$)/g, '')
    .slice(0, 24);
  return `${base || 'app'}-${Date.now().toString(36)}`;
}

export async function createTenantFromLayout(params: {
  title: string;
  layoutId: number;
  subdomain: string;
  tenantCategory?: string;
}): Promise<CreateTenantResponse> {
  const { title, layoutId, subdomain, tenantCategory = '1' } = params;
  const form = new FormData();
  form.append('title', title);
  form.append('tenant_category', tenantCategory);
  form.append('subdomain', subdomain);
  form.append('layout_id', String(layoutId));

  // Native RN needs this header set explicitly for FormData bodies to be
  // sent as real multipart (same pattern as `uploadProductMedia`/`saveProduct`
  // in `api/products/client.ts`) — without it the request silently mis-sends
  // on device even though it works fine from a browser's XHR path.
  const { data } = await accountClient.post<CreateTenantResponse>(
    'account/tenants/',
    form,
    {
      headers: { 'Content-Type': 'multipart/form-data' },
    }
  );
  return data;
}

/** Writes the template's config onto a newly created tenant. `is_app: true`
 * is required — the backend writes `Tenant.app_config` (what the app viewer
 * reads) only when this flag is set; otherwise it updates the website config. */
export async function publishTenantAppConfig(params: {
  tenantTemplateId: number;
  tenantId: number;
  tenantUuid: string;
  config: Record<string, unknown>;
}): Promise<void> {
  const { tenantTemplateId, tenantId, tenantUuid, config } = params;
  await accountClient.put(
    `account/tenant-templates/${tenantTemplateId}/update_config/`,
    {
      config,
      tenant_id: tenantId,
      tenant_uuid: tenantUuid,
      is_app: false,
    }
  );
}

/** Published apps, the `/templates` gallery's code half. `category` is a
 * category NAME (the code half's taxonomy has its own ids). */
export async function fetchCodeTemplates(params: {
  category?: string | null;
  search?: string;
  appType?: 'web' | 'mobile';
  ecosystem?: boolean;
  limit?: number;
  offset?: number;
}): Promise<CodeTemplatesResponse> {
  const {
    category,
    search,
    appType,
    ecosystem,
    limit = 12,
    offset = 0,
  } = params;
  const query: Record<string, string | number> = { limit, offset };
  if (category) query.category = category;
  if (search) query.search = search;
  if (appType) query.app_type = appType;
  if (ecosystem) query.ecosystem = 1;
  const { data } = await accountClient.get<CodeTemplatesResponse>(
    'builder/coder/templates/',
    {
      params: query,
    }
  );
  return { count: data?.count ?? 0, results: data?.results ?? [] };
}

/** Copy a published app (an ecosystem copies its whole group) into a new app
 * owned by the signed-in caller. 401 when nobody is signed in. */
export async function cloneCodeTemplate(
  templateId: number
): Promise<ClonedApp> {
  // A copy runs server-side in the request (an ecosystem copies every app
  // in it), so it can take well past the client's 10 s default — which
  // dropped the request (nginx 499) and showed "Could not copy".
  const { data } = await accountClient.post<ClonedApp>(
    'builder/coder/clone/',
    { tenant_id: templateId },
    { timeout: 180_000 }
  );
  return data;
}

/** Which table a gallery template is a row of — an id alone names one of
 *  each (`builder/gallery/`, backend docs/TEMPLATE_LIKES_COMMENTS.md). */
export type TemplateKind = 'layout' | 'code';

export type TemplateCounts = {
  likes: number;
  comments: number;
  liked: boolean;
};

/** Every gallery template's likes, keyed by kind then id. Public; `liked`
 *  is filled in for a signed-in account only. */
export async function fetchTemplateSocial(): Promise<
  Record<TemplateKind, Record<string, TemplateCounts>>
> {
  const { data } = await accountClient.get('builder/gallery/social/');
  return { layout: data?.layout ?? {}, code: data?.code ?? {} };
}

/** Like or un-like (`liked` is where to end up, not a flip). Anyone may
 *  like: a signed-in account is the owner, otherwise the device's random
 *  `visitor` id (sent in the body, never a URL). */
export async function setTemplateLike(p: {
  kind: TemplateKind;
  id: number;
  liked: boolean;
  visitor: string;
}): Promise<{ liked: boolean; likes: number }> {
  const { data } = await accountClient.post<{ liked: boolean; likes: number }>(
    `builder/gallery/${p.kind}/${p.id}/like/`,
    { liked: p.liked, visitor: p.visitor }
  );
  return data;
}

/** One template's product page: long description, ratings, related. */
export async function fetchTemplateDetail(
  uuid: string
): Promise<CodeTemplateDetail> {
  const { data } = await accountClient.get<CodeTemplateDetail>(
    `builder/coder/templates/${uuid}/`
  );
  return data;
}

/** A template's comments, newest first. Public. */
export async function fetchTemplateComments(
  kind: TemplateKind,
  id: number
): Promise<TemplateComment[]> {
  const { data } = await accountClient.get<{ results?: TemplateComment[] }>(
    `builder/gallery/${kind}/${id}/comments/`
  );
  return data?.results ?? [];
}

/** A template's reviews, newest first. Public. */
export async function fetchTemplateReviews(
  kind: TemplateKind,
  id: number
): Promise<TemplateReview[]> {
  const { data } = await accountClient.get<{ results?: TemplateReview[] }>(
    `builder/gallery/${kind}/${id}/reviews/`
  );
  return data?.results ?? [];
}

/** Post a comment on a template (signed in only). */
export async function postTemplateComment(
  kind: TemplateKind,
  id: number,
  body: string
): Promise<TemplateComment> {
  const { data } = await accountClient.post<TemplateComment>(
    `builder/gallery/${kind}/${id}/comments/`,
    { body }
  );
  return data;
}

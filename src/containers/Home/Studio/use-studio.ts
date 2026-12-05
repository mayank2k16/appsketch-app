import { useQuery } from '@tanstack/react-query';

import { queryClient } from '@/api/common/api-provider';
import * as React from 'react';

import type { MarketTemplate } from '@/api/templates';
import { fetchCodeTemplates, templateKeys } from '@/api/templates';
import {
  coreOf,
  popularTemplates,
  readQuery,
  relatedTemplates,
  type Searchable,
  searchTemplates,
} from '@/lib/template-search';

import { thumbOf } from '../TemplateReel/layout';
import { buildFeed, type TypeWord } from './recipes';
import { resetRise } from './rows';

/**
 * The studio's data: every published template (paged by the server's
 * 200-per-request cap), its categories with counts,
 * the selected category, and that category's bento feed. The feed is built
 * whole (it is just data); the list virtualises what is actually rendered.
 */

const ALL = 'All';

/** The server caps one page at 200 (the gallery has more), so the first
 *  page says how many there are and the rest come in parallel. */
const PAGE = 200;

async function fetchStudio(): Promise<MarketTemplate[]> {
  // The gallery is past one page, so the second page is asked for alongside
  // the first rather than after it (one round trip instead of two); any
  // further pages follow once the count is known.
  const [first, second] = await Promise.all([
    fetchCodeTemplates({ limit: PAGE, offset: 0 }),
    fetchCodeTemplates({ limit: PAGE, offset: PAGE }).catch(() => null),
  ]);
  const offsets: number[] = [];
  for (let o = 2 * PAGE; o < first.count; o += PAGE) offsets.push(o);
  if (!second && first.count > PAGE) offsets.unshift(PAGE);
  const rest = await Promise.all(
    offsets.map((offset) => fetchCodeTemplates({ limit: PAGE, offset }))
  );
  const seen = new Set<number>();
  return [first, ...(second ? [second] : []), ...rest]
    .flatMap((p) => p.results)
    .filter((t) => (seen.has(t.id) ? false : (seen.add(t.id), true)))
    .map((t) => ({ ...t, kind: 'code' as const, key: `code-${t.id}` }))
    .filter((t) => !!thumbOf(t));
}

export type StudioCategory = {
  name: string;
  count: number;
  /** The category's first few screenshots (its type tile shows them). */
  thumbs: string[];
};

const TYPE_THUMBS = 3;

function categoriesOf(templates: MarketTemplate[]): StudioCategory[] {
  const by = new Map<string, StudioCategory>();
  for (const t of templates) {
    const c = t.kind === 'code' ? t.category : null;
    if (!c) continue;
    const cat = by.get(c) ?? { name: c, count: 0, thumbs: [] };
    cat.count += 1;
    if (cat.thumbs.length < TYPE_THUMBS) cat.thumbs.push(thumbOf(t));
    by.set(c, cat);
  }
  return [
    { name: ALL, count: templates.length, thumbs: [] },
    ...[...by.values()].sort((a, b) => b.count - a.count),
  ];
}

/** Category words for the type tiles: the biggest first, never the one on
 *  screen (tapping it would do nothing). */
function wordsFor(categories: StudioCategory[], current: string): TypeWord[] {
  return categories
    .filter((c) => c.name !== ALL && c.name !== current && c.count > 1)
    .map((c) => ({ category: c.name, count: c.count, thumbs: c.thumbs }));
}

const STUDIO_KEY = [...templateKeys.all, 'studio'];
const STUDIO_STALE_MS = 5 * 60 * 1000;

/** Starts loading Home's templates early (the splash calls it), so Home
 *  opens already filled instead of fetching after the intro. */
export function prefetchStudio() {
  return queryClient
    .prefetchQuery({
      queryKey: STUDIO_KEY,
      queryFn: fetchStudio,
      staleTime: STUDIO_STALE_MS,
    })
    .catch(() => {});
}

export function useStudio() {
  const q = useQuery({
    queryKey: STUDIO_KEY,
    queryFn: fetchStudio,
    staleTime: STUDIO_STALE_MS,
  });
  const templates = React.useMemo(() => q.data ?? [], [q.data]);
  const categories = React.useMemo(() => categoriesOf(templates), [templates]);
  const [category, setCategoryState] = React.useState(ALL);
  // What's typed in the search bar, and the settled copy the feed uses (a
  // short pause, so each keystroke doesn't rebuild the masonry).
  const [query, setQuery] = React.useState('');
  // The search field reports after a pause (SearchBar), so this is settled.
  const search = query.trim();
  const searchable = React.useMemo(
    () => templates.map(toSearchable),
    [templates]
  );

  const { feed, related } = React.useMemo(() => {
    const inCat =
      category === ALL
        ? searchable
        : searchable.filter((t) => t.category === category);
    if (!search) {
      return {
        feed: buildFeed(
          inCat.map((t) => t.ref),
          wordsFor(categories, category),
          category
        ),
        related: false,
      };
    }
    const list = answer(searchable, inCat, search);
    return {
      feed: buildFeed(
        list.items.map((t) => t.ref),
        wordsFor(categories, category),
        category
      ),
      related: list.relatedOnly,
    };
  }, [searchable, categories, category, search]);

  const setCategory = React.useCallback((name: string) => {
    resetRise();
    setCategoryState(name);
  }, []);

  // (No prefetch of full-size screenshots: tiles fetch copies at their own
  // drawn size from the resizer, lib/image-url.ts.)

  return {
    isLoading: q.isLoading,
    query,
    setQuery,
    searching: !!search,
    /** Nothing matched the search: the feed shows related templates. */
    related,
    categories,
    category,
    setCategory,
    feed,
  };
}

export type StudioState = ReturnType<typeof useStudio>;

type SearchItem = Searchable & { ref: MarketTemplate };

function toSearchable(t: MarketTemplate): SearchItem {
  const c = t.kind === 'code' ? t : null;
  return {
    id: c?.id ?? 0,
    name: c?.title ?? '',
    category: c?.category ?? undefined,
    description: c?.description,
    tags: c?.tags ?? [],
    featured: c?.featured,
    likes: (c as { likes?: number } | null)?.likes,
    kind: 'code',
    app_type: c?.app_type,
    cardKey: t.key,
    ecosystem: c?.ecosystem ?? undefined,
    ref: t,
  };
}

/** How many related templates follow the results. */
const RELATED = 24;

/** A search, answered as appsketch.ai/templates answers it
 *  (lib/template-search.ts): the matches best first, then related ones;
 *  when nothing matches, related (else popular) templates — never an empty
 *  page. */
function answer(all: SearchItem[], inCat: SearchItem[], query: string) {
  const scored = searchTemplates(inCat, query);
  const hits = scored.map((x) => x.item);
  const { intents } = readQuery(query);
  const more = relatedTemplates(all, coreOf(scored), {
    intents,
    limit: RELATED,
  });
  if (hits.length) return { items: [...hits, ...more], relatedOnly: false };
  const fill = more.length ? more : popularTemplates(all, RELATED);
  return { items: fill, relatedOnly: true };
}

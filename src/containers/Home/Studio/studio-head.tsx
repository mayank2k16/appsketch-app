import * as React from 'react';
import { Ionicons } from '@expo/vector-icons';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { PressableScale } from '@/components/ui';
import { F } from '@/lib/fonts';

import { useRouter } from 'expo-router';
import type { HomeColors } from '../theme/HomeTheme';
import type { StudioCategory } from './use-studio';

/** "Made with AppSketch" and the category rail (All + each, with counts). */

const Chip = React.memo(function Chip({
  cat,
  active,
  dark,
  onPress,
}: {
  cat: StudioCategory;
  active: boolean;
  dark: boolean;
  onPress: (name: string) => void;
}) {
  const ink = dark ? '#F4F4F5' : '#0B0B0C';
  const bg = active ? ink : dark ? 'rgba(255,255,255,0.06)' : '#FFFFFF';
  const fg = active ? (dark ? '#0B0B0C' : '#FFFFFF') : ink;
  const edge = active ? ink : dark ? 'rgba(255,255,255,0.12)' : '#E2E2DE';
  return (
    <PressableScale
      haptic={active ? false : 'select'}
      onPress={() => onPress(cat.name)}
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      style={[s.chip, { backgroundColor: bg, borderColor: edge }]}
    >
      <Text style={[s.chipText, { color: fg }]}>{cat.name}</Text>
      <Text style={[s.chipCount, { color: fg, opacity: 0.55 }]}>
        {cat.count}
      </Text>
    </PressableScale>
  );
});

/** The templates' introduction, before the search and the category rail,
 *  with a "See all" link to the full gallery. */
const Intro = React.memo(function Intro({ t }: { t: HomeColors }) {
  return (
    <View style={s.intro}>
      <Text style={[s.introTitle, { color: t.text }]}>
        Start from something extraordinary
      </Text>
      <Text style={[s.introBody, { color: t.textSub }]}>
        Run your entire business with 350+ Templates available with fully
        functional CMS, admin panel, backend with 100+ Features. You can select
        any template, customise with AI, and deploy it on your own server.
      </Text>
    </View>
  );
});

/** "See all ›" at the end of the category rail: the full gallery. */
const SeeAll = React.memo(function SeeAll({ t }: { t: HomeColors }) {
  const router = useRouter();
  return (
    <PressableScale
      accessibilityLabel="See all templates"
      hitSlop={10}
      onPress={() => router.navigate('/marketplace')}
      style={s.seeAll}
    >
      <Text style={[s.seeAllText, { color: t.textSub }]}>See all</Text>
      <Ionicons name="chevron-forward" size={13} color={t.textSub} />
    </PressableScale>
  );
});

type Props = {
  t: HomeColors;
  dark: boolean;
  categories: StudioCategory[];
  category: string;
  onPick: (name: string) => void;
  query: string;
  onQuery: (q: string) => void;
  onClear: () => void;
  searchRef?: React.Ref<TextInput>;
  /** A search matched nothing: the feed below is related templates. */
  empty: boolean;
  /** The search bar's top, relative to this header (for pinning it). */
  onSearchY?: (y: number) => void;
};

/** Pause after the last key before the feed is searched, and the fewest
 *  letters a search needs: the masonry rebuilds once per pause, not per key. */
const SEARCH_PAUSE_MS = 350;
const MIN_LETTERS = 2;

/**
 * The template search field. Its TextInput is uncontrolled (it keeps its own
 * text, so no key is ever lost while the feed rebuilds) and reports the text
 * after a pause. As a `button` (the copy pinned under the header) it shows
 * the current search and hands focus back to the real field.
 */
export const SearchBar = React.memo(function SearchBar({
  dark,
  query,
  onQuery,
  inputRef,
  onPressBar,
  onClear,
}: {
  dark: boolean;
  query: string;
  onQuery?: (q: string) => void;
  inputRef?: React.Ref<TextInput>;
  /** Button mode: tapping it does this instead of taking input. */
  onPressBar?: () => void;
  onClear: () => void;
}) {
  const ink = dark ? '#F4F4F5' : '#0B0B0C';
  const muted = dark ? '#A1A1A6' : '#6B6B70';
  const [text, setText] = React.useState(query);
  const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  React.useEffect(() => setText(query), [query]);
  React.useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    []
  );
  const change = (v: string) => {
    setText(v);
    if (timer.current) clearTimeout(timer.current);
    const q = v.trim();
    timer.current = setTimeout(
      () => onQuery?.(q.length >= MIN_LETTERS ? q : ''),
      SEARCH_PAUSE_MS
    );
  };
  const box = [
    s.search,
    {
      backgroundColor: dark ? 'rgba(255,255,255,0.06)' : '#FFFFFF',
      borderColor: dark ? 'rgba(255,255,255,0.14)' : '#E2E2DE',
    },
  ];
  const shown = onPressBar ? query : text;
  const clear = shown ? (
    <Pressable onPress={onClear} hitSlop={10} accessibilityLabel="Clear search">
      <Ionicons name="close-circle" size={18} color={muted} />
    </Pressable>
  ) : null;
  if (onPressBar) {
    return (
      <Pressable
        onPress={onPressBar}
        style={box}
        accessibilityRole="search"
        accessibilityLabel="Search templates"
      >
        <Ionicons name="search" size={17} color={muted} />
        <Text
          numberOfLines={1}
          style={[s.searchInput, s.searchText, { color: query ? ink : muted }]}
        >
          {query || 'Search templates'}
        </Text>
        {clear}
      </Pressable>
    );
  }
  return (
    <View style={box}>
      <Ionicons name="search" size={17} color={muted} />
      <TextInput
        ref={inputRef}
        defaultValue={query}
        onChangeText={change}
        placeholder="Search templates"
        placeholderTextColor={muted}
        style={[s.searchInput, { color: ink }]}
        returnKeyType="search"
        autoCorrect={false}
        autoCapitalize="none"
        accessibilityLabel="Search templates"
      />
      {clear}
    </View>
  );
});

export const StudioHead = React.memo(function StudioHead({
  t,
  dark,
  categories,
  category,
  onPick,
  query,
  onQuery,
  onClear,
  searchRef,
  empty,
  onSearchY,
}: Props) {
  const rail = React.useRef<ScrollView>(null);
  // Keep the active chip in view when a type tile switches category.
  const xs = React.useRef(new Map<string, number>()).current;
  React.useEffect(() => {
    const x = xs.get(category);
    if (x !== undefined) rail.current?.scrollTo({ x: Math.max(0, x - 12) });
  }, [category, xs]);
  return (
    <View style={s.root}>
      <Intro t={t} />
      <View onLayout={(e) => onSearchY?.(e.nativeEvent.layout.y)}>
        <SearchBar
          dark={dark}
          query={query}
          onQuery={onQuery}
          onClear={onClear}
          inputRef={searchRef}
        />
      </View>
      <ScrollView
        ref={rail}
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={s.rail}
      >
        {categories.map((c) => (
          <View
            key={c.name}
            onLayout={(e) => xs.set(c.name, e.nativeEvent.layout.x)}
          >
            <Chip
              cat={c}
              active={c.name === category}
              dark={dark}
              onPress={onPick}
            />
          </View>
        ))}
        <SeeAll t={t} />
      </ScrollView>
      {empty ? (
        <Text style={[s.empty, { color: dark ? '#A1A1A6' : '#6B6B70' }]}>
          No exact match for “{query.trim()}”. Related templates:
        </Text>
      ) : null}
    </View>
  );
});

const s = StyleSheet.create({
  // Compact and centred: a short heading over a narrow two-line-ish copy.
  intro: { alignItems: 'center', paddingHorizontal: 28, gap: 4 },
  introTitle: {
    fontFamily: F.sans800,
    fontSize: 19,
    lineHeight: 24,
    letterSpacing: -0.3,
    textAlign: 'center',
  },
  introBody: {
    fontFamily: F.sans400,
    fontSize: 12.5,
    lineHeight: 17,
    textAlign: 'center',
    maxWidth: 340,
  },
  seeAll: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    height: 32,
    paddingHorizontal: 8,
  },
  seeAllText: { fontFamily: F.sans500, fontSize: 13 },
  root: { gap: 10, paddingBottom: 12 },
  rail: { paddingHorizontal: 8, gap: 6 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 32,
    paddingHorizontal: 13,
    borderRadius: 9,
    borderWidth: StyleSheet.hairlineWidth,
  },
  chipText: { fontFamily: F.sans600, fontSize: 13, letterSpacing: -0.1 },
  chipCount: { fontFamily: F.sans500, fontSize: 11 },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 42,
    marginHorizontal: 8,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderCurve: 'continuous',
  },
  searchText: { textAlignVertical: 'center', lineHeight: 42 },
  searchInput: {
    flex: 1,
    height: '100%',
    paddingVertical: 0,
    fontFamily: F.sans500,
    fontSize: 15,
  },
  empty: {
    marginHorizontal: 12,
    fontFamily: F.sans500,
    fontSize: 14,
  },
});

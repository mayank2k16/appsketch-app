import { FlashList, type FlashListRef } from '@shopify/flash-list';
import { useIsFocused } from 'expo-router';
import * as React from 'react';
import {
  type ScrollViewProps,
  StyleSheet,
  type TextInput,
  View,
} from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import Animated, {
  type AnimatedRef,
  runOnJS,
  type SharedValue,
  useAnimatedReaction,
  useAnimatedRef,
  useAnimatedStyle,
  useScrollOffset,
  useSharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useHeaderCollapse } from '../header-collapse';
import { setOnScreen } from '../on-screen';
import type { HomeColors } from '../theme/HomeTheme';
import { useChromeDriver } from './chrome-driver';
import { COL_W, GAP, PAD, TALL } from './geometry';
import { liveBudget } from './live-budget';
import type { FeedItem } from './recipes';
import { RowView } from './rows';
import { Showcase } from './showcase';
import { type StudioActions, StudioContext } from './studio-context';
import { SearchBar, StudioHead } from './studio-head';
import { type StudioState, useStudio } from './use-studio';

/**
 * Home's scroll: a virtualised FlashList (v2) whose header is the hero +
 * prompt + studio head, and whose items are the bento rows (one recipe per
 * item, recycled by recipe type). The scroll component is the keyboard-aware
 * scroll view, so the prompt still lifts above the keyboard. One animated ref
 * on it gives the UI-thread scroll offset that drives the chrome tone; the
 * JS scroll event only feeds the live-tile budget (a cheap check).
 */

type Scroller = AnimatedRef<Animated.ScrollView>;

/** The keyboard-aware scroll view, ref'd by both FlashList (`ref`) and
 *  Reanimated (`scrollRef`, for the UI-thread offset). */
const HomeScroller = React.forwardRef<
  unknown,
  ScrollViewProps & { scrollRef: Scroller }
>(function HomeScroller({ scrollRef, ...props }, ref) {
  const setRef = React.useCallback(
    (node: Animated.ScrollView | null) => {
      scrollRef(node as never);
      if (typeof ref === 'function') ref(node);
      else if (ref) ref.current = node;
    },
    [ref, scrollRef]
  );
  return (
    <KeyboardAwareScrollView
      {...props}
      ref={setRef as never}
      bottomOffset={24}
      keyboardShouldPersistTaps="handled"
    />
  );
});

function useScrollComponent(animatedRef: Scroller) {
  return React.useCallback(
    (props: ScrollViewProps) => (
      <HomeScroller {...props} scrollRef={animatedRef} />
    ),
    [animatedRef]
  );
}

/** Home opens at the very top. It mounts behind the Welcome screen and
 *  the feed keeps resizing as it fills in (skeleton → rows, images, the
 *  hero's layout), which left it half-way down after Skip. So: when Home
 *  is first shown it goes to 0, and until the user first drags, every
 *  resize in the next few seconds puts it back at 0. */
function useTopOnLoad(list: React.RefObject<FlashListRef<FeedItem> | null>) {
  const focused = useIsFocused();
  const since = React.useRef(0);
  const user = React.useRef(false);
  const toTop = React.useCallback(
    () => list.current?.scrollToOffset({ offset: 0, animated: false }),
    [list]
  );
  React.useEffect(() => {
    if (!focused || since.current) return;
    since.current = Date.now();
    toTop();
  }, [focused, toTop]);
  return React.useMemo(
    () => ({
      touched: () => {
        user.current = true;
      },
      settle: () => {
        if (user.current || !since.current) return;
        if (Date.now() - since.current > 5000) return;
        toTop();
      },
    }),
    [toTop]
  );
}

function useActions(
  studio: StudioState,
  dark: boolean,
  refs: {
    list: React.RefObject<FlashListRef<FeedItem> | null>;
    prompt: React.RefObject<TextInput | null>;
    railY: React.RefObject<number>;
    offset: { value: number };
    showHeader: () => void;
  }
): StudioActions {
  const { setCategory: set, feed } = studio;
  return React.useMemo(
    () => ({
      dark,
      list: feed.order,
      setCategory: (name: string) => {
        set(name);
        // From deep in the feed, bring the rail (and the new deal) into view.
        const y = refs.railY.current;
        if (refs.offset.value > y) {
          refs.list.current?.scrollToOffset({ offset: y, animated: true });
        }
      },
      create: () => {
        refs.showHeader();
        refs.list.current?.scrollToOffset({ offset: 0, animated: true });
        setTimeout(() => refs.prompt.current?.focus(), 450);
      },
    }),
    [dark, feed.order, set, refs]
  );
}

function Skeleton({ dark }: { dark: boolean }) {
  const c = dark ? '#151517' : '#EFEFEC';
  return (
    <View style={s.ghostRow}>
      {[0, 1, 2].map((i) => (
        <View key={i} style={[s.ghost, { backgroundColor: c }]} />
      ))}
    </View>
  );
}

const renderItem = ({ item, index }: { item: FeedItem; index: number }) =>
  item.kind === 'row' ? (
    <RowView item={item} index={index} />
  ) : (
    <Showcase blocks={item.blocks} h={item.h} />
  );

const keyOf = (item: FeedItem) => item.key;
const typeOf = (item: FeedItem) =>
  item.kind === 'row' ? item.recipe : 'showcase';

type Props = {
  top: React.ReactElement;
  t: HomeColors;
  dark: boolean;
  bottomPad: number;
  viewportH: number;
  promptRef: React.RefObject<TextInput | null>;
  /** The header overlays the list: this much space is left above the
   *  hero, and the header slides away by `hide` (0…`max`) on scroll. */
  headerH: number;
  collapse: { hide: SharedValue<number>; max: SharedValue<number> };
};

export function StudioFeed(props: Props) {
  const { top, t, dark, bottomPad, viewportH, promptRef } = props;
  const insets = useSafeAreaInsets();
  const studio = useStudio();
  const animatedRef = useAnimatedRef<Animated.ScrollView>();
  const offset = useScrollOffset(animatedRef);
  const listRef = React.useRef<FlashListRef<FeedItem>>(null);
  const railY = React.useRef(0);
  const sv = useFeedLayout(studio, { viewportH, bottomPad }, offset);
  const header = useHeaderCollapse({
    offset,
    from: sv.listTop,
    ...props.collapse,
  });
  const refs = React.useMemo(
    () => ({
      list: listRef,
      prompt: promptRef,
      railY,
      offset,
      showHeader: header.show,
    }),
    [promptRef, offset, header.show]
  );
  const actions = useActions(studio, dark, refs);
  const Scroll = useScrollComponent(animatedRef);
  const pin = usePinnedSearch({
    offset,
    headerH: props.headerH,
    hide: props.collapse.hide,
    safeTop: insets.top,
    list: listRef,
    setQuery: studio.setQuery,
  });

  const topLock = useTopOnLoad(listRef);

  const listHeader = (
    <View>
      <View style={{ height: props.headerH }} />
      <FeedTop setTop={sv.setTop}>
        {top}
        <View
          onLayout={(e) => {
            railY.current = e.nativeEvent.layout.y;
            pin.setHeadY(e.nativeEvent.layout.y);
          }}
        >
          <StudioHead
            t={t}
            dark={dark}
            categories={studio.categories}
            category={studio.category}
            onPick={actions.setCategory}
            query={studio.query}
            onQuery={studio.setQuery}
            onClear={pin.clear}
            searchRef={pin.inputRef}
            empty={studio.searching && !studio.isLoading && studio.related}
            onSearchY={(y) => pin.setSearchY(y)}
          />
        </View>
        {studio.isLoading ? <Skeleton dark={dark} /> : null}
      </FeedTop>
    </View>
  );

  return (
    <StudioContext.Provider value={actions}>
      <FlashList
        ref={listRef}
        data={studio.feed.items}
        renderItem={renderItem}
        keyExtractor={keyOf}
        getItemType={typeOf}
        ListHeaderComponent={listHeader}
        renderScrollComponent={Scroll as never}
        contentContainerStyle={{ paddingBottom: bottomPad }}
        showsVerticalScrollIndicator={false}
        bounces={false}
        drawDistance={TALL * 2}
        // 15 row recipes, each with its own recycle pool: without a cap,
        // every type kept its scrolled-off rows (images, text, frames)
        // mounted, and memory grew the deeper the feed was scrolled.
        maxItemsInRecyclePool={3}
        // FlashList 2 keeps the first visible row in place when content
        // above it changes size — as the hero and skeleton settle on first
        // load, that dragged Home half-way down the feed (seen after Skip).
        maintainVisibleContentPosition={{ disabled: true }}
        extraData={actions}
        onScroll={(e) => liveBudget.onScroll(e.nativeEvent.contentOffset.y)}
        onScrollBeginDrag={topLock.touched}
        onContentSizeChange={topLock.settle}
        onScrollEndDrag={header.snap}
        onMomentumScrollEnd={header.snap}
      />
      {/* Once the search bar scrolls under the header, this copy stays
          pinned just below it (and follows it as it hides / comes back). */}
      <Animated.View
        style={[s.pinned, { backgroundColor: t.bg }, pin.style]}
        pointerEvents="box-none"
      >
        <SearchBar
          dark={dark}
          query={studio.query}
          onPressBar={pin.jump}
          onClear={pin.clear}
        />
      </Animated.View>
    </StudioContext.Provider>
  );
}

type Geometry = {
  offset: SharedValue<number>;
  listTop: SharedValue<number>;
  showcase: SharedValue<{ y: number; h: number }>;
  viewport: SharedValue<number>;
};

/** Flags (on-screen.ts) whether the hero's dot field and the showcase's
 *  floating sheets are on screen, so their loops pause off it. */
function useZones({ offset, listTop, showcase, viewport }: Geometry) {
  // The hero's colour band runs ~150pt past the list header's end.
  useAnimatedReaction(
    () => listTop.value <= 0 || offset.value < listTop.value + 200,
    (shown, was) => {
      if (shown !== was) runOnJS(setOnScreen)('hero', shown);
    }
  );
  useAnimatedReaction(
    () => {
      const sc = showcase.value;
      if (sc.h <= 0) return false;
      const top = listTop.value + sc.y - offset.value;
      return top < viewport.value && top + sc.h > 0;
    },
    (shown, was) => {
      if (shown !== was) runOnJS(setOnScreen)('showcase', shown);
    }
  );
}

/** Feeds the tone driver and the live budget the list's geometry. */
function useFeedLayout(
  studio: StudioState,
  { viewportH, bottomPad }: { viewportH: number; bottomPad: number },
  offset: ReturnType<typeof useScrollOffset>
) {
  const listTop = useSharedValue(0);
  const showcase = useSharedValue({ y: 0, h: 0 });
  const viewport = useSharedValue(viewportH);
  const [topH, setTop] = React.useState(0);
  useChromeDriver({ offset, listTop, showcase, viewportH: viewport });
  useZones({ offset, listTop, showcase, viewport });

  React.useEffect(() => {
    showcase.value = studio.feed.showcase ?? { y: 0, h: 0 };
    liveBudget.setSpots(studio.feed.live);
  }, [studio.feed, showcase]);
  React.useEffect(() => {
    listTop.value = topH;
    viewport.value = viewportH;
    // Live tiles count only what is above the floating tab bar.
    if (topH > 0) liveBudget.setLayout(topH, viewportH - bottomPad);
  }, [topH, viewportH, bottomPad, listTop, viewport]);
  return { setTop, listTop };
}

/** Hero + prompt + studio head: measured (without the header's space)
 *  for the feed's start in content coordinates. */
function FeedTop({
  setTop,
  children,
}: {
  setTop: (h: number) => void;
  children: React.ReactNode;
}) {
  return (
    <View onLayout={(e) => setTop(e.nativeEvent.layout.height)}>
      {children}
    </View>
  );
}

/** Pins the search bar under the header once its own copy (in the list
 *  header) has scrolled under it — and keeps it pinned while it is being
 *  typed in, even if the results get short. All on the UI thread. */
/**
 * The search field sits under the category pills. Once it has scrolled up
 * under the header, a copy is pinned just below the header (following it as
 * it hides and comes back). The copy is a button: tapping it scrolls back to
 * the real field and puts the cursor there, so typing always happens in one
 * field. The pinning runs on the UI thread.
 */
function usePinnedSearch({
  offset,
  headerH,
  hide,
  safeTop,
  list,
  setQuery,
}: {
  offset: SharedValue<number>;
  headerH: number;
  hide: SharedValue<number>;
  safeTop: number;
  list: React.RefObject<FlashListRef<FeedItem> | null>;
  setQuery: (q: string) => void;
}) {
  const headY = useSharedValue(0);
  const searchY = useSharedValue(0);
  const inputRef = React.useRef<TextInput>(null);
  const style = useAnimatedStyle(() => {
    // Just below the header's visible edge, never under the status bar.
    const top = Math.max(safeTop, headerH - hide.value);
    // Where the real search field is on screen right now.
    const onScreen = headerH + headY.value + searchY.value - offset.value;
    const pinned = searchY.value > 0 && onScreen < top;
    return {
      opacity: pinned ? 1 : 0,
      transform: [{ translateY: pinned ? top : -200 }],
    };
  });
  const jump = React.useCallback(() => {
    // Leave the real field just under the (shown) header.
    const y = headY.value + searchY.value - 6;
    list.current?.scrollToOffset({ offset: Math.max(0, y), animated: true });
    setTimeout(() => inputRef.current?.focus(), 320);
  }, [headY, searchY, list]);
  const clear = React.useCallback(() => {
    inputRef.current?.clear();
    setQuery('');
  }, [setQuery]);
  return {
    style,
    inputRef,
    jump,
    clear,
    setHeadY: (y: number) => (headY.value = y),
    setSearchY: (y: number) => (searchY.value = y),
  };
}

const s = StyleSheet.create({
  pinned: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 5,
    paddingTop: 6,
    paddingBottom: 8,
  },
  ghostRow: { flexDirection: 'row', gap: GAP, paddingHorizontal: PAD },
  ghost: { width: COL_W, height: TALL, borderRadius: 10 },
});

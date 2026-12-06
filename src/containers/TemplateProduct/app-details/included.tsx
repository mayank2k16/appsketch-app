import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import * as React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type {
  CodeTemplateDetail,
  EcosystemApp,
  IncludedArea,
  IncludedItem,
  TemplatePill,
  TemplateProfile,
} from '@/api/templates';
import { F } from '@/lib/fonts';
import { sizedImage } from '@/lib/image-url';

import type { PageTheme } from '../theme';
import { Section } from './section';

/**
 * "What's included", the same as the website's template page
 * (next AITemplates/AppDetail/Included.tsx — keep the two in step): pills,
 * the facts strip, the site's pages, admin & CMS, backend, integrations,
 * what every template has, and for an ecosystem each of its apps.
 * The data is read by the backend from the app's own code
 * (builder/gallery/capabilities.py).
 */

// Built into every template (website templateFeatures.ts PLATFORM_FEATURES).
const PLATFORM_FEATURES = [
  {
    key: 'multi-currency',
    label: 'Multi-currency',
    detail: "Prices shown and charged in your customer's currency",
  },
  {
    key: 'multi-language',
    label: 'Multi-language',
    detail: "Your site or app in your customers' languages",
  },
  {
    key: 'seo-ready',
    label: 'SEO-ready',
    detail: 'Titles, descriptions, sitemap and structured data built in',
  },
  {
    key: 'responsive',
    label: 'Every device',
    detail: 'Desktop, tablet and phone, from one design',
  },
  {
    key: 'https-hosting',
    label: 'HTTPS hosting',
    detail: 'Secure hosting on your own domain, certificate included',
  },
  {
    key: 'analytics',
    label: 'Analytics',
    detail: 'Visitors, sources and conversions, out of the box',
  },
];

/** The platform's pills go after a template's first three, as on the web. */
export function withPlatformPills(
  pills?: TemplatePill[] | null
): TemplatePill[] {
  const own = pills ?? [];
  const have = new Set(own.map((p) => p.key));
  const add = PLATFORM_FEATURES.filter((f) => !have.has(f.key)).map(
    ({ key, label }) => ({ key, label })
  );
  return [...own.slice(0, 3), ...add, ...own.slice(3)];
}

const AREA_ICON: Record<string, keyof typeof Ionicons.glyphMap> = {
  platform: 'globe-outline',
  frontend: 'browsers-outline',
  admin: 'settings-outline',
  backend: 'server-outline',
  integration: 'link-outline',
};

// Items an area lists before "Show all".
const FOLD = 8;

// Integration logos are the website's own files.
const LOGO_BASE = 'https://appsketch.ai/integrations/';
const LOGOS: [RegExp, string][] = [
  [/razorpay/i, 'razorpay.svg'],
  [/stripe/i, 'stripe.svg'],
  [/paypal/i, 'paypal.svg'],
  [/cashfree/i, 'cashfree.svg'],
  [/revenuecat/i, 'revenuecat.svg'],
  [/google maps/i, 'google-maps.svg'],
  [/translate/i, 'google-translate.svg'],
  [/google/i, 'google.svg'],
  [/apple/i, 'apple.svg'],
  [/2factor|two.?factor/i, 'twofactor.png'],
  [/twilio/i, 'twilio.svg'],
  [/sendgrid/i, 'sendgrid.svg'],
  [/gemini/i, 'gemini.svg'],
  [/claude/i, 'claude.svg'],
  [/chatgpt|openai/i, 'openai.svg'],
  [/perplexity/i, 'perplexity.svg'],
  [/elevenlabs/i, 'elevenlabs.svg'],
  [/firebase|push/i, 'firebase.svg'],
];
const logoOf = (label: string) =>
  LOGO_BASE + (LOGOS.find(([re]) => re.test(label))?.[1] ?? 'appsketch.png');

/** The backend is summed up, not listed table by table; a Razorpay
 *  template is ready for Stripe too (same rules as the website). */
function itemsOf(
  area: IncludedArea,
  profile?: TemplateProfile | null
): IncludedItem[] {
  if (area.area === 'backend') {
    const tables =
      profile?.tables ?? area.items.filter((i) => i.kind === 'table').length;
    const apis =
      profile?.apis ?? area.items.filter((i) => i.kind === 'api').length;
    const server =
      profile?.has_server ?? area.items.some((i) => i.kind === 'server');
    return [
      {
        kind: 'feature',
        label: 'Fully functional backend',
        detail: `Database${tables ? ` (${tables} data tables)` : ''}, sign-in, roles and admin access, ready to use`,
      },
      {
        kind: 'feature',
        label: 'Fully functional APIs',
        detail: `${apis ? `${apis} ready-made endpoints` : 'Ready-made endpoints'} for the app, the admin and your own integrations`,
      },
      ...(server
        ? [
            {
              kind: 'feature',
              label: 'Its own server',
              detail: 'A dedicated backend for custom business logic',
            },
          ]
        : []),
    ];
  }
  if (
    area.area === 'integration' &&
    area.items.some((i) => /razorpay/i.test(i.label)) &&
    !area.items.some((i) => /stripe/i.test(i.label))
  ) {
    const at = area.items.findIndex((i) => /razorpay/i.test(i.label)) + 1;
    return [
      ...area.items.slice(0, at),
      {
        kind: 'connector',
        label: 'Stripe',
        detail: 'International cards and wallets, switched on in one click',
      },
      ...area.items.slice(at),
    ];
  }
  return area.items;
}

function profileFacts(p?: TemplateProfile | null) {
  if (!p) return [];
  const out: { k: string; v: number; small: string }[] = [];
  if (p.pages)
    out.push({ k: 'Pages', v: p.pages, small: 'screens for customers' });
  if (p.admin_pages)
    out.push({ k: 'Admin', v: p.admin_pages, small: 'CMS & admin screens' });
  if (p.tables)
    out.push({
      k: 'Data',
      v: p.tables,
      small: p.tables === 1 ? 'table' : 'tables',
    });
  if (p.apis) out.push({ k: 'APIs', v: p.apis, small: 'backend endpoints' });
  if (p.integrations)
    out.push({
      k: 'Integrations',
      v: p.integrations,
      small: 'connected services',
    });
  return out;
}

function Pills({ pills, t }: { pills?: TemplatePill[]; t: PageTheme }) {
  if (!pills?.length) return null;
  return (
    <View style={s.pills}>
      {withPlatformPills(pills).map((p) => (
        <View
          key={p.key}
          style={[s.pill, { backgroundColor: t.chip, borderColor: t.chipEdge }]}
        >
          <Text style={[s.pillText, { color: t.ink }]}>{p.label}</Text>
        </View>
      ))}
    </View>
  );
}

function Facts({
  profile,
  t,
}: {
  profile?: TemplateProfile | null;
  t: PageTheme;
}) {
  const facts = profileFacts(profile);
  if (!facts.length) return null;
  return (
    <View style={s.facts}>
      {facts.map((f) => (
        <View
          key={f.k}
          style={[s.fact, { backgroundColor: t.chip, borderColor: t.chipEdge }]}
        >
          <Text style={[s.factK, { color: t.muted }]}>{f.k}</Text>
          <Text style={[s.factV, { color: t.ink }]}>{f.v}</Text>
          <Text style={[s.factSmall, { color: t.muted }]}>{f.small}</Text>
        </View>
      ))}
    </View>
  );
}

function Area({
  area,
  profile,
  t,
}: {
  area: IncludedArea;
  profile?: TemplateProfile | null;
  t: PageTheme;
}) {
  const [open, setOpen] = React.useState(false);
  const all = itemsOf(area, profile);
  if (!all.length) return null;
  const items = open ? all : all.slice(0, FOLD);
  const logos = area.area === 'integration';
  const showDetail = area.area !== 'frontend' && area.area !== 'admin';
  return (
    <View style={[s.area, { borderColor: t.edge }]}>
      <View style={s.areaHead}>
        <View style={[s.areaIcon, { backgroundColor: t.chip }]}>
          <Ionicons
            name={AREA_ICON[area.area] ?? 'hardware-chip-outline'}
            size={16}
            color={t.frame}
          />
        </View>
        <Text style={[s.areaTitle, { color: t.ink }]}>{area.title}</Text>
        {area.area !== 'backend' ? (
          <View style={[s.count, { backgroundColor: t.chip }]}>
            <Text style={[s.countText, { color: t.ink }]}>{all.length}</Text>
          </View>
        ) : null}
      </View>
      {items.map((it, i) => (
        <View key={`${it.label}-${i}`} style={s.item}>
          {logos ? (
            <View style={s.logo}>
              <Image
                source={{ uri: logoOf(it.label) }}
                style={s.logoImg}
                contentFit="contain"
              />
            </View>
          ) : (
            <View style={[s.dot, { backgroundColor: t.frame }]} />
          )}
          <View style={s.itemText}>
            <Text style={[s.itemLabel, { color: t.ink }]}>{it.label}</Text>
            {it.detail && showDetail ? (
              <Text style={[s.itemDetail, { color: t.muted }]}>
                {it.detail}
              </Text>
            ) : null}
          </View>
        </View>
      ))}
      {all.length > FOLD ? (
        <Pressable onPress={() => setOpen((o) => !o)} hitSlop={8}>
          <Text style={[s.link, { color: t.ink }]}>
            {open ? 'Show less' : `Show all ${all.length}`}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function Areas({
  included,
  profile,
  t,
}: {
  included?: IncludedArea[];
  profile?: TemplateProfile | null;
  t: PageTheme;
}) {
  if (!included?.length) return null;
  const builtIn: IncludedArea = {
    area: 'platform',
    title: 'Built into every template',
    items: PLATFORM_FEATURES.map((f) => ({
      kind: 'feature',
      label: f.label,
      detail: f.detail,
    })),
  };
  return (
    <>
      {[...included, builtIn].map((a) => (
        <Area key={a.area} area={a} profile={profile} t={t} />
      ))}
    </>
  );
}

const APP_ICON: Record<string, keyof typeof Ionicons.glyphMap> = {
  mobile: 'phone-portrait-outline',
  web: 'desktop-outline',
  server: 'server-outline',
};

// eslint-disable-next-line max-lines-per-function -- one card, header + copy + pills + shots
function EcoApp({ app, t }: { app: EcosystemApp; t: PageTheme }) {
  const [open, setOpen] = React.useState(false);
  const shots = (app.screenshots ?? []).filter((x) => x?.url).slice(0, 3);
  const pics = shots.length
    ? shots
    : app.thumbnail_url
      ? [{ url: app.thumbnail_url }]
      : [];
  const phone = app.app_type === 'mobile';
  const kind = phone
    ? 'iOS + Android'
    : app.app_type === 'server'
      ? 'Server'
      : 'Web';
  return (
    <View style={[s.eco, { borderColor: t.edge }]}>
      <View style={s.areaHead}>
        <View style={[s.areaIcon, { backgroundColor: t.chip }]}>
          <Ionicons
            name={APP_ICON[app.app_type ?? ''] ?? 'apps-outline'}
            size={16}
            color={t.frame}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[s.areaTitle, { color: t.ink }]}>
            {app.label || app.title}
          </Text>
          <Text style={[s.itemDetail, { color: t.muted }]}>
            {app.title}
            {app.is_home ? ' · home app' : ''} · {kind}
          </Text>
        </View>
      </View>
      {app.description ? (
        <Text style={[s.ecoDesc, { color: t.ink }]}>{app.description}</Text>
      ) : null}
      <Pills pills={app.pills} t={t} />
      {pics.length ? (
        <View style={s.shots}>
          {pics.map((p) => (
            <Image
              key={p.url}
              // Drawn a third of the column wide (or an 84 pt phone): the
              // full-size capture was a huge GPU texture on every frame.
              source={{ uri: sizedImage(p.url, phone ? 84 : 200) }}
              recyclingKey={p.url}
              style={[
                s.shot,
                phone ? s.shotPhone : s.shotSite,
                { borderColor: t.edge },
              ]}
              contentFit="cover"
              contentPosition="top"
            />
          ))}
        </View>
      ) : null}
      <Facts profile={app.profile} t={t} />
      {app.included?.length ? (
        <>
          <Pressable onPress={() => setOpen((o) => !o)} hitSlop={8}>
            <Text style={[s.link, { color: t.ink }]}>
              {open ? "Hide what's included" : 'See everything it includes'}
            </Text>
          </Pressable>
          {open ? (
            <Areas included={app.included} profile={app.profile} t={t} />
          ) : null}
        </>
      ) : null}
    </View>
  );
}

export function Included({
  detail,
  t,
}: {
  detail?: CodeTemplateDetail;
  t: PageTheme;
}) {
  if (!detail) return null;
  const apps = detail.ecosystem?.apps ?? [];
  const eco = apps.length > 1;
  const hasOwn = !!detail.included?.length || !!detail.pills?.length;
  if (!hasOwn && !eco) return null;
  return (
    <>
      {hasOwn ? (
        <Section title="What's included" t={t}>
          {eco ? (
            <Text style={[s.sub, { color: t.muted }]}>
              The {apps.find((a) => a.uuid === detail.uuid)?.label ?? 'main'}{' '}
              app. Every app of the ecosystem is below.
            </Text>
          ) : null}
          <Pills pills={detail.pills} t={t} />
          <Facts profile={detail.profile} t={t} />
          <Areas included={detail.included} profile={detail.profile} t={t} />
        </Section>
      ) : null}
      {eco ? (
        <Section
          title="Apps in this ecosystem"
          aside={`${detail.ecosystem?.name ?? ''} · ${apps.length} apps`}
          t={t}
        >
          {apps.map((a) => (
            <EcoApp key={a.id} app={a} t={t} />
          ))}
        </Section>
      ) : null}
    </>
  );
}

const s = StyleSheet.create({
  sub: {
    fontFamily: F.sans500,
    fontSize: 13.5,
    lineHeight: 19,
    marginBottom: 6,
  },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 },
  pill: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  pillText: { fontFamily: F.sans600, fontSize: 12 },
  facts: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  fact: {
    flexGrow: 1,
    flexBasis: '30%',
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderCurve: 'continuous',
  },
  factK: { fontFamily: F.sans600, fontSize: 11.5 },
  factV: { fontFamily: F.sans800, fontSize: 20, marginTop: 2 },
  factSmall: { fontFamily: F.sans500, fontSize: 11 },
  area: { borderTopWidth: 1, paddingTop: 14, marginTop: 14 },
  areaHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 6,
  },
  areaIcon: {
    width: 30,
    height: 30,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  areaTitle: { flex: 1, fontFamily: F.sans700, fontSize: 16 },
  count: { borderRadius: 999, paddingHorizontal: 9, paddingVertical: 2 },
  countText: { fontFamily: F.sans700, fontSize: 12.5 },
  item: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    marginTop: 8,
  },
  dot: { width: 6, height: 6, borderRadius: 3, marginTop: 7, marginLeft: 2 },
  logo: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoImg: { width: 20, height: 20 },
  itemText: { flex: 1 },
  itemLabel: { fontFamily: F.sans600, fontSize: 14.5, lineHeight: 20 },
  itemDetail: {
    fontFamily: F.sans400,
    fontSize: 12.5,
    lineHeight: 17,
    marginTop: 1,
  },
  link: {
    fontFamily: F.sans700,
    fontSize: 14,
    marginTop: 10,
    textDecorationLine: 'underline',
  },
  eco: { borderTopWidth: 1, paddingTop: 14, marginTop: 14 },
  ecoDesc: {
    fontFamily: F.sans400,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 4,
  },
  shots: { flexDirection: 'row', gap: 8, marginTop: 12 },
  shot: { borderWidth: 1, borderRadius: 10, overflow: 'hidden' },
  shotSite: { flex: 1, aspectRatio: 16 / 10 },
  shotPhone: { width: 84, aspectRatio: 9 / 19.5, borderRadius: 14 },
});

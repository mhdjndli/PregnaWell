import Image from "next/image";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import type { Metadata } from "next";
import {
  formatDate,
  getPublicPosts,
  getPublicSlugs,
  getPublicPost,
  getSlugRedirect,
} from "@/lib/blog";
import { categoryLabel, getDict, isLocale, locales, type Locale } from "@/lib/i18n";
import { site } from "@/lib/site";
import { authorJsonLd, authorName, JsonLd, pageMetadata, SITE_NAME, SITE_URL } from "@/lib/seo";
import { closestSlug, relatedPosts } from "@/lib/related";
import BlogCtaTracker from "@/components/BlogCtaTracker";

type Params = { locale: string; slug: string };

export const dynamic = "force-dynamic";

export async function generateStaticParams() {
  const all: { locale: string; slug: string }[] = [];
  for (const locale of locales) {
    const slugs = await getPublicSlugs(locale);
    for (const slug of slugs) all.push({ locale, slug });
  }
  return all;
}

async function loadPost(rawLocale: string, slug: string) {
  const locale = isLocale(rawLocale) ? (rawLocale as Locale) : "en";
  try {
    return { locale, post: await getPublicPost(slug, locale) };
  } catch (err) {
    console.error(`[blog/${rawLocale}/${slug}] getPublicPost threw:`, err);
    return { locale, post: null };
  }
}

export async function generateMetadata(
  { params }: { params: Promise<Params> }
): Promise<Metadata> {
  const { locale: rawLocale, slug } = await params;
  const decoded = decodeURIComponent(slug);
  const { locale, post } = await loadPost(rawLocale, decoded);
  if (!post) return { title: "Article not found", robots: { index: false } };
  return pageMetadata({
    locale,
    path: `/blog/${encodeURIComponent(decoded)}`,
    title: post.metaTitle ?? post.title,
    description: post.metaDescription ?? post.description,
    // An article exists in one language only - no hreflang alternates.
    localized: false,
    image: post.cover,
    article: {
      publishedTime: post.publishAt ?? undefined,
      modifiedTime: post.updatedAt,
      authors: post.author ? [post.author] : undefined,
    },
  });
}

export default async function BlogPostPage(
  { params }: { params: Promise<Params> }
) {
  const { locale: rawLocale, slug: rawSlug } = await params;
  if (!isLocale(rawLocale)) notFound();
  const slug = decodeURIComponent(rawSlug);
  const { locale, post } = await loadPost(rawLocale, slug);
  if (!post) {
    // Renamed slugs (e.g. Arabic posts that originally had English slugs)
    // 301 to their current home so old indexed URLs keep working.
    const renamed = await getSlugRedirect(slug, locale).catch(() => null);
    if (renamed) {
      permanentRedirect(`/${locale}/blog/${encodeURIComponent(renamed)}`);
    }
    // The libraries are per-language. If this slug lives in the other
    // language's library (old mixed-library URLs that Google indexed),
    // send readers and crawlers to its real home.
    for (const other of locales) {
      if (other === locale) continue;
      const elsewhere = await getPublicPost(slug, other).catch(() => null);
      if (elsewhere) {
        permanentRedirect(`/${other}/blog/${encodeURIComponent(slug)}`);
      }
      // Old mixed-library URL whose slug was also renamed in the other
      // library (e.g. /en/blog/<old English slug of an Arabic post>).
      const renamedElsewhere = await getSlugRedirect(slug, other).catch(() => null);
      if (renamedElsewhere) {
        permanentRedirect(`/${other}/blog/${encodeURIComponent(renamedElsewhere)}`);
      }
    }
    // Mangled slugs (typos, stray letters from other scripts, truncations)
    // that AI answers and translated results cite: send them to the article
    // they clearly meant instead of a 404.
    const slugs = await getPublicSlugs(locale);
    const near = closestSlug(slug, slugs);
    if (near) permanentRedirect(`/${locale}/blog/${encodeURIComponent(near)}`);
    notFound();
  }
  const library = await getPublicPosts(locale);
  const related = relatedPosts(post, library, 3);
  // Topic-light posts still get three onward links: fill with the newest.
  for (const p of library) {
    if (related.length >= 3) break;
    if (p.slug !== post.slug && !related.includes(p)) related.push(p);
  }
  const dict = getDict(locale);
  const dir = post.language === "ar" ? "rtl" : "ltr";
  const canonicalUrl = `${SITE_URL}/${locale}/blog/${encodeURIComponent(slug)}`;
  const coverAbsolute = post.cover
    ? post.cover.startsWith("/")
      ? `${SITE_URL}${post.cover}`
      : post.cover
    : undefined;
  const articleLd = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: post.title,
    description: post.description,
    image: coverAbsolute,
    datePublished: post.publishAt ?? undefined,
    dateModified: post.updatedAt,
    inLanguage: post.language,
    mainEntityOfPage: canonicalUrl,
    author: authorJsonLd(post.author, locale),
    publisher: {
      "@type": "Organization",
      name: SITE_NAME,
      logo: { "@type": "ImageObject", url: `${SITE_URL}/assets/logo-mark.png` },
    },
  };
  const breadcrumbLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: SITE_NAME, item: `${SITE_URL}/${locale}` },
      { "@type": "ListItem", position: 2, name: dict.nav.blog, item: `${SITE_URL}/${locale}/blog` },
      { "@type": "ListItem", position: 3, name: post.title, item: canonicalUrl },
    ],
  };

  return (
    <article className="pb-24">
      <JsonLd data={[articleLd, breadcrumbLd]} />
      <BlogCtaTracker postId={post.id} />
      <div className="relative overflow-hidden">
        <div className="absolute inset-0 -z-10">
          <div className="absolute -top-32 -end-24 h-[420px] w-[420px] rounded-full bg-[var(--brand-rose-soft)]/25 blur-3xl" />
        </div>

        <div className="mx-auto max-w-4xl px-6 lg:px-10 pt-12 lg:pt-16">
          <Link
            href={`/${locale}/blog`}
            className="inline-flex items-center gap-2 text-sm font-semibold text-[var(--brand-purple)] hover:text-[var(--brand-rose)]"
          >
            <span aria-hidden className="arrow-end">←</span> {dict.blog.backAll}
          </Link>

          <div className="mt-6 overflow-hidden rounded-[2rem] bg-white ring-1 ring-[var(--brand-purple)]/10 shadow-[0_30px_80px_-30px_rgba(61,42,110,0.35)]">
            <div className="p-6 sm:p-10 lg:p-14">
              <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--brand-muted)]">
                {post.category && categoryLabel(post.category, locale) && (
                  <span className="rounded-full bg-[var(--brand-blush)] px-3 py-1 font-semibold text-[var(--brand-rose)]">
                    {categoryLabel(post.category, locale)}
                  </span>
                )}
                <span>{formatDate(post.publishAt, locale)}</span>
                <span>· {post.readingMinutes} {dict.blog.minRead}</span>
                {post.author && <span>· {dict.blog.by} {authorName(post.author, locale)}</span>}
              </div>

              <div dir={dir} lang={post.language}>
                <h1 className="mt-4 font-display text-3xl md:text-4xl text-[var(--brand-purple-deep)] leading-[1.15]">
                  {post.title}
                </h1>
                <p className="mt-4 text-lg text-[var(--brand-muted)] leading-relaxed">
                  {post.description}
                </p>
              </div>

              {post.cover && (
                <div className="mt-8 overflow-hidden rounded-2xl ring-1 ring-[var(--brand-purple)]/10">
                  <Image
                    src={post.cover}
                    alt={post.title}
                    width={1600}
                    height={900}
                    className="block w-full h-auto aspect-video object-cover"
                    sizes="(max-width: 896px) 100vw, 768px"
                    priority
                    unoptimized={!post.cover.startsWith("/")}
                  />
                </div>
              )}

              {post.author && (
                <div className="mt-3 flex" dir={dir}>
                  <span className="inline-flex items-center gap-2 rounded-full bg-[var(--brand-cream)] px-4 py-1.5 text-xs font-semibold text-[var(--brand-purple-deep)] ring-1 ring-[var(--brand-purple)]/10">
                    {dict.blog.by} {authorName(post.author, locale)}
                  </span>
                </div>
              )}

              <div className="mt-10" dir={dir} lang={post.language} data-cta-placement="in_article">
                <div className="prose-pregna" dangerouslySetInnerHTML={{ __html: post.html }} />
              </div>

              {post.tags && post.tags.length > 0 && (
                <div className="mt-10 flex flex-wrap gap-2" dir={dir}>
                  {post.tags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-full bg-[var(--brand-cream)] ring-1 ring-[var(--brand-purple)]/10 px-3 py-1 text-xs text-[var(--brand-muted)]"
                    >
                      #{tag}
                    </span>
                  ))}
                </div>
              )}

              {/* Who wrote this, and why she's qualified to: the trust signal
                  health (YMYL) content is judged on, and a path to /story. */}
              {authorName(post.author, locale) === authorName(null, locale) && (
                <aside
                  className="mt-10 flex gap-4 rounded-2xl bg-[var(--brand-cream)] p-5 ring-1 ring-[var(--brand-purple)]/10"
                  dir={dir}
                >
                  <div className="min-w-0">
                    <p className="text-xs uppercase tracking-[0.2em] font-semibold text-[var(--brand-rose)]">
                      {dict.founder.eyebrow}
                    </p>
                    <p className="mt-1 font-display text-lg text-[var(--brand-purple-deep)]">
                      {authorName(null, locale)}
                    </p>
                    <p className="mt-1 text-sm text-[var(--brand-muted)] leading-relaxed">
                      {dict.founder.body}
                    </p>
                    <Link
                      href={`/${locale}/story`}
                      className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-[var(--brand-purple)] hover:text-[var(--brand-rose)]"
                    >
                      {dict.nav.story} <span aria-hidden className="arrow-end">→</span>
                    </Link>
                  </div>
                </aside>
              )}
            </div>
          </div>

          {(() => {
            const preFertility = post.category === "before";
            // Pregnant and postpartum readers aren't the fertility funnel's
            // audience. Uncategorised posts include fertility articles, so
            // they stay on the masterclass.
            const ask =
              post.category === "during"
                ? dict.blog.askDuring
                : post.category === "after"
                  ? dict.blog.askAfter
                  : null;
            const cta = preFertility
              ? {
                  href: site.ctas.fertilityScore,
                  label: dict.cta.fertilityScore,
                  eyebrow: dict.blog.assess.eyebrow,
                  title: dict.blog.assess.title,
                  body: dict.blog.assess.body,
                }
              : ask
                ? {
                    href: site.ctas.whatsapp,
                    label: dict.cta.inquireWhatsapp,
                    eyebrow: ask.eyebrow,
                    title: ask.title,
                    body: ask.body,
                  }
                : {
                    href: site.ctas.masterclass,
                    label: dict.cta.watchNow,
                    eyebrow: dict.blog.keepGoing.eyebrow,
                    title: dict.blog.keepGoing.title,
                    body: dict.blog.keepGoing.body,
                  };
            return (
              <div className="mt-10" data-cta-placement="cta_box">
                <div className="rounded-3xl bg-[var(--brand-purple-deep)] text-white p-8 lg:p-10">
                  <p className="text-xs uppercase tracking-[0.25em] text-[var(--brand-rose-soft)] font-semibold">
                    {cta.eyebrow}
                  </p>
                  <h3 className="mt-2 font-display text-2xl">{cta.title}</h3>
                  <p className="mt-3 text-white/85">{cta.body}</p>
                  <Link
                    href={cta.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-6 inline-flex items-center justify-center gap-2 rounded-full bg-white px-6 py-3 text-sm font-semibold text-[var(--brand-purple-deep)] hover:bg-[var(--brand-blush)] transition"
                  >
                    {cta.label} <span aria-hidden className="arrow-up-end">↗</span>
                  </Link>
                </div>
              </div>
            );
          })()}

          {related.length > 0 && (
            <nav className="mt-12" aria-labelledby="related-heading" dir={dir}>
              <h2
                id="related-heading"
                className="font-display text-2xl text-[var(--brand-purple-deep)]"
              >
                {dict.blog.related}
              </h2>
              <ul className="mt-5 grid gap-4 sm:grid-cols-3">
                {related.map((p) => (
                  <li key={p.slug}>
                    <Link
                      href={`/${locale}/blog/${encodeURIComponent(p.slug)}`}
                      className="group block h-full overflow-hidden rounded-2xl bg-white ring-1 ring-[var(--brand-purple)]/10 hover:ring-[var(--brand-rose)]/40 transition"
                    >
                      {p.cover && (
                        <Image
                          src={p.cover}
                          alt=""
                          width={640}
                          height={360}
                          className="block w-full h-auto aspect-video object-cover"
                          sizes="(max-width: 640px) 100vw, 256px"
                          unoptimized={!p.cover.startsWith("/")}
                        />
                      )}
                      <span className="block p-4 text-sm font-semibold leading-snug text-[var(--brand-purple-deep)] group-hover:text-[var(--brand-rose)]">
                        {p.title}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          )}
        </div>
      </div>
    </article>
  );
}

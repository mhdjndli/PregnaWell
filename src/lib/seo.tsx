import type { Metadata } from "next";
import { locales, type Locale } from "./i18n";
import { site } from "./site";

export const SITE_URL = "https://pregnawell.com";
export const SITE_NAME = "PregnaWell";
export const DEFAULT_OG_IMAGE = "/assets/og-default.jpg";

const OG_LOCALE: Record<Locale, string> = { en: "en_US", ar: "ar_AR" };

type PageMetadataOptions = {
  locale: Locale;
  /** Locale-less path starting with "/" (or "" for the homepage). Must be URL-encoded already. */
  path: string;
  title: Metadata["title"] & (string | { absolute: string });
  description: string;
  /** Set false for pages that exist in only one language (no hreflang alternates). */
  localized?: boolean;
  image?: string | null;
  article?: {
    publishedTime?: string;
    modifiedTime?: string;
    authors?: string[];
  };
};

// One helper for every public page so canonicals, hreflang alternates, and
// social cards stay consistent. Relative URLs resolve against metadataBase.
export function pageMetadata(opts: PageMetadataOptions): Metadata {
  const { locale, path, title, description } = opts;
  const canonical = `/${locale}${path}`;
  const ogTitle = typeof title === "string" ? title : title.absolute;
  const image = opts.image ?? DEFAULT_OG_IMAGE;

  const languages: Record<string, string> | undefined =
    opts.localized === false
      ? undefined
      : {
          ...Object.fromEntries(locales.map((l) => [l, `/${l}${path}`])),
          "x-default": `/en${path}`,
        };

  const common = {
    title: ogTitle,
    description,
    url: canonical,
    siteName: SITE_NAME,
    locale: OG_LOCALE[locale],
    images: [{ url: image, alt: ogTitle }],
  };

  return {
    title,
    description,
    alternates: { canonical, languages },
    openGraph: opts.article
      ? {
          ...common,
          type: "article",
          publishedTime: opts.article.publishedTime,
          modifiedTime: opts.article.modifiedTime,
          authors: opts.article.authors,
        }
      : { ...common, type: "website" },
    twitter: {
      card: "summary_large_image",
      title: ogTitle,
      description,
      images: [image],
    },
  };
}

const FOUNDER = {
  en: "Maha Hommos",
  ar: "مها حُمُّص",
  jobTitle: { en: "Clinical Dietitian", ar: "أخصائية تغذية إكلينيكية" },
};

// Posts store the byline in English ("Maha Hommos", the relay default);
// Arabic pages show her Arabic name. Other authors pass through unchanged.
export function authorName(author: string | null | undefined, locale: Locale): string {
  if (!author || author.trim() === FOUNDER.en) return FOUNDER[locale];
  return author;
}

// The article author as a Person with credentials and profiles, so search
// engines can tie the post to a qualified, identifiable expert.
export function authorJsonLd(author: string | null | undefined, locale: Locale) {
  const name = authorName(author, locale);
  if (name !== FOUNDER[locale]) return { "@type": "Person", name };
  return {
    "@type": "Person",
    name,
    alternateName: locale === "ar" ? FOUNDER.en : FOUNDER.ar,
    jobTitle: FOUNDER.jobTitle[locale],
    url: `${SITE_URL}/${locale}/story`,
    worksFor: { "@type": "Organization", name: SITE_NAME, url: SITE_URL },
    sameAs: [
      site.social.instagram,
      site.social.youtube,
      site.social.linkedin,
      site.social.facebook,
      site.social.tiktok,
    ],
  };
}

export function organizationJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: SITE_NAME,
    url: SITE_URL,
    logo: `${SITE_URL}/assets/logo-mark.png`,
    email: site.email,
    founder: {
      "@type": "Person",
      name: "Maha Hommos",
      jobTitle: FOUNDER.jobTitle.en,
      sameAs: [site.social.instagram, site.social.youtube, site.social.linkedin],
    },
    sameAs: Object.values(site.social),
  };
}

export function webSiteJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: SITE_NAME,
    url: SITE_URL,
    inLanguage: [...locales],
  };
}

export function JsonLd({ data }: { data: object | object[] }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data) }}
    />
  );
}

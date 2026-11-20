"use client";

import { useState, useTransition } from "react";
import { mergePostAction } from "@/app/admin/actions";

type Target = { id: string; title: string; slug: string };

type Props = {
  postId: string;
  postTitle: string;
  language: string;
  isLive: boolean;
  targets: Target[];
  // Where this post's URL currently 301s to, if it was merged before.
  redirectsTo: string | null;
};

export default function MergePostPanel({
  postId,
  postTitle,
  language,
  isLive,
  targets,
  redirectsTo,
}: Props) {
  const [targetId, setTargetId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const target = targets.find((t) => t.id === targetId);

  return (
    <div className="rounded-2xl bg-white p-5 ring-1 ring-[var(--brand-purple)]/10 shadow-[0_15px_40px_-30px_rgba(61,42,110,0.3)]">
      <h3 className="font-display text-lg text-[var(--brand-purple-deep)]">
        Merge into another article
      </h3>

      {redirectsTo && (
        <p className="mt-2 rounded-xl bg-[var(--brand-cream)] px-3 py-2 text-sm text-[var(--brand-purple-deep)]">
          {isLive ? (
            <>
              This post is published, so its URL serves this post. Its old merge redirect to{" "}
              <span className="font-mono" dir="auto">/{language}/blog/{redirectsTo}</span> is ignored
              while it stays published.
            </>
          ) : (
            <>
              Merged: this URL redirects to{" "}
              <a
                href={`/${language}/blog/${encodeURIComponent(redirectsTo)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="font-mono underline"
                dir="auto"
              >
                /{language}/blog/{redirectsTo}
              </a>
              . Publishing this post again takes its URL back.
            </>
          )}
        </p>
      )}

      <p className="mt-2 text-sm text-[var(--brand-muted)]">
        Use this when two articles compete for the same searches. Move anything worth keeping from
        this post into the other article first. Merging unpublishes this post and permanently
        redirects its URL, and any older URLs that point to it, to the article you pick.
      </p>

      {targets.length === 0 ? (
        <p className="mt-3 text-sm text-[var(--brand-muted)]">
          No other published articles in this language.
        </p>
      ) : (
        <form
          className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-center"
          action={(fd) => {
            if (!target) return;
            if (
              !confirm(
                `Unpublish "${postTitle}" and permanently redirect its URL to "${target.title}"?`
              )
            ) {
              return;
            }
            fd.set("id", postId);
            setError(null);
            startTransition(async () => {
              const res = await mergePostAction(fd);
              if (res && !res.ok) setError(res.error);
            });
          }}
        >
          <select
            name="target_id"
            value={targetId}
            onChange={(e) => setTargetId(e.target.value)}
            dir="auto"
            className="w-full min-w-0 flex-1 rounded-xl border border-[var(--brand-purple)]/15 bg-white px-3.5 py-2.5 text-sm text-[var(--brand-ink)] outline-none focus:border-[var(--brand-purple)] focus:ring-4 focus:ring-[var(--brand-purple)]/10"
          >
            <option value="">Choose the article to keep…</option>
            {targets.map((t) => (
              <option key={t.id} value={t.id}>
                {t.title}
              </option>
            ))}
          </select>
          <button
            type="submit"
            disabled={!target || isPending}
            className="inline-flex shrink-0 items-center justify-center rounded-full bg-[var(--brand-purple-deep)] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[var(--brand-purple)] disabled:opacity-50"
          >
            {isPending ? "Merging…" : "Merge and redirect"}
          </button>
        </form>
      )}

      {error && <p className="mt-2 text-sm text-red-700">{error}</p>}
    </div>
  );
}

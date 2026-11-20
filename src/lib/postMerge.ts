// Merging one article into another: the weaker post is unpublished and its
// URL (plus every older URL that already redirected to it) 301s to the post
// it was folded into. The redirect itself is served by the blog post page,
// which consults slug_redirects on a slug miss.
//
// Kept free of server-only/pg imports so the SQL can be exercised against
// any Postgres-compatible client. Run it inside a transaction.

type Db = {
  query: (sql: string, params?: unknown[]) => Promise<{ rows: unknown[] }>;
};

type PostRef = {
  id: string;
  slug: string;
  title: string;
  language: string;
  published: boolean;
  publish_at: string | Date | null;
};

export type MergeResult =
  | { ok: true; language: string; fromSlug: string; toSlug: string; repointed: number }
  | { ok: false; error: string };

function isLive(p: PostRef): boolean {
  if (!p.published) return false;
  if (!p.publish_at) return true;
  return new Date(p.publish_at).getTime() <= Date.now();
}

export async function mergePostInto(
  db: Db,
  fromId: string,
  intoId: string
): Promise<MergeResult> {
  if (!fromId || !intoId) return { ok: false, error: "Pick an article to merge into." };
  if (fromId === intoId) return { ok: false, error: "A post can't be merged into itself." };

  const { rows } = await db.query(
    `SELECT id, slug, title, language, published, publish_at
       FROM posts WHERE id = ANY($1::uuid[]) FOR UPDATE`,
    [[fromId, intoId]]
  );
  const posts = rows as PostRef[];
  const from = posts.find((p) => p.id === fromId);
  const into = posts.find((p) => p.id === intoId);
  if (!from || !into) return { ok: false, error: "One of the posts no longer exists." };
  if (from.language !== into.language) {
    return { ok: false, error: "Both posts must be in the same language." };
  }
  // Redirecting to a draft or scheduled post would land readers on a 404.
  if (!isLive(into)) {
    return { ok: false, error: `"${into.title}" isn't published, so it can't receive the redirect.` };
  }

  const lang = from.language;

  await db.query(
    `INSERT INTO slug_redirects (old_slug, language, new_slug) VALUES ($1, $2, $3)
     ON CONFLICT (old_slug, language) DO UPDATE SET new_slug = EXCLUDED.new_slug`,
    [from.slug, lang, into.slug]
  );
  // Older URLs that pointed at the merged post now go straight to the
  // target (no redirect chains).
  const repointed = await db.query(
    `UPDATE slug_redirects SET new_slug = $1
      WHERE language = $2 AND new_slug = $3 AND old_slug <> $3
      RETURNING old_slug`,
    [into.slug, lang, from.slug]
  );
  // A redirect from the target's own slug (left over from an earlier merge in
  // the opposite direction) would now point at itself.
  await db.query(
    `DELETE FROM slug_redirects WHERE language = $1 AND old_slug = new_slug`,
    [lang]
  );
  // Unpublish but keep publish_at, so re-publishing restores the original date.
  await db.query(`UPDATE posts SET published = FALSE, updated_at = NOW() WHERE id = $1`, [
    from.id,
  ]);

  return {
    ok: true,
    language: lang,
    fromSlug: from.slug,
    toSlug: into.slug,
    repointed: repointed.rows.length,
  };
}

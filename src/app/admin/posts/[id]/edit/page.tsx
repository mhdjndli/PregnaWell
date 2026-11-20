import { notFound, redirect } from "next/navigation";
import { isAuthed } from "@/lib/auth";
import AdminShell from "@/components/admin/AdminShell";
import PostEditor from "@/components/admin/PostEditor";
import MergePostPanel from "@/components/admin/MergePostPanel";
import { getAllPostsAdmin, getPostByIdAdmin, getSlugRedirect } from "@/lib/blog";

export const dynamic = "force-dynamic";

export default async function EditPostPage(
  { params }: { params: Promise<{ id: string }> }
) {
  if (!(await isAuthed())) redirect("/admin");
  const { id } = await params;
  const post = await getPostByIdAdmin(id);
  if (!post) notFound();

  const [siblings, redirectsTo] = await Promise.all([
    getAllPostsAdmin(post.language),
    getSlugRedirect(post.slug, post.language),
  ]);
  const mergeTargets = siblings
    .filter((p) => p.id !== post.id && p.status === "published")
    .map((p) => ({ id: p.id, title: p.title, slug: p.slug }))
    .sort((a, b) => a.title.localeCompare(b.title, post.language));

  return (
    <AdminShell>
      <div className="mb-8 flex items-end justify-between flex-wrap gap-4">
        <div>
          <h1 className="font-display text-3xl text-[var(--brand-purple-deep)]">Edit post</h1>
          <p className="mt-1 text-sm text-[var(--brand-muted)] font-mono">/{post.slug}</p>
        </div>
        {post.status === "published" && (
          <a
            href={`/blog/${post.slug}`}
            target="_blank"
            rel="noopener noreferrer"
            className="text-sm font-semibold text-[var(--brand-purple)] hover:text-[var(--brand-rose)]"
          >
            View live post ↗
          </a>
        )}
      </div>
      <PostEditor initial={post} />
      {/* Outside PostEditor: it is itself a <form>, and forms can't nest. */}
      <div className="mt-6 lg:grid lg:grid-cols-12 lg:gap-6">
        <div className="lg:col-span-8">
          <MergePostPanel
            postId={post.id}
            postTitle={post.title}
            language={post.language}
            isLive={post.status === "published"}
            targets={mergeTargets}
            redirectsTo={redirectsTo}
          />
        </div>
      </div>
    </AdminShell>
  );
}

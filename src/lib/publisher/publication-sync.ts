import crypto from "crypto";
import { prisma } from "@/lib/prisma";
import { CanonicalDocument } from "@/lib/affiliate/canonical-document";
import { WordPressAffiliateRenderer } from "./wordpress-renderer";

export class PublicationSyncService {
  /**
   * Generates a deterministic SHA-256 hash of HTML content.
   */
  static computeContentHash(content: string): string {
    return crypto.createHash("sha256").update(content || "").digest("hex");
  }

  /**
   * Records that an article has been published or updated to external destination.
   */
  static async recordPublication(params: {
    articleId: string;
    workspaceId: string;
    renderedHtml: string;
    wordpressPostId?: number | null;
    wordpressPostUrl?: string | null;
    wordpressSiteId?: string | null;
    categoryId?: string | null;
    publishOrigin?: "MANUAL" | "SCHEDULED" | "AUTO_POST";
  }) {
    const hash = this.computeContentHash(params.renderedHtml);

    return prisma.article.update({
      where: { id: params.articleId },
      data: {
        status: "PUBLISHED",
        renderedContentHash: hash,
        needsRepublish: false,
        lastPublishedAt: new Date(),
        scheduledAt: null,
        publishingLockAt: null,
        scheduleLastError: null,
        wordpressPostId: params.wordpressPostId !== undefined ? params.wordpressPostId : undefined,
        wordpressPostUrl: params.wordpressPostUrl !== undefined ? params.wordpressPostUrl : undefined,
        wordpressSiteId: params.wordpressSiteId !== undefined ? params.wordpressSiteId : undefined,
        categoryId: params.categoryId !== undefined ? params.categoryId : undefined,
        publishOrigin: params.publishOrigin !== undefined ? params.publishOrigin : undefined,
      },
    });
  }

  /**
   * Checks if an article's current rendered content diverges from the last published hash.
   */
  static async checkArticleOutdated(articleId: string, workspaceId: string): Promise<boolean> {
    const article = await prisma.article.findFirst({
      where: { id: articleId, workspaceId },
      select: {
        status: true,
        canonicalContent: true,
        renderedContentHash: true,
        needsRepublish: true,
      },
    });

    if (!article || article.status !== "PUBLISHED" || !article.canonicalContent) {
      return false;
    }

    if (article.needsRepublish) {
      return true;
    }

    const currentHtml = await WordPressAffiliateRenderer.renderToHtml(
      workspaceId,
      article.canonicalContent as unknown as CanonicalDocument
    );
    const currentHash = this.computeContentHash(currentHtml);

    return currentHash !== article.renderedContentHash;
  }

  /**
   * Identifies all published articles that depend on a product and marks them as needing republishing.
   * Triggered when a product's offer price, stock or URL changes.
   */
  static async markDependentArticlesForRepublish(
    workspaceId: string,
    productId: string
  ): Promise<number> {
    // 1. Find articles linked via ArticleProduct relation
    const linkedRelations = await prisma.articleProduct.findMany({
      where: {
        productId,
        article: {
          workspaceId,
          status: "PUBLISHED",
        },
      },
      select: { articleId: true },
    });

    const articleIds = new Set<string>(linkedRelations.map((r: { articleId: string }) => r.articleId));

    // 2. Also find published articles referencing the productId in canonicalContent or content via database query
    const candidateArticles = await prisma.article.findMany({
      where: {
        workspaceId,
        status: "PUBLISHED",
        OR: [
          { canonicalContent: { string_contains: productId } },
          { content: { contains: productId } },
        ],
      },
      select: { id: true },
      take: 500,
    });

    for (const art of candidateArticles) {
      articleIds.add(art.id);
    }

    if (articleIds.size === 0) {
      return 0;
    }

    // 3. Mark all identified articles as needing republish
    const updateResult = await prisma.article.updateMany({
      where: {
        id: { in: Array.from(articleIds) },
        workspaceId,
      },
      data: {
        needsRepublish: true,
      },
    });

    return updateResult.count;
  }

  /**
   * Republishes a previously published article with full WordPress sync
   * (title, content, affiliate offers, inline images, featured image, category, tags, Yoast SEO).
   */
  static async republishArticle(
    workspaceId: string,
    articleId: string,
    options?: { forceNewPost?: boolean }
  ): Promise<{ success: boolean; updated?: boolean; postId?: number | string; postUrl?: string; error?: string }> {
    const article = await prisma.article.findFirst({
      where: { id: articleId, workspaceId },
      select: { id: true, status: true, wordpressPostId: true },
    });

    if (!article) {
      throw new Error("Artigo não encontrado no workspace.");
    }

    if (article.status !== "PUBLISHED" || (!article.wordpressPostId && !options?.forceNewPost)) {
      throw new Error("O artigo precisa ter sido publicado previamente no WordPress para ser republicado.");
    }

    const { publishArticleToWordPress } = await import("@/lib/wordpress");
    const result = await publishArticleToWordPress(articleId, workspaceId, {
      forceNewPost: options?.forceNewPost,
    });

    return {
      success: result.success,
      updated: result.updated,
      postId: result.wordpressPostId ?? undefined,
      postUrl: result.wordpressPostUrl ?? undefined,
    };
  }
}

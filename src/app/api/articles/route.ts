import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ArticlePublishOrigin, ArticleStatus, Prisma } from "@prisma/client";
import { getSessionWorkspaceId } from "@/lib/workspace";
import { CommercialArticleType } from "@/lib/affiliate";
import { logSystemError } from "@/lib/errors/service";


export async function GET(request: Request) {
  let workspaceId: string | undefined;
  let querySnapshot: Record<string, string | null> | undefined;
  try {
    workspaceId = await getSessionWorkspaceId();
    const { searchParams } = new URL(request.url);

    const statusParam = searchParams.get("status");
    const sourceIdParam = searchParams.get("sourceId") || searchParams.get("feed");
    const wordpressSiteIdParam = searchParams.get("wordpressSiteId") || searchParams.get("wordpress");
    const commercialTypeParam = searchParams.get("commercialType");
    const isAffiliateParam = searchParams.get("isAffiliate");
    const publishOriginParam = searchParams.get("publishOrigin");
    const searchParam = searchParams.get("search")?.trim();
    const startDateParam = searchParams.get("startDate");
    const endDateParam = searchParams.get("endDate");
    const includeCounts = searchParams.get("includeCounts") === "true";

    querySnapshot = {
      status: statusParam,
      sourceId: sourceIdParam,
      wordpressSiteId: wordpressSiteIdParam,
      commercialType: commercialTypeParam,
      isAffiliate: isAffiliateParam,
      publishOrigin: publishOriginParam,
      search: searchParam || null,
      startDate: startDateParam,
      endDate: endDateParam,
      includeCounts: String(includeCounts),
    };

    const whereClause: Prisma.ArticleWhereInput = {
      workspaceId,
    };

    // Filter by Status
    if (statusParam && ["PENDING", "SCHEDULED", "PUBLISHED", "REJECTED"].includes(statusParam.toUpperCase())) {
      whereClause.status = statusParam.toUpperCase() as ArticleStatus;
    }

    // Filter by Publish Origin
    if (
      publishOriginParam &&
      ["MANUAL", "SCHEDULED", "AUTO_POST"].includes(publishOriginParam.toUpperCase())
    ) {
      whereClause.publishOrigin = publishOriginParam.toUpperCase() as ArticlePublishOrigin;
    }

    // Search by editorial or original title
    if (searchParam) {
      whereClause.OR = [
        { title: { contains: searchParam, mode: "insensitive" } },
        { originalTitle: { contains: searchParam, mode: "insensitive" } },
      ];
    }

    // Filter by Commercial / Affiliate Type
    if (commercialTypeParam && commercialTypeParam.trim() && commercialTypeParam !== "ALL") {
      whereClause.commercialType = commercialTypeParam.toUpperCase() as CommercialArticleType;
    } else if (isAffiliateParam === "true") {
      whereClause.commercialType = { not: null };
    } else if (isAffiliateParam === "false") {
      whereClause.commercialType = null;
    }

    // Filter by Feed / Source
    if (sourceIdParam && sourceIdParam.trim() && sourceIdParam !== "ALL") {
      whereClause.sourceId = sourceIdParam.trim();
    }

    // Filter by WordPress Site
    if (wordpressSiteIdParam && wordpressSiteIdParam.trim() && wordpressSiteIdParam !== "ALL") {
      whereClause.wordpressSiteId = wordpressSiteIdParam.trim();
    }

    // Filter by Editorial Date (originalPublishedAt)
    if (startDateParam || endDateParam) {
      const dateFilter: Prisma.DateTimeNullableFilter = {};

      if (startDateParam && startDateParam.trim()) {
        const start = new Date(startDateParam.trim());
        if (!isNaN(start.getTime())) {
          dateFilter.gte = start;
        }
      }

      if (endDateParam && endDateParam.trim()) {
        const end = new Date(endDateParam.trim());
        if (!isNaN(end.getTime())) {
          // If date only (e.g. YYYY-MM-DD), set to end of day 23:59:59.999
          if (endDateParam.trim().length === 10) {
            end.setUTCHours(23, 59, 59, 999);
          }
          dateFilter.lte = end;
        }
      }

      if (dateFilter.gte || dateFilter.lte) {
        whereClause.originalPublishedAt = dateFilter;
      }
    }

    const rawPage = Number.parseInt(searchParams.get("page") || "1", 10);
    const rawLimit = Number.parseInt(searchParams.get("limit") || "50", 10);
    const page = Number.isFinite(rawPage) ? Math.max(1, rawPage) : 1;
    const limit = Number.isFinite(rawLimit) ? Math.min(100, Math.max(1, rawLimit)) : 50;
    const skip = (page - 1) * limit;
    const includeContent = searchParams.get("includeContent") === "true";
    const isPaginatedResponse = searchParams.get("paginated") === "true";

    const selectFields: Prisma.ArticleSelect = {
      id: true,
      workspaceId: true,
      sourceId: true,
      wordpressSiteId: true,
      title: true,
      originalTitle: true,
      originalUrl: true,
      originalDescription: true,
      originalImageUrl: true,
      originalPublishedAt: true,
      summary: true,
      commercialType: true,
      seoFocusKeyword: true,
      seoTitle: true,
      seoDescription: true,
      aiScore: true,
      status: true,
      wordpressPostId: true,
      wordpressPostUrl: true,
      modifiedImageUrl: true,
      generatedImageUrl: true,
      imagePrompt: true,
      selectedImage: true,
      processedAt: true,
      needsRepublish: true,
      lastPublishedAt: true,
      scheduledAt: true,
      scheduledTimezone: true,
      scheduleLastError: true,
      publishOrigin: true,
      tags: true,
      createdAt: true,
      updatedAt: true,
      source: {
        select: { id: true, name: true, rssUrl: true, creditName: true },
      },
      wordpressSite: {
        select: { id: true, name: true, url: true },
      },
      suggestedCategory: {
        select: { id: true, name: true, slug: true },
      },
      category: {
        select: { id: true, name: true, slug: true },
      },
      ...(includeContent
        ? {
            content: true,
            originalContent: true,
            canonicalContent: true,
          }
        : {}),
    };

    const orderByClause: Prisma.ArticleOrderByWithRelationInput[] =
      whereClause.status === "SCHEDULED"
        ? [{ scheduledAt: { sort: "asc", nulls: "last" } }, { createdAt: "desc" }]
        : whereClause.status === "PUBLISHED"
        ? [{ lastPublishedAt: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }]
        : [{ createdAt: "desc" }];

    const [articles, totalCount, statusGroups] = await Promise.all([
      prisma.article.findMany({
        where: whereClause,
        orderBy: orderByClause,
        take: limit,
        skip,
        select: selectFields,
      }),
      isPaginatedResponse ? prisma.article.count({ where: whereClause }) : Promise.resolve(0),
      includeCounts
        ? prisma.article.groupBy({
            by: ["status"],
            where: { workspaceId },
            _count: { _all: true },
          })
        : Promise.resolve([]),
    ]);

    const counts = includeCounts
      ? statusGroups.reduce(
          (acc, row) => {
            acc[row.status] = row._count._all;
            acc.ALL += row._count._all;
            return acc;
          },
          { PENDING: 0, SCHEDULED: 0, PUBLISHED: 0, REJECTED: 0, ALL: 0 } as Record<string, number>
        )
      : undefined;

    if (isPaginatedResponse || includeCounts) {
      return NextResponse.json({
        articles,
        ...(counts ? { counts } : {}),
        ...(isPaginatedResponse
          ? {
              pagination: {
                page,
                limit,
                total: totalCount,
                totalPages: Math.ceil(totalCount / limit) || 1,
              },
            }
          : {}),
      });
    }

    return NextResponse.json(articles);
  } catch (error) {
    console.error("GET /api/articles error:", error);
    try {
      await logSystemError({
        workspaceId: workspaceId ?? null,
        path: "/api/articles",
        method: "GET",
        module: "PUBLISHING",
        screen: "Publicação de Notícias & Curadoria RSS",
        error,
        statusCode: 500,
        query: querySnapshot,
      });
    } catch (logErr) {
      console.error("Falha ao registrar erro em SystemErrorLog:", logErr);
    }
    return NextResponse.json({ error: "Erro ao buscar notícias" }, { status: 500 });
  }
}

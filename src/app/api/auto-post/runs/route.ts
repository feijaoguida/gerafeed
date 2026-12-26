import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionWorkspaceId } from "@/lib/workspace";

export async function GET() {
  try {
    const workspaceId = await getSessionWorkspaceId();
    const runs = await prisma.autoPostRun.findMany({
      where: { workspaceId },
      orderBy: { createdAt: "desc" },
      take: 25,
      include: {
        config: {
          select: { id: true, name: true },
        },
      },
    });
    return NextResponse.json({ runs });
  } catch (error) {
    console.error("GET /api/auto-post/runs error:", error);
    return NextResponse.json(
      { error: "Erro ao carregar histórico de autopostagens." },
      { status: 500 }
    );
  }
}


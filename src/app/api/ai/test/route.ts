import { NextResponse } from "next/server";
import { testActiveAIProviderConnection } from "@/lib/ai";
import { getSessionWorkspaceId } from "@/lib/workspace";
import { logSystemError } from "@/lib/errors/service";

export async function POST(request: Request) {
  let workspaceId: string | undefined;
  try {
    workspaceId = await getSessionWorkspaceId();
    let body = {};
    try {
      body = await request.json();
    } catch {
      // Empty body is allowed when testing already saved active config
    }

    const result = await testActiveAIProviderConnection(body, workspaceId);

    if (!result.connected) {
      try {
        await logSystemError({
          workspaceId: workspaceId ?? null,
          path: "/api/ai/test",
          method: "POST",
          module: "AI",
          screen: "Configurações de IA - Conexão",
          errorMessage: result.message,
          statusCode: 400,
          query: { provider: result.provider, model: result.model },
        });
      } catch (logErr) {
        console.error("Falha ao registrar erro em SystemErrorLog:", logErr);
      }
      return NextResponse.json(result, { status: 400 });
    }

    return NextResponse.json(result);
  } catch (error) {
    console.error("POST /api/ai/test error:", error);
    try {
      await logSystemError({
        workspaceId: workspaceId ?? null,
        path: "/api/ai/test",
        method: "POST",
        module: "AI",
        screen: "Configurações de IA - Conexão",
        error,
        statusCode: 400,
      });
    } catch (logErr) {
      console.error("Falha ao registrar erro em SystemErrorLog:", logErr);
    }
    const message = error instanceof Error ? error.message : "Erro ao testar conexão com o provedor de IA";
    return NextResponse.json({
      connected: false,
      provider: "desconhecido",
      model: "desconhecido",
      message,
    }, { status: 400 });
  }
}


import { NextResponse } from "next/server";
import { checkRateLimit, extractClientIp } from "@/lib/security/rate-limit";
import { sendEmail } from "@/lib/mail";
import { renderContactMessageEmail } from "@/lib/mail/templates/contact-message";
import { siteConfig } from "@/lib/site-config";
import { logSystemError, getSafeClientErrorMessage } from "@/lib/errors/service";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface ContactPayload {
  name?: unknown;
  email?: unknown;
  phone?: unknown;
  subject?: unknown;
  message?: unknown;
  pagePath?: unknown;
  website?: unknown; // Honeypot anti-spam
}

export async function POST(request: Request) {
  try {
    const clientIp = extractClientIp(request);
    const rateLimit = checkRateLimit(`contact:${clientIp}`, {
      maxRequests: 5,
      windowMs: 15 * 60 * 1000,
    });

    if (!rateLimit.allowed) {
      return NextResponse.json(
        {
          error:
            "Muitas mensagens enviadas em pouco tempo. Aguarde alguns minutos ou chame no WhatsApp.",
        },
        {
          status: 429,
          headers: {
            "Retry-After": String(rateLimit.retryAfterSeconds),
          },
        }
      );
    }

    let body: ContactPayload;
    try {
      body = (await request.json()) as ContactPayload;
    } catch {
      return NextResponse.json(
        { error: "Dados inválidos enviados no formulário." },
        { status: 400 }
      );
    }

    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { error: "Dados inválidos enviados no formulário." },
        { status: 400 }
      );
    }

    // Honeypot silencioso para bots
    if (typeof body.website === "string" && body.website.trim().length > 0) {
      return NextResponse.json({
        success: true,
        message: "Mensagem enviada com sucesso! Responderemos em breve.",
      });
    }

    const cleanName = typeof body.name === "string" ? body.name.trim() : "";
    const cleanEmail =
      typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const cleanPhone = typeof body.phone === "string" ? body.phone.trim() : "";
    const rawSubject =
      typeof body.subject === "string"
        ? body.subject.replace(/[\r\n]+/g, " ").trim()
        : "";
    const cleanSubject = rawSubject || "Contato pelo site";
    const cleanMessage =
      typeof body.message === "string" ? body.message.trim() : "";
    const cleanPagePath =
      typeof body.pagePath === "string" ? body.pagePath.trim().slice(0, 120) : "/";

    const fieldErrors: Record<string, string> = {};

    if (cleanName.length < 2 || cleanName.length > 120) {
      fieldErrors.name = "Informe seu nome (entre 2 e 120 caracteres).";
    }

    if (!cleanEmail || !EMAIL_REGEX.test(cleanEmail) || cleanEmail.length > 180) {
      fieldErrors.email = "Informe um endereço de e-mail válido.";
    }

    if (cleanPhone.length > 30) {
      fieldErrors.phone = "O telefone deve ter no máximo 30 caracteres.";
    }

    if (cleanSubject.length > 150) {
      fieldErrors.subject = "O assunto deve ter no máximo 150 caracteres.";
    }

    if (cleanMessage.length < 10 || cleanMessage.length > 3000) {
      fieldErrors.message =
        "Escreva sua mensagem (entre 10 e 3000 caracteres).";
    }

    if (Object.keys(fieldErrors).length > 0) {
      return NextResponse.json(
        {
          error: "Verifique os campos destacados antes de enviar.",
          fieldErrors,
        },
        { status: 400 }
      );
    }

    const { html, text } = renderContactMessageEmail({
      name: cleanName,
      email: cleanEmail,
      phone: cleanPhone || undefined,
      subject: cleanSubject,
      message: cleanMessage,
      pagePath: cleanPagePath,
    });

    const recipient = process.env.CONTACT_EMAIL || siteConfig.contact.email;
    const mailResult = await sendEmail({
      to: recipient,
      subject: `[Contato GeraFeed] ${cleanSubject} — ${cleanName.replace(/[\r\n]+/g, " ")}`,
      html,
      text,
      replyTo: cleanEmail,
    });

    if (!mailResult.success) {
      await logSystemError({
        path: "/api/contact",
        method: "POST",
        module: "GENERAL",
        statusCode: 502,
        errorMessage: `Falha ao enviar mensagem de contato: ${mailResult.error || "erro desconhecido"}`,
      });

      return NextResponse.json(
        {
          error: `Não foi possível enviar sua mensagem agora. Você pode falar diretamente pelo WhatsApp ${siteConfig.contact.whatsapp.display} ou enviar e-mail para ${siteConfig.contact.email}.`,
        },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      message:
        "Mensagem enviada com sucesso! Nossa equipe responderá em breve no seu e-mail.",
    });
  } catch (error) {
    console.error("POST /api/contact error:", error);
    const message = getSafeClientErrorMessage(
      error,
      "Erro interno ao enviar mensagem. Tente novamente ou chame no WhatsApp."
    );

    await logSystemError({
      path: "/api/contact",
      method: "POST",
      module: "GENERAL",
      statusCode: 500,
      errorMessage: `Exceção na rota de contato: ${message}`,
      error,
    });

    return NextResponse.json({ error: message }, { status: 500 });
  }
}


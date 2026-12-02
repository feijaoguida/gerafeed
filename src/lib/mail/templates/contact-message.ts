interface ContactMessageEmailProps {
  name: string;
  email: string;
  phone?: string;
  subject: string;
  message: string;
  pagePath?: string;
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function renderContactMessageEmail({
  name,
  email,
  phone,
  subject,
  message,
  pagePath,
}: ContactMessageEmailProps): { html: string; text: string } {
  const sentAt = new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "medium",
    timeZone: "America/Sao_Paulo",
  }).format(new Date());

  const safeName = escapeHtml(name);
  const safeEmail = escapeHtml(email);
  const safePhone = phone ? escapeHtml(phone) : "Não informado";
  const safeSubject = escapeHtml(subject);
  const safePagePath = pagePath ? escapeHtml(pagePath) : "/";
  const safeMessageHtml = escapeHtml(message).replace(/\r?\n/g, "<br />");

  const html = `
<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <title>Novo Contato pelo Site - GeraFeed</title>
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <style>
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
      background-color: #0B1120;
      color: #F1F5F9;
      margin: 0;
      padding: 0;
    }
    .container {
      max-width: 580px;
      margin: 32px auto;
      background: #111F38;
      border: 1px solid rgba(255, 255, 255, 0.1);
      border-radius: 24px;
      padding: 36px 28px;
      box-shadow: 0 20px 40px rgba(0, 0, 0, 0.4);
    }
    .brand {
      text-align: center;
      margin-bottom: 24px;
    }
    .logo-text {
      font-size: 24px;
      font-weight: 800;
      letter-spacing: -0.5px;
      color: #FFFFFF;
    }
    .logo-gradient {
      color: #38BDF8;
    }
    h1 {
      font-size: 20px;
      font-weight: 700;
      color: #FFFFFF;
      text-align: center;
      margin: 0 0 8px 0;
    }
    .subtitle {
      font-size: 13px;
      color: #94A3B8;
      text-align: center;
      margin: 0 0 24px 0;
    }
    .meta-box {
      background: #0A1224;
      border: 1px solid rgba(56, 189, 248, 0.25);
      border-radius: 16px;
      padding: 18px 20px;
      margin-bottom: 20px;
    }
    .meta-row {
      font-size: 13px;
      line-height: 1.6;
      color: #CBD5E1;
      margin: 0 0 6px 0;
    }
    .meta-row:last-child {
      margin-bottom: 0;
    }
    .meta-label {
      color: #94A3B8;
      font-weight: 600;
    }
    .message-box {
      background: #0A1224;
      border: 1px solid rgba(255, 255, 255, 0.1);
      border-radius: 16px;
      padding: 20px;
      font-size: 14px;
      line-height: 1.65;
      color: #F1F5F9;
      margin-bottom: 24px;
      word-break: break-word;
    }
    .notice {
      font-size: 12px;
      color: #94A3B8;
      text-align: center;
      border-top: 1px solid rgba(255, 255, 255, 0.08);
      padding-top: 18px;
      margin: 0;
      line-height: 1.5;
    }
  </style>
</head>
<body>
  <div class="container">
    <div class="brand">
      <div class="logo-text">Gera<span class="logo-gradient">Feed</span></div>
    </div>
    <h1>Nova Mensagem pelo Site</h1>
    <p class="subtitle">Recebida em ${escapeHtml(sentAt)} (horário de Brasília)</p>

    <div class="meta-box">
      <p class="meta-row"><span class="meta-label">Nome:</span> ${safeName}</p>
      <p class="meta-row"><span class="meta-label">E-mail:</span> ${safeEmail}</p>
      <p class="meta-row"><span class="meta-label">WhatsApp / Telefone:</span> ${safePhone}</p>
      <p class="meta-row"><span class="meta-label">Assunto:</span> ${safeSubject}</p>
      <p class="meta-row"><span class="meta-label">Página de origem:</span> ${safePagePath}</p>
    </div>

    <div class="message-box">
      ${safeMessageHtml}
    </div>

    <p class="notice">
      Você pode responder diretamente a este e-mail — o campo <strong>Responder para (Reply-To)</strong> já está configurado com <strong>${safeEmail}</strong>.
    </p>
  </div>
</body>
</html>
  `.trim();

  const text = [
    "GeraFeed — Nova Mensagem pelo Site",
    `Recebida em: ${sentAt} (Brasília)`,
    "",
    `Nome: ${name}`,
    `E-mail: ${email}`,
    `WhatsApp / Telefone: ${phone || "Não informado"}`,
    `Assunto: ${subject}`,
    `Página de origem: ${pagePath || "/"}`,
    "",
    "Mensagem:",
    message,
    "",
    `---`,
    `Responda diretamente a este e-mail para falar com ${email} (Reply-To configurado).`,
  ].join("\n");

  return { html, text };
}


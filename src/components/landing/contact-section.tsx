"use client";

import { useState } from "react";
import {
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Mail,
  Send,
} from "lucide-react";
import { siteConfig } from "@/lib/site-config";
import { trackEvent } from "@/lib/analytics";
import { cn } from "@/lib/cn";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Alert } from "@/components/ui/alert";
import { InstagramIcon, WhatsAppIcon } from "@/components/icons/social-icons";

export interface ContactSectionProps {
  id?: string;
  pagePath?: string;
  headingAs?: "h1" | "h2";
  className?: string;
}

const SUBJECT_OPTIONS = [
  "Dúvida sobre o GeraFeed",
  "Planos e Preços",
  "Solicitar Demonstração",
  "Suporte Técnico",
  "Parcerias e Agências",
  "Outro assunto",
] as const;

interface FieldErrors {
  name?: string;
  email?: string;
  phone?: string;
  subject?: string;
  message?: string;
}

export function ContactSection({
  id = "contato",
  pagePath = "/",
  headingAs = "h2",
  className,
}: ContactSectionProps) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [subject, setSubject] = useState<string>(SUBJECT_OPTIONS[0]);
  const [message, setMessage] = useState("");
  const [website, setWebsite] = useState(""); // Honeypot

  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [copiedEmail, setCopiedEmail] = useState(false);

  const HeadingTag = headingAs;

  const handleCopyEmail = async () => {
    try {
      await navigator.clipboard.writeText(siteConfig.contact.email);
      setCopiedEmail(true);
      setTimeout(() => setCopiedEmail(false), 2500);
    } catch {
      // Fallback silencioso caso o navegador bloqueie clipboard
    }
  };

  const handleReset = () => {
    setName("");
    setEmail("");
    setPhone("");
    setSubject(SUBJECT_OPTIONS[0]);
    setMessage("");
    setFieldErrors({});
    setServerError(null);
    setSubmitted(false);
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setServerError(null);

    const nextErrors: FieldErrors = {};
    const cleanName = name.trim();
    const cleanEmail = email.trim();
    const cleanMessage = message.trim();

    if (cleanName.length < 2) {
      nextErrors.name = "Informe seu nome (mínimo 2 caracteres).";
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      nextErrors.email = "Informe um e-mail válido.";
    }
    if (cleanMessage.length < 10) {
      nextErrors.message = "Escreva sua mensagem (mínimo 10 caracteres).";
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    setSubmitting(true);

    try {
      const response = await fetch("/api/contact", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          name: cleanName,
          email: cleanEmail,
          phone: phone.trim(),
          subject,
          message: cleanMessage,
          pagePath,
          website,
        }),
      });

      const data = (await response.json()) as {
        success?: boolean;
        error?: string;
        fieldErrors?: FieldErrors;
      };

      if (!response.ok || !data.success) {
        if (data.fieldErrors) {
          setFieldErrors(data.fieldErrors);
        }
        setServerError(
          data.error ||
            "Não foi possível enviar sua mensagem agora. Tente novamente ou chame no WhatsApp."
        );
        return;
      }

      setSubmitted(true);
      trackEvent("cta_click", {
        cta_location: "contact_form_submit",
        page_path: pagePath,
      });
    } catch {
      setServerError(
        `Erro de conexão ao enviar sua mensagem. Você também pode falar direto pelo WhatsApp ${siteConfig.contact.whatsapp.display}.`
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section
      id={id}
      className={cn(
        "py-24 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto scroll-mt-24",
        className
      )}
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
        {/* Coluna Esquerda: Canais Diretos e Redes Sociais */}
        <div className="lg:col-span-5 space-y-6">
          <div className="space-y-3">
            <span className="inline-block font-heading text-xs font-bold uppercase tracking-widest text-primary">
              Fale Conosco
            </span>
            <HeadingTag className="font-heading text-3xl sm:text-4xl font-extrabold text-foreground tracking-tight leading-tight">
              Atendimento Direto por WhatsApp, E-mail ou Instagram
            </HeadingTag>
            <p className="font-sans text-sm sm:text-base text-muted-foreground leading-relaxed">
              Tem dúvidas sobre planos, integrações WordPress, parcerias ou quer
              ajuda para começar? Escolha o canal mais rápido para você ou
              envie uma mensagem no formulário ao lado.
            </p>
          </div>

          <div className="space-y-4">
            {/* Card WhatsApp */}
            <div className="p-5 rounded-2xl bg-surface border border-emerald-500/30 shadow-xs flex flex-col gap-4">
              <div className="flex items-start gap-3.5">
                <div className="w-11 h-11 rounded-xl bg-[#25D366]/15 text-[#25D366] flex items-center justify-center shrink-0">
                  <WhatsAppIcon className="w-5 h-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-heading text-sm font-bold text-foreground">
                      WhatsApp Direto
                    </h3>
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#25D366]/15 text-emerald-700 dark:text-emerald-300">
                      Resposta rápida
                    </span>
                  </div>
                  <p className="text-sm font-semibold text-foreground mt-0.5">
                    {siteConfig.contact.whatsapp.display}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Atendimento com {siteConfig.contact.whatsapp.handle}
                  </p>
                </div>
              </div>
              <a
                href={siteConfig.contact.whatsapp.url}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() =>
                  trackEvent("cta_click", {
                    cta_location: "contact_whatsapp",
                    page_path: pagePath,
                  })
                }
                className="inline-flex items-center justify-center gap-2 w-full py-2.5 px-4 rounded-xl bg-[#25D366] hover:bg-[#1ebe5d] text-white font-semibold text-sm transition-colors shadow-sm"
              >
                <WhatsAppIcon className="w-4 h-4" />
                <span>Chamar no WhatsApp</span>
                <ExternalLink className="w-3.5 h-3.5 opacity-85" />
              </a>
            </div>

            {/* Card E-mail */}
            <div className="p-5 rounded-2xl bg-surface border border-border shadow-xs flex items-center justify-between gap-3">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-11 h-11 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                  <Mail className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-heading text-sm font-bold text-foreground">
                    E-mail Comercial &amp; Suporte
                  </h3>
                  <a
                    href={`mailto:${siteConfig.contact.email}`}
                    onClick={() =>
                      trackEvent("cta_click", {
                        cta_location: "contact_email_link",
                        page_path: pagePath,
                      })
                    }
                    className="text-sm text-primary hover:underline font-medium break-all"
                  >
                    {siteConfig.contact.email}
                  </a>
                </div>
              </div>
              <button
                type="button"
                onClick={handleCopyEmail}
                aria-label="Copiar endereço de e-mail"
                className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border bg-surface-muted/60 hover:bg-surface-muted text-xs font-medium text-foreground transition-colors cursor-pointer"
              >
                {copiedEmail ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-500" />
                    <span>Copiado</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5 text-muted-foreground" />
                    <span>Copiar</span>
                  </>
                )}
              </button>
            </div>

            {/* Card Instagram */}
            <a
              href={siteConfig.social.instagram.url}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() =>
                trackEvent("cta_click", {
                  cta_location: "contact_instagram",
                  page_path: pagePath,
                })
              }
              className="p-5 rounded-2xl bg-surface border border-border hover:border-pink-500/40 shadow-xs flex items-center justify-between gap-3 transition-colors group"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-11 h-11 rounded-xl bg-gradient-to-tr from-amber-500/15 via-pink-500/15 to-purple-600/15 text-pink-600 dark:text-pink-400 flex items-center justify-center shrink-0">
                  <InstagramIcon className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-heading text-sm font-bold text-foreground">
                    Instagram Oficial
                  </h3>
                  <p className="text-sm text-muted-foreground group-hover:text-foreground transition-colors">
                    {siteConfig.social.instagram.handle}
                  </p>
                </div>
              </div>
              <span className="text-xs font-semibold text-primary inline-flex items-center gap-1 shrink-0">
                Seguir <ExternalLink className="w-3.5 h-3.5" />
              </span>
            </a>
          </div>
        </div>

        {/* Coluna Direita: Formulário de Contato */}
        <div className="lg:col-span-7">
          <div className="rounded-3xl bg-surface border border-border p-6 sm:p-8 shadow-xs">
            {submitted ? (
              <div className="py-10 text-center space-y-5">
                <div className="w-14 h-14 rounded-2xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-8 h-8" />
                </div>
                <div className="space-y-2 max-w-md mx-auto">
                  <h3 className="font-heading text-2xl font-bold text-foreground">
                    Mensagem enviada com sucesso!
                  </h3>
                  <p className="text-sm text-muted-foreground leading-relaxed">
                    Recebemos seu contato em{" "}
                    <strong className="text-foreground">
                      {siteConfig.contact.email}
                    </strong>{" "}
                    e retornaremos o quanto antes para o seu e-mail.
                  </p>
                </div>
                <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleReset}
                  >
                    Enviar outra mensagem
                  </Button>
                  <a
                    href={siteConfig.contact.whatsapp.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#25D366] hover:bg-[#1ebe5d] text-white text-sm font-semibold transition-colors"
                  >
                    <WhatsAppIcon className="w-4 h-4" />
                    <span>Falar agora no WhatsApp</span>
                  </a>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} noValidate className="space-y-5">
                <div className="space-y-1">
                  <h3 className="font-heading text-xl font-bold text-foreground">
                    Envie uma mensagem por e-mail
                  </h3>
                  <p className="text-xs sm:text-sm text-muted-foreground">
                    Preencha os dados abaixo. Responderemos diretamente no seu
                    e-mail.
                  </p>
                </div>

                {serverError && (
                  <Alert
                    variant="destructive"
                    title="Não foi possível enviar"
                    onClose={() => setServerError(null)}
                  >
                    {serverError}
                  </Alert>
                )}

                {/* Campo honeypot invisível para proteção contra bots */}
                <input
                  type="text"
                  name="website"
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                  className="hidden"
                  tabIndex={-1}
                  autoComplete="off"
                  aria-hidden="true"
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="contact-name" required>
                      Seu nome
                    </Label>
                    <Input
                      id="contact-name"
                      name="name"
                      type="text"
                      placeholder="Ex: João Silva"
                      value={name}
                      onChange={(e) => {
                        setName(e.target.value);
                        if (fieldErrors.name) {
                          setFieldErrors((prev) => ({
                            ...prev,
                            name: undefined,
                          }));
                        }
                      }}
                      hasError={Boolean(fieldErrors.name)}
                      maxLength={120}
                      required
                    />
                    {fieldErrors.name && (
                      <p className="text-xs text-rose-500">
                        {fieldErrors.name}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="contact-email" required>
                      Seu e-mail
                    </Label>
                    <Input
                      id="contact-email"
                      name="email"
                      type="email"
                      placeholder="voce@empresa.com.br"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        if (fieldErrors.email) {
                          setFieldErrors((prev) => ({
                            ...prev,
                            email: undefined,
                          }));
                        }
                      }}
                      hasError={Boolean(fieldErrors.email)}
                      maxLength={180}
                      required
                    />
                    {fieldErrors.email && (
                      <p className="text-xs text-rose-500">
                        {fieldErrors.email}
                      </p>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="contact-phone">
                      WhatsApp / Telefone (opcional)
                    </Label>
                    <Input
                      id="contact-phone"
                      name="phone"
                      type="tel"
                      placeholder="(62) 99999-9999"
                      value={phone}
                      onChange={(e) => {
                        setPhone(e.target.value);
                        if (fieldErrors.phone) {
                          setFieldErrors((prev) => ({
                            ...prev,
                            phone: undefined,
                          }));
                        }
                      }}
                      hasError={Boolean(fieldErrors.phone)}
                      maxLength={30}
                    />
                    {fieldErrors.phone && (
                      <p className="text-xs text-rose-500">
                        {fieldErrors.phone}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="contact-subject">Assunto</Label>
                    <Select
                      id="contact-subject"
                      name="subject"
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                    >
                      {SUBJECT_OPTIONS.map((option) => (
                        <option key={option} value={option}>
                          {option}
                        </option>
                      ))}
                    </Select>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <Label htmlFor="contact-message" required>
                      Mensagem
                    </Label>
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {message.length}/3000
                    </span>
                  </div>
                  <Textarea
                    id="contact-message"
                    name="message"
                    placeholder="Conte como podemos ajudar seu portal, agência ou operação de conteúdo..."
                    rows={4}
                    value={message}
                    onChange={(e) => {
                      setMessage(e.target.value);
                      if (fieldErrors.message) {
                        setFieldErrors((prev) => ({
                          ...prev,
                          message: undefined,
                        }));
                      }
                    }}
                    hasError={Boolean(fieldErrors.message)}
                    maxLength={3000}
                    required
                  />
                  {fieldErrors.message && (
                    <p className="text-xs text-rose-500">
                      {fieldErrors.message}
                    </p>
                  )}
                </div>

                <div className="pt-1 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <Button
                    type="submit"
                    variant="gradient"
                    size="lg"
                    isLoading={submitting}
                    leadingIcon={<Send className="w-4 h-4" />}
                    className="w-full sm:w-auto"
                  >
                    {submitting ? "Enviando..." : "Enviar Mensagem"}
                  </Button>
                  <p className="text-xs text-muted-foreground">
                    Ou envie direto para{" "}
                    <a
                      href={`mailto:${siteConfig.contact.email}`}
                      className="text-primary hover:underline font-medium"
                    >
                      {siteConfig.contact.email}
                    </a>
                  </p>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}


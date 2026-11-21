"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { signIn } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Clock,
  Sparkles,
  TrendingUp,
  Eye,
  EyeOff,
  AlertCircle,
  Check,
  ArrowRight,
  Mail,
  KeyRound,
  ShieldCheck,
  RotateCcw,
  User,
  Building2,
  Globe,
  Phone,
  Tag,
} from "lucide-react";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/design-system/form-field";
import { Heading1, Heading2, Text } from "@/components/design-system/typography";
import { BrandDecoration } from "@/components/design-system/brand-decoration";
import { Logo } from "@/components/brand/logo";
import { trackEvent } from "@/lib/analytics";
import { savePlanIntent, getStoredPlanIntent } from "@/lib/plan-intent";

type RegisterStep = "email_step" | "otp_step" | "password_step";

export function RegisterView() {
  const router = useRouter();
  const searchParams = useSearchParams();

  // Estados de Plano inicializados a partir de searchParams ou storage
  const urlPlan = searchParams.get("plan");
  const urlCycle = searchParams.get("cycle");

  const [planConfig] = useState<{ slug: string; cycle: "MONTHLY" | "YEARLY" }>(() => {
    if (urlPlan) {
      const parsedCycle = urlCycle?.toUpperCase() === "YEARLY" ? "YEARLY" : "MONTHLY";
      return { slug: urlPlan.toLowerCase(), cycle: parsedCycle };
    }
    const stored = getStoredPlanIntent();
    if (stored) {
      return { slug: stored.slug, cycle: stored.cycle };
    }
    return { slug: "free", cycle: "MONTHLY" };
  });

  const planSlug = planConfig.slug;
  const cycle = planConfig.cycle;

  // Estados do Formulário
  const [step, setStep] = useState<RegisterStep>("email_step");
  const [name, setName] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [website, setWebsite] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [password, setPassword] = useState("");
  const [agreeTerms, setAgreeTerms] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  // Estados de Controle
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);

  // Estados de Cupom
  const [couponCodeInput, setCouponCodeInput] = useState("");
  const [isValidatingCoupon, setIsValidatingCoupon] = useState(false);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [appliedCoupon, setAppliedCoupon] = useState<{
    code: string;
    name: string;
    durationLabel: string;
    summaryText?: string;
    planSlug?: string;
  } | null>(null);
  const [activePlanSlug, setActivePlanSlug] = useState<string>(planSlug);

  const handleValidateCoupon = async () => {
    if (!couponCodeInput.trim() || isValidatingCoupon) return;
    setIsValidatingCoupon(true);
    setCouponError(null);

    try {
      const res = await fetch("/api/billing/coupons/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: couponCodeInput.trim(),
          planSlug: activePlanSlug,
          cycle,
          customerTypeContext: "NEW",
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.valid) {
        setCouponError(data.error || "Cupom inválido ou expirado.");
        setAppliedCoupon(null);
        return;
      }

      const targetPlanSlug = data.pricing?.planSlug || data.suggestedPlanSlug || activePlanSlug;

      setAppliedCoupon({
        code: data.coupon.code,
        name: data.coupon.name,
        durationLabel: data.coupon.durationLabel,
        summaryText: data.pricing?.summaryText,
        planSlug: targetPlanSlug,
      });

      if (targetPlanSlug && activePlanSlug === "free") {
        setActivePlanSlug(targetPlanSlug);
        savePlanIntent({
          slug: targetPlanSlug,
          cycle,
          couponCode: data.coupon.code,
        });
      } else {
        savePlanIntent({
          slug: activePlanSlug,
          cycle,
          couponCode: data.coupon.code,
        });
      }
    } catch {
      setCouponError("Erro ao validar cupom. Tente novamente.");
    } finally {
      setIsValidatingCoupon(false);
    }
  };

  const handleRemoveCoupon = () => {
    setAppliedCoupon(null);
    setCouponCodeInput("");
    setCouponError(null);
    savePlanIntent({ slug: activePlanSlug, cycle });
  };

  // Sincronizar storage externo
  useEffect(() => {
    if (urlPlan) {
      const parsedCycle = urlCycle?.toUpperCase() === "YEARLY" ? "YEARLY" : "MONTHLY";
      savePlanIntent({ slug: urlPlan.toLowerCase(), cycle: parsedCycle });
    }
  }, [urlPlan, urlCycle]);

  // Temporizador para reenvio de código
  useEffect(() => {
    if (resendCooldown <= 0) return;
    const interval = setInterval(() => {
      setResendCooldown((prev) => prev - 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [resendCooldown]);

  // Passo 1: Enviar Código de Verificação
  const handleSendCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMessage(null);

    if (!name.trim()) {
      setError("Por favor, informe seu nome completo.");
      return;
    }

    if (!companyName.trim()) {
      setError("Por favor, informe o nome da empresa.");
      return;
    }

    if (!website.trim()) {
      setError("Por favor, informe o site ou endereço do portal.");
      return;
    }

    if (!phone.trim()) {
      setError("Por favor, informe o telefone ou WhatsApp para contato.");
      return;
    }

    if (!email || !email.includes("@")) {
      setError("Por favor, informe um endereço de e-mail profissional válido.");
      return;
    }

    if (!agreeTerms) {
      setError("Você deve concordar com os Termos de Uso e Política de Privacidade.");
      return;
    }

    setIsLoading(true);

    try {
      const res = await fetch("/api/auth/send-verification-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          website: website.trim() || undefined,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error || "Erro ao enviar código de confirmação. Tente novamente.");
        setIsLoading(false);
        return;
      }

      setSuccessMessage("Código enviado! Verifique sua caixa de entrada.");
      setStep("otp_step");
      setResendCooldown(60);
    } catch {
      setError("Erro de conexão ao solicitar código. Tente novamente.");
    } finally {
      setIsLoading(false);
    }
  };

  // Reenviar código OTP
  const handleResendCode = async () => {
    if (resendCooldown > 0 || isLoading) return;
    setError(null);
    setSuccessMessage(null);
    setIsLoading(true);

    try {
      const res = await fetch("/api/auth/send-verification-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error || "Erro ao reenviar código.");
      } else {
        setSuccessMessage("Novo código enviado com sucesso!");
        setResendCooldown(60);
      }
    } catch {
      setError("Erro de conexão ao reenviar código.");
    } finally {
      setIsLoading(false);
    }
  };

  // Passo 2: Validar Código de 6 Dígitos
  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMessage(null);

    const cleanCode = otpCode.trim();
    if (cleanCode.length !== 6) {
      setError("O código de confirmação deve ter exatamente 6 dígitos.");
      return;
    }

    setIsLoading(true);

    try {
      const res = await fetch("/api/auth/verify-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, code: cleanCode }),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error || "Código incorreto ou expirado.");
        setIsLoading(false);
        return;
      }

      setSuccessMessage("E-mail confirmado com sucesso!");
      setStep("password_step");
    } catch {
      setError("Erro de conexão ao validar código.");
    } finally {
      setIsLoading(false);
    }
  };

  // Passo 3: Criar Conta e Autenticar
  const handleFinalRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMessage(null);

    if (password.length < 6) {
      setError("A senha deve conter no mínimo 6 caracteres.");
      return;
    }

    setIsLoading(true);

    try {
      // 1. Registrar Usuário no DB com o código confirmado
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          companyName: companyName.trim(),
          website: website.trim(),
          phone: phone.trim(),
          email: email.trim().toLowerCase(),
          password,
          code: otpCode.trim(),
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error || "Erro ao criar conta. Tente novamente.");
        setIsLoading(false);
        return;
      }

      // Evento de conversão (sem PII)
      trackEvent("sign_up_completed", { page_path: "/register" });

      // 2. Login automático com credenciais
      const loginResult = await signIn("credentials", {
        email,
        password,
        redirect: false,
      });

      if (loginResult?.error) {
        router.push("/login");
        return;
      }

      // 3. Bifurcação: Se for plano pago, direcionar para onboarding de faturamento
      const isPaidPlan = activePlanSlug && activePlanSlug !== "free";
      if (isPaidPlan) {
        let checkoutUrl = `/checkout/billing?plan=${encodeURIComponent(activePlanSlug)}&cycle=${cycle}`;
        if (appliedCoupon?.code) {
          checkoutUrl += `&coupon=${encodeURIComponent(appliedCoupon.code)}`;
        }
        router.push(checkoutUrl);
      } else {
        router.push("/dashboard");
      }
      router.refresh();
    } catch {
      setError("Erro de conexão ao criar conta. Tente novamente.");
    } finally {
      setIsLoading(false);
    }
  };

  const isPaid = activePlanSlug && activePlanSlug !== "free";

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-background text-foreground transition-colors duration-200">
      {/* Lado Principal (Primeiro no DOM) — Formulário de Cadastro em Etapas */}
      <div className="flex-1 lg:w-[56%] flex flex-col justify-between p-4 sm:p-8 lg:p-12 xl:p-16 bg-background transition-colors duration-200">
        <div className="flex items-center justify-between gap-4">
          <Logo href="/" size="md" priority />
          <ThemeToggle />
        </div>

        <div className="w-full max-w-[540px] mx-auto my-6 sm:my-auto p-6 sm:p-8 md:p-10 rounded-2xl sm:rounded-3xl bg-surface border border-border shadow-xl shadow-primary/5 space-y-6">
          {/* Card Indicador de Plano Selecionado */}
          {isPaid && (
            <div className="p-3.5 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-between gap-2 text-xs sm:text-sm">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-2.5 h-2.5 rounded-full bg-primary animate-pulse shrink-0" />
                <span className="text-foreground font-medium truncate">
                  Plano selecionado: <strong className="uppercase text-primary">{activePlanSlug}</strong> ({cycle === "YEARLY" ? "Anual" : "Mensal"})
                </span>
              </div>
              <Link
                href="/#precos"
                className="text-primary font-semibold hover:underline shrink-0"
              >
                Trocar
              </Link>
            </div>
          )}

          {/* Badge de Cupom Ativo */}
          {appliedCoupon && (
            <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-between gap-2 text-xs sm:text-sm text-emerald-700 dark:text-emerald-300">
              <div className="flex items-center gap-2 min-w-0">
                <Tag className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <span>
                  Cupom <strong>{appliedCoupon.code}</strong> ativo: {appliedCoupon.summaryText || appliedCoupon.durationLabel}
                </span>
              </div>
              {step === "email_step" && (
                <button
                  type="button"
                  onClick={handleRemoveCoupon}
                  className="text-rose-500 hover:underline font-semibold ml-2 cursor-pointer shrink-0"
                >
                  Remover
                </button>
              )}
            </div>
          )}

          {/* Cabeçalho do Passo */}
          <div>
            <div className="flex items-center gap-2 text-xs sm:text-sm font-bold uppercase tracking-wider text-primary mb-1.5">
              {step === "email_step" && <span>Passo 1 de 3 • Identificação</span>}
              {step === "otp_step" && <span>Passo 2 de 3 • Confirmação de E-mail</span>}
              {step === "password_step" && <span>Passo 3 de 3 • Criação de Senha</span>}
            </div>

            <Heading2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              {step === "email_step" && "Crie sua conta no GeraFeed"}
              {step === "otp_step" && "Confirme seu e-mail"}
              {step === "password_step" && "Defina sua senha de acesso"}
            </Heading2>

            <Text variant="muted" className="mt-2 leading-relaxed text-sm sm:text-base">
              {step === "email_step" && "Preencha seus dados para receber o código de verificação."}
              {step === "otp_step" && `Digite o código de 6 dígitos enviado para ${email}.`}
              {step === "password_step" && "Quase pronto! Crie uma senha segura para proteger sua conta."}
            </Text>
          </div>

          {/* Feedback de Erro ou Sucesso */}
          {error && (
            <div
              className={`p-4 rounded-xl border text-sm flex items-start gap-3 ${
                error.toLowerCase().includes("suporte")
                  ? "bg-amber-500/10 border-amber-500/30 text-amber-700 dark:text-amber-300"
                  : "bg-rose-500/10 border-rose-500/20 text-rose-600 dark:text-rose-400"
              }`}
            >
              <AlertCircle
                className={`w-5 h-5 shrink-0 mt-0.5 ${
                  error.toLowerCase().includes("suporte") ? "text-amber-500" : "text-rose-500"
                }`}
              />
              <div className="space-y-1">
                <span className="font-medium leading-relaxed block">{error}</span>
                {error.toLowerCase().includes("suporte") && (
                  <p className="text-xs sm:text-sm text-muted-foreground mt-1">
                    Se você é o proprietário legítimo deste site, entre em contato através de{" "}
                    <a href="mailto:suporte@gerafeed.com.br" className="underline font-semibold hover:text-foreground">
                      suporte@gerafeed.com.br
                    </a>{" "}
                    para solicitar a liberação de uso.
                  </p>
                )}
              </div>
            </div>
          )}

          {successMessage && !error && (
            <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-sm flex items-center gap-2.5">
              <Check className="w-4 h-4 shrink-0 text-emerald-500" />
              <span>{successMessage}</span>
            </div>
          )}

          {/* ETAPA 1: Dados do Membro e Empresa, E-mail e Termos */}
          {step === "email_step" && (
            <form onSubmit={handleSendCode} className="space-y-4">
              <FormField label="Nome completo" required>
                <Input
                  type="text"
                  required
                  autoComplete="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Seu nome completo"
                  className="h-12 text-base sm:text-sm"
                  leadingIcon={<User className="w-4 h-4 text-muted-foreground" />}
                />
              </FormField>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <FormField label="Nome da empresa" required>
                  <Input
                    type="text"
                    required
                    autoComplete="organization"
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder="Ex: Portal Tech"
                    className="h-12 text-base sm:text-sm"
                    leadingIcon={<Building2 className="w-4 h-4 text-muted-foreground" />}
                  />
                </FormField>

                <FormField label="Telefone / WhatsApp" required>
                  <Input
                    type="tel"
                    required
                    autoComplete="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="(11) 99999-9999"
                    className="h-12 text-base sm:text-sm"
                    leadingIcon={<Phone className="w-4 h-4 text-muted-foreground" />}
                  />
                </FormField>
              </div>

              <FormField label="Site / Endereço do site" required>
                <Input
                  type="text"
                  required
                  autoComplete="url"
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                  placeholder="https://seusite.com.br"
                  className="h-12 text-base sm:text-sm"
                  leadingIcon={<Globe className="w-4 h-4 text-muted-foreground" />}
                />
              </FormField>

              <FormField label="E-mail profissional" required>
                <Input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="voce@empresa.com"
                  className="h-12 text-base sm:text-sm"
                  leadingIcon={<Mail className="w-4 h-4 text-muted-foreground" />}
                />
              </FormField>

              {/* Seção Opcional de Cupom de Desconto */}
              {!appliedCoupon && (
                <FormField label="Cupom de desconto (opcional)">
                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <Input
                      type="text"
                      value={couponCodeInput}
                      onChange={(e) => {
                        setCouponCodeInput(e.target.value.toUpperCase());
                        if (couponError) setCouponError(null);
                      }}
                      placeholder="Ex: PROMO3MESES"
                      className="uppercase font-mono h-11 text-base sm:text-sm"
                      leadingIcon={<Tag className="w-4 h-4 text-muted-foreground" />}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleValidateCoupon();
                        }
                      }}
                    />
                    <Button
                      type="button"
                      variant="outline"
                      onClick={handleValidateCoupon}
                      isLoading={isValidatingCoupon}
                      disabled={!couponCodeInput.trim() || isValidatingCoupon}
                      className="h-11 px-5 shrink-0"
                    >
                      Aplicar
                    </Button>
                  </div>
                  {couponError && (
                    <p className="text-xs sm:text-sm text-rose-500 mt-1">{couponError}</p>
                  )}
                </FormField>
              )}

              <div className="pt-1">
                <label className="flex items-start gap-3 cursor-pointer text-xs sm:text-sm text-muted-foreground leading-relaxed select-none">
                  <input
                    type="checkbox"
                    required
                    checked={agreeTerms}
                    onChange={(e) => setAgreeTerms(e.target.checked)}
                    className="mt-0.5 h-4 w-4 sm:h-5 sm:w-5 rounded border-border text-primary focus:ring-primary accent-primary cursor-pointer shrink-0"
                  />
                  <span>
                    Concordo com os{" "}
                    <a href="#termos" className="font-semibold text-primary hover:underline">
                      Termos de Uso
                    </a>{" "}
                    e a{" "}
                    <a href="#privacidade" className="font-semibold text-primary hover:underline">
                      Política de Privacidade
                    </a>
                    .
                  </span>
                </label>
              </div>

              <Button
                type="submit"
                variant="gradient"
                size="lg"
                className="w-full h-12 sm:h-13 text-base font-bold shadow-lg shadow-primary/25 mt-2"
                isLoading={isLoading}
                trailingIcon={!isLoading && <ArrowRight className="w-5 h-5" />}
              >
                Continuar e Receber Código
              </Button>
            </form>
          )}

          {/* ETAPA 2: Digitação do Código OTP */}
          {step === "otp_step" && (
            <form onSubmit={handleVerifyOtp} className="space-y-5">
              <FormField label="Código de 6 dígitos" required>
                <div className="relative">
                  <Input
                    type="text"
                    required
                    maxLength={6}
                    autoComplete="one-time-code"
                    value={otpCode}
                    onChange={(e) => {
                      const clean = e.target.value.replace(/\D/g, "").slice(0, 6);
                      setOtpCode(clean);
                    }}
                    placeholder="000000"
                    className="text-center font-mono text-2xl sm:text-3xl font-bold tracking-[8px] h-14"
                    leadingIcon={<KeyRound className="w-4 h-4 text-muted-foreground" />}
                  />
                </div>
              </FormField>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm text-muted-foreground">
                <button
                  type="button"
                  onClick={() => {
                    setStep("email_step");
                    setError(null);
                    setSuccessMessage(null);
                  }}
                  className="hover:text-foreground underline cursor-pointer"
                >
                  Alterar e-mail informado
                </button>

                <button
                  type="button"
                  onClick={handleResendCode}
                  disabled={resendCooldown > 0 || isLoading}
                  className="flex items-center gap-1.5 hover:text-foreground disabled:opacity-50 disabled:pointer-events-none cursor-pointer text-primary font-medium"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>
                    {resendCooldown > 0
                      ? `Reenviar em ${resendCooldown}s`
                      : "Reenviar código"}
                  </span>
                </button>
              </div>

              <Button
                type="submit"
                variant="gradient"
                size="lg"
                className="w-full h-12 sm:h-13 text-base font-bold shadow-lg shadow-primary/25 mt-2"
                isLoading={isLoading}
                disabled={otpCode.length !== 6}
                trailingIcon={!isLoading && <ShieldCheck className="w-5 h-5" />}
              >
                Confirmar Código
              </Button>
            </form>
          )}

          {/* ETAPA 3: Criação da Senha */}
          {step === "password_step" && (
            <form onSubmit={handleFinalRegister} className="space-y-4">
              <FormField label="Defina sua senha" required>
                <div className="relative">
                  <Input
                    type={showPassword ? "text" : "password"}
                    required
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Mínimo de 6 caracteres"
                    className="h-12 text-base"
                    trailingIcon={
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="text-muted-foreground hover:text-foreground transition-colors cursor-pointer p-1"
                        aria-label="Alternar visualização da senha"
                      >
                        {showPassword ? (
                          <EyeOff className="w-5 h-5" />
                        ) : (
                          <Eye className="w-5 h-5" />
                        )}
                      </button>
                    }
                  />
                </div>
              </FormField>

              <p className="text-xs sm:text-sm text-muted-foreground">
                Sua senha é criptografada e protegida com SALT seguro antes de ser gravada.
              </p>

              <Button
                type="submit"
                variant="gradient"
                size="lg"
                className="w-full h-12 sm:h-13 text-base font-bold shadow-lg shadow-primary/25 mt-2"
                isLoading={isLoading}
                trailingIcon={!isLoading && <ArrowRight className="w-5 h-5" />}
              >
                {isPaid ? "Concluir Cadastro e Ir para Pagamento" : "Concluir Cadastro e Começar"}
              </Button>
            </form>
          )}

          <p className="text-center text-sm sm:text-base text-muted-foreground pt-1">
            Já tem uma conta?{" "}
            <Link
              href="/login"
              className="font-semibold text-primary hover:underline transition-colors"
            >
              Fazer login
            </Link>
          </p>
        </div>

        <div className="text-center text-xs sm:text-sm text-muted-foreground pt-2">
          © {new Date().getFullYear()} GeraFeed. Inteligência que publica.
        </div>
      </div>

      {/* Painel Institucional GeraFeed (Segundo no DOM — à direita no PC, abaixo no Celular/Tablet) */}
      <div className="lg:w-[44%] bg-gradient-to-br from-[#0F172A] via-[#111F38] to-[#0A1224] p-6 sm:p-10 lg:p-14 flex flex-col justify-between relative overflow-hidden text-white selection:bg-primary selection:text-white">
        <BrandDecoration variant="waves" />
        <BrandDecoration variant="glow" />

        {/* Top Logo (Desktop) */}
        <div className="relative z-10 hidden lg:block">
          <Logo href="/" size="md" forceDark priority />
        </div>

        {/* Center Content */}
        <div className="my-6 lg:my-0 max-w-lg relative z-10">
          <Heading1 className="text-2xl sm:text-3xl lg:text-[40px] text-white leading-tight mb-6 sm:mb-8">
            Conteúdo que flui. <br />
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#38BDF8] via-[#818CF8] to-[#C084FC]">
              Inteligência que publica.
            </span>
          </Heading1>

          <div className="space-y-5 sm:space-y-6">
            <div className="flex items-start gap-4">
              <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center shrink-0 mt-0.5 border border-white/10 shadow-xs">
                <Clock className="w-5 h-5 text-[#38BDF8]" />
              </div>
              <div>
                <h3 className="font-heading font-semibold text-white text-base">
                  Automação com Controle Editorial
                </h3>
                <p className="text-sm text-slate-300 leading-relaxed mt-0.5">
                  Publique com agilidade mantendo a curadoria humana como padrão.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-4">
              <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center shrink-0 mt-0.5 border border-white/10 shadow-xs">
                <Sparkles className="w-5 h-5 text-[#C084FC]" />
              </div>
              <div>
                <h3 className="font-heading font-semibold text-white text-base">
                  Curadoria Assistida por IA
                </h3>
                <p className="text-sm text-slate-300 leading-relaxed mt-0.5">
                  Captura scraping do texto integral e gera matérias originais e completas.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-4">
              <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center shrink-0 mt-0.5 border border-white/10 shadow-xs">
                <TrendingUp className="w-5 h-5 text-[#00C2A8]" />
              </div>
              <div>
                <h3 className="font-heading font-semibold text-white text-base">
                  Escalabilidade Multi-WordPress
                </h3>
                <p className="text-sm text-slate-300 leading-relaxed mt-0.5">
                  Conecte múltiplos portais e distribua notícias por categorias e destinos.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Testimonial */}
        <div className="relative z-10 pt-6 sm:pt-8 border-t border-white/10 text-sm">
          <p className="text-slate-300 italic">
            &ldquo;A melhor ferramenta para operação de portais de notícias e afiliados.&rdquo;
          </p>
          <p className="text-xs text-blue-300/80 mt-1 font-medium font-heading">
            — Equipe Editorial Web
          </p>
        </div>
      </div>
    </div>
  );
}

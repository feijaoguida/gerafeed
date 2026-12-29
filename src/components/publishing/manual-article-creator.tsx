"use client";

import { useState, useEffect, useRef, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  FileEdit,
  Sparkles,
  Upload,
  Image as ImageIcon,
  Trash2,
  Check,
  Layers,
  ArrowRight,
  AlignLeft,
  Feather,
  PenTool,
  Wand2,
  Camera,
  Film,
  Smile,
  Sliders,
  Plus,
  FileText,
  Video,
  Music,
  Mic,
  Square,
  ClipboardPaste,
  Link2,
  Zap,
  Play,
  X,
  BookOpen,
  Lock,
} from "lucide-react";
import { compressImageFileForUpload } from "@/lib/client-image-compress";

import { PageHeader } from "@/components/design-system/page-header";
import { FormField } from "@/components/design-system/form-field";
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert } from "@/components/ui/alert";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select } from "@/components/ui/select";
import { useToast } from "@/components/ui/toast";
import {
  CompletionLevel,
  COMPLETION_LEVEL_DEFINITIONS,
  VALID_COMPLETION_LEVELS,
  SummaryLength,
  SUMMARY_LENGTH_DEFINITIONS,
  VALID_SUMMARY_LENGTHS,
} from "@/lib/ai/manual-prompts";
import {
  ImageStyle,
  IMAGE_STYLE_DEFINITIONS,
} from "@/lib/images/types";
import { trackEvent } from "@/lib/analytics";

type InputSourceTab = "TEXT" | "LINK" | "AUDIO";

interface WordPressSiteOption {
  id: string;
  name: string;
  isDefault?: boolean;
}

interface CategoryOption {
  id: string;
  name: string;
  slug: string;
  wordpressSiteId?: string;
}

interface UploadedBodyPhoto {
  id: string;
  imageUrl: string;
  caption: string;
  filename: string;
}

interface MediaExtractionPreview {
  sourceType: "YOUTUBE" | "INSTAGRAM" | "AUDIO_FILE";
  title: string;
  author: string | null;
  thumbnailUrl: string | null;
  providerUsed: string;
  warning: string | null;
}

const MAX_AUDIO_SIZE_MB = 25;

function detectLinkPlatform(url: string): "YOUTUBE" | "INSTAGRAM" | null {
  const lower = url.trim().toLowerCase();
  if (!lower) return null;
  if (
    lower.includes("youtube.com") ||
    lower.includes("youtu.be")
  ) {
    return "YOUTUBE";
  }
  if (lower.includes("instagram.com")) {
    return "INSTAGRAM";
  }
  return null;
}

function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export interface ManualArticleCreatorProps {
  allowMediaLinks?: boolean;
  allowAudioUpload?: boolean;
}

export function ManualArticleCreator({
  allowMediaLinks = true,
  allowAudioUpload = true,
}: ManualArticleCreatorProps = {}) {
  const router = useRouter();
  const { toast } = useToast();

  // Multimedia input tab state
  const [activeTab, setActiveTab] = useState<InputSourceTab>("TEXT");

  // Editorial text & level state
  const [title, setTitle] = useState("");
  const [rawText, setRawText] = useState("");
  const [completionLevel, setCompletionLevel] =
    useState<CompletionLevel>("MEDIUM");
  const [summaryLength, setSummaryLength] = useState<SummaryLength>("MEDIUM");

  // YouTube / Instagram link state
  const [mediaUrl, setMediaUrl] = useState("");
  const [useVideoCoverAutomatically, setUseVideoCoverAutomatically] =
    useState(true);
  const [mediaPreview, setMediaPreview] =
    useState<MediaExtractionPreview | null>(null);
  const [isTranscribing, setIsTranscribing] = useState(false);

  // Audio MP3 / Voice Recording state
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [audioPreviewUrl, setAudioPreviewUrl] = useState<string | null>(null);
  const audioInputRef = useRef<HTMLInputElement>(null);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordingChunksRef = useRef<BlobPart[]>([]);
  const recordingStreamRef = useRef<MediaStream | null>(null);
  const recordingTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Destination state
  const [sites, setSites] = useState<WordPressSiteOption[]>([]);
  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [wordpressSiteId, setWordpressSiteId] = useState("");
  const [categoryId, setCategoryId] = useState("");

  // Uploaded Cover Photo state
  const [coverImage, setCoverImage] = useState<{
    imageUrl: string;
    modifiedImageUrl: string | null;
    filename: string;
  } | null>(null);
  const [isUploadingCover, setIsUploadingCover] = useState(false);
  const coverInputRef = useRef<HTMLInputElement>(null);

  // Uploaded Body Photos state
  const [bodyPhotos, setBodyPhotos] = useState<UploadedBodyPhoto[]>([]);
  const [isUploadingBodyPhoto, setIsUploadingBodyPhoto] = useState(false);
  const bodyPhotoInputRef = useRef<HTMLInputElement>(null);

  // AI Image Generation state ("Criar Fotos através da Matéria")
  const [generateAiImage, setGenerateAiImage] = useState(false);
  const [imageStyle, setImageStyle] = useState<ImageStyle>("REALISTIC");
  const [customImageStyle, setCustomImageStyle] = useState("");
  const [customImagePrompt, setCustomImagePrompt] = useState("");
  const [insertAiImageInBody, setInsertAiImageInBody] = useState(false);

  // Submission & Feedback state
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSavingDraftOnly, setIsSavingDraftOnly] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const detectedPlatform = useMemo(
    () => detectLinkPlatform(mediaUrl),
    [mediaUrl]
  );

  useEffect(() => {
    let active = true;
    async function loadOptions() {
      try {
        const [sitesRes, catsRes] = await Promise.all([
          fetch("/api/wordpress/sites"),
          fetch("/api/wordpress/categories"),
        ]);

        if (!active) return;

        if (sitesRes.ok) {
          const sitesData = await sitesRes.json();
          const loadedSites: WordPressSiteOption[] = Array.isArray(
            sitesData?.sites
          )
            ? sitesData.sites
            : Array.isArray(sitesData)
            ? sitesData
            : [];
          setSites(loadedSites);
          const defaultSite =
            loadedSites.find((s) => s.isDefault) || loadedSites[0];
          if (defaultSite) {
            setWordpressSiteId(defaultSite.id);
          }
        }

        if (catsRes.ok) {
          const catsData = await catsRes.json();
          setCategories(Array.isArray(catsData) ? catsData : []);
        }
      } catch {
        // Non-blocking filter load
      }
    }
    loadOptions();
    return () => {
      active = false;
    };
  }, []);

  // Cleanup audio preview URL & microphone stream on unmount
  useEffect(() => {
    return () => {
      if (audioPreviewUrl) {
        URL.revokeObjectURL(audioPreviewUrl);
      }
      if (recordingTimerRef.current) {
        clearInterval(recordingTimerRef.current);
      }
      if (recordingStreamRef.current) {
        recordingStreamRef.current.getTracks().forEach((track) => track.stop());
      }
    };
  }, [audioPreviewUrl]);

  const getLevelIcon = (level: CompletionLevel) => {
    switch (level) {
      case "FORMAT_ONLY":
        return <AlignLeft className="w-4 h-4 text-sky-500" />;
      case "LIGHT":
        return <Feather className="w-4 h-4 text-emerald-500" />;
      case "MEDIUM":
        return <PenTool className="w-4 h-4 text-primary" />;
      case "LARGE":
        return <Wand2 className="w-4 h-4 text-purple-500" />;
      case "SUMMARY":
        return <BookOpen className="w-4 h-4 text-amber-500" />;
    }
  };

  const getStyleIcon = (style: ImageStyle) => {
    switch (style) {
      case "REALISTIC":
        return <Camera className="w-4 h-4 text-emerald-500" />;
      case "CARTOON":
        return <Film className="w-4 h-4 text-purple-500" />;
      case "DRAWING":
        return <PenTool className="w-4 h-4 text-blue-500" />;
      case "SATIRICAL_CARTOON":
        return <Smile className="w-4 h-4 text-amber-500" />;
      case "CUSTOM":
        return <Sliders className="w-4 h-4 text-pink-500" />;
    }
  };

  const handlePasteFromClipboard = async () => {
    try {
      if (!navigator.clipboard?.readText) {
        toast.info(
          "Toque no campo do link e selecione 'Colar' no teclado do seu celular."
        );
        return;
      }
      const text = await navigator.clipboard.readText();
      if (!text || !text.trim()) {
        toast.warning("A área de transferência está vazia.");
        return;
      }
      setMediaUrl(text.trim());
      setErrorMessage(null);
      toast.success("Link colado com sucesso!");
    } catch {
      toast.info(
        "Permissão de leitura automática negada pelo navegador. Segure no campo e toque em Colar."
      );
    }
  };

  const setSelectedAudioFile = (file: File | null) => {
    if (audioPreviewUrl) {
      URL.revokeObjectURL(audioPreviewUrl);
      setAudioPreviewUrl(null);
    }
    setAudioFile(file);
    if (file) {
      setAudioPreviewUrl(URL.createObjectURL(file));
    }
  };

  const handleAudioFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > MAX_AUDIO_SIZE_MB * 1024 * 1024) {
      setErrorMessage(
        `O arquivo de áudio (${(file.size / (1024 * 1024)).toFixed(
          1
        )} MB) excede o limite de ${MAX_AUDIO_SIZE_MB} MB.`
      );
      if (audioInputRef.current) audioInputRef.current.value = "";
      return;
    }

    setErrorMessage(null);
    setSelectedAudioFile(file);
    if (audioInputRef.current) audioInputRef.current.value = "";
  };

  const handleToggleRecording = async () => {
    if (isRecording) {
      mediaRecorderRef.current?.stop();
      setIsRecording(false);
      if (recordingTimerRef.current) {
        clearInterval(recordingTimerRef.current);
        recordingTimerRef.current = null;
      }
      return;
    }

    try {
      if (
        typeof navigator === "undefined" ||
        !navigator.mediaDevices?.getUserMedia ||
        typeof MediaRecorder === "undefined"
      ) {
        setErrorMessage(
          "Seu navegador não suporta gravação direta pelo microfone. Envie um arquivo MP3, M4A ou OGG."
        );
        return;
      }

      setErrorMessage(null);
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      recordingStreamRef.current = stream;

      const preferredTypes = [
        "audio/webm;codecs=opus",
        "audio/webm",
        "audio/mp4",
        "audio/ogg;codecs=opus",
      ];
      const supportedMime =
        preferredTypes.find((type) => MediaRecorder.isTypeSupported(type)) ||
        "";

      const recorder = supportedMime
        ? new MediaRecorder(stream, { mimeType: supportedMime })
        : new MediaRecorder(stream);

      recordingChunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          recordingChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        const mimeType = recorder.mimeType || "audio/webm";
        const ext = mimeType.includes("mp4")
          ? "m4a"
          : mimeType.includes("ogg")
          ? "ogg"
          : "webm";
        const blob = new Blob(recordingChunksRef.current, { type: mimeType });
        const recordedFile = new File(
          [blob],
          `gravacao-voz-${Date.now()}.${ext}`,
          { type: mimeType }
        );
        setSelectedAudioFile(recordedFile);
        stream.getTracks().forEach((track) => track.stop());
        recordingStreamRef.current = null;
        toast.success("Áudio gravado! Agora clique em transcrever.");
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecordingSeconds(0);
      setIsRecording(true);
      recordingTimerRef.current = setInterval(() => {
        setRecordingSeconds((prev) => prev + 1);
      }, 1000);
    } catch {
      setErrorMessage(
        "Não foi possível acessar o microfone. Verifique a permissão do navegador ou envie um arquivo de áudio MP3."
      );
      setIsRecording(false);
    }
  };

  const createArticleFromPayload = async (params: {
    processWithAi: boolean;
    overrideTitle?: string;
    overrideRawText?: string;
    overrideCoverUrl?: string | null;
  }) => {
    const finalText = (params.overrideRawText ?? rawText).trim();
    const finalTitle = (params.overrideTitle ?? title).trim();

    if (!finalText) {
      setErrorMessage(
        "Por favor, informe o texto base ou faça a transcrição de um vídeo/áudio antes de criar a matéria."
      );
      return;
    }

    if (params.processWithAi) {
      setIsSubmitting(true);
    } else {
      setIsSavingDraftOnly(true);
    }
    setErrorMessage(null);
    setSuccessMessage(null);

    const effectiveCover = coverImage
      ? {
          imageUrl: coverImage.imageUrl,
          modifiedImageUrl: coverImage.modifiedImageUrl,
        }
      : params.overrideCoverUrl
      ? {
          imageUrl: params.overrideCoverUrl,
          modifiedImageUrl: null,
        }
      : undefined;

    try {
      const res = await fetch("/api/articles/manual", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: finalTitle || undefined,
          rawText: finalText,
          completionLevel,
          summaryLength:
            completionLevel === "SUMMARY" ? summaryLength : undefined,
          processWithAi: params.processWithAi,
          wordpressSiteId: wordpressSiteId || undefined,
          categoryId: categoryId || undefined,
          coverImage: effectiveCover,
          bodyImages: bodyPhotos.map((p) => ({
            imageUrl: p.imageUrl,
            caption: p.caption.trim() || null,
            alt: p.caption.trim() || finalTitle || "Imagem da matéria",
          })),
          generateAiImage,
          imageStyle,
          customImageStyle:
            imageStyle === "CUSTOM" ? customImageStyle.trim() : undefined,
          customImagePrompt: customImagePrompt.trim() || undefined,
          insertAiImageInBody,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          data.error ||
            (res.status === 504
              ? "Tempo limite excedido ao processar a matéria. Tente novamente ou use o modo Resumo Curto/Médio."
              : "Erro ao criar a matéria.")
        );
      }

      trackEvent("article_generated", {
        content_type: `manual_${completionLevel.toLowerCase()}`,
      });

      setSuccessMessage(
        "Matéria criada com sucesso! Redirecionando para a revisão editorial..."
      );

      if (data.article?.id) {
        router.push(`/articles/${data.article.id}`);
      } else {
        router.push("/articles");
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Erro ao criar a matéria.";
      setErrorMessage(msg);
      toast.error(msg);
      setIsSubmitting(false);
      setIsSavingDraftOnly(false);
      if (typeof window !== "undefined") {
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    }
  };

  const handleTranscribeMedia = async (
    mode: "LINK" | "AUDIO",
    andCreateArticle: boolean
  ) => {
    setErrorMessage(null);
    setSuccessMessage(null);

    if (mode === "LINK" && !mediaUrl.trim()) {
      setErrorMessage("Cole um link válido do YouTube ou do Instagram.");
      return;
    }

    if (mode === "AUDIO" && !audioFile) {
      setErrorMessage(
        "Selecione um arquivo de áudio (MP3, M4A, OGG, WAV) ou grave pelo microfone."
      );
      return;
    }

    setIsTranscribing(true);

    try {
      let res: Response;
      if (mode === "LINK") {
        res = await fetch("/api/articles/transcribe", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url: mediaUrl.trim() }),
        });
      } else {
        const formData = new FormData();
        formData.append("file", audioFile as File);
        res = await fetch("/api/articles/transcribe", {
          method: "POST",
          body: formData,
        });
      }

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          data.error || "Não foi possível transcrever o conteúdo."
        );
      }

      const extractedTranscript =
        typeof data.transcript === "string" ? data.transcript : "";
      const extractedTitle =
        typeof data.title === "string" ? data.title.trim() : "";
      const extractedThumb =
        typeof data.thumbnailUrl === "string" ? data.thumbnailUrl : null;

      setRawText(extractedTranscript);
      if (!title.trim() && extractedTitle) {
        setTitle(extractedTitle);
      }

      setMediaPreview({
        sourceType: data.sourceType,
        title: extractedTitle,
        author: data.author || null,
        thumbnailUrl: extractedThumb,
        providerUsed: data.providerUsed || "IA",
        warning: data.warning || null,
      });

      if (extractedThumb && useVideoCoverAutomatically && !coverImage) {
        setCoverImage({
          imageUrl: extractedThumb,
          modifiedImageUrl: null,
          filename:
            data.sourceType === "YOUTUBE"
              ? "capa-youtube.jpg"
              : "capa-instagram.jpg",
        });
      }

      if (andCreateArticle) {
        toast.info("Transcrição concluída! Gerando matéria...");
        setIsTranscribing(false);
        await createArticleFromPayload({
          processWithAi: true,
          overrideTitle: title.trim() || extractedTitle,
          overrideRawText: extractedTranscript,
          overrideCoverUrl:
            useVideoCoverAutomatically && !coverImage ? extractedThumb : null,
        });
        return;
      }

      toast.success(
        `Transcrição extraída via ${data.providerUsed || "IA"}! Revise abaixo e gere a matéria.`
      );
      setSuccessMessage(
        "Transcrição preenchida no texto base! Você pode editar qualquer detalhe antes de criar a matéria."
      );
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : "Erro ao transcrever o conteúdo enviado.";
      setErrorMessage(msg);
      toast.error(msg);
      if (typeof window !== "undefined") {
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    } finally {
      setIsTranscribing(false);
    }
  };

  const handleUseExtractedCover = () => {
    if (!mediaPreview?.thumbnailUrl) return;
    setCoverImage({
      imageUrl: mediaPreview.thumbnailUrl,
      modifiedImageUrl: null,
      filename:
        mediaPreview.sourceType === "YOUTUBE"
          ? "capa-youtube.jpg"
          : "capa-instagram.jpg",
    });
    toast.success("Capa do vídeo definida como Foto de Capa!");
  };

  const handleUploadCoverChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploadingCover(true);
    setErrorMessage(null);

    try {
      const preparedFile = await compressImageFileForUpload(file);
      const formData = new FormData();
      formData.append("file", preparedFile);
      formData.append("generateModified", "true");

      const res = await fetch("/api/images/upload", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Falha ao enviar foto de capa.");
      }

      setCoverImage({
        imageUrl: data.imageUrl,
        modifiedImageUrl: data.modifiedImageUrl || null,
        filename: file.name,
      });
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Erro ao enviar foto de capa."
      );
    } finally {
      setIsUploadingCover(false);
      if (coverInputRef.current) {
        coverInputRef.current.value = "";
      }
    }
  };

  const handleUploadBodyPhotosChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setIsUploadingBodyPhoto(true);
    setErrorMessage(null);

    try {
      const uploadedItems: UploadedBodyPhoto[] = [];

      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const preparedFile = await compressImageFileForUpload(file);
        const formData = new FormData();
        formData.append("file", preparedFile);
        formData.append("generateModified", "false");

        const res = await fetch("/api/images/upload", {
          method: "POST",
          body: formData,
        });
        const data = await res.json();

        if (!res.ok) {
          throw new Error(
            data.error || `Falha ao enviar a imagem ${file.name}.`
          );
        }

        uploadedItems.push({
          id: `${Date.now()}-${i}`,
          imageUrl: data.imageUrl,
          caption: "",
          filename: file.name,
        });
      }

      setBodyPhotos((prev) => [...prev, ...uploadedItems]);
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : "Erro ao enviar foto para a matéria."
      );
    } finally {
      setIsUploadingBodyPhoto(false);
      if (bodyPhotoInputRef.current) {
        bodyPhotoInputRef.current.value = "";
      }
    }
  };

  const handleUpdateBodyPhotoCaption = (id: string, caption: string) => {
    setBodyPhotos((prev) =>
      prev.map((item) => (item.id === id ? { ...item, caption } : item))
    );
  };

  const handleRemoveBodyPhoto = (id: string) => {
    setBodyPhotos((prev) => prev.filter((item) => item.id !== id));
  };

  const activeLevelDef = COMPLETION_LEVEL_DEFINITIONS[completionLevel];
  const isBusy = isSubmitting || isSavingDraftOnly || isTranscribing;

  return (
    <div className="space-y-5 sm:space-y-6">
      <PageHeader
        title="Criar Matéria"
        description="Envie links do YouTube ou Instagram, faça upload ou grave áudio MP3, ou cole seu texto/pauta para gerar matérias direto pelo celular ou computador."
        icon={<FileEdit className="w-5 h-5 text-primary" />}
        badge={
          <Link
            href="/publishing"
            className="inline-flex items-center gap-1 text-xs text-primary hover:underline font-medium"
          >
            <Layers className="w-3.5 h-3.5" /> Central de Publicação
          </Link>
        }
        actions={
          <Link href="/articles" className="w-full sm:w-auto">
            <Button
              variant="outline"
              size="sm"
              className="w-full sm:w-auto"
              leadingIcon={<FileText className="w-3.5 h-3.5 text-primary" />}
            >
              Ver Fila de Matérias
            </Button>
          </Link>
        }
      />

      {errorMessage && (
        <Alert variant="destructive" onClose={() => setErrorMessage(null)}>
          <div className="space-y-1.5">
            <p>{errorMessage}</p>
            {/Áudio & Vídeo|Supadata|legendas|MP3/i.test(errorMessage) ? (
              <Link
                href="/settings/ai?tab=audio"
                className="inline-flex items-center gap-1 text-xs font-semibold underline underline-offset-2 hover:opacity-80"
              >
                Configurar chave na aba Áudio & Vídeo →
              </Link>
            ) : /Configurações|provedor de IA|Inteligência Artificial|créditos|modelo/i.test(
                errorMessage
              ) ? (
              <Link
                href="/settings/ai?tab=connection"
                className="inline-flex items-center gap-1 text-xs font-semibold underline underline-offset-2 hover:opacity-80"
              >
                Abrir Configurações de IA (Texto) →
              </Link>
            ) : null}
          </div>
        </Alert>
      )}

      {successMessage && (
        <Alert variant="success" onClose={() => setSuccessMessage(null)}>
          {successMessage}
        </Alert>
      )}

      {/* SEÇÃO 1: Nível de Complemento da Matéria */}
      <Card className="p-4 sm:p-6 space-y-4 sm:space-y-5 shadow-xs border border-border">
        <CardHeader className="p-0 border-b border-border pb-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <CardTitle className="text-base sm:text-lg font-bold flex items-center gap-2 text-foreground">
                <Sparkles className="w-4 h-4 text-primary shrink-0" />
                1. Nível de &ldquo;Completar&rdquo; o Texto
              </CardTitle>
              <CardDescription className="text-sm mt-0.5">
                Escolha o quanto a IA preserva ou expande a transcrição/texto.
              </CardDescription>
            </div>
            <Badge variant="purple" size="sm" className="self-start sm:self-auto">
              Ativo: {activeLevelDef.label}
            </Badge>
          </div>
        </CardHeader>

        <CardContent className="p-0 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3">
            {VALID_COMPLETION_LEVELS.map((levelKey) => {
              const def = COMPLETION_LEVEL_DEFINITIONS[levelKey];
              const isSelected = completionLevel === levelKey;

              return (
                <button
                  key={levelKey}
                  type="button"
                  onClick={() => setCompletionLevel(levelKey)}
                  className={`p-3 sm:p-4 rounded-xl border text-left transition-all flex flex-col justify-between space-y-2 sm:space-y-3 cursor-pointer min-h-[96px] ${
                    isSelected
                      ? "bg-primary/5 border-primary shadow-xs ring-1 ring-primary/25"
                      : "bg-surface border-border hover:border-muted-foreground/40"
                  }`}
                >
                  <div className="space-y-1.5 sm:space-y-2 w-full">
                    <div className="flex items-center justify-between gap-1.5">
                      <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                        {getLevelIcon(levelKey)}
                        <span className="font-heading text-xs sm:text-sm font-bold text-foreground truncate">
                          {def.label}
                        </span>
                      </div>
                      {isSelected && (
                        <div className="w-4 h-4 rounded-full bg-primary flex items-center justify-center text-primary-foreground shrink-0">
                          <Check className="w-2.5 h-2.5" />
                        </div>
                      )}
                    </div>

                    <Badge
                      variant={isSelected ? "default" : "outline"}
                      size="sm"
                      className="text-[10px]"
                    >
                      {def.badge}
                    </Badge>

                    <p className="hidden sm:block font-sans text-xs text-foreground/90 leading-relaxed font-medium pt-1">
                      {def.description}
                    </p>
                  </div>

                  <p className="hidden sm:block font-sans text-[11px] text-muted-foreground leading-relaxed border-t border-border/60 pt-2">
                    {def.aiBehaviorSummary}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Resumo compacto no mobile do nível ativo */}
          <div className="sm:hidden p-2.5 rounded-lg bg-surface-muted/50 border border-border text-[11px] text-muted-foreground leading-relaxed">
            <strong className="text-foreground">{activeLevelDef.label}:</strong>{" "}
            {activeLevelDef.description}
          </div>

          {/* Seletor Curto / Médio / Longo quando Modo Resumo estiver ativo */}
          {completionLevel === "SUMMARY" && (
            <div className="p-3.5 sm:p-4 rounded-xl bg-amber-500/5 border border-amber-500/25 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                  <BookOpen className="w-4 h-4 text-amber-500" />
                  Tamanho do Resumo Formatado (Curto, Médio ou Longo)
                </p>
                <span className="text-[11px] text-muted-foreground">
                  Todos entregam HTML estruturado pronto para publicação
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {VALID_SUMMARY_LENGTHS.map((lenKey) => {
                  const sDef = SUMMARY_LENGTH_DEFINITIONS[lenKey];
                  const active = summaryLength === lenKey;
                  return (
                    <button
                      key={lenKey}
                      type="button"
                      onClick={() => setSummaryLength(lenKey)}
                      className={`p-3 rounded-xl border text-left transition-all cursor-pointer space-y-1 ${
                        active
                          ? "bg-surface border-amber-500 ring-1 ring-amber-500/30 shadow-xs"
                          : "bg-surface/70 border-border hover:border-muted-foreground/40"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs sm:text-sm font-bold text-foreground">
                          {sDef.label}
                        </span>
                        <Badge
                          variant={active ? "warning" : "outline"}
                          size="sm"
                          className="text-[10px]"
                        >
                          {sDef.wordRange}
                        </Badge>
                      </div>
                      <p className="text-[11px] text-muted-foreground leading-snug">
                        {sDef.description}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* SEÇÃO 2: Metadados (Título, Site, Categoria) + Fonte de Conteúdo Multimídia */}
      <Card className="p-4 sm:p-6 space-y-4 sm:space-y-5 shadow-xs border border-border">
        <CardHeader className="p-0 border-b border-border pb-3 space-y-4">
          <div>
            <CardTitle className="text-base sm:text-lg font-bold flex items-center gap-2 text-foreground">
              <FileEdit className="w-4 h-4 text-primary shrink-0" />
              2. Título, Destino e Origem do Conteúdo (Texto, Link ou Áudio)
            </CardTitle>
            <CardDescription className="text-sm mt-0.5">
              Defina o título, site e categoria abaixo e em seguida envie texto, link do YouTube/Instagram ou arquivo de áudio MP3.
            </CardDescription>
          </div>

          {/* Metadados e Destino WordPress ANTES da escolha da origem/texto */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 sm:gap-4 p-3.5 rounded-xl bg-surface-muted/35 border border-border">
            <div className="md:col-span-1">
              <FormField label="Título ou Ideia de Título (Opcional)">
                <Input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Deixe vazio para a IA criar..."
                  className="h-11 bg-surface"
                />
              </FormField>
            </div>

            <div>
              <FormField label="Site WordPress Destino">
                <Select
                  value={wordpressSiteId}
                  onChange={(e) => {
                    setWordpressSiteId(e.target.value);
                    setCategoryId("");
                  }}
                  className="h-11 bg-surface"
                >
                  <option value="">-- Selecione um Site --</option>
                  {sites.map((site) => (
                    <option key={site.id} value={site.id}>
                      {site.name} {site.isDefault ? "(Padrão)" : ""}
                    </option>
                  ))}
                </Select>
              </FormField>
            </div>

            <div>
              <FormField label="Categoria no WordPress (Opcional)">
                <Select
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="h-11 bg-surface"
                >
                  <option value="">-- Sugerir automaticamente pela IA --</option>
                  {categories
                    .filter(
                      (cat) =>
                        !wordpressSiteId ||
                        cat.wordpressSiteId === wordpressSiteId
                    )
                    .map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.name}
                      </option>
                    ))}
                </Select>
              </FormField>
            </div>
          </div>

          {/* Segmented Tabs Touch-Friendly (>= 48px height) */}
          <div
            role="tablist"
            aria-label="Origem do conteúdo da matéria"
            className="grid grid-cols-3 gap-2 p-1.5 rounded-xl bg-surface-muted border border-border"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "TEXT"}
              onClick={() => setActiveTab("TEXT")}
              className={`min-h-12 px-2 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 cursor-pointer ${
                activeTab === "TEXT"
                  ? "bg-surface text-primary shadow-sm border border-primary/20"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <FileEdit className="w-4 h-4 shrink-0" />
              <span className="truncate max-w-full">Texto / Pauta</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "LINK"}
              onClick={() => setActiveTab("LINK")}
              className={`min-h-12 px-2 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 cursor-pointer ${
                activeTab === "LINK"
                  ? "bg-surface text-primary shadow-sm border border-primary/20"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Link2 className="w-4 h-4 shrink-0" />
              <span className="truncate max-w-full flex items-center gap-1">
                <span>YouTube / Insta</span>
                {!allowMediaLinks && (
                  <Lock className="w-3 h-3 text-amber-500 shrink-0" />
                )}
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "AUDIO"}
              onClick={() => setActiveTab("AUDIO")}
              className={`min-h-12 px-2 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-all flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-2 cursor-pointer ${
                activeTab === "AUDIO"
                  ? "bg-surface text-primary shadow-sm border border-primary/20"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Music className="w-4 h-4 shrink-0" />
              <span className="truncate max-w-full flex items-center gap-1">
                <span>Áudio MP3 / Voz</span>
                {!allowAudioUpload && (
                  <Lock className="w-3 h-3 text-amber-500 shrink-0" />
                )}
              </span>
            </button>
          </div>
        </CardHeader>

        <CardContent className="p-0 space-y-5">
          {/* Painel da Aba: YouTube / Instagram */}
          {activeTab === "LINK" && !allowMediaLinks && (
            <div className="p-5 rounded-xl bg-amber-500/5 border border-amber-500/25 text-center space-y-3">
              <div className="w-10 h-10 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto border border-amber-500/20">
                <Lock className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-semibold text-foreground">
                  Transcrição de YouTube e Instagram exclusiva de planos superiores
                </p>
                <p className="text-xs text-muted-foreground max-w-md mx-auto">
                  Faça upgrade do seu plano para extrair legendas e transcrever vídeos do YouTube e Reels do Instagram automaticamente.
                </p>
              </div>
              <Link href="/settings/billing/upgrade" className="inline-block">
                <Button
                  type="button"
                  variant="gradient"
                  size="sm"
                  trailingIcon={<ArrowRight className="w-3.5 h-3.5" />}
                >
                  Liberar no Plano
                </Button>
              </Link>
            </div>
          )}

          {activeTab === "LINK" && allowMediaLinks && (
            <div className="p-4 rounded-xl bg-surface-muted/40 border border-border space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
                  <Video className="w-4 h-4 text-rose-500" />
                  <Film className="w-4 h-4 text-pink-500" />
                  <span>Cole o link do vídeo ou publicação pública</span>
                </div>

                {detectedPlatform === "YOUTUBE" && (
                  <Badge variant="danger" size="sm">
                    YouTube detectado
                  </Badge>
                )}
                {detectedPlatform === "INSTAGRAM" && (
                  <Badge variant="purple" size="sm">
                    Instagram detectado
                  </Badge>
                )}
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5">
                <div className="relative flex-1">
                  <Input
                    type="url"
                    inputMode="url"
                    value={mediaUrl}
                    onChange={(e) => setMediaUrl(e.target.value)}
                    placeholder="https://www.youtube.com/watch?v=... ou https://www.instagram.com/reel/..."
                    className="h-12 pr-9 text-sm"
                    disabled={isBusy}
                  />
                  {mediaUrl && (
                    <button
                      type="button"
                      onClick={() => setMediaUrl("")}
                      aria-label="Limpar link"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-muted-foreground hover:text-foreground cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>

                <Button
                  type="button"
                  variant="outline"
                  onClick={handlePasteFromClipboard}
                  disabled={isBusy}
                  className="h-12 sm:w-auto shrink-0"
                  leadingIcon={<ClipboardPaste className="w-4 h-4 text-primary" />}
                >
                  Colar Link
                </Button>
              </div>

              <label className="flex items-center gap-2.5 text-xs text-foreground cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={useVideoCoverAutomatically}
                  onChange={(e) =>
                    setUseVideoCoverAutomatically(e.target.checked)
                  }
                  className="w-4 h-4 rounded-sm accent-primary"
                />
                <span>
                  Aproveitar automaticamente a capa (thumbnail) do vídeo se não houver foto enviada
                </span>
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => handleTranscribeMedia("LINK", false)}
                  isLoading={isTranscribing}
                  disabled={isSubmitting || isSavingDraftOnly}
                  className="h-12 w-full"
                  leadingIcon={<Play className="w-4 h-4 text-primary" />}
                >
                  Extrair e Ler Transcrição
                </Button>

                <Button
                  type="button"
                  variant="gradient"
                  onClick={() => handleTranscribeMedia("LINK", true)}
                  isLoading={isTranscribing || isSubmitting}
                  disabled={isSavingDraftOnly}
                  className="h-12 w-full"
                  leadingIcon={<Zap className="w-4 h-4" />}
                  trailingIcon={<ArrowRight className="w-4 h-4" />}
                >
                  Transcrever e Criar Matéria
                </Button>
              </div>
            </div>
          )}

          {/* Painel da Aba: Áudio MP3 / Gravador de Voz */}
          {activeTab === "AUDIO" && !allowAudioUpload && (
            <div className="p-5 rounded-xl bg-amber-500/5 border border-amber-500/25 text-center space-y-3">
              <div className="w-10 h-10 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto border border-amber-500/20">
                <Lock className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-semibold text-foreground">
                  Transcrição de Áudio MP3 e Gravação de Voz exclusiva de planos superiores
                </p>
                <p className="text-xs text-muted-foreground max-w-md mx-auto">
                  Faça upgrade do seu plano para enviar áudios (.mp3, .m4a, .ogg, .wav) ou gravar diretamente pelo microfone do celular.
                </p>
              </div>
              <Link href="/settings/billing/upgrade" className="inline-block">
                <Button
                  type="button"
                  variant="gradient"
                  size="sm"
                  trailingIcon={<ArrowRight className="w-3.5 h-3.5" />}
                >
                  Liberar no Plano
                </Button>
              </Link>
            </div>
          )}

          {activeTab === "AUDIO" && allowAudioUpload && (
            <div className="p-4 rounded-xl bg-surface-muted/40 border border-border space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-foreground flex items-center gap-2">
                    <Music className="w-4 h-4 text-primary" />
                    Enviar Áudio MP3 ou Gravar pelo Microfone
                  </p>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    Aceita .mp3, .m4a (iPhone/Android), .ogg (WhatsApp), .wav e .webm até {MAX_AUDIO_SIZE_MB} MB.
                  </p>
                </div>
              </div>

              <input
                ref={audioInputRef}
                type="file"
                accept=".mp3,.m4a,.mp4,.ogg,.oga,.opus,.wav,.webm,audio/*"
                onChange={handleAudioFileChange}
                className="hidden"
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => audioInputRef.current?.click()}
                  disabled={isBusy || isRecording}
                  className="h-12 w-full border-dashed border-2"
                  leadingIcon={<Upload className="w-4 h-4 text-primary" />}
                >
                  Escolher Arquivo MP3 / Áudio
                </Button>

                <Button
                  type="button"
                  variant={isRecording ? "destructive" : "secondary"}
                  onClick={handleToggleRecording}
                  disabled={isBusy}
                  className="h-12 w-full"
                  leadingIcon={
                    isRecording ? (
                      <Square className="w-4 h-4 fill-current" />
                    ) : (
                      <Mic className="w-4 h-4 text-rose-500" />
                    )
                  }
                >
                  {isRecording
                    ? `Parar Gravação (${formatDuration(recordingSeconds)})`
                    : "Gravar Voz pelo Microfone"}
                </Button>
              </div>

              {isRecording && (
                <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 flex items-center justify-between text-xs text-rose-600 dark:text-rose-400 font-medium">
                  <span className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-pulse" />
                    Gravando áudio pelo microfone... Fale claramente perto do aparelho.
                  </span>
                  <span className="font-mono font-bold">
                    {formatDuration(recordingSeconds)}
                  </span>
                </div>
              )}

              {audioFile && (
                <div className="p-3 rounded-xl bg-surface border border-border space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <Music className="w-4 h-4 text-primary shrink-0" />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-foreground truncate">
                          {audioFile.name}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          {(audioFile.size / (1024 * 1024)).toFixed(2)} MB
                        </p>
                      </div>
                    </div>

                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setSelectedAudioFile(null)}
                      disabled={isBusy}
                      className="text-rose-500 hover:bg-rose-500/10 shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>

                  {audioPreviewUrl && (
                    <audio
                      controls
                      src={audioPreviewUrl}
                      className="w-full h-10"
                      preload="metadata"
                    />
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => handleTranscribeMedia("AUDIO", false)}
                  isLoading={isTranscribing}
                  disabled={!audioFile || isRecording || isSubmitting || isSavingDraftOnly}
                  className="h-12 w-full"
                  leadingIcon={<FileText className="w-4 h-4 text-primary" />}
                >
                  Transcrever para o Texto
                </Button>

                <Button
                  type="button"
                  variant="gradient"
                  onClick={() => handleTranscribeMedia("AUDIO", true)}
                  isLoading={isTranscribing || isSubmitting}
                  disabled={!audioFile || isRecording || isSavingDraftOnly}
                  className="h-12 w-full"
                  leadingIcon={<Zap className="w-4 h-4" />}
                  trailingIcon={<ArrowRight className="w-4 h-4" />}
                >
                  Transcrever e Criar Matéria
                </Button>
              </div>
            </div>
          )}

          {/* Card de Resumo da Mídia Extraída */}
          {mediaPreview && (
            <div className="p-3.5 rounded-xl bg-primary/5 border border-primary/20 space-y-2.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  {mediaPreview.thumbnailUrl && (
                    <div className="w-20 h-14 rounded-lg overflow-hidden border border-border bg-surface shrink-0">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={mediaPreview.thumbnailUrl}
                        alt={mediaPreview.title || "Capa da mídia"}
                        className="w-full h-full object-cover"
                      />
                    </div>
                  )}
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant="default" size="sm">
                        {mediaPreview.providerUsed}
                      </Badge>
                      {mediaPreview.author && (
                        <span className="text-[11px] text-muted-foreground truncate">
                          {mediaPreview.author}
                        </span>
                      )}
                    </div>
                    {mediaPreview.title && (
                      <p className="text-xs font-semibold text-foreground line-clamp-2">
                        {mediaPreview.title}
                      </p>
                    )}
                  </div>
                </div>

                {mediaPreview.thumbnailUrl && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleUseExtractedCover}
                    className="shrink-0 w-full sm:w-auto"
                    leadingIcon={<ImageIcon className="w-3.5 h-3.5 text-primary" />}
                  >
                    {coverImage?.imageUrl === mediaPreview.thumbnailUrl
                      ? "✓ Capa Aplicada"
                      : "Usar Capa do Vídeo"}
                  </Button>
                )}
              </div>

              {mediaPreview.warning && (
                <p className="text-[11px] text-amber-600 dark:text-amber-400 bg-amber-500/10 border border-amber-500/20 rounded-lg px-2.5 py-1.5">
                  {mediaPreview.warning}
                </p>
              )}
            </div>
          )}

          {/* Campo de Texto Base / Transcrição Editável */}
          {(activeTab === "TEXT" || rawText.trim().length > 0) && (
            <FormField
              label={
                activeTab === "TEXT"
                  ? "Texto / Pedaços de Texto / Pauta / Entrevista"
                  : "Transcrição Extraída (Editável antes de gerar a matéria)"
              }
              required
            >
              <Textarea
                rows={10}
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                placeholder={`Exemplo de uso:\n- Cole suas notas, pauta ou entrevista;\n- Ou use as abas "YouTube / Insta" e "Áudio MP3 / Voz" acima para preencher automaticamente a transcrição aqui.`}
                className="leading-relaxed text-sm"
              />
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-[11px] text-muted-foreground pt-1">
                <span>
                  Modo ativo:{" "}
                  <strong className="text-foreground">
                    {activeLevelDef.label}
                    {completionLevel === "SUMMARY"
                      ? ` (${SUMMARY_LENGTH_DEFINITIONS[summaryLength].label})`
                      : ""}
                  </strong>{" "}
                  — {activeLevelDef.description}
                </span>
                <span className="shrink-0">
                  {rawText.length.toLocaleString("pt-BR")} caracteres
                  {rawText.length > 6500 && completionLevel !== "FORMAT_ONLY"
                    ? " · Chunking Map-Reduce ativo"
                    : ""}
                </span>
              </div>
            </FormField>
          )}
        </CardContent>
      </Card>

      {/* SEÇÃO 3: Fotos e Imagens da Matéria (Upload + Criação por IA) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-6">
        {/* Painel 3A: Enviar Fotos e Imagens (Upload) */}
        <Card className="p-4 sm:p-6 space-y-5 shadow-xs border border-border flex flex-col justify-between">
          <div className="space-y-4">
            <CardHeader className="p-0 border-b border-border pb-3">
              <CardTitle className="text-base sm:text-lg font-bold flex items-center gap-2 text-foreground">
                <Upload className="w-4 h-4 text-primary shrink-0" />
                3. Enviar Fotos e Imagens para a Matéria
              </CardTitle>
              <CardDescription className="text-sm mt-0.5">
                Envie fotos do seu celular ou computador (JPG, PNG ou WEBP) para usar como Capa ou no corpo da matéria.
              </CardDescription>
            </CardHeader>

            {/* Upload de Foto de Capa */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-foreground">
                  Foto de Capa (Mídia Destacada)
                </span>
                <input
                  ref={coverInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleUploadCoverChange}
                  className="hidden"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => coverInputRef.current?.click()}
                  isLoading={isUploadingCover}
                  leadingIcon={<Upload className="w-3.5 h-3.5 text-primary" />}
                >
                  {coverImage ? "Trocar Foto de Capa" : "Enviar Foto de Capa"}
                </Button>
              </div>

              {coverImage ? (
                <div className="p-3 rounded-xl bg-surface-muted/50 border border-border flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-20 h-14 rounded-lg overflow-hidden border border-border bg-surface shrink-0">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={coverImage.imageUrl}
                        alt="Capa enviada"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-foreground truncate">
                        {coverImage.filename}
                      </p>
                      <p className="text-[11px] text-emerald-600 dark:text-emerald-400">
                        ✓ Pronta para capa (processamento Sharp aplicado)
                      </p>
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setCoverImage(null)}
                    className="text-rose-500 hover:bg-rose-500/10 shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </div>
              ) : (
                <div className="p-3 rounded-xl border border-dashed border-border text-center text-[11px] text-muted-foreground">
                  Nenhuma foto de capa enviada manualmente.
                </div>
              )}
            </div>

            {/* Upload de Fotos para o Corpo da Matéria */}
            <div className="space-y-2.5 pt-2 border-t border-border">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-semibold text-foreground block">
                    Fotos no Corpo da Matéria ({bodyPhotos.length})
                  </span>
                  <span className="text-[11px] text-muted-foreground">
                    Distribuídas entre os parágrafos e enviadas ao WordPress.
                  </span>
                </div>
                <input
                  ref={bodyPhotoInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  onChange={handleUploadBodyPhotosChange}
                  className="hidden"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => bodyPhotoInputRef.current?.click()}
                  isLoading={isUploadingBodyPhoto}
                  leadingIcon={<Plus className="w-3.5 h-3.5 text-primary" />}
                >
                  Adicionar Fotos no Texto
                </Button>
              </div>

              {bodyPhotos.length > 0 ? (
                <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                  {bodyPhotos.map((photo, idx) => (
                    <div
                      key={photo.id}
                      className="p-2.5 rounded-xl bg-surface-muted/40 border border-border flex items-center gap-3"
                    >
                      <div className="w-16 h-12 rounded-lg overflow-hidden border border-border bg-surface shrink-0">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={photo.imageUrl}
                          alt={`Foto ${idx + 1}`}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="flex-1 min-w-0 space-y-1">
                        <Input
                          type="text"
                          value={photo.caption}
                          onChange={(e) =>
                            handleUpdateBodyPhotoCaption(
                              photo.id,
                              e.target.value
                            )
                          }
                          placeholder={`Legenda opcional da foto ${idx + 1}...`}
                          className="h-9 text-xs"
                        />
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => handleRemoveBodyPhoto(photo.id)}
                        className="text-rose-500 hover:bg-rose-500/10 shrink-0"
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-3 rounded-xl border border-dashed border-border text-center text-[11px] text-muted-foreground">
                  Nenhuma foto adicionada para o corpo do texto.
                </div>
              )}
            </div>
          </div>
        </Card>

        {/* Painel 3B: Criar Fotos através da Matéria (IA) */}
        <Card className="p-4 sm:p-6 space-y-5 shadow-xs border border-border flex flex-col justify-between">
          <div className="space-y-4">
            <CardHeader className="p-0 border-b border-border pb-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-base sm:text-lg font-bold flex items-center gap-2 text-foreground">
                    <ImageIcon className="w-4 h-4 text-purple-500 shrink-0" />
                    4. Criar Fotos através da Matéria (IA)
                  </CardTitle>
                  <CardDescription className="text-sm mt-0.5">
                    Gere automaticamente uma ilustração ou foto exclusiva lendo o contexto da matéria criada.
                  </CardDescription>
                </div>
                <Badge
                  variant={generateAiImage ? "purple" : "outline"}
                  size="sm"
                  className="shrink-0"
                >
                  {generateAiImage ? "Ativado" : "Opcional"}
                </Badge>
              </div>
            </CardHeader>

            <label
              className={`p-4 rounded-xl border cursor-pointer transition-all flex items-start justify-between gap-3 ${
                generateAiImage
                  ? "bg-purple-500/10 border-purple-500 ring-1 ring-purple-500/25"
                  : "bg-surface border-border hover:border-muted-foreground/40"
              }`}
            >
              <div className="flex items-start gap-3">
                <input
                  type="checkbox"
                  checked={generateAiImage}
                  onChange={(e) => setGenerateAiImage(e.target.checked)}
                  className="mt-1 w-4 h-4 rounded-sm accent-purple-600"
                />
                <div className="space-y-1">
                  <span className="font-heading text-xs font-bold text-foreground block">
                    Criar Foto com IA baseada no conteúdo desta matéria
                  </span>
                  <span className="font-sans text-[11px] text-muted-foreground block leading-relaxed">
                    A IA analisará o título e o texto final da matéria para criar uma imagem inédita.
                  </span>
                </div>
              </div>
              <Sparkles className="w-4 h-4 text-purple-500 shrink-0 mt-0.5" />
            </label>

            {generateAiImage && (
              <div className="space-y-4 pt-1">
                <div className="space-y-2">
                  <span className="text-xs font-semibold text-foreground block">
                    Estilo Visual da Foto Criada
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {(
                      [
                        "REALISTIC",
                        "DRAWING",
                        "CARTOON",
                        "SATIRICAL_CARTOON",
                        "CUSTOM",
                      ] as ImageStyle[]
                    ).map((styleKey) => {
                      const def = IMAGE_STYLE_DEFINITIONS[styleKey];
                      const isSelected = imageStyle === styleKey;

                      return (
                        <button
                          key={styleKey}
                          type="button"
                          onClick={() => setImageStyle(styleKey)}
                          className={`p-2.5 rounded-xl border text-left transition-all flex items-center justify-between gap-2 cursor-pointer min-h-11 ${
                            isSelected
                              ? "bg-purple-500/10 border-purple-500 text-foreground"
                              : "bg-surface border-border hover:border-muted-foreground/40"
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            {getStyleIcon(styleKey)}
                            <span className="text-xs font-semibold truncate">
                              {def.label}
                            </span>
                          </div>
                          {isSelected && (
                            <Check className="w-3.5 h-3.5 text-purple-500 shrink-0" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {imageStyle === "CUSTOM" && (
                  <FormField label="Descreva o Estilo Visual Personalizado">
                    <Input
                      type="text"
                      value={customImageStyle}
                      onChange={(e) => setCustomImageStyle(e.target.value)}
                      placeholder="Ex: fotografia documental em preto e branco, iluminação dramática..."
                    />
                  </FormField>
                )}

                <FormField label="Instrução Específica para a Foto (Opcional)">
                  <Input
                    type="text"
                    value={customImagePrompt}
                    onChange={(e) => setCustomImagePrompt(e.target.value)}
                    placeholder="Deixe vazio para a IA extrair automaticamente da matéria..."
                  />
                </FormField>

                <label className="flex items-center gap-2 text-xs text-foreground cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={insertAiImageInBody}
                    onChange={(e) => setInsertAiImageInBody(e.target.checked)}
                    className="w-4 h-4 rounded-sm accent-purple-600"
                  />
                  <span>
                    Inserir também esta foto criada por IA dentro do corpo da matéria
                  </span>
                </label>
              </div>
            )}
          </div>
        </Card>
      </div>

      {/* Barra de Ação Final (Sticky no Mobile para fácil alcance com o polegar) */}
      <Card className="sticky bottom-3 z-20 p-3.5 sm:p-5 border border-border bg-surface/95 backdrop-blur-md shadow-lg lg:static lg:shadow-xs lg:bg-surface-muted/30 flex flex-col sm:flex-row items-center justify-between gap-3 sm:gap-4">
        <div className="hidden sm:block space-y-0.5 text-left">
          <p className="text-xs font-semibold text-foreground">
            Pronto para gerar a matéria no modo{" "}
            <span className="text-primary">
              {activeLevelDef.label}
              {completionLevel === "SUMMARY"
                ? ` — ${SUMMARY_LENGTH_DEFINITIONS[summaryLength].label}`
                : ""}
            </span>
            ?
          </p>
          <p className="text-[11px] text-muted-foreground">
            Após a criação, você será levado para a tela de Revisão Editorial para publicar no WordPress.
          </p>
        </div>

        <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center gap-2.5 sm:gap-3 w-full sm:w-auto justify-end">
          <Button
            type="button"
            variant="outline"
            size="md"
            className="w-full sm:w-auto"
            onClick={() => createArticleFromPayload({ processWithAi: false })}
            isLoading={isSavingDraftOnly}
            disabled={isSubmitting || isTranscribing}
          >
            Salvar Apenas Rascunho
          </Button>

          <Button
            type="button"
            variant="gradient"
            size="lg"
            className="w-full sm:w-auto"
            onClick={() => createArticleFromPayload({ processWithAi: true })}
            isLoading={isSubmitting}
            disabled={isSavingDraftOnly || isTranscribing}
            leadingIcon={<Sparkles className="w-4 h-4" />}
            trailingIcon={<ArrowRight className="w-4 h-4" />}
          >
            Criar Matéria ({activeLevelDef.label}
            {completionLevel === "SUMMARY"
              ? ` · ${SUMMARY_LENGTH_DEFINITIONS[summaryLength].label}`
              : ""}
            )
          </Button>
        </div>
      </Card>
    </div>
  );
}

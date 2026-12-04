import assert from "node:assert/strict";
import {
  buildImagePrompt,
  extractVisualSceneWithAI,
  resolveEffectivePromptTemplate,
  DEFAULT_IMAGE_PROMPT_TEMPLATE,
  LEGACY_DEFAULT_IMAGE_PROMPT_TEMPLATE,
  IMAGE_STYLE_DEFINITIONS,
} from "../src/lib/images";
import { PollinationsFluxAdapter } from "../src/lib/images/adapters/pollinations-flux";
import { HuggingFaceFluxAdapter } from "../src/lib/images/adapters/huggingface-flux";
import { GoogleImagenAdapter } from "../src/lib/images/adapters/gemini-imagen";
import { AIProvider } from "../src/lib/ai/types";

function createMockTextProvider(
  responder: (systemPrompt: string, userPrompt: string) => Promise<string>
): AIProvider {
  return {
    name: "Mock Text AI",
    model: "mock-model",
    async generateArticle() {
      throw new Error("Not used in image pipeline test");
    },
    async testConnection() {
      return { connected: true, provider: "Mock", model: "mock-model" };
    },
    completePrompt: responder,
  };
}

async function run() {
  console.log("=== Two-Stage Image Prompt Pipeline Tests ===");

  // 1. Stage 1 parses raw JSON and markdown-fenced JSON cleanly
  console.log("1. Testing Stage 1 Visual Scene Director JSON parsing...");
  const natalProvider = createMockTextProvider(async () => {
    return JSON.stringify({
      mainEvent: "a special Christmas concert performance on an outdoor cultural stage",
      mainSubject: "a cheerful young Brazilian girl singing joyfully",
      action: "holding a classic microphone at center stage",
      secondaryElements:
        "uniformed brass band musicians playing trumpets and saxophones behind a glowing Christmas tree",
      setting:
        "an open-air modernist cultural pavilion illuminated by warm golden holiday lights at night",
      mood: "warm, festive, and joyful",
      cameraFraming: "medium wide horizontal shot from audience eye level",
    });
  });

  const natalBrief = await extractVisualSceneWithAI({
    title: "Natal do Bem 2026 encanta público no Centro Cultural Oscar Niemeyer em Goiânia",
    summary:
      "Solista mirim se apresentou com o Corpo Musical do Corpo de Bombeiros Militar durante concerto natalino.",
    content:
      "<p>Famílias e crianças acompanharam a apresentação especial no palco principal.</p>",
    providerOverride: natalProvider,
  });

  assert.equal(natalBrief.source, "ai");
  assert.ok(natalBrief.mainSubject.includes("young Brazilian girl"));
  assert.ok(!natalBrief.mainSubject.includes("Goiânia"));

  const fencedProvider = createMockTextProvider(async () => {
    return [
      "Here is the scene:",
      "```json",
      JSON.stringify({
        mainEvent: "an economic briefing on national industrial investment",
        mainSubject: "an experienced financial analyst in formal attire",
        action: "presenting clean geometric growth charts in a bright boardroom",
        secondaryElements: "a glass conference table and sunlit city skyline",
        setting: "a modern glass-walled executive office overlooking a financial district",
        mood: "professional and forward-looking",
        cameraFraming: "medium horizontal shot across the table",
      }),
      "```",
    ].join("\n");
  });

  const fencedBrief = await extractVisualSceneWithAI({
    title: "Banco Central divulga novos dados de investimento industrial",
    providerOverride: fencedProvider,
  });
  assert.equal(fencedBrief.source, "ai");
  assert.ok(fencedBrief.mainEvent.includes("industrial investment"));
  console.log("   [PASS] Stage 1 raw & fenced JSON parsing verified.");

  // 2. Stage 1 falls back cleanly when completePrompt throws
  console.log("2. Testing Stage 1 fallback when LLM fails...");
  const failingProvider = createMockTextProvider(async () => {
    throw new Error("Simulated provider timeout");
  });

  const fallbackBrief = await extractVisualSceneWithAI({
    title: "Congresso debate novo pacote de investimentos em infraestrutura",
    summary: "Presidente do Senado recebeu ministros em Brasília.",
    providerOverride: failingProvider,
  });
  assert.equal(fallbackBrief.source, "fallback");
  assert.ok(fallbackBrief.mainSubject.length > 0);
  assert.ok(!fallbackBrief.mainSubject.includes("Brasília"));
  console.log("   [PASS] Stage 1 fallback verified.");

  // 3. Stage 2 prompt assembly, length cap, style separation, and no FLUX negative traps
  console.log("3. Testing Stage 2 prompt assembly across styles & articles...");
  const natalCartoonPrompt = await buildImagePrompt({
    title: "Natal do Bem 2026 reúne famílias em concerto natalino",
    summary: "Menina cantora se apresenta com banda militar.",
    style: "CARTOON",
    providerOverride: natalProvider,
  });

  assert.ok(natalCartoonPrompt.length <= 950, `Expected <= 950 chars, got ${natalCartoonPrompt.length}`);
  assert.ok(natalCartoonPrompt.includes("16:9"));
  assert.ok(natalCartoonPrompt.includes(IMAGE_STYLE_DEFINITIONS.CARTOON.promptModifier));
  assert.ok(!/distorted faces|deformed/i.test(natalCartoonPrompt), "Must not include FLUX negative traps");

  const natalRealisticPrompt = await buildImagePrompt({
    title: "Natal do Bem 2026 reúne famílias em concerto natalino",
    style: "REALISTIC",
    providerOverride: natalProvider,
  });
  assert.ok(natalRealisticPrompt.includes(IMAGE_STYLE_DEFINITIONS.REALISTIC.promptModifier));
  assert.notEqual(natalCartoonPrompt, natalRealisticPrompt);

  const customStylePrompt = await buildImagePrompt({
    title: "Nova geração de chips de IA chega ao mercado",
    style: "CUSTOM",
    customStyle: "minimalist Bauhaus geometric editorial art",
    disableAiSceneDirector: true,
  });
  assert.ok(customStylePrompt.includes("minimalist Bauhaus geometric editorial art"));
  assert.ok(customStylePrompt.length <= 950);
  console.log("   [PASS] Stage 2 style separation & length guard verified.");

  // 4. Legacy template auto-upgrade & custom template backwards compatibility
  console.log("4. Testing legacy template upgrade & custom template compatibility...");
  assert.equal(
    resolveEffectivePromptTemplate(LEGACY_DEFAULT_IMAGE_PROMPT_TEMPLATE),
    DEFAULT_IMAGE_PROMPT_TEMPLATE
  );
  assert.equal(resolveEffectivePromptTemplate("   "), DEFAULT_IMAGE_PROMPT_TEMPLATE);

  const customLegacyTemplatePrompt = await buildImagePrompt({
    title: "Seleção brasileira vence campeonato",
    style: "DRAWING",
    promptTemplate:
      "Custom cover for {{title}} featuring {{characters}} at {{scene}}. Style: {{style}}",
    disableAiSceneDirector: true,
  });
  assert.ok(customLegacyTemplatePrompt.includes("Custom cover for"));
  assert.ok(customLegacyTemplatePrompt.includes("soccer player"));
  assert.ok(customLegacyTemplatePrompt.includes(IMAGE_STYLE_DEFINITIONS.DRAWING.promptModifier));
  console.log("   [PASS] Template resolution & legacy variable compatibility verified.");

  // 5. Adapter 16:9 native aspect ratios & Pollinations prompt safety
  console.log("5. Testing 16:9 native dimensions across adapters...");
  const originalFetch = global.fetch;

  try {
    // Pollinations check
    let capturedPollinationsUrl = "";
    global.fetch = async (input: RequestInfo | URL) => {
      capturedPollinationsUrl =
        typeof input === "string"
          ? input
          : input instanceof URL
          ? input.toString()
          : input.url;
      return new Response(Buffer.from("fake-jpg"), {
        status: 200,
        headers: { "Content-Type": "image/jpeg" },
      });
    };

    const pollinations = new PollinationsFluxAdapter();
    const veryLongPrompt = "A ".repeat(600) + "scene";
    await pollinations.generateImage(veryLongPrompt);
    assert.ok(capturedPollinationsUrl.includes("width=1280&height=720"));
    const encodedPromptPart = capturedPollinationsUrl.split("/prompt/")[1].split("?")[0];
    assert.ok(decodeURIComponent(encodedPromptPart).length <= 900);

    // HuggingFace ZeroGPU Space check
    let capturedHfBody: { data?: unknown[] } | null = null;
    global.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      const urlStr =
        typeof input === "string"
          ? input
          : input instanceof URL
          ? input.toString()
          : input.url;
      if (urlStr.includes("/gradio_api/call/infer/")) {
        return new Response(
          `event: complete\ndata: [{"url": "https://black-forest-labs-flux-1-schnell.hf.space/gradio_api/file=/tmp/out.webp"}]\n\n`,
          { status: 200, headers: { "Content-Type": "text/event-stream" } }
        );
      }
      if (urlStr.includes("/gradio_api/call/infer")) {
        capturedHfBody = JSON.parse(String(init?.body || "{}"));
        return new Response(JSON.stringify({ event_id: "evt-1" }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response(Buffer.from("fake-webp"), {
        status: 200,
        headers: { "Content-Type": "image/webp" },
      });
    };

    const hf = new HuggingFaceFluxAdapter("hf_test_token");
    await hf.generateImage("Editorial scene");
    assert.deepEqual(capturedHfBody, {
      data: ["Editorial scene", 0, true, 1280, 720, 4],
    });

    // Google Imagen check
    const capturedGeminiBodies: Array<{ parameters?: { aspectRatio?: string } }> = [];
    global.fetch = async (_input: RequestInfo | URL, init?: RequestInit) => {
      capturedGeminiBodies.push(JSON.parse(String(init?.body || "{}")));
      return new Response(
        JSON.stringify({
          predictions: [{ bytesBase64Encoded: "ZmFrZQ==", mimeType: "image/jpeg" }],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    };

    const gemini = new GoogleImagenAdapter("AIza-test");
    await gemini.generateImage("Editorial scene");
    assert.equal(capturedGeminiBodies[0]?.parameters?.aspectRatio, "16:9");

    console.log("   [PASS] 16:9 dimensions & Pollinations length guard verified across adapters.");
  } finally {
    global.fetch = originalFetch;
  }

  console.log("\n=== ALL TWO-STAGE IMAGE PIPELINE TESTS PASSED ===");
}

run()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("Image pipeline test failed:", err);
    process.exit(1);
  });

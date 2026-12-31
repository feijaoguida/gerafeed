import assert from "node:assert/strict";
import sharp from "sharp";
import {
  stripImageMetadata,
  stripImageMetadataFromDataUri,
} from "../src/lib/imageProcessor";
import {
  buildWordPressMediaMetadata,
  slugifyMediaFilename,
  uploadMediaToWordPressWithUrl,
} from "../src/lib/wordpress";

async function run() {
  console.log("=== WordPress Media Metadata & EXIF Stripping Tests ===");

  // 1. Create a real JPEG with Pollinations-style EXIF ImageDescription JSON payload
  console.log("1. Testing EXIF/IPTC prompt JSON stripping with sharp...");
  const leakedPromptJson = JSON.stringify({
    prompt: "Single horizontal 16:9 editorial scene depicting students walking.",
    originalPrompt: "Single horizontal 16:9 editorial scene depicting students walking.",
    width: 1024,
    height: 576,
    model: "sana",
    trackingData: { actualModel: "sana" },
  });

  const dirtyJpegBuffer = await sharp({
    create: {
      width: 64,
      height: 36,
      channels: 3,
      background: { r: 40, g: 90, b: 140 },
    },
  })
    .withMetadata({
      exif: {
        IFD0: {
          ImageDescription: leakedPromptJson,
        },
      },
    })
    .jpeg({ quality: 90 })
    .toBuffer();

  const dirtyMeta = await sharp(dirtyJpegBuffer).metadata();
  assert.ok(dirtyMeta.exif, "Dirty JPEG fixture must initially contain EXIF metadata");
  assert.ok(
    dirtyJpegBuffer.toString("latin1").includes("Single horizontal"),
    "Dirty JPEG fixture must initially contain the leaked prompt text"
  );

  const stripped = await stripImageMetadata(dirtyJpegBuffer, "image/jpeg");
  const cleanMeta = await sharp(stripped.buffer).metadata();
  assert.equal(cleanMeta.exif, undefined, "Cleaned JPEG must have no EXIF metadata");
  assert.equal(stripped.contentType, "image/jpeg");
  assert.equal(stripped.extension, "jpg");
  const cleanBytesStr = stripped.buffer.toString("latin1");
  assert.ok(!cleanBytesStr.includes("Single horizontal"), "Prompt must be stripped from bytes");
  assert.ok(!cleanBytesStr.includes("trackingData"), "trackingData must be stripped from bytes");
  assert.ok(!cleanBytesStr.includes("sana"), "Model tag must be stripped from bytes");

  // 1b. Data URI stripping
  const dirtyDataUri = `data:image/jpeg;base64,${dirtyJpegBuffer.toString("base64")}`;
  const cleanDataUri = await stripImageMetadataFromDataUri(dirtyDataUri);
  assert.ok(cleanDataUri.startsWith("data:image/jpeg;base64,"));
  const cleanFromUriBuffer = Buffer.from(
    cleanDataUri.replace(/^data:image\/jpeg;base64,/, ""),
    "base64"
  );
  const cleanFromUriMeta = await sharp(cleanFromUriBuffer).metadata();
  assert.equal(cleanFromUriMeta.exif, undefined);
  console.log("   [PASS] EXIF/prompt JSON stripping verified for Buffer & Data URI.");

  // 2. Build editorial & SEO metadata for AI_GENERATED and ORIGINAL images
  console.log("2. Testing buildWordPressMediaMetadata...");
  const aiMeta = buildWordPressMediaMetadata({
    articleTitle: "Nova escola amplia vagas e promete transformar educação na região",
    summary: "Unidade escolar moderna abre 800 novas vagas para estudantes do ensino médio.",
    seoTitle: "Nova escola amplia vagas e transforma educação na região",
    seoDescription: "Unidade escolar moderna abre 800 vagas e fortalece o ensino público regional.",
    seoFocusKeyword: "educação na região",
    portalName: "Portal Goiás News",
    sourceCreditName: "Agência Brasil",
    selectedImage: "AI_GENERATED",
  });

  assert.equal(aiMeta.label, "Imagem ilustrativa");
  assert.equal(aiMeta.portalName, "Portal Goiás News");
  assert.ok(aiMeta.caption?.includes("Imagem ilustrativa"));
  assert.ok(aiMeta.caption?.includes("Portal Goiás News"));
  assert.ok(!aiMeta.caption?.includes("Single horizontal"));
  assert.ok((aiMeta.altText?.length || 0) <= 125);
  assert.ok(aiMeta.altText?.toLowerCase().includes("educação na região"));
  assert.ok(aiMeta.description?.includes("Portal Goiás News"));
  assert.equal(aiMeta.filenameBase, slugifyMediaFilename("educação na região"));

  const rssMeta = buildWordPressMediaMetadata({
    articleTitle: "Prefeitura entrega novo parque urbano no centro da cidade",
    portalName: "Diário Local",
    sourceCreditName: "Secretaria de Comunicação",
    selectedImage: "ORIGINAL",
  });
  assert.equal(rssMeta.label, "Foto: Secretaria de Comunicação");
  assert.ok(rssMeta.caption?.includes("Foto: Secretaria de Comunicação"));
  assert.ok(rssMeta.caption?.includes("Diário Local"));
  console.log("   [PASS] Editorial label, portal name, caption & SEO metadata verified.");

  // 3. uploadMediaToWordPressWithUrl strips EXIF and sends clean WordPress media metadata
  console.log("3. Testing uploadMediaToWordPressWithUrl upload + WP metadata POST...");
  const originalFetch = global.fetch;
  const requests: Array<{
    url: string;
    headers: Record<string, string>;
    body: unknown;
  }> = [];

  global.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const urlStr =
      typeof input === "string"
        ? input
        : input instanceof URL
        ? input.toString()
        : input.url;

    const headerRecord: Record<string, string> = {};
    if (init?.headers && typeof init.headers === "object") {
      for (const [k, v] of Object.entries(init.headers as Record<string, string>)) {
        headerRecord[k] = v;
      }
    }

    requests.push({
      url: urlStr,
      headers: headerRecord,
      body: init?.body,
    });

    if (urlStr.endsWith("/wp-json/wp/v2/media")) {
      return new Response(
        JSON.stringify({
          id: 999,
          source_url: "https://example.com/wp-content/uploads/educacao-na-regiao.jpg",
        }),
        { status: 201, headers: { "Content-Type": "application/json" } }
      );
    }

    if (urlStr.endsWith("/wp-json/wp/v2/media/999")) {
      return new Response(JSON.stringify({ id: 999 }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    return originalFetch(input, init);
  };

  try {
    const uploaded = await uploadMediaToWordPressWithUrl(
      {
        url: "https://example.com",
        username: "editor",
        applicationPassword: "app-password",
      },
      dirtyDataUri,
      "art-123",
      "",
      aiMeta
    );

    assert.equal(uploaded?.id, 999);
    assert.equal(requests.length, 2);

    // Request 1: binary upload (compressed to WebP, EXIF stripped)
    const req1 = requests[0];
    assert.equal(req1.url, "https://example.com/wp-json/wp/v2/media");
    assert.equal(
      req1.headers["Content-Disposition"],
      `attachment; filename="${aiMeta.filenameBase}.webp"`
    );
    assert.equal(req1.headers["Content-Type"], "image/webp");
    const uploadedBytes = Buffer.from(req1.body as Uint8Array);
    const uploadedMeta = await sharp(uploadedBytes).metadata();
    assert.equal(uploadedMeta.exif, undefined, "Uploaded bytes must have zero EXIF metadata");
    assert.ok(!uploadedBytes.toString("latin1").includes("Single horizontal"));

    // Request 2: metadata POST
    const req2 = requests[1];
    assert.equal(req2.url, "https://example.com/wp-json/wp/v2/media/999");
    const jsonPayload = JSON.parse(String(req2.body)) as Record<string, string>;
    assert.equal(jsonPayload.title, aiMeta.title);
    assert.equal(jsonPayload.alt_text, aiMeta.altText);
    assert.equal(jsonPayload.caption, aiMeta.caption);
    assert.equal(jsonPayload.description, aiMeta.description);

    console.log("   [PASS] WordPress binary upload & SEO/caption metadata update verified.");
  } finally {
    global.fetch = originalFetch;
  }

  // 4. Unconditional WebP -> JPEG fallback (generic 403/415 error without "webp" keyword)
  console.log("4. Testing unconditional WebP -> JPEG fallback on generic error...");
  const fallbackRequests: Array<{ url: string; contentType: string; disposition: string }> = [];
  global.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const urlStr =
      typeof input === "string"
        ? input
        : input instanceof URL
        ? input.toString()
        : input.url;

    const headerMap = new Map<string, string>();
    if (init?.headers && typeof init.headers === "object") {
      for (const [k, v] of Object.entries(init.headers as Record<string, string>)) {
        headerMap.set(k.toLowerCase(), v);
      }
    }

    if (urlStr.endsWith("/wp-json/wp/v2/media")) {
      const contentType = headerMap.get("content-type") || "";
      const disposition = headerMap.get("content-disposition") || "";
      fallbackRequests.push({ url: urlStr, contentType, disposition });

      if (contentType === "image/webp") {
        return new Response(
          JSON.stringify({ code: "forbidden", message: "Acesso recusado pelo firewall." }),
          { status: 403, headers: { "Content-Type": "application/json" } }
        );
      }

      if (contentType === "image/jpeg") {
        return new Response(
          JSON.stringify({
            id: 1001,
            source_url: "https://example.com/wp-content/uploads/fallback-jpeg.jpg",
          }),
          { status: 201, headers: { "Content-Type": "application/json" } }
        );
      }
    }

    if (urlStr.endsWith("/wp-json/wp/v2/media/1001")) {
      return new Response(JSON.stringify({ id: 1001 }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    return originalFetch(input, init);
  };

  try {
    const uploaded = await uploadMediaToWordPressWithUrl(
      {
        url: "https://example.com",
        username: "editor",
        applicationPassword: "app-password",
      },
      dirtyDataUri,
      "art-fallback-jpeg",
      "",
      aiMeta
    );

    assert.equal(uploaded?.id, 1001);
    assert.equal(fallbackRequests.length, 2);
    assert.equal(fallbackRequests[0].contentType, "image/webp");
    assert.equal(fallbackRequests[1].contentType, "image/jpeg");
    assert.ok(fallbackRequests[1].disposition.endsWith('.jpg"'));
    console.log("   [PASS] Unconditional WebP -> JPEG fallback verified.");
  } finally {
    global.fetch = originalFetch;
  }

  // 5. multipart/form-data fallback when both binary uploads fail (406/403)
  console.log("5. Testing multipart/form-data fallback when binary uploads fail...");
  const multipartAttempts: Array<{ isFormData: boolean; contentTypeHeader: string | undefined }> = [];
  global.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const urlStr =
      typeof input === "string"
        ? input
        : input instanceof URL
        ? input.toString()
        : input.url;

    const headerMap = new Map<string, string>();
    if (init?.headers && typeof init.headers === "object") {
      for (const [k, v] of Object.entries(init.headers as Record<string, string>)) {
        headerMap.set(k.toLowerCase(), v);
      }
    }

    if (urlStr.endsWith("/wp-json/wp/v2/media")) {
      const isFormData = init?.body instanceof FormData;
      multipartAttempts.push({
        isFormData,
        contentTypeHeader: headerMap.get("content-type"),
      });

      if (!isFormData) {
        return new Response(
          JSON.stringify({ message: "Not Acceptable" }),
          { status: 406, headers: { "Content-Type": "application/json" } }
        );
      }

      const fileField = (init.body as FormData).get("file");
      assert.ok(fileField instanceof Blob, "multipart fallback must include 'file' Blob field");
      return new Response(
        JSON.stringify({
          id: 1002,
          source_url: "https://example.com/wp-content/uploads/fallback-multipart.jpg",
        }),
        { status: 201, headers: { "Content-Type": "application/json" } }
      );
    }

    if (urlStr.endsWith("/wp-json/wp/v2/media/1002")) {
      return new Response(JSON.stringify({ id: 1002 }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }

    return originalFetch(input, init);
  };

  try {
    const uploaded = await uploadMediaToWordPressWithUrl(
      {
        url: "https://example.com",
        username: "editor",
        applicationPassword: "app-password",
      },
      dirtyDataUri,
      "art-fallback-multipart",
      "",
      aiMeta
    );

    assert.equal(uploaded?.id, 1002);
    assert.equal(multipartAttempts.length, 3);
    assert.equal(multipartAttempts[0].contentTypeHeader, "image/webp");
    assert.equal(multipartAttempts[1].contentTypeHeader, "image/jpeg");
    assert.equal(multipartAttempts[2].isFormData, true);
    assert.equal(multipartAttempts[2].contentTypeHeader, undefined);
    console.log("   [PASS] multipart/form-data fallback verified.");
  } finally {
    global.fetch = originalFetch;
  }

  console.log("\n=== ALL WORDPRESS MEDIA METADATA TESTS PASSED ===");
}

run()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("WordPress media metadata test failed:", err);
    process.exit(1);
  });

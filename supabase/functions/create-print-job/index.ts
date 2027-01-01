import { createClient } from "npm:@supabase/supabase-js@2";
import { PDFDocument } from "https://esm.sh/pdf-lib@1.17.1";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const BUCKET = "easy-print-private";
const MAX_FILE_BYTES = 10 * 1024 * 1024;
const MAX_FILES = 10;
const MAX_PDF_PAGES = 200;
const ALLOWED_ORIGINS = new Set([
  "https://easy-print-ten.vercel.app",
  "http://localhost:5500",
  "http://127.0.0.1:5500",
]);

const corsHeaders = (origin: string | null) => ({
  "Access-Control-Allow-Origin": origin && ALLOWED_ORIGINS.has(origin)
    ? origin
    : "https://easy-print-ten.vercel.app",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
});

const json = (status: number, body: Record<string, unknown>, origin: string | null) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(origin), "Content-Type": "application/json", "Cache-Control": "no-store" },
  });

const sha256 = async (value: string | Uint8Array) => {
  const bytes = typeof value === "string" ? new TextEncoder().encode(value) : value;
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
};

const randomSecret = () => {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
};

function detectMime(bytes: Uint8Array): string | null {
  if (bytes.length >= 5 && new TextDecoder().decode(bytes.slice(0, 5)) === "%PDF-") return "application/pdf";
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes.length >= 8 && [137, 80, 78, 71, 13, 10, 26, 10].every((v, i) => bytes[i] === v)) return "image/png";
  return null;
}

function safeFileName(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 100) || "upload";
}

Deno.serve(async (req) => {
  const origin = req.headers.get("origin");
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders(origin) });
  }
  if (req.method !== "POST") return json(405, { error: "Method not allowed." }, origin);
  if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
    return json(503, { error: "Secure upload service is not configured." }, origin);
  }

  const contentLength = Number(req.headers.get("content-length") || "0");
  if (contentLength > 105 * 1024 * 1024) {
    return json(413, { error: "The total upload is too large." }, origin);
  }

  const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  try {
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
      || req.headers.get("cf-connecting-ip")
      || "unknown";
    const ipHash = await sha256(ip);
    const { data: allowed, error: rateError } = await supabase.rpc("consume_upload_rate_limit", {
      p_ip_hash: ipHash,
    });
    if (rateError) {
      return json(503, { error: "The secure upload service is temporarily unavailable." }, origin);
    }
    if (allowed !== true) {
      return json(429, { error: "Too many attempts. Please wait 10 minutes and try again." }, origin);
    }

    const form = await req.formData();
    const shopCode = String(form.get("shopCode") || "");
    const serviceType = String(form.get("serviceType") || "");
    const colorMode = String(form.get("colorMode") || "bw");
    const duplexMode = String(form.get("duplexMode") || "simplex");
    const paperSize = String(form.get("paperSize") || "A4");
    const copies = Number(form.get("copies") || 1);

    if (!shopCode || shopCode.length < 12 || shopCode.length > 128) {
      return json(400, { error: "Enter the valid shop code shown by the shop." }, origin);
    }
    const { data: codeValid, error: codeError } = await supabase.rpc("verify_shop_code", {
      p_code: shopCode,
    });
    if (codeError) {
      return json(503, { error: "The secure upload service is temporarily unavailable." }, origin);
    }
    if (codeValid !== true) {
      return json(403, { error: "The shop code is incorrect or the shop is not accepting requests." }, origin);
    }

    if (!["document_photo", "citizenship_paper"].includes(serviceType)) {
      return json(409, { error: "ID-card processing is not enabled yet. Please ask the shop for assistance." }, origin);
    }
    if (!["bw", "color"].includes(colorMode)) {
      return json(400, { error: "Choose a valid print color." }, origin);
    }
    if (!["simplex", "manual_duplex"].includes(duplexMode)) {
      return json(400, { error: "Choose a valid print-side option." }, origin);
    }
    if (!["A4", "A5", "4x6"].includes(paperSize) || (serviceType === "citizenship_paper" && paperSize !== "A4")) {
      return json(400, { error: "Choose a supported paper size." }, origin);
    }
    if (!Number.isInteger(copies) || copies < 1 || copies > 20) {
      return json(400, { error: "Copies must be between 1 and 20." }, origin);
    }

    const uploaded = form.getAll("files").filter((item): item is File => item instanceof File && item.size > 0);
    if (uploaded.length < 1 || uploaded.length > MAX_FILES) {
      return json(400, { error: "Choose between 1 and 10 files." }, origin);
    }
    if (serviceType === "citizenship_paper" && uploaded.length !== 1) {
      return json(400, { error: "Upload one citizenship paper file at a time." }, origin);
    }

    const prepared: Array<{ file: File; bytes: Uint8Array; mime: string; pages: number }> = [];
    let totalPages = 0;
    for (const file of uploaded) {
      if (file.size > MAX_FILE_BYTES) {
        return json(413, { error: "Each file must be 10 MB or smaller." }, origin);
      }
      const bytes = new Uint8Array(await file.arrayBuffer());
      const actualMime = detectMime(bytes);
      if (!actualMime || actualMime !== file.type) {
        return json(400, { error: "A file has an unsupported or mismatched file type." }, origin);
      }
      let pages = 1;
      if (actualMime === "application/pdf") {
        try {
          const pdf = await PDFDocument.load(bytes, { updateMetadata: false });
          pages = pdf.getPageCount();
          if (pages < 1 || pages > MAX_PDF_PAGES) throw new Error("page_limit");
        } catch {
          return json(400, { error: "A PDF is invalid, encrypted, or has more than 200 pages." }, origin);
        }
      }
      totalPages += pages;
      prepared.push({ file, bytes, mime: actualMime, pages });
    }
    if (totalPages > MAX_PDF_PAGES) {
      return json(400, { error: "A request cannot exceed 200 pages in total." }, origin);
    }

    const { data: settings, error: settingsError } = await supabase
      .from("shop_settings")
      .select("bw_rate,color_rate,citizenship_rate,is_accepting_jobs")
      .eq("id", 1)
      .single();
    if (settingsError || !settings || settings.is_accepting_jobs !== true) {
      return json(503, { error: "The shop is not accepting online print requests right now." }, origin);
    }
    const rate = serviceType === "citizenship_paper"
      ? Number(settings.citizenship_rate)
      : Number(colorMode === "color" ? settings.color_rate : settings.bw_rate);
    if (!Number.isFinite(rate) || rate < 0) {
      return json(503, { error: "The shop's print rates are not configured." }, origin);
    }
    const totalPrice = Math.round(rate * totalPages * copies * 100) / 100;
    const jobId = crypto.randomUUID();
    const trackingSecret = randomSecret();
    const tokenHash = await sha256(trackingSecret);
    const { error: jobError } = await supabase.from("print_jobs").insert({
      id: jobId,
      customer_token_hash: tokenHash,
      service_type: serviceType,
      color_mode: colorMode,
      duplex_mode: duplexMode,
      paper_size: paperSize,
      copies,
      page_count: totalPages,
      rate_per_side: rate,
      total_price: totalPrice,
      status: "pending",
      expires_at: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    });
    if (jobError) {
      return json(500, { error: "The request could not be saved. Please try again." }, origin);
    }

    const uploadedPaths: string[] = [];
    const fileRows = [];
    try {
      for (const item of prepared) {
        const fileId = crypto.randomUUID();
        const ext = item.mime === "application/pdf" ? "pdf" : item.mime === "image/jpeg" ? "jpg" : "png";
        const path = `${jobId}/${fileId}.${ext}`;
        const { error: storageError } = await supabase.storage.from(BUCKET).upload(path, item.bytes, {
          contentType: item.mime,
          upsert: false,
        });
        if (storageError) throw storageError;
        uploadedPaths.push(path);
        fileRows.push({
          job_id: jobId,
          storage_path: path,
          file_role: serviceType === "citizenship_paper" ? "citizenship" : (item.mime.startsWith("image/") ? "photo" : "document"),
          original_name: safeFileName(item.file.name),
          mime_type: item.mime,
          size_bytes: item.file.size,
          page_count: item.pages,
        });
      }
      const { error: filesError } = await supabase.from("job_files").insert(fileRows);
      if (filesError) throw filesError;
      await supabase.from("job_events").insert({
        job_id: jobId,
        actor_type: "customer",
        event_type: "submitted",
        safe_message: "Customer submitted a print request.",
      });
    } catch {
      if (uploadedPaths.length) await supabase.storage.from(BUCKET).remove(uploadedPaths);
      await supabase.from("print_jobs").delete().eq("id", jobId);
      return json(500, { error: "The upload could not be completed. No print request was created." }, origin);
    }

    return json(201, {
      jobToken: `${jobId}.${trackingSecret}`,
      status: "pending",
      statusMessage: "Your request is waiting for shop approval.",
      pageCount: totalPages,
      copies,
      totalPrice,
      currency: "NPR",
    }, origin);
  } catch {
    return json(400, { error: "The request could not be processed. Check the form and try again." }, origin);
  }
});

import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "https://arlyxshop.github.io",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { ...corsHeaders, "Content-Type": "application/json" },
});
const read16 = (v: DataView, o: number) => v.getUint16(o, true);
const read32 = (v: DataView, o: number) => v.getUint32(o, true);

function inspectZip(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const min = Math.max(0, bytes.length - 65557);
  let eocd = -1;
  for (let i = bytes.length - 22; i >= min; i--) {
    if (read32(view, i) === 0x06054b50) {
      const commentLength = read16(view, i + 20);
      if (i + 22 + commentLength === bytes.length) { eocd = i; break; }
    }
  }
  if (eocd < 0) throw new Error("ZIP end record not found or invalid");
  const disk = read16(view, eocd + 4);
  const centralDisk = read16(view, eocd + 6);
  const entriesOnDisk = read16(view, eocd + 8);
  const entries = read16(view, eocd + 10);
  const centralSize = read32(view, eocd + 12);
  const centralOffset = read32(view, eocd + 16);
  if (disk !== 0 || centralDisk !== 0 || entriesOnDisk !== entries) throw new Error("Multi-disk ZIP archives are not accepted");
  if (entries === 0xffff || centralSize === 0xffffffff || centralOffset === 0xffffffff) throw new Error("ZIP64 archives are not accepted by this screening version");
  if (entries < 1 || entries > 3000) throw new Error("Archive contains an unsupported number of entries");
  if (centralOffset + centralSize > eocd || centralOffset + centralSize < centralOffset) throw new Error("Invalid central directory bounds");

  let offset = centralOffset;
  let totalUncompressed = 0;
  let totalCompressed = 0;
  const flagged: string[] = [];
  const executable = /\.(exe|dll|so|dylib|bat|cmd|ps1|msi|scr|com|vbs|hta)$/i;
  for (let i = 0; i < entries; i++) {
    if (offset + 46 > centralOffset + centralSize || read32(view, offset) !== 0x02014b50) throw new Error("Invalid ZIP central directory entry");
    const madeBy = read16(view, offset + 4);
    const flags = read16(view, offset + 8);
    const method = read16(view, offset + 10);
    const compressed = read32(view, offset + 20);
    const uncompressed = read32(view, offset + 24);
    const nameLength = read16(view, offset + 28);
    const extraLength = read16(view, offset + 30);
    const commentLength = read16(view, offset + 32);
    const diskStart = read16(view, offset + 34);
    const externalAttrs = read32(view, offset + 38);
    const end = offset + 46 + nameLength + extraLength + commentLength;
    if (end > centralOffset + centralSize) throw new Error("Truncated ZIP entry");
    if (diskStart !== 0) throw new Error("Split ZIP entries are not accepted");
    if ((flags & 1) !== 0) throw new Error("Encrypted ZIP entries are not accepted");
    if (method !== 0 && method !== 8) throw new Error("Unsupported ZIP compression method");
    if (compressed === 0xffffffff || uncompressed === 0xffffffff) throw new Error("ZIP64 entry is not accepted");
    const nameBytes = bytes.subarray(offset + 46, offset + 46 + nameLength);
    const name = new TextDecoder("utf-8", { fatal: false }).decode(nameBytes);
    const normalized = name.replaceAll("\\", "/");
    if (!name || name.includes("\0") || normalized.startsWith("/") || /^[a-zA-Z]:/.test(normalized) ||
      normalized.split("/").some((part) => part === "..")) {
      throw new Error("Archive contains an unsafe file path");
    }
    const unixMade = (madeBy >> 8) === 3 || (madeBy >> 8) === 19;
    const unixMode = externalAttrs >>> 16;
    if (unixMade && (unixMode & 0xf000) === 0xa000) throw new Error("Symbolic links are not accepted");
    if (executable.test(normalized) && !normalized.endsWith("/")) flagged.push(normalized.slice(0, 180));
    totalUncompressed += uncompressed;
    totalCompressed += compressed;
    if (totalUncompressed > 500 * 1024 * 1024) throw new Error("Expanded archive exceeds the 500 MiB screening limit");
    if (uncompressed > 0 && (compressed === 0 || uncompressed / compressed > 200)) throw new Error("Archive contains a suspicious compression ratio");
    offset = end;
  }
  if (offset !== centralOffset + centralSize) throw new Error("Central directory size mismatch");
  if (totalUncompressed > 0 && (totalCompressed === 0 || totalUncompressed / totalCompressed > 100)) throw new Error("Archive total compression ratio is suspicious");
  return {
    entries,
    compressed_bytes: totalCompressed,
    uncompressed_bytes: totalUncompressed,
    executable_candidates: flagged,
    screening: "zip_structure_only",
    antivirus_scan: false,
  };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  try {
    const authHeader = req.headers.get("Authorization") || "";
    if (!authHeader.startsWith("Bearer ")) return json({ error: "Authentication required" }, 401);
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const secretJson = Deno.env.get("SUPABASE_SECRET_KEYS");
    if (!supabaseUrl || !secretJson) return json({ error: "Server configuration unavailable" }, 500);
    const secretKeys = JSON.parse(secretJson);
    const serviceKey = secretKeys.default;
    if (!serviceKey) return json({ error: "Server configuration unavailable" }, 500);
    const userClient = createClient(supabaseUrl, Deno.env.get("SUPABASE_ANON_KEY") || "", {
      global: { headers: { Authorization: authHeader } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: authData, error: authError } = await userClient.auth.getUser();
    const user = authData?.user;
    if (authError || !user || user.is_anonymous) return json({ error: "Authenticated account required" }, 401);

    const adminClient = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const body = await req.json();
    const productId = String(body?.product_id || "");
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(productId)) return json({ error: "Invalid product_id" }, 400);

    const [{ data: product, error: productError }, { data: adminRow }] = await Promise.all([
      adminClient.from("marketplace_products").select("id,creator_id,zip_path,withdrawn_at,archive_check_status").eq("id", productId).maybeSingle(),
      adminClient.from("marketplace_admins").select("user_id").eq("user_id", user.id).maybeSingle(),
    ]);
    if (productError) throw productError;
    if (!product) return json({ error: "Product not found" }, 404);
    if (product.creator_id !== user.id && !adminRow) return json({ error: "Not authorized" }, 403);
    if (product.withdrawn_at) return json({ error: "Withdrawn products cannot be screened or republished" }, 409);
    if (!product.zip_path || !product.zip_path.startsWith(product.creator_id + "/")) return json({ error: "Invalid archive path" }, 422);

    const { data: blob, error: downloadError } = await adminClient.storage.from("marketplace-private").download(product.zip_path);
    if (downloadError || !blob) throw new Error("Unable to retrieve product archive");
    if (blob.size > 100 * 1024 * 1024) throw new Error("Archive exceeds storage limit");
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const digest = await crypto.subtle.digest("SHA-256", bytes);
    const sha256 = Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");

    let report: Record<string, unknown>;
    let status: "passed" | "failed" = "passed";
    try {
      report = inspectZip(bytes);
    } catch (err) {
      status = "failed";
      report = { screening: "zip_structure_only", antivirus_scan: false, reason: err instanceof Error ? err.message : "Archive validation failed" };
    }
    if (status === "passed" && Array.isArray(report.executable_candidates) && report.executable_candidates.length) {
      status = "failed";
      report = { ...report, reason: "Potential executable files require manual security review" };
    }
    const { error: updateError } = await adminClient.from("marketplace_products").update({
      archive_check_status: status,
      archive_check_report: report,
      archive_sha256: sha256,
      archive_checked_at: new Date().toISOString(),
      security_reviewed_at: null,
      security_reviewed_by: null,
      moderation_status: "pending",
      moderation_note: status === "passed" ? "Contrôle structurel ZIP réussi — antivirus non effectué" : "Archive refusée par le contrôle structurel",
      moderation_reviewed_at: null,
      moderation_reviewed_by: null,
    }).eq("id", productId);
    if (updateError) throw updateError;
    return json({ product_id: productId, archive_check_status: status, archive_sha256: sha256, report });
  } catch (err) {
    console.error("screen-product-archive failed", err);
    return json({ error: err instanceof Error ? err.message : "Archive screening failed" }, 400);
  }
});

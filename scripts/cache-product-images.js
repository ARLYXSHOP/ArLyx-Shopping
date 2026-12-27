const fs = require('node:fs');
const path = require('node:path');
const products = JSON.parse(fs.readFileSync('products.json', 'utf8'));
const dir = 'assets/product-images';
fs.mkdirSync(dir, { recursive: true });
const concurrency = 8, timeoutMs = 25000, maxBytes = 8 * 1024 * 1024;
let cursor = 0, saved = 0, failed = [];
const slug = (s, i) => String(s || 'product').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 70) || ('product-' + (i + 1));
function extension(type) {
  if (type.includes('image/jpeg')) return '.jpg';
  if (type.includes('image/png')) return '.png';
  if (type.includes('image/webp')) return '.webp';
  if (type.includes('image/gif')) return '.gif';
  if (type.includes('image/avif')) return '.avif';
  if (type.includes('image/svg+xml')) return '.svg';
  return null;
}
async function cacheOne(p, i) {
  const old = String(p.image || '');
  if (!old) { failed.push({ title: p.title, reason: 'missing image URL' }); return; }
  if (/^(?:\.\/)?assets\/product-images\//.test(old)) {
    if (fs.existsSync(path.join('.', old.replace(/^\.\//, '')))) return;
    failed.push({ title: p.title, reason: 'local cached image missing', old });
    return;
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(old, {
      redirect: 'follow',
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; ARLYXSHOP-ImageCache/1.0)', 'Accept': 'image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8' },
      signal: controller.signal
    });
    const type = (res.headers.get('content-type') || '').split(';')[0].toLowerCase();
    const ext = extension(type);
    if (!res.ok || !ext) throw new Error('HTTP ' + res.status + ' content-type=' + type);
    const bytes = Buffer.from(await res.arrayBuffer());
    if (!bytes.length || bytes.length > maxBytes) throw new Error('invalid image size ' + bytes.length);
    const name = String(i + 1).padStart(3, '0') + '-' + slug(p.title, i) + ext;
    fs.writeFileSync(path.join(dir, name), bytes);
    p.image = './' + dir + '/' + name;
    p.imageSource = p.imageSource || old;
    p.imageCachedAt = new Date().toISOString();
    saved++;
  } catch (e) {
    failed.push({ title: p.title, reason: String(e.message || e), old });
  } finally { clearTimeout(timer); }
}
async function worker() {
  while (true) {
    const i = cursor++;
    if (i >= products.length) return;
    await cacheOne(products[i], i);
    console.log('Image cache ' + (i + 1) + '/' + products.length);
  }
}
(async () => {
  await Promise.all(Array.from({ length: concurrency }, worker));
  fs.writeFileSync('products.json', JSON.stringify(products, null, 2) + '\n');
  fs.writeFileSync('image-cache-report.json', JSON.stringify({
    generatedAt: new Date().toISOString(), total: products.length, cached: saved,
    local: products.filter(p => String(p.image || '').startsWith('./assets/product-images/')).length,
    failed
  }, null, 2) + '\n');
  console.log('IMAGE_CACHE_RESULT ' + JSON.stringify({ total: products.length, cached: saved, failed: failed.length, failedProducts: failed }));
  if (failed.length) process.exitCode = 1;
})().catch(e => { console.error(e); process.exit(1); });

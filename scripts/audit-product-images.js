const fs = require('node:fs');

const products = JSON.parse(fs.readFileSync('products.json', 'utf8'));
const base = 'https://arlyxshop.github.io/ArLyx-Shopping/';
const concurrency = 10;
const timeoutMs = 15000;
const results = new Array(products.length);
let cursor = 0;

async function checkImage(product, index) {
  const value = product.image;
  if (!value) return { index: index + 1, title: product.title, status: 'missing-url', image: null };
  if (/^(?:\.\/)?assets\/product-images\//.test(String(value))) {
    const localPath = String(value).replace(/^\.\//, '');
    if (!fs.existsSync(localPath)) return { index: index + 1, title: product.title, status: 'missing-local-file', image: value };
    const stat = fs.statSync(localPath);
    return { index: index + 1, title: product.title, status: stat.size > 0 ? 'ok-local' : 'empty-local-file', bytes: stat.size, image: value };
  }
  let url;
  try { url = new URL(value); } catch {
    return { index: index + 1, title: product.title, status: 'invalid-url', image: value };
  }
  if (!/^https?:$/.test(url.protocol)) {
    return { index: index + 1, title: product.title, status: 'invalid-protocol', image: value };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      method: 'GET',
      redirect: 'follow',
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; ARLYXSHOP-ImageAudit/1.0)',
        'Range': 'bytes=0-1023',
        'Accept': 'image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8'
      },
      signal: controller.signal
    });
    const type = (response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    let status = 'ok';
    if (response.status === 403 || response.status === 429) status = 'blocked';
    else if (!response.ok) status = 'http-error';
    else if (!type.startsWith('image/')) status = 'not-image';
    return {
      index: index + 1,
      title: product.title,
      status,
      httpStatus: response.status,
      contentType: type,
      finalUrl: response.url,
      image: value
    };
  } catch (error) {
    return {
      index: index + 1,
      title: product.title,
      status: error.name === 'AbortError' ? 'timeout' : 'network-error',
      error: String(error.message || error),
      image: value
    };
  } finally {
    clearTimeout(timer);
  }
}

async function worker() {
  while (true) {
    const index = cursor++;
    if (index >= products.length) return;
    results[index] = await checkImage(products[index], index);
    console.log('Checked ' + (index + 1) + '/' + products.length + ': ' + results[index].status);
  }
}
(async () => {
  await Promise.all(Array.from({ length: concurrency }, worker));
  const counts = {};
  for (const result of results) counts[result.status] = (counts[result.status] || 0) + 1;
  const report = {
    checkedAt: new Date().toISOString(),
    total: products.length,
    counts,
    unavailable: results.filter(x => ['missing-url', 'invalid-url', 'invalid-protocol', 'http-error', 'not-image', 'timeout', 'network-error'].includes(x.status)),
    blocked: results.filter(x => x.status === 'blocked'),
    results
  };
  fs.writeFileSync('image-audit.json', JSON.stringify(report, null, 2) + '\n');
  console.log('IMAGE_AUDIT_SUMMARY ' + JSON.stringify({ total: report.total, counts, unavailable: report.unavailable.length, blocked: report.blocked.length }));
})().catch(error => { console.error(error); process.exit(1); });

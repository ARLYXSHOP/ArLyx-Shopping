const fs = require('node:fs');
const path = require('node:path');
const products = JSON.parse(fs.readFileSync('products.json', 'utf8'));
const outDir = 'product-pages';
fs.mkdirSync(outDir, { recursive: true });
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const slugify = value => String(value || '').normalize('NFD').replace(/[\\u0300-\\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'');
const base = 'https://arlyxshop.github.io/ArLyx-Shopping/';
const used = new Set();
let created = 0;
for (const p of products) {
  if (!p || !p.title) continue;
  const identity = String(p.asin || p.model || p.title).trim();
  const slug = slugify(identity);
  if (!slug || used.has(slug)) continue;
  used.add(slug);
  const url = base + 'product-pages/' + encodeURIComponent(slug) + '.html';
  const title = esc(p.title + ' | ARLYX SHOPPING');
  const description = esc((p.description || 'Découvrez ce produit sur ARLYX SHOPPING.') + (p.price ? ' Prix affiché : ' + p.price + ' ' + (p.priceCurrency || 'EUR') + '.' : ''));
  const image = esc(p.image || base + 'assets/log.png');
  const price = Number(p.price);
  const currency = esc(p.priceCurrency || p.currency || 'EUR');
  const priceMeta = Number.isFinite(price) && price > 0 ? '<meta property="product:price:amount" content="' + price + '"><meta property="product:price:currency" content="' + currency + '">' : '';
  const target = base + 'shop.html?product=' + encodeURIComponent(identity);
  const page = '<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + title + '</title><meta name="description" content="' + description + '"><meta name="robots" content="index,follow,max-image-preview:large"><link rel="canonical" href="' + url + '"><meta property="og:type" content="product"><meta property="og:site_name" content="ARLYX SHOPPING"><meta property="og:locale" content="fr_FR"><meta property="og:title" content="' + title + '"><meta property="og:description" content="' + description + '"><meta property="og:url" content="' + url + '"><meta property="og:image" content="' + image + '"><meta property="og:image:alt" content="' + esc(p.title) + '"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="' + title + '"><meta name="twitter:description" content="' + description + '"><meta name="twitter:image" content="' + image + '">' + priceMeta + '<meta http-equiv="refresh" content="0;url=' + esc(target) + '"><script>location.replace(' + JSON.stringify(target) + ');</script></head><body><p>Ouverture de la fiche produit… <a href="' + esc(target) + '">Continuer vers ' + esc(p.title) + '</a></p></body></html>';
  fs.writeFileSync(path.join(outDir, slug + '.html'), page);
  created++;
}
console.log('Generated ' + created + ' share-ready product pages.');

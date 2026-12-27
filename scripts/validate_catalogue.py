#!/usr/bin/env python3
"""Validate ARLYX SHOPPING catalogue data before deployment."""
import json
import re
import sys
from datetime import date, datetime, timezone
from pathlib import Path
from urllib.parse import urlparse

CATALOGUE = Path(__file__).resolve().parents[1] / "products.json"
REQUIRED = ("title", "description", "image", "amazonUrl", "category", "model")
errors = []
warnings = []

def report(level, index, message):
    target = errors if level == "ERROR" else warnings
    target.append(f"{level} product #{index}: {message}")

def valid_https_url(value):
    parsed = urlparse(value or "")
    return parsed.scheme == "https" and bool(parsed.hostname)

try:
    products = json.loads(CATALOGUE.read_text(encoding="utf-8"))
except Exception as exc:
    print(f"ERROR: cannot read products.json: {exc}")
    sys.exit(1)

if not isinstance(products, list):
    print("ERROR: products.json must contain a JSON array.")
    sys.exit(1)

seen_asins = set()
seen_models = set()
today = datetime.now(timezone.utc).date()

for index, product in enumerate(products, start=1):
    if not isinstance(product, dict):
        report("ERROR", index, "entry must be a JSON object")
        continue

    for key in REQUIRED:
        if not isinstance(product.get(key), str) or not product[key].strip():
            report("ERROR", index, f"missing or empty required field '{key}'")

    image_url = product.get("image", "")
    image = urlparse(image_url)
    repo_root = CATALOGUE.parent
    local_image = re.fullmatch(r"\\.?/?assets/product-images/[A-Za-z0-9._-]+\\.(?:jpe?g|png|webp|gif|avif|svg)", image_url or "", re.I)
    local_image_path = repo_root / (image_url[2:] if image_url.startswith("./") else image_url)
    image_is_local = bool(local_image and local_image_path.is_file() and local_image_path.stat().st_size > 0)
    if not image_is_local and not valid_https_url(image_url):
        report("ERROR", index, "image must be a valid HTTPS URL or an existing local product image")

    image_source = product.get("imageSource")
    if not isinstance(image_source, str) or not image_source.strip():
        report("WARNING", index, "image source attribution is missing")
    elif image_source.strip().lower() in {"google", "google images", "internet"}:
        report("WARNING", index, "image source attribution is too vague to verify")

    specs = product.get("specifications")
    specs_source = product.get("specificationsSource")
    if specs and (not isinstance(specs_source, str) or not valid_https_url(specs_source)):
        report("WARNING", index, "technical specifications have no valid source URL")
    elif specs_source and not valid_https_url(specs_source):
        report("ERROR", index, "specificationsSource must be a valid HTTPS URL")

    amazon_url_value = product.get("amazonUrl", "")
    amazon_url = urlparse(amazon_url_value)
    host = amazon_url.hostname or ""
    if amazon_url.scheme != "https" or not re.fullmatch(r"(?:www\.)?amazon\.[a-z.]{2,}", host):
        report("ERROR", index, "amazonUrl must point to an Amazon marketplace HTTPS domain")
    else:
        path_match = re.search(r"/(?:dp|gp/product|gp/aw/d)/([A-Z0-9]{10})(?:/|$)", amazon_url.path, re.I)
        asin = product.get("asin")
        if path_match and asin and path_match.group(1).upper() != str(asin).upper():
            report("ERROR", index, "ASIN field does not match the Amazon product URL")
        if not path_match:
            report("WARNING", index, "Amazon URL is a search or non-direct page; exact product match must be checked")

    asin = product.get("asin")
    if asin:
        if not re.fullmatch(r"[A-Z0-9]{10}", str(asin).upper()):
            report("ERROR", index, f"ASIN '{asin}' must contain exactly 10 letters or digits")
        if asin in seen_asins:
            report("ERROR", index, f"duplicate ASIN '{asin}'")
        seen_asins.add(asin)

    model = product.get("model")
    if model:
        normalized_model = re.sub(r"\s+", " ", model.strip().lower())
        if normalized_model in seen_models:
            report("WARNING", index, f"model '{model}' is duplicated")
        seen_models.add(normalized_model)

    price = product.get("price")
    if price is not None:
        try:
            numeric_price = float(price)
            if numeric_price <= 0:
                raise ValueError()
        except (TypeError, ValueError):
            report("ERROR", index, "current price must be a positive number")
    else:
        report("WARNING", index, "no current verified price; display as unavailable until rechecked")

    last_known_price = product.get("lastKnownPrice")
    if last_known_price is not None:
        try:
            if float(last_known_price) <= 0:
                raise ValueError()
        except (TypeError, ValueError):
            report("ERROR", index, "lastKnownPrice must be a positive number")
        if not product.get("lastKnownPriceCurrency"):
            report("WARNING", index, "lastKnownPriceCurrency is missing")

    checked = product.get("priceCheckedAt")
    if price is not None and checked:
        try:
            checked_date = date.fromisoformat(checked)
            age = (today - checked_date).days
            if age > 30:
                report("WARNING", index, f"price is {age} days old; recheck before promoting")
            elif age < 0:
                report("ERROR", index, "priceCheckedAt is in the future")
        except (TypeError, ValueError):
            report("ERROR", index, "priceCheckedAt must use YYYY-MM-DD")
    elif price is not None:
        report("WARNING", index, "price has no priceCheckedAt date")

    if image.netloc and not image_is_local and not any(token in image.netloc.lower() for token in ("amazon", "jbl", "anker", "sharkninja", "roborock", "kindle")):
        report("WARNING", index, f"image is hosted by a third party ({image.netloc}); visually verify product and variant")

for message in warnings:
    print(message)
for message in errors:
    print(message)

print(f"Catalogue check: {len(products)} products, {len(errors)} errors, {len(warnings)} warnings.")
sys.exit(1 if errors else 0)

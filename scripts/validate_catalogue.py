#!/usr/bin/env python3
"""Validate ARLYX SHOPPING catalogue data before deployment."""
import json
import re
import sys
from datetime import date, datetime, timezone
from pathlib import Path
from urllib.parse import urlparse

CATALOGUE = Path(__file__).resolve().parents[1] / "products.json"
REQUIRED = ("title", "description", "image", "amazonUrl", "category")
errors = []
warnings = []

def report(level, index, message):
    target = errors if level == "ERROR" else warnings
    target.append(f"{level} product #{index}: {message}")

try:
    products = json.loads(CATALOGUE.read_text(encoding="utf-8"))
except Exception as exc:
    print(f"ERROR: cannot read products.json: {exc}")
    sys.exit(1)

if not isinstance(products, list):
    print("ERROR: products.json must contain a JSON array.")
    sys.exit(1)

seen_asins = set()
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
    if image.scheme != "https" or not image.netloc:
        report("ERROR", index, "image must be a valid HTTPS URL")

    amazon_url = urlparse(product.get("amazonUrl", ""))
    host = amazon_url.hostname or ""
    if amazon_url.scheme != "https" or not re.fullmatch(r"(?:www\\.)?amazon\\.[a-z.]{2,}", host):
        report("ERROR", index, "amazonUrl must point to an Amazon marketplace HTTPS domain")

    asin = product.get("asin")
    if asin:
        if asin in seen_asins:
            report("ERROR", index, f"duplicate ASIN '{asin}'")
        seen_asins.add(asin)

    price = product.get("price")
    if price is not None:
        try:
            if float(price) < 0:
                raise ValueError()
        except (TypeError, ValueError):
            report("ERROR", index, "price must be a non-negative number")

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

    if "/s?" in product.get("amazonUrl", ""):
        report("WARNING", index, "Amazon URL is a search page, not a direct product page")
    if image.netloc and not any(token in image.netloc.lower() for token in ("amazon", "jbl", "anker", "sharkninja", "roborock", "kindle")):
        report("WARNING", index, f"image is hosted by a third party ({image.netloc})")

for message in warnings:
    print(message)
for message in errors:
    print(message)

print(f"Catalogue check: {len(products)} products, {len(errors)} errors, {len(warnings)} warnings.")
sys.exit(1 if errors else 0)

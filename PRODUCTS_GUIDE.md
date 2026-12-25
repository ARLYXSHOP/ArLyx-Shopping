# ARLYX SHOPPING — Product catalogue guide

Products are stored in the root `products.json` file. The storefront reads this file automatically; no database or paid hosting is required.

## Add a product

Add one object inside the JSON array, separated from other objects by commas:

```json
[
  {
    "title": "Product title",
    "category": "technology",
    "description": "A clear, useful description written for shoppers.",
    "image": "https://example.com/your-authorized-product-image.jpg",
    "amazonUrl": "https://www.amazon.com/dp/PRODUCTID/?tag=YOUR_ASSOCIATE_TAG",
    "addedAt": "2026-12-25",
    "price": 49.99,
    "badge": "EDITOR'S PICK"
  }
]
```

The values above are a format example only, not a real product or affiliate link.

## Supported fields

- `title` — product name (required).
- `category` — required category slug: `home-living`, `technology`, `beauty`, `fashion`, `sports-outdoors`, `office`, `entertainment`, `wellness`, `garden`, or `travel`.
- `description` — short, honest product description.
- `image` — image URL you are authorized to use.
- `amazonUrl` — your real Amazon Associates link for the correct marketplace (required; non-Amazon URLs are ignored).
- `addedAt` — date in YYYY-MM-DD format; used for newest-first sorting.
- `price` — optional numeric value used only for sorting; it is not displayed on the storefront.
- `badge` — optional short label such as “NEW” or “EDITOR'S PICK”.

## Important

- Replace the example values with real product information and your own affiliate link from Amazon Associates.
- Never invent product claims, discounts, ratings, stock, or affiliate tags.
- Use images permitted by Amazon Associates and the image rights holder. Do not copy images from arbitrary websites.
- If displaying prices in the future, follow Amazon's current price-display and update requirements. The current storefront does not display prices.
- Check that each link opens the intended Amazon marketplace before publishing.

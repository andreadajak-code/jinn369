# Dashboard Overhaul and Printful Integration

The project is big, so it ships in stages. Each stage works on its own and leaves the storefront exactly as it looks today.

## What the audit found
- **Dashboard:** a single page with 9 tabs (Overview, Finances, Users, Orders, Products, Generations, Front end, Credits, Settings) and a scrolling tab strip on phones. It has no proper phone navigation and no shared layout.
- **Products:** a basic table with name, price, sizes and colors stored as plain text. There are no real variants, no categories table in use and no link to any supplier.
- **3D models:** four model files built into the site (t-shirt, hoodie, cap, bottle). Each one's size, position and print area are hard-coded in three places.
- **Orders:** saved with items as loose data. No payment is taken, because payments haven't been turned on yet.
- **AI design:** image generation, prompt enhancement and background removal all work and stay as they are.
- **Zakeke:** the project has no Zakeke code. Nothing needs preserving; I'll check with you before adding it.
- **Printful:** there is no Printful code yet.

## Printful findings (from the official docs)
- Printful has two API versions. v1 is stable and the only one with store sync products, product templates, tax rates and the older mockup tool [2](https://developers.printful.com/docs/). v2 is in open beta but usable live. It has richer catalog data (prices, stock, images, mockup styles), a newer order flow, detailed tracking and signed webhooks [1](https://developers.printful.com/docs/v2-beta/) [3](https://help.printful.com/hc/en-us/articles/50262214313873-What-should-I-know-about-Printful-s-API-v2).
- **The plan uses both:** v2 for catalog, prices, stock, orders, shipping and webhooks, and v1 for sync products and templates until v2 has them.
- **Connecting your account:** Printful supports two methods. A **private token**, which you create in Printful under Settings > API, is the officially recommended way for your own store. **OAuth** requires registering a public app with Printful first. I'll build the private-token connection with a guided screen: paste the token once, it's checked and stored securely on the server, and then your stores and account appear. The OAuth button can come later if you register an app.
- The full capability matrix (feature, version, endpoints, access, now or later, limits) will be saved as a document in Stage 1.

## Stages

**Stage 1 – New dashboard shell (built for phones first)**
- New layout: a sidebar on desktop and a bottom bar plus "More" drawer on phones.
- Sections: Overview, Products, 3D Models, Orders, AI Studio (Generations + Front end), Printful, Settings (with Users, Credits and Finances inside).
- Every existing tab moves in unchanged, then gets phone-friendly card lists instead of wide tables.
- A new Overview with revenue/orders charts, recent activity, Printful status and quick actions.

**Stage 2 – Printful connection**
- Printful settings page: connect, show status, list stores, choose the active store, disconnect.
- Clear messages for wrong, expired or missing-permission tokens.
- All Printful calls run through one server-side service that handles versions, retries, rate limits and logging. The browser never talks to Printful directly.

**Stage 3 – Catalog and 3D Model Manager**
- Searchable, filterable Printful catalog, cached locally so it keeps working if Printful is down.
- A 3D model library: the 4 existing models plus uploads (GLB/GLTF), a live 3D preview, rename, describe, replace file, delete, and display settings (scale, offset, print-area mesh).
- "Assign Printful product": pick from the catalog, then fetch its variants, colors, sizes, print areas, techniques, prices and images. You can refresh manually, and webhooks keep the data current.
- The storefront switches from hard-coded model settings to the model library, with identical output.

**Stage 4 – Products, pricing, publishing**
- Product builder: model, then Printful product, then the colors/sizes you choose, then your retail prices, then mockups, then publish to the storefront.
- Pricing view: Printful cost, your price, profit, margin, currency, and shipping shown separately.
- A mapping between our products/variants and Printful catalog, variant and sync IDs, so nothing is duplicated.
- Print files stay separate from 3D models: a product can't be sent for fulfillment until valid print files and placements exist.

**Stage 5 – Orders and fulfillment**
- Send orders to Printful as drafts, then confirm. Estimate costs, show shipping rates, and track status and shipments through webhooks.
- This depends on payments, which you previously decided to keep off. Orders can go to Printful as drafts, but automatic fulfillment needs payments first.

## What you'll need to provide
- A Printful private token with catalog, orders, stores, files, webhooks and sync-products access (needed at Stage 2).
- Optional: a registered Printful public app, if you want the one-click OAuth connection.

## Technical details
- New tables (with security rules): `printful_connection` (admin only; the token is encrypted and readable only by the server), `printful_stores`, `printful_catalog_cache`, `printful_variants_cache`, `model_assets` (file path, settings, `printful_product_id`), `product_variants`, `product_printful_map`, `print_files`, `printful_sync_log`, `printful_webhook_events`.
- A storage bucket for 3D models. The 4 existing GLBs are seeded as model rows.
- Server functions: `printful` (one router: connect/test/stores/catalog/variants/prices/mockups/sync/orders), `printful-webhook` (checks signatures and saves events).
- Admin is split into section routes under `/admin/*` and loaded only when opened. Storefront files only change in Stage 3 (model settings come from the database, with the current values as a fallback).
- Tests: pricing/margin math, variant-mapping rules, webhook signature check.

I suggest approving Stage 1 and Stage 2 first. Stages 3 to 5 follow once your token is connected.

# Printful API capability matrix

Auth everywhere: private token (Bearer) + `X-PF-Store-Id` for store-scoped calls. OAuth public app = optional later.

| Feature | Version | Endpoints | Use here | Status | Notes |
|---|---|---|---|---|---|
| Token scopes | v1 | GET /oauth/scopes | Connection check | Now | 401 = invalid/expired/revoked |
| Stores | v2 (v1 fallback) | GET /v2/stores | Store picker | Now | |
| Catalog products/categories | v2 | /v2/catalog-products, /v2/catalog-categories | Browse/assign | Now | Paginated (limit 100) |
| Variants | v2 | /v2/catalog-products/{id}/catalog-variants | Colors/sizes/IDs | Now | v2 variant id = v1 variant_id |
| Prices | v2 | /v2/catalog-products/{id}/prices | Cost & margin | Now | Per technique; excludes shipping/tax |
| Stock | v2 | /v2/catalog-products/{id}/availability | Availability | Later | |
| Size guide | v2 | /v2/catalog-products/{id}/sizes | Storefront | Later | |
| Mockups | v2 | /v2/mockup-tasks, mockup-templates | Mockups | Later | Async tasks |
| Files | v1/v2 | /files, /v2/files | Print files | Later | Orders can use direct URLs |
| Orders (draft/confirm) | v1 | POST /orders?confirm=false, POST /orders/{id}/confirm | Fulfillment | Now (draft) | Confirm charges your Printful wallet — requires payments first |
| Order v2 + estimations | v2 | /v2/orders, /v2/order-estimation-tasks | Cost preview | Later | Beta |
| Shipping rates | v2 | POST /v2/shipping-rates | Checkout | Later | |
| Tax | v1 | /tax/rates | Checkout | Later | v1 only |
| Sync products | v1 | /store/products | Not needed | Skip | We keep products in our own database |
| Templates | v1 | /product-templates | Optional | Later | |
| Webhooks | v2 | /v2/webhooks | Order/shipment/stock events | Later | Signed; needs public HTTPS endpoint |
| Rate limits | both | 429 + Retry-After | Retry built in | Now | ~120 req/min |
| Dashboard-only | — | — | Billing, wallet, returns handling | Manual | |

# StockCount

React + Vite inventory counting app. All data is stored in the browser's localStorage.

## Run locally

Requires Node.js 20+ (Node.js 22 recommended).

```bash
npm ci
npm run dev
```

Open the localhost URL printed by Vite (normally http://localhost:5173).

For production, run `npm run build` and serve `dist/` on a static web server.
Run unit tests with `node --test tests/*.test.mjs`.

## Counting and pricing

EAN-13 (13 digits plus check-digit validation, e.g. 8715999123525) is enabled by default. In Barcode settings, enable any of EAN-13, EAN-8, UPC-A, UPC-E, ITF-14 and Code 128. Settings and the manual scan type are saved in localStorage and apply to all stores. Auto chooses an enabled retail format from the digits/checksum, or Code 128 for other printable ASCII input. When two types could match, choose the specific format instead of Auto. Numeric Code 128 can be explicitly selected. Camera scanning uses actual decoded symbology and only enabled types. For typed Code 128, the physical symbol checksum cannot be checked from decoded text. USB/Bluetooth keyboard scanners should send Enter after each scan. Camera scanning requires a secure context (HTTPS or localhost) and camera permission.

Product names, optional product codes (SKUs), and optional categories are shared across stores. Enter or select a category in the product editor; the inventory can be filtered by category and searched by name, barcode or SKU. Quantities, optional purchase prices and optional selling prices are separate per store. Prices are displayed in EUR and stored as integer cents; blank prices are not equivalent to zero. Existing saved inventories are retained.

## CSV import and export

Export one store or all stores. Import comma-, semicolon- or tab-delimited CSV with headers:

```csv
Store,Barcode,Barcode type,Product name,Product code,Category,Quantity,Purchase price,Selling price
Main store,8715999123525,EAN-13,Coffee,SIWE-012-74-3941,Drinks,3,2.50,4.95
```

Store, Barcode type, Product code, Category and both price columns are optional. Product codes are text, so leading zeros and hyphens are preserved. Existing catalog codes and categories are preserved when non-empty; imports fill missing values. Edit product to change an existing code or category. Barcode types must be enabled in Barcode settings. For text-only input or CSV without a type column, a physical symbology cannot always be identified uniquely; provide a Barcode type column to resolve ambiguity. A blank price clears the price; absent price columns leave existing values unchanged. A single-store file can be imported into the current store or as a new store. Multi-store CSV creates separate stores. Import replaces matching quantities, not increments them. Existing names in the shared catalog are retained. For spreadsheets, format Barcode as text to preserve leading zeroes.

## Recount

Click **Recount**, then select **All products**, **One product category** or **One product**. Quantities in the selected scope start from zero, and prices, barcode, product name, SKU and category remain available. Existing products outside the scope keep their quantities and cannot be changed in that store while the recount is active. New products can be added in all-product recounts or in the selected category. Each store has an independent recount, persisted in localStorage. The recount banner shows previous and current quantities and the difference. Items not scanned remain at zero in the selected scope.

- Finish recount: keeps the newly counted quantities.
- Cancel recount: restores the store's original quantities, prices and activity. Shared catalog metadata edits remain.
- Import into the active store and product removal are disabled during a recount. You can still import into a separate store.
- CSV export and share links reflect current quantities, including in-progress recount quantities; they do not contain the recount backup.

## Sharing

Share store creates a URL with the inventory snapshot in a URL-safe Base64 fragment (#store=...). Open it in StockCount or use Import share link to paste it into another running copy. Import creates a new store; there is no syncing or server-side sharing. Links contain product names, counts and prices in readable encoded form, not encryption. A hosted private app still requires access; a localhost link can be pasted into another StockCount instance. Long links can be truncated by messaging apps, so use CSV export for large inventories.

Existing inventory is retained if a format is disabled. A shared inventory can include valid disabled types, but the receiving app needs to enable those types before importing. Product identity remains the decoded barcode string; physically different symbologies with the same decoded text refer to the same product.

Inventory remains in the current browser and is not included in this archive. Export regularly.

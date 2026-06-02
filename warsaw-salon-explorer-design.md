# System Design: Warsaw Beauty Salon Explorer

## 1. Architecture Overview
The system is designed as an end-to-end local services marketplace, leveraging a structured scraping pipeline, a relational backend API, and an interactive spatial UI.

**Stack Summary:**
* **Data Collection:** Python-based extraction pipeline using **Apify Google Places Crawler** (Google Maps) and **Self-Hosted Firecrawl API** (Booksy), utilizing a 10-12B parameter model (e.g., Gemma 4) for schema extraction.
* **Backend:** FastAPI, SQLAlchemy, SQLite (fully normalized relational schema)
* **Frontend:** Next.js (React), Tailwind CSS, React-Leaflet (Map View loaded dynamically with `ssr: false`)

---

## 2. Data Collection: Scraping & Extraction Pipeline
To bypass heavy bot detection (Cloudflare, CAPTCHAs) and avoid browser navigation complexity with a 10-12B model, the system uses a hybrid Scraping API + LLM Extraction pipeline.

### Pipeline Workflow
1. **Google Maps Extraction (Apify):**
   - Apify's `compass/crawler-google-places` actor is queried synchronously to retrieve baseline business parameters, geographic coordinates, and the complete array of user reviews (text, rating, author, timestamp).
   - This bypasses the official Google API's 5-review limit and term-of-service caching restrictions.
2. **Booksy Extraction (Self-Hosted Firecrawl):**
   - Firecrawl is hosted locally in a Docker container.
   - It crawls Booksy salon pages, handles JS rendering, and returns the contents as clean Markdown, stripping CSS/JS noise.
3. **Structured Schema Parsing (10-12B LLM):**
   - The LLM receives the clean Firecrawl Markdown.
   - It performs structured extraction (using Pydantic / JSON Mode) to output the services menu (`name`, `price`) and reviews (`author`, `rating`, `text`, `timestamp`).
4. **Deduplication & Merge Node:**
   - Entities from Google Maps and Booksy are merged using:
     - **Primary Anchors:** Exact matches on normalized phone numbers or website URLs.
     - **Secondary Anchors:** Fuzzy name matching (e.g., Levenshtein distance using `RapidFuzz` to handle variations like "XYZ Salon" vs "XYZ Hair & Beauty") combined with proximity radius (< 100 meters).
   - Concatenated review arrays are normalized into a uniform schema.

---

## 3. Backend API Design
The backend uses a normalized relational schema in SQLite (via SQLAlchemy) to enable fast querying, sorting, and filtering on prices and service categories.

### Database Schema (Relational)

#### `Salon` Table
* **id** (Integer, Primary Key)
* **name** (String, Required)
* **address** (String, Required)
* **district** (String, Required) - e.g., Śródmieście, Mokotów
* **latitude** (Float, Required)
* **longitude** (Float, Required)
* **phone** (String, Optional)
* **website** (String, Optional)
* **price_range** (String, Optional) - e.g., $, $$, $$$
* **rating** (Float, Optional)
* **reviews_count** (Integer, Optional)
* **reviews** (JSON/Text, Required) - Normalized array of reviews containing:
  - `author` (String)
  - `rating` (Float)
  - `text` (String)
  - `timestamp` (String)
  - `source` (String: "Google" or "Booksy")
* **source** (String, Required) - e.g., "Google", "Booksy", "Merged"

#### `Service` Table
* **id** (Integer, Primary Key)
* **salon_id** (Integer, Foreign Key references `Salon.id`)
* **name** (String, Required) - e.g., "Manicure Hybrydowy"
* **price** (Float, Required)

### Endpoints
* `GET /api/salons`: Returns a list of salons.
  - *Optimizations:* Excludes the heavy `reviews` JSON and full `services` tables. Returns a simplified list view payload (basic details, average rating, price range).
  - *Parameters:* Supports `min_lat`, `max_lat`, `min_lng`, `max_lng` for map clipping, plus `district` (String), `service_query` (String), and `max_price` (Float) for advanced filtering.
* `GET /api/salons/{salon_id}`: Yields the full details of a specific storefront, joining the `Service` table and returning the comprehensive array of `reviews`.
* `PATCH /api/salons/{salon_id}`: Allows complete field updates, including manually adding/editing reviews for simulation.

---

## 4. Pipeline Security & Deployment
Because web scraping runs outside of unverified browser loops, security is simplified to secure container configuration:
* **Docker Containerization:** The self-hosted Firecrawl instance and Python extraction pipeline run in isolated, non-root Docker containers.
* **Egress Filtering:** The extraction container's egress is restricted. It can only talk to the self-hosted Firecrawl container, the Apify API, and the LLM API endpoint. Internal subnets (except local Docker network) are blocked.

---

## 5. Frontend UI & Map Integration (Next.js)

### Layout & Style (Premium Aesthetics)
* **Visual Theme:** Modern dark mode default with a clean glassmorphic left panel (`backdrop-filter: blur(12px)`) featuring subtle hover transitions on cards.
* **Left Pane (Discovery Sidebar):** Includes filters (District select, price slider, and service type search) along with a scrollable list of `SalonCard` widgets.
* **Right Pane (Sticky Map Widget):** Interactive leaflet module plotting location nodes.

### Map & Next.js Compatibility
* **Dynamic Import:** React-Leaflet is loaded dynamically with `ssr: false` to prevent hydration errors due to server-side rendering checking for `window` objects:
  ```javascript
  const Map = dynamic(() => import('@/components/Map'), { ssr: false });
  ```
* **Custom SVG Pins:** Markers are styled custom SVGs reflecting the salon type or average rating score, rather than default Leaflet blue pins.
* **Interactive Synchronization:** Moving the map boundaries triggers a debounced coordinate refresh, updating the sidebar list via `GET /api/salons?min_lat=...`.

---

## 6. Future Scale & Polish
* **Semantic Search:** Implementing vector embeddings on services to allow natural language searches like "Who does the best blonde highlights?".
* **Auto-Schedule Syncing:** Setting up cron jobs to trigger Apify/Firecrawl updates once a month to keep ratings and pricing fresh.

# Warsaw Beauty Salon Explorer 💅✂️🌸

A premium, interactive web application for exploring, filtering, and booking beauty salons in Warsaw, Poland. The application fuses crowdsourced data from Google Maps with direct pricing, review timelines, and booking options scraped from Booksy.

It features a responsive, dark glassmorphic dashboard interface containing a synchronized mapping widget that updates based on your viewport boundaries.

---

## 🏗️ System Architecture Overview

The system divides responsibilities cleanly between a containerized relational backend, a hybrid scraping pipeline, and a modern single-page Next.js client.

```mermaid
graph TD
    A[Next.js Frontend - Port 3000] -->|Filters & Coordinate Bounds| B[FastAPI Backend - Port 8000]
    B -->|Relational Data| C[(SQLite Database - salons.db)]
    
    D[Scraper Pipeline] -->|Places Crawler| E[Apify API - Google Maps]
    D -->|Markdown Scrape| F[External Firecrawl API - Port 3002]
    
    F -->|Raw Markdown| G[LLM Extractor - LM Studio / OpenAI]
    G -->|Pydantic Structs| H[Entity Merger]
    E -->|JSON Structs| H
    H -->|Fused & Normalized Profile| B
```

---

## 🛠️ Technology Stack & Tech Decisions

### 1. Frontend
* **Core:** [Next.js](https://nextjs.org/) (React 19, Next.js App Router) for production rendering and optimized static pages.
* **Styling:** Custom Vanilla CSS for precise layout control, dark-mode styling, glassmorphism, and smooth micro-animations.
* **Mapping:** [React-Leaflet](https://react-leaflet.js.org/) (Leaflet.js) to render interactive map layers.
  * **SSR Solution:** Loaded dynamically with `{ ssr: false }` to prevent Next.js hydration issues during server compilation.
  * **Performance Optimization:** Implemented coordinate delta checking (`1e-5` threshold) to suppress infinite layout-shift re-renders.

### 2. Backend
* **Core:** [FastAPI](https://fastapi.tiangolo.com/) (Python 3.11) for high-performance API endpoints and automated validation.
* **Database:** SQLite with [SQLAlchemy](https://www.sqlalchemy.org/) ORM.
  * **Normalized Relational Schema:** Standardized `Salon` profiles mapped to parent records, and detailed menus stored in a `Service` child table for fast relational filtering.
* **Validation:** [Pydantic](https://docs.pydantic.dev/) schemas.

### 3. Scraping & Extraction Pipeline
* **Google Maps Scraper:** [Apify](https://apify.com/) Google Places Crawler actor to synchronously retrieve core place metadata and all available reviews (bypassing the standard Google API's 5-review limit).
* **Booksy Crawler:** [Firecrawl API](https://www.firecrawl.dev/) (run in a separate container/service) to bypass Cloudflare protection and fetch raw HTML pages, converting them to clean Markdown.
* **Entity Extraction:** LLM-based parser (configured for LM Studio local models or OpenAI cloud endpoints) converting markdown to structured Pydantic objects. Falling back to regex extraction if the LLM fails.
* **Deduplication & Fusion:** [RapidFuzz](https://github.com/rapidfuzz/RapidFuzz) fuzzy string matching (threshold $\ge 80\%$) and Haversine coordinate proximity checks ($<100$ meters) to merge Google Maps and Booksy profiles.

---

## 🕵️ Proactive Booksy Search & Fallback

### Proactive Search Strategy
To link Google Maps results to their corresponding booking pages, the backend implements a proactive Booksy search:
1. Slugifies the target salon name (converting Polish characters, stripping symbols, formatting spaces into hyphens).
2. Crawls Booksy Poland's directory search endpoint `/pl-pl/s/{slug}/warszawa` via Firecrawl.
3. Parses potential absolute or relative profile links from the returned markdown.
4. Cleans up match candidates (filtering out generic categories like *warszawa*, *fryzjer*, *paznokcie* to avoid false positives).
5. Runs fuzzy token sorting ratios (`RapidFuzz`) against the candidate names and returns the URL with the highest confidence match ($\ge 60\%$).

### Graceful Fallback Mechanics
If Firecrawl is unreachable or its configuration is omitted:
* Checks if `FIRECRAWL_API_URL` is undefined, empty, or set to placeholder keys (`None`, `null`, `undefined`).
* Restricts requests to a short **5-second timeout** to prevent long-lived hangs during connection drops.
* Catches connection failures or exceptions, logs the error, and returns `None` to **gracefully skip Booksy integration** and default back to the Google Maps profile.

---

## 🐳 Docker Deployment Setup (Recommended)

The easiest way to run the entire Warsaw Beauty Salon Explorer stack is utilizing Docker Compose.

### Prerequisites
* [Docker Desktop](https://www.docker.com/products/docker-desktop/) running on your system.
* A running instance of Firecrawl (or another crawler/Markdown converter API).

### Step-by-Step Launch
1. Ensure your `.env` configuration file is placed under the `/backend/` directory:
   ```ini
   # backend/.env
   DATABASE_URL=sqlite:///./salons.db
   APIFY_API_TOKEN=your_apify_token_here
   FIRECRAWL_API_URL=http://your-firecrawl-ip-or-host:3002
   LLM_PROVIDER=lmstudio  # or openai
   LLM_API_BASE=http://your-lmstudio-ip:1234/v1
   LLM_API_KEY=sk-lm-key
   LLM_MODEL=google/gemma-4-e4b
   ```
2. Build and run the compose stack in detached mode:
   ```bash
   docker compose --env-file ./backend/.env up --build -d
   ```
3. Open your browser and navigate to the local portals:
   * **Frontend UI Port:** [http://localhost:3000](http://localhost:3000)
   * **Backend API Port:** [http://localhost:8000/api/salons](http://localhost:8000/api/salons)

---

## 💻 Manual Setup & Local Development

If you prefer to run the components natively on your host machine:

### 1. Backend Setup
1. Move to the backend folder:
   ```bash
   cd backend
   ```
2. Create and activate a Python virtual environment:
   ```bash
   python3 -m venv venv
   source venv/bin/activate  # On Windows use: venv\Scripts\activate
   ```
3. Install dependencies:
   ```bash
   pip install -r requirements.txt
   ```
4. Seed the database with sample beauty salons in Warsaw:
   ```bash
   python3 -m app.seed
   ```
5. Start the FastAPI development server:
   ```bash
   uvicorn app.main:app --port 8000 --reload
   ```

### 2. Frontend Setup
1. Open a new terminal window and move to the frontend folder:
   ```bash
   cd frontend
   ```
2. Install npm packages:
   ```bash
   npm install
   ```
3. Start the Next.js development server:
   ```bash
   npm run dev
   ```
4. Access the frontend dashboard at [http://localhost:3000](http://localhost:3000).

---

## 🧪 Scraper Pipeline Verification
To verify the Google Maps crawler, proactive Booksy fuzzy matching, and LLM merging nodes manually without starting the full database server:
```bash
cd backend
source venv/bin/activate
python3 -m app.scraper.test_scraper
```

---

## 💎 Premium Design Decisions & Features

### 🌟 Dark Glassmorphism Design
* The client layout utilizes a transparent, blurred side-navigation panel (`bg-zinc-950/70 border border-zinc-800 backdrop-blur-md`) stacked on top of a full-screen mapping panel.
* Cards transition scale, colors, and shadows smoothly on hover to encourage interaction.

### 📍 Category-Aware Map Markers
Map markers dynamically inspect the service data and name metrics to map custom SVG pins matching specific icons:
* ✂️ **Hair/Fryzjer:** Pink Pin
* 💅 **Nails/Paznokcie:** Purple Pin
* 👁️ **Lash & Brow/Rzęsy:** Blue Pin
* 🌸 **Spa/Massage/Clinic:** Emerald Pin
* ✨ **Fallback/Unspecified:** Indigo Pin

### ⭐ Rating Badges
To maximize readability, pins don't block ratings. A miniature gold star and rating value (e.g. `⭐ 4.8`) is embedded directly into the bottom-right corner of each custom SVG pin.

### ⏱️ Hover-Activated Popups (with 150ms buffer)
Popups on the Leaflet map trigger on hover (`mouseover`) and close on hover leave (`mouseout`). To ensure the user can click interactive buttons inside the popup, a 150ms delay keeps the popup open while the cursor travels from the pin to the popup box.

### 🔗 direct Booking Action
If the merger successfully linked a salon to Booksy, the UI shows a direct teal **"Book Appointment on Booksy"** action button alongside the core details modal trigger.

### 🧹 Advanced Filter Handling
* Includes sliders and selectors for:
  * Category
  * District
  * Price Tier ($, $$, $$$, Unspecified)
  * Minimum Rating (4.3+ to 4.9+)
* Handles edge cases safely: salons without rating scores or price tiers are kept visible by default and only excluded if strict minimum thresholds are set.
* Enables simulated updates via an **"Edit Mode"** inside the Detail Modal, allowing mock review inserts and field saves via `PATCH` API requests.

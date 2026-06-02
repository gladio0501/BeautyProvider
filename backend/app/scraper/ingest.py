import os
import sys
import argparse
import requests
from dotenv import load_dotenv

from app.scraper.apify_client import ApifyClient
from app.scraper.firecrawl_client import FirecrawlClient
from app.scraper.extractor import LLMExtractor
from app.scraper.merger import EntityMerger

load_dotenv()

# local API URL
API_URL = "http://localhost:8000/api/salons"

def run_ingestion(query: str, limit: int = 3, reviews_limit: int = 5):
    print("=" * 65)
    print(f"WARSAW BEAUTY SALON EXPLORER - INGESTION ROUTINE")
    print(f"Query: '{query}' | Target Limit: {limit}")
    print("=" * 65)

    apify = ApifyClient()
    firecrawl = FirecrawlClient()
    extractor = LLMExtractor()

    # 1. Fetch current database entries to prevent duplicate ingestion
    try:
        res = requests.get(API_URL)
        res.raise_for_status()
        existing_salons = res.json()
    except Exception as e:
        print(f"[-] Could not connect to backend API: {e}")
        print("Please make sure your FastAPI server is running at http://localhost:8000")
        return

    # 2. Query Google Maps listings via Apify
    print(f"\n[Step 1] Fetching listings from Google Maps via Apify...")
    gmaps_results = apify.search_salons(query, limit=limit, reviews_limit=reviews_limit)
    print(f"[+] Retrieved {len(gmaps_results)} listings from Google Maps.")

    # 3. Process each listing
    for idx, gmaps_item in enumerate(gmaps_results):
        print(f"\n--- Processing Listing {idx + 1}/{len(gmaps_results)}: '{gmaps_item['name']}' ---")

        # Map Apify raw item into unified Google-source profile
        google_profile = {
            "name": gmaps_item["name"],
            "address": gmaps_item["full_address"],
            "district": query.split(",")[0].replace("salons", "").replace("beauty", "").strip(),
            "latitude": gmaps_item["latitude"],
            "longitude": gmaps_item["longitude"],
            "phone": gmaps_item.get("phone"),
            "website": gmaps_item.get("site"),
            "price_range": gmaps_item.get("price_range") or "$$",
            "rating": gmaps_item.get("rating"),
            "reviews_count": gmaps_item.get("reviews_count") or 0,
            "source": "Google",
            "services": [],
            "reviews": [
                {
                    "author": r["author_name"],
                    "rating": r["rating"],
                    "text": r["text"],
                    "timestamp": r["time"],
                    "source": "Google"
                } for r in gmaps_item.get("reviews_data", [])
            ]
        }

        # Check if the salon already exists in the database
        is_duplicate = False
        for existing in existing_salons:
            # Check using our merger's proximity and name logic
            if EntityMerger.should_merge(google_profile, existing):
                print(f"[i] Salon '{google_profile['name']}' matches existing DB entry (ID: {existing['id']}). Skipping ingestion.")
                is_duplicate = True
                break
        
        if is_duplicate:
            continue

        # 4. Check if website is a Booksy link or search for one proactively
        website = google_profile["website"] or ""
        booksy_url = None

        if "booksy.com" in website.lower():
            booksy_url = website
            print(f"[Step 2] Booksy link found in website metadata: '{booksy_url}'")
        else:
            print(f"[Step 2] Website is '{website}'. Proactively searching Booksy for '{google_profile['name']}'...")
            booksy_url = firecrawl.search_booksy_link(google_profile["name"])

        booksy_profile = None
        if booksy_url:
            print(f"[Step 3] Dispatching Firecrawl parser to scrape Booksy profile: '{booksy_url}'...")
            booksy_markdown = firecrawl.scrape_url(booksy_url)
            if booksy_markdown:
                print(f"[Step 4] Extracting services & menu prices via local model ({extractor.model})...")
                extracted_data = extractor.extract_salon_data(booksy_markdown)
                resolved_website = extracted_data.get("website") or google_profile["website"] or booksy_url
                
                booksy_profile = {
                    "name": extracted_data.get("name") or google_profile["name"],
                    "address": extracted_data.get("address") or google_profile["address"],
                    "district": google_profile["district"],
                    "latitude": google_profile["latitude"],
                    "longitude": google_profile["longitude"],
                    "phone": extracted_data.get("phone") or google_profile["phone"],
                    "website": resolved_website,
                    "rating": google_profile["rating"],
                    "reviews_count": len(extracted_data.get("reviews", [])),
                    "source": "Booksy",
                    "services": extracted_data.get("services", []),
                    "reviews": [
                        {
                            "author": r["author"],
                            "rating": r["rating"],
                            "text": r["text"],
                            "timestamp": r["timestamp"],
                            "source": "Booksy"
                        } for r in extracted_data.get("reviews", [])
                    ]
                }
                print(f"[+] Extracted {len(booksy_profile['services'])} services from Booksy.")
            else:
                print("[-] Failed to crawl Booksy link.")

        # 5. Merge or Save
        final_salon = google_profile
        if booksy_profile:
            print("[Step 4] Fusing Google Maps & Booksy profiles...")
            final_salon = EntityMerger.merge_entities(google_profile, booksy_profile)

        # 6. Save in SQLite via API endpoint
        try:
            print(f"[Step 5] Ingesting into database: POST {API_URL}...")
            # We match the SalonCreate schema format
            post_payload = {
                "name": final_salon["name"],
                "address": final_salon["address"],
                "district": final_salon["district"] or "Warszawa",
                "latitude": final_salon["latitude"],
                "longitude": final_salon["longitude"],
                "phone": final_salon.get("phone"),
                "website": final_salon.get("website"),
                "price_range": final_salon.get("price_range") or "$$",
                "rating": final_salon.get("rating"),
                "reviews_count": final_salon.get("reviews_count") or 0,
                "source": final_salon["source"],
                "services": final_salon.get("services", []),
                "reviews": final_salon.get("reviews", [])
            }

            res = requests.post(API_URL, json=post_payload)
            res.raise_for_status()
            print(f"[+] SUCCESS! Ingested '{final_salon['name']}' into the SQLite database.")
        except Exception as e:
            print(f"[-] Error writing record to database: {e}")

    print("\n" + "=" * 65)
    print("INGESTION SEQUENCE COMPLETE!")
    print("=" * 65)

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Ingest Google Maps listings via Apify into local database.")
    parser.add_argument("--query", type=str, default="beauty salons Mokotów, Warszawa", help="Search query for Google Maps")
    parser.add_argument("--limit", type=int, default=3, help="Max salons to ingest per run")
    args = parser.parse_args()

    run_ingestion(args.query, args.limit)

import os
from dotenv import load_dotenv
from app.scraper.apify_client import ApifyClient
from app.scraper.firecrawl_client import FirecrawlClient
from app.scraper.extractor import LLMExtractor
from app.scraper.merger import EntityMerger

load_dotenv()

def run_test_pipeline():
    print("=" * 60)
    print("WARSAW BEAUTY SALON EXPLORER - SCRAPER PIPELINE TEST")
    print("=" * 60)

    # 1. Initialize Clients
    apify = ApifyClient()
    firecrawl = FirecrawlClient()
    extractor = LLMExtractor()

    print(f"LLM Provider configured: {extractor.provider}")
    print(f"LLM Base URL: {extractor.base_url}")
    print(f"LLM Model: {extractor.model}\n")

    # 2. Run Google Maps Extraction
    gmaps_query = "Mokotów Hair Concept, Warszawa"
    print(f"[Step 1] Querying Google Maps via Apify for: '{gmaps_query}'...")
    gmaps_results = apify.search_salons(gmaps_query, limit=1)
    
    if not gmaps_results:
        print("[-] No results found from Apify.")
        return
        
    google_data = gmaps_results[0]
    # Normalize Outscraper output to our conceptual Google schema
    google_salon = {
        "name": google_data["name"],
        "address": google_data["full_address"],
        "district": "Mokotów",
        "latitude": google_data["latitude"],
        "longitude": google_data["longitude"],
        "phone": google_data.get("phone"),
        "website": google_data.get("site"),
        "rating": google_data.get("rating"),
        "reviews_count": google_data.get("reviews_count", 0),
        "source": "Google",
        "reviews": [
            {
                "author": r["author_name"],
                "rating": r["rating"],
                "text": r["text"],
                "timestamp": r["time"],
                "source": "Google"
            } for r in google_data.get("reviews_data", [])
        ]
    }
    print(f"[+] Found Google Salon: {google_salon['name']} ({google_salon['address']})")
    print(f"[+] Coordinates: {google_salon['latitude']}, {google_salon['longitude']}")
    print(f"[+] Rating: {google_salon['rating']} ({google_salon['reviews_count']} reviews)\n")

    # 3. Run Booksy Crawling & Extraction
    booksy_url = "https://booksy.com/pl-pl/12345_mokotow-hair-concept_fryzjer_21285_warszawa"
    print(f"[Step 2] Crawling Booksy URL via Firecrawl: '{booksy_url}'...")
    booksy_markdown = firecrawl.scrape_url(booksy_url)
    
    if not booksy_markdown:
        print("[-] Failed to crawl Booksy page.")
        return
        
    print("[+] Crawled Markdown successfully! First 200 characters:")
    print("-" * 40)
    print(booksy_markdown[:200].strip() + "...")
    print("-" * 40)

    # 4. Extract structured details from Markdown via LLM
    print("\n[Step 3] Extracting structured services & reviews via LLM...")
    extracted_data = extractor.extract_salon_data(booksy_markdown)
    
    booksy_salon = {
        "name": extracted_data.get("name", "Booksy Salon"),
        "address": extracted_data.get("address", google_salon["address"]),
        "district": "Mokotów",
        "latitude": google_salon["latitude"],  # Coordinates usually come from Google
        "longitude": google_salon["longitude"],
        "phone": extracted_data.get("phone"),
        "website": extracted_data.get("website", booksy_url),
        "rating": 4.8, # Simulated average rating from Booksy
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
    
    print(f"[+] Extracted Services: {len(booksy_salon['services'])} items")
    for s in booksy_salon['services'][:3]:
        print(f"  - {s['name']}: {s['price']} PLN")
    print(f"[+] Extracted Reviews: {len(booksy_salon['reviews'])} reviews\n")

    # 5. Merge Entities (Deduplication)
    print("[Step 4] Running Deduplication & Merger Node...")
    match = EntityMerger.should_merge(google_salon, booksy_salon)
    print(f"[+] Proximity and metadata evaluation: Match = {match}")
    
    if match:
        merged = EntityMerger.merge_entities(google_salon, booksy_salon)
        print("\n" + "=" * 40)
        print("SUCCESSFULLY MERGED SALON PROFILE:")
        print("=" * 40)
        print(f"Name:        {merged['name']}")
        print(f"Address:     {merged['address']}")
        print(f"District:    {merged['district']}")
        print(f"Phone:       {merged['phone']}")
        print(f"Website:     {merged['website']}")
        print(f"Rating:      {merged['rating']} (aggregated from {merged['reviews_count']} reviews)")
        print(f"Services:    {len(merged['services'])} items mapped")
        print(f"Reviews:     {len(merged['reviews'])} unique reviews aggregated")
        print("=" * 40)
    else:
        print("[-] Salons do not match proximity or name criteria. No merge performed.")

if __name__ == "__main__":
    run_test_pipeline()

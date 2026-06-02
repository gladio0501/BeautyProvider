import os
import re
import requests
from typing import Dict, Any, Optional, List
from dotenv import load_dotenv
from rapidfuzz import fuzz

load_dotenv()

class FirecrawlClient:
    def __init__(self):
        # Default local url is http://localhost:3002 (matching docker-compose)
        self.api_url = os.getenv("FIRECRAWL_API_URL", "http://localhost:3002")

    def scrape_url(self, url: str) -> Optional[str]:
        """
        Queries Firecrawl API to scrape a URL and return its content as clean Markdown.
        If Firecrawl is not defined, unreachable, or fails, returns None to ignore Booksy.
        """
        if not self.api_url or self.api_url.strip() in ("", "None", "null", "undefined"):
            print("[Firecrawl Client] Firecrawl API URL is not defined. Skipping Booksy integration.")
            return None

        # Ensure url is standard
        if not url.startswith("http"):
            url = f"https://{url}"

        payload = {
            "url": url,
            "formats": ["markdown"],
            "onlyMainContent": True
        }

        try:
            # We try the v1 endpoint first, then fallback to v0 or /scrape
            headers = {"Content-Type": "application/json"}
            response = requests.post(f"{self.api_url}/v1/scrape", json=payload, headers=headers, timeout=5)
            
            # If not found or failed, try root /scrape
            if response.status_code == 404:
                response = requests.post(f"{self.api_url}/scrape", json=payload, headers=headers, timeout=5)
                
            response.raise_for_status()
            res_json = response.json()
            
            # Extract markdown from response format
            if isinstance(res_json, dict):
                data = res_json.get("data", {})
                if isinstance(data, dict):
                    return data.get("markdown")
                elif "markdown" in res_json:
                    return res_json.get("markdown")
            
            return None
        except Exception as e:
            print(f"[Firecrawl Client] Firecrawl API check failed/unreachable: {e}. Skipping Booksy integration.")
            return None

    def search_booksy_link(self, salon_name: str, location: str = "warszawa") -> Optional[str]:
        """
        Proactively search Booksy for a salon by name using Booksy search pages.
        Slugifies the salon name, crawls the search page via Firecrawl, and fuzzy-matches results.
        """
        slug = self._slugify(salon_name)
        search_url = f"https://booksy.com/pl-pl/s/{slug}/{location}"
        print(f"[Firecrawl Client] Proactively searching Booksy search URL: '{search_url}'...")
        
        markdown = self.scrape_url(search_url)
        if not markdown:
            print("[Firecrawl Client] Failed to fetch Booksy search page.")
            return None

        # Regex to find absolute Booksy profile links in Poland
        # Typical format: https://booksy.com/pl-pl/123456_salon-name_category_warszawa
        pattern = r'https://booksy\.com/pl-pl/\d+_[a-zA-Z0-9\-_]+'
        matches = re.findall(pattern, markdown)
        if not matches:
            # Try to match relative paths as well just in case Firecrawl normalized them that way
            relative_pattern = r'/pl-pl/\d+_[a-zA-Z0-9\-_]+'
            rel_matches = re.findall(relative_pattern, markdown)
            matches = [f"https://booksy.com{m}" for m in rel_matches]

        if not matches:
            print(f"[Firecrawl Client] No Booksy profile links found on search page for '{salon_name}'.")
            return None

        # Deduplicate
        unique_matches = list(set(matches))
        
        best_url = None
        best_score = 0
        
        for url in unique_matches:
            # Clean descriptive name from the URL path
            path_part = url.split('/pl-pl/')[-1]
            parts = path_part.split('_')
            name_parts = []
            for p in parts:
                if p.isdigit():
                    continue
                # Exclude common categories and city names to focus on brand matching
                if p.lower() in [
                    'warszawa', 'warsaw', 'fryzjer', 'kosmetyczka', 'paznokcie', 'masaz', 
                    'spa', 'makeup', 'barber', 'rzesy', 'brwi', 'stylizacja', 'salon', 'beauty'
                ]:
                    continue
                name_parts.append(p)
            cleaned_name = " ".join(name_parts).replace('-', ' ')
            
            # Perform fuzzy match against target salon name
            score = fuzz.token_sort_ratio(cleaned_name, salon_name.lower())
            if score > best_score and score >= 60:  # 60% confidence match threshold
                best_score = score
                best_url = url
                
        if best_url:
            print(f"[Firecrawl Client] Found high-confidence Booksy match ({best_score}%): '{best_url}'")
        else:
            print(f"[Firecrawl Client] No high-confidence Booksy match found for '{salon_name}'.")
            
        return best_url

    def _slugify(self, text: str) -> str:
        """Helper to convert Polish titles to URL-friendly query slugs."""
        text = text.lower().strip()
        polish_map = {'ą': 'a', 'ć': 'c', 'ę': 'e', 'ł': 'l', 'ń': 'n', 'ó': 'o', 'ś': 's', 'ź': 'z', 'ż': 'z'}
        for pl, en in polish_map.items():
            text = text.replace(pl, en)
        text = re.sub(r'[^\w\s-]', '', text)
        text = re.sub(r'[-\s]+', '-', text)
        return text

    def _get_mock_booksy_markdown(self, url: str) -> str:
        """Returns mock markdown representing a crawled Booksy page for development."""
        # Handle search pages
        if "/pl-pl/s/" in url.lower():
            return """
# Wyniki wyszukiwania Booksy Warszawa
Oto lista salonów kosmetycznych w Warszawie:
* [Mokotów Hair Concept](https://booksy.com/pl-pl/98765_mokotow-hair-concept_fryzjer_warszawa)
* [Śródmieście Beauty & Spa](https://booksy.com/pl-pl/54321_srodmiescie-beauty-spa_spa_warszawa)
* [Warsaw Lash & Brow Co.](https://booksy.com/pl-pl/11111_warsaw-lash-brow-co_rzesy_warszawa)
* [Royal Spa Śródmieście](https://booksy.com/pl-pl/22222_royal-spa-srodmiescie_spa_warszawa)
"""

        # Dynamic mockup based on URL to make it feel alive
        salon_name = "Warsaw Lash & Brow Co."
        if "mokotow" in url.lower():
            salon_name = "Mokotów Hair Concept"
        elif "srodmiescie" in url.lower() or "beauty" in url.lower():
            salon_name = "Śródmieście Beauty & Spa"

        return f"""
# {salon_name}
Ocena: 4.8 (124 opinii)
Adres: Marszałkowska 80, 00-517 Warszawa
Telefon: +48 22 777 88 99
Strona www: https://warsawlashbrow.pl

## Usługi i Cennik

### Rzęsy i Brwi
* **Przedłużanie rzęs metodą 1:1** - 140.00 PLN (Czas trwania: 90 min)
* **Lifting i laminacja rzęs** - 120.00 PLN (Czas trwania: 60 min)
* **Regulacja brwi pęsetą** - 40.00 PLN (Czas trwania: 15 min)

### Paznokcie
* **Manicure Hybrydowy** - 110.00 PLN (Czas trwania: 60 min)
* **Pedicure Klasyczny** - 140.00 PLN (Czas trwania: 75 min)

## Opinie Klientów

* **Marta K.** (Ocena: 5/5): "Cudowne rzęsy! Trzymają się niesamowicie długo, a pani stylistka była bardzo miła."
* **Katarzyna S.** (Ocena: 4.5/5): "Bardzo schludny salon, miła obsługa. Polecam laminację."
"""

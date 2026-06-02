import math
from typing import Dict, Any, List, Optional
from rapidfuzz import fuzz

def haversine_distance(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Calculates the distance between two coordinates in meters."""
    R = 6371000  # Radius of earth in meters
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    delta_phi = math.radians(lat2 - lat1)
    delta_lambda = math.radians(lon2 - lon1)

    a = math.sin(delta_phi / 2.0) ** 2 + \
        math.cos(phi1) * math.cos(phi2) * \
        math.sin(delta_lambda / 2.0) ** 2
    c = 2.0 * math.atan2(math.sqrt(a), math.sqrt(1.0 - a))

    return R * c

def normalize_phone(phone: Optional[str]) -> str:
    """Cleans phone numbers for comparison (removes spaces, dashes, +48 country code)."""
    if not phone:
        return ""
    clean = "".join(filter(str.isdigit, phone))
    # Strip country code for Poland (48) if it starts with it
    if len(clean) > 9 and clean.startswith("48"):
        clean = clean[2:]
    return clean

def normalize_website(url: Optional[str]) -> str:
    """Cleans website domains for comparison (removes http, https, www, trailing slashes)."""
    if not url:
        return ""
    domain = url.lower().strip()
    domain = domain.replace("https://", "").replace("http://", "").replace("www.", "")
    domain = domain.split("/")[0]
    return domain

class EntityMerger:
    @staticmethod
    def should_merge(entity1: Dict[str, Any], entity2: Dict[str, Any], distance_threshold: float = 100.0) -> bool:
        """
        Determines if two salon entities represent the same business.
        Uses normalized phone/website matches, or fuzzy names + proximity checks.
        """
        # 1. Check Primary Phone Anchor
        phone1 = normalize_phone(entity1.get("phone"))
        phone2 = normalize_phone(entity2.get("phone"))
        if phone1 and phone2 and phone1 == phone2:
            return True

        # 2. Check Primary Website Anchor
        web1 = normalize_website(entity1.get("website"))
        web2 = normalize_website(entity2.get("website"))
        if web1 and web2 and web1 == web2:
            return True

        # 3. Calculate Haversine Proximity Check
        lat1, lon1 = entity1.get("latitude"), entity1.get("longitude")
        lat2, lon2 = entity2.get("latitude"), entity2.get("longitude")
        
        if lat1 is not None and lon1 is not None and lat2 is not None and lon2 is not None:
            distance = haversine_distance(lat1, lon1, lat2, lon2)
            if distance <= distance_threshold:
                # Proximity is close, perform fuzzy name match
                name1 = entity1.get("name", "").lower().strip()
                name2 = entity2.get("name", "").lower().strip()
                
                # Check for high token similarity (handles word order swaps)
                score = fuzz.token_sort_ratio(name1, name2)
                if score >= 80.0:
                    return True

        return False

    @staticmethod
    def merge_entities(google_entity: Dict[str, Any], booksy_entity: Dict[str, Any]) -> Dict[str, Any]:
        """
        Fuses a Google Maps entity and a Booksy entity into a single unified schema.
        """
        # Aggregate ratings & review volumes
        google_rating = google_entity.get("rating")
        booksy_rating = booksy_entity.get("rating")
        google_count = google_entity.get("reviews_count", 0)
        booksy_count = booksy_entity.get("reviews_count", 0)

        # Basic weighted aggregate rating calculation
        total_count = google_count + booksy_count
        if total_count > 0:
            rating1 = google_rating if google_rating is not None else 0
            rating2 = booksy_rating if booksy_rating is not None else 0
            merged_rating = round(
                ((rating1 * google_count) + (rating2 * booksy_count)) / total_count,
                1
            )
        else:
            merged_rating = google_rating or booksy_rating

        # Concatenate reviews, filter duplicates
        merged_reviews = []
        seen_texts = set()

        for review in google_entity.get("reviews", []) + booksy_entity.get("reviews", []):
            text_signature = review.get("text", "").strip().lower()
            if text_signature and text_signature not in seen_texts:
                seen_texts.add(text_signature)
                merged_reviews.append(review)

        # Create fused object
        return {
            "name": booksy_entity.get("name") or google_entity.get("name"),
            "address": booksy_entity.get("address") or google_entity.get("address"),
            "district": booksy_entity.get("district") or google_entity.get("district"),
            "latitude": google_entity.get("latitude") or booksy_entity.get("latitude"),
            "longitude": google_entity.get("longitude") or booksy_entity.get("longitude"),
            "phone": booksy_entity.get("phone") or google_entity.get("phone"),
            "website": booksy_entity.get("website") or google_entity.get("website"),
            "price_range": booksy_entity.get("price_range") or google_entity.get("price_range"),
            "rating": merged_rating,
            "reviews_count": total_count if total_count > 0 else (google_count or booksy_count),
            "services": booksy_entity.get("services", []),  # Services are extracted from Booksy
            "reviews": merged_reviews,
            "source": "Merged"
        }

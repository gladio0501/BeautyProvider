from fastapi import FastAPI, Depends, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session
from sqlalchemy import and_
from typing import List, Optional
from pydantic import BaseModel

from app.database import engine, Base, get_db
from app import models, schemas

# Scraper components for live database population
from app.scraper.apify_client import ApifyClient
from app.scraper.firecrawl_client import FirecrawlClient
from app.scraper.extractor import LLMExtractor
from app.scraper.merger import EntityMerger

# Initialize database tables
Base.metadata.create_all(bind=engine)

app = FastAPI(
    title="Warsaw Beauty Salon Explorer API",
    description="Relational database endpoints to query salons, services, and aggregated reviews.",
    version="1.0.0"
)

# CORS configurations for local frontend communication
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Adjust for production if needed
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/api/salons", response_model=List[schemas.SalonSummaryOut])
def list_salons(
    min_lat: Optional[float] = Query(None, description="Minimum latitude bounding limit"),
    max_lat: Optional[float] = Query(None, description="Maximum latitude bounding limit"),
    min_lng: Optional[float] = Query(None, description="Minimum longitude bounding limit"),
    max_lng: Optional[float] = Query(None, description="Maximum longitude bounding limit"),
    district: Optional[str] = Query(None, description="Filter by Warsaw district"),
    service_query: Optional[str] = Query(None, description="Search for salons offering a specific service"),
    max_price: Optional[float] = Query(None, description="Filter by maximum service price"),
    db: Session = Depends(get_db)
):
    query = db.query(models.Salon)

    # 1. Geographic Boundary Filters
    if min_lat is not None:
        query = query.filter(models.Salon.latitude >= min_lat)
    if max_lat is not None:
        query = query.filter(models.Salon.latitude <= max_lat)
    if min_lng is not None:
        query = query.filter(models.Salon.longitude >= min_lng)
    if max_lng is not None:
        query = query.filter(models.Salon.longitude <= max_lng)

    # 2. District Filter
    if district:
        query = query.filter(models.Salon.district.ilike(district.strip()))

    # 3. Service Query & Price Filters (uses JOIN on Service table)
    if service_query or max_price is not None:
        query = query.join(models.Salon.services)
        filters = []
        if service_query:
            filters.append(models.Service.name.ilike(f"%{service_query.strip()}%"))
        if max_price is not None:
            filters.append(models.Service.price <= max_price)
        query = query.filter(and_(*filters))

    # Deduplicate salon rows due to relational joins
    salons = query.distinct().all()
    return salons


@app.get("/api/salons/{salon_id}", response_model=schemas.SalonOut)
def get_salon(salon_id: int, db: Session = Depends(get_db)):
    salon = db.query(models.Salon).filter(models.Salon.id == salon_id).first()
    if not salon:
        raise HTTPException(status_code=404, detail="Salon not found")
    return salon


@app.post("/api/salons", response_model=schemas.SalonOut)
def create_salon(salon_data: schemas.SalonCreate, db: Session = Depends(get_db)):
    # Check for duplicate names (optional safety check)
    existing = db.query(models.Salon).filter(models.Salon.name.ilike(salon_data.name)).first()
    if existing and existing.address == salon_data.address:
        raise HTTPException(status_code=400, detail="Salon already exists at this address")

    # Separate services and reviews
    db_salon = models.Salon(
        name=salon_data.name,
        address=salon_data.address,
        district=salon_data.district,
        latitude=salon_data.latitude,
        longitude=salon_data.longitude,
        phone=salon_data.phone,
        website=salon_data.website,
        price_range=salon_data.price_range,
        rating=salon_data.rating,
        reviews_count=salon_data.reviews_count,
        source=salon_data.source,
        # Save reviews as JSON list directly
        reviews=[r.model_dump() for r in salon_data.reviews]
    )

    db.add(db_salon)
    db.commit()
    db.refresh(db_salon)

    # Insert services
    for service_item in salon_data.services:
        db_service = models.Service(
            salon_id=db_salon.id,
            name=service_item.name,
            price=service_item.price
        )
        db.add(db_service)
    
    db.commit()
    db.refresh(db_salon)
    return db_salon


@app.patch("/api/salons/{salon_id}", response_model=schemas.SalonOut)
def update_salon(salon_id: int, salon_update: schemas.SalonUpdate, db: Session = Depends(get_db)):
    db_salon = db.query(models.Salon).filter(models.Salon.id == salon_id).first()
    if not db_salon:
        raise HTTPException(status_code=404, detail="Salon not found")

    update_dict = salon_update.model_dump(exclude_unset=True)

    # If updating reviews, convert list of ReviewItem schema to list of dict
    if "reviews" in update_dict:
        update_dict["reviews"] = [r.model_dump() for r in salon_update.reviews]

    for key, value in update_dict.items():
        setattr(db_salon, key, value)

    db.commit()
    db.refresh(db_salon)
    return db_salon


@app.delete("/api/salons/{salon_id}")
def delete_salon(salon_id: int, db: Session = Depends(get_db)):
    db_salon = db.query(models.Salon).filter(models.Salon.id == salon_id).first()
    if not db_salon:
        raise HTTPException(status_code=404, detail="Salon not found")
    
    db.delete(db_salon)
    db.commit()
    return {"message": f"Salon {salon_id} successfully deleted"}


# Request model for triggering scraper runs via the UI
class ScrapeRequest(BaseModel):
    query: str
    limit: int = 3

@app.post("/api/scrape")
def trigger_scrape(request: ScrapeRequest, db: Session = Depends(get_db)):
    """
    Triggers the live scraping pipeline synchronously.
    Crawls Google Maps (Apify), Booksy (Firecrawl), extracts schemas (LM Studio), 
    and inserts new unique salons into the SQLite database.
    """
    apify = ApifyClient()
    firecrawl = FirecrawlClient()
    extractor = LLMExtractor()

    # Retrieve existing records to verify duplicates
    existing_salons = db.query(models.Salon).all()
    existing_dicts = [
        {
            "id": es.id,
            "name": es.name,
            "address": es.address,
            "latitude": es.latitude,
            "longitude": es.longitude,
            "phone": es.phone,
            "website": es.website
        }
        for es in existing_salons
    ]

    # Search Google Maps via Apify
    gmaps_results = apify.search_salons(request.query, limit=request.limit, reviews_limit=5)
    ingested_count = 0

    for item in gmaps_results:
        # Construct raw profile
        google_profile = {
            "name": item["name"],
            "address": item["full_address"],
            # Deduce district name from search query
            "district": request.query.split(",")[0].replace("salons", "").replace("beauty", "").replace("salon", "").strip(),
            "latitude": item["latitude"],
            "longitude": item["longitude"],
            "phone": item.get("phone"),
            "website": item.get("site"),
            "price_range": item.get("price_range") or "$$",
            "rating": item.get("rating"),
            "reviews_count": item.get("reviews_count") or 0,
            "source": "Google",
            "services": [],
            "reviews": [
                {
                    "author": r["author_name"],
                    "rating": r["rating"],
                    "text": r["text"],
                    "timestamp": r["time"],
                    "source": "Google"
                } for r in item.get("reviews_data", [])
            ]
        }

        # Verify duplicate records
        is_duplicate = False
        for ext in existing_dicts:
            if EntityMerger.should_merge(google_profile, ext):
                is_duplicate = True
                break

        if is_duplicate:
            continue

        # Extract Booksy data if URL matches or proactively search Booksy
        website = google_profile["website"] or ""
        booksy_url = None
        if "booksy.com" in website.lower():
            booksy_url = website
            print(f"[Scraper] Booksy link in place website meta: {booksy_url}")
        else:
            print(f"[Scraper] Proactively searching Booksy for '{google_profile['name']}'...")
            booksy_url = firecrawl.search_booksy_link(google_profile["name"])

        booksy_profile = None
        if booksy_url:
            booksy_markdown = firecrawl.scrape_url(booksy_url)
            if booksy_markdown:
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

        # Merge or default
        final_salon = google_profile
        if booksy_profile:
            final_salon = EntityMerger.merge_entities(google_profile, booksy_profile)

        # Ingest into SQLite database
        db_salon = models.Salon(
            name=final_salon["name"],
            address=final_salon["address"],
            district=final_salon["district"] or "Warszawa",
            latitude=final_salon["latitude"],
            longitude=final_salon["longitude"],
            phone=final_salon.get("phone"),
            website=final_salon.get("website"),
            price_range=final_salon.get("price_range") or "$$",
            rating=final_salon.get("rating"),
            reviews_count=final_salon.get("reviews_count") or 0,
            source=final_salon["source"],
            reviews=final_salon.get("reviews", [])
        )
        db.add(db_salon)
        db.commit()
        db.refresh(db_salon)

        # Ingest related services
        for service in final_salon.get("services", []):
            db_service = models.Service(
                salon_id=db_salon.id,
                name=service["name"],
                price=service["price"]
            )
            db.add(db_service)
        
        db.commit()
        ingested_count += 1

    return {"status": "success", "ingested": ingested_count}

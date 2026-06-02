from pydantic import BaseModel, Field
from typing import List, Optional

# --- Review Schemas ---
class ReviewItem(BaseModel):
    author: str
    rating: float
    text: str
    timestamp: str
    source: str  # "Google" or "Booksy"

    class Config:
        from_attributes = True


# --- Service Schemas ---
class ServiceBase(BaseModel):
    name: str
    price: float

class ServiceCreate(ServiceBase):
    pass

class ServiceOut(ServiceBase):
    id: int
    salon_id: int

    class Config:
        from_attributes = True


# --- Salon Schemas ---
class SalonBase(BaseModel):
    name: str
    address: str
    district: str
    latitude: float
    longitude: float
    phone: Optional[str] = None
    website: Optional[str] = None
    price_range: Optional[str] = None
    rating: Optional[float] = None
    reviews_count: Optional[int] = 0
    source: str = "Google"

class SalonCreate(SalonBase):
    services: List[ServiceCreate] = []
    reviews: List[ReviewItem] = []

class SalonUpdate(BaseModel):
    name: Optional[str] = None
    address: Optional[str] = None
    district: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    phone: Optional[str] = None
    website: Optional[str] = None
    price_range: Optional[str] = None
    rating: Optional[float] = None
    reviews_count: Optional[int] = None
    reviews: Optional[List[ReviewItem]] = None
    source: Optional[str] = None

# Optimized Summary response for maps list view (saves bandwidth)
class SalonSummaryOut(SalonBase):
    id: int

    class Config:
        from_attributes = True

# Full Detail response
class SalonOut(SalonBase):
    id: int
    services: List[ServiceOut] = []
    reviews: List[ReviewItem] = []

    class Config:
        from_attributes = True

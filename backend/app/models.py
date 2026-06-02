from sqlalchemy import Column, Integer, String, Float, ForeignKey, JSON
from sqlalchemy.orm import relationship
from app.database import Base

class Salon(Base):
    __tablename__ = "salons"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False, index=True)
    address = Column(String, nullable=False)
    district = Column(String, nullable=False, index=True)
    latitude = Column(Float, nullable=False)
    longitude = Column(Float, nullable=False)
    phone = Column(String, nullable=True)
    website = Column(String, nullable=True)
    price_range = Column(String, nullable=True)  # e.g., "$", "$$", "$$$"
    rating = Column(Float, nullable=True)
    reviews_count = Column(Integer, nullable=True, default=0)
    
    # Store reviews as a dynamic JSON list.
    # Schema per review item: {author: str, rating: float, text: str, timestamp: str, source: str}
    reviews = Column(JSON, nullable=False, default=list)
    source = Column(String, nullable=False, default="Google")

    # Relational mapping for services list
    services = relationship("Service", back_populates="salon", cascade="all, delete-orphan")


class Service(Base):
    __tablename__ = "services"

    id = Column(Integer, primary_key=True, index=True)
    salon_id = Column(Integer, ForeignKey("salons.id", ondelete="CASCADE"), nullable=False)
    name = Column(String, nullable=False, index=True)
    price = Column(Float, nullable=False)

    # Relational mapping back to Salon
    salon = relationship("Salon", back_populates="services")

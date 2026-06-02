from sqlalchemy.orm import Session
from app.database import engine, Base, SessionLocal
from app import models

# Sample data
MOCK_SALONS = [
    {
        "name": "Śródmieście Beauty & Spa",
        "address": "Nowy Świat 42, 00-004 Warszawa",
        "district": "Śródmieście",
        "latitude": 52.2325,
        "longitude": 21.0195,
        "phone": "+48 22 123 45 67",
        "website": "https://srodmiesciebeautyspa.pl",
        "price_range": "$$$",
        "rating": 4.8,
        "reviews_count": 5,
        "source": "Merged",
        "services": [
            {"name": "Manicure Hybrydowy", "price": 120.0},
            {"name": "Pedicure Klasyczny", "price": 150.0},
            {"name": "Masaż Relaksacyjny (60 min)", "price": 200.0},
            {"name": "Zabieg Nawilżający Twarz", "price": 250.0}
        ],
        "reviews": [
            {
                "author": "Anna Kowalska",
                "rating": 5.0,
                "text": "Przecudowne miejsce, bardzo profesjonalne podejście i pyszna kawa. Hybryda trzyma się już trzeci tydzień!",
                "timestamp": "2026-05-15T14:30:00Z",
                "source": "Booksy"
            },
            {
                "author": "Jan Nowak",
                "rating": 4.0,
                "text": "Masaż był świetny, ale salon miał małe opóźnienie (10 minut). Ogólnie polecam.",
                "timestamp": "2026-05-10T18:15:00Z",
                "source": "Google"
            },
            {
                "author": "Marta Wiśniewska",
                "rating": 5.0,
                "text": "Cudowna atmosfera. Pani wykonująca zabieg na twarz była niezwykle delikatna i pomocna w doborze pielęgnacji.",
                "timestamp": "2026-05-01T11:00:00Z",
                "source": "Booksy"
            }
        ]
    },
    {
        "name": "Mokotów Hair Concept",
        "address": "Puławska 12, 02-515 Warszawa",
        "district": "Mokotów",
        "latitude": 52.2110,
        "longitude": 21.0210,
        "phone": "+48 22 987 65 43",
        "website": "https://mokotowhair.pl",
        "price_range": "$$",
        "rating": 4.6,
        "reviews_count": 4,
        "source": "Merged",
        "services": [
            {"name": "Strzyżenie damskie + modelowanie", "price": 160.0},
            {"name": "Strzyżenie męskie", "price": 80.0},
            {"name": "Koloryzacja Jednolita", "price": 280.0},
            {"name": "Pielęgnacja Keratynowa", "price": 350.0}
        ],
        "reviews": [
            {
                "author": "Katarzyna Lewandowska",
                "rating": 5.0,
                "text": "Pan Tomek to czarodziej! Kolor wyszedł dokładnie taki, o jaki prosiłam. Polecam z całego serca.",
                "timestamp": "2026-05-20T10:00:00Z",
                "source": "Booksy"
            },
            {
                "author": "Piotr Zieliński",
                "rating": 4.0,
                "text": "Dobre męskie strzyżenie, szybko i sprawnie. Ceny standardowe jak na Warszawę.",
                "timestamp": "2026-05-18T16:45:00Z",
                "source": "Google"
            }
        ]
    },
    {
        "name": "Wola Nail Bar",
        "address": "Grzybowska 61, 00-844 Warszawa",
        "district": "Wola",
        "latitude": 52.2340,
        "longitude": 20.9850,
        "phone": "+48 730 000 111",
        "website": "https://wolanailbar.pl",
        "price_range": "$$",
        "rating": 4.9,
        "reviews_count": 3,
        "source": "Booksy",
        "services": [
            {"name": "Manicure Klasyczny", "price": 80.0},
            {"name": "Manicure Hybrydowy", "price": 110.0},
            {"name": "Przedłużanie paznokci żelem", "price": 190.0}
        ],
        "reviews": [
            {
                "author": "Małgorzata Dąbrowska",
                "rating": 5.0,
                "text": "Najlepsze paznokcie w Warszawie! Bardzo czysto, sterylne narzędzia otwierane przy kliencie.",
                "timestamp": "2026-05-28T09:15:00Z",
                "source": "Booksy"
            }
        ]
    },
    {
        "name": "Ursynów Skin & Laser Clinic",
        "address": "Al. Komisji Edukacji Narodowej 83, 02-797 Warszawa",
        "district": "Ursynów",
        "latitude": 52.1485,
        "longitude": 21.0425,
        "phone": "+48 22 444 55 66",
        "website": "https://ursynowskinclinic.pl",
        "price_range": "$$$",
        "rating": 4.7,
        "reviews_count": 6,
        "source": "Google",
        "services": [
            {"name": "Peeling Kawitacyjny", "price": 150.0},
            {"name": "Mikrodermabrazja Diamentowa", "price": 220.0},
            {"name": "Depilacja Laserowa (Pachy)", "price": 180.0}
        ],
        "reviews": [
            {
                "author": "Magdalena Wójcik",
                "rating": 5.0,
                "text": "Peeling kawitacyjny bardzo przyjemny, skóra jest gładka i oczyszczona. Pełen profesjonalizm pani kosmetolog.",
                "timestamp": "2026-05-12T12:00:00Z",
                "source": "Google"
            },
            {
                "author": "Tomasz Kamiński",
                "rating": 4.0,
                "text": "Bardzo nowoczesna klinika. Zabiegi laserowe na wysokim poziomie.",
                "timestamp": "2026-04-30T17:30:00Z",
                "source": "Google"
            }
        ]
    },
    {
        "name": "Praga Lash & Brow Studio",
        "address": "Francuska 18, 03-906 Warszawa",
        "district": "Praga-Południe",
        "latitude": 52.2352,
        "longitude": 21.0605,
        "phone": "+48 500 600 700",
        "website": "https://pragalashbrow.pl",
        "price_range": "$",
        "rating": 4.5,
        "reviews_count": 2,
        "source": "Booksy",
        "services": [
            {"name": "Laminacja i lifting rzęs", "price": 130.0},
            {"name": "Regulacja brwi pęsetą", "price": 40.0},
            {"name": "Henna pudrowa brwi z geometrią", "price": 90.0}
        ],
        "reviews": [
            {
                "author": "Ola Szymańska",
                "rating": 4.5,
                "text": "Pięknie zrobiona laminacja, rzęsy wyglądają super naturalnie. Lokal jest malutki ale bardzo przytulny.",
                "timestamp": "2026-05-25T15:20:00Z",
                "source": "Booksy"
            }
        ]
    }
]

def seed_db():
    # Force recreate database tables to start fresh
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    
    db: Session = SessionLocal()
    try:
        for salon_data in MOCK_SALONS:
            db_salon = models.Salon(
                name=salon_data["name"],
                address=salon_data["address"],
                district=salon_data["district"],
                latitude=salon_data["latitude"],
                longitude=salon_data["longitude"],
                phone=salon_data.get("phone"),
                website=salon_data.get("website"),
                price_range=salon_data.get("price_range"),
                rating=salon_data["rating"],
                reviews_count=salon_data["reviews_count"],
                source=salon_data["source"],
                reviews=salon_data["reviews"]
            )
            db.add(db_salon)
            db.commit()
            db.refresh(db_salon)

            for service_data in salon_data["services"]:
                db_service = models.Service(
                    salon_id=db_salon.id,
                    name=service_data["name"],
                    price=service_data["price"]
                )
                db.add(db_service)
        
        db.commit()
        print("Success: Relational databases seeded successfully with Mock Warsaw Salons!")
    except Exception as e:
        print(f"Error seeding database: {e}")
        db.rollback()
    finally:
        db.close()

if __name__ == "__main__":
    seed_db()

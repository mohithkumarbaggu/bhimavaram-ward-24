from pathlib import Path
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, declarative_base

BASE_DIR = Path(__file__).resolve().parent
DB_PATH = BASE_DIR / "ward_data.db"
SQLALCHEMY_DATABASE_URL = f"sqlite:///{DB_PATH}"

engine = create_engine(
    SQLALCHEMY_DATABASE_URL,
    connect_args={"check_same_thread": False},
)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def init_db():
    from sqlalchemy import text
    from models import ActivityLog, Household, Resident, ScanLog, Worker  # noqa: F401
    Base.metadata.create_all(bind=engine)
    # Lightweight column migration for existing SQLite DBs
    with engine.connect() as conn:
        cols = [row[1] for row in conn.execute(text("PRAGMA table_info(residents)")).fetchall()]
        if "guardian_name" not in cols:
            conn.execute(text("ALTER TABLE residents ADD COLUMN guardian_name VARCHAR(200) DEFAULT ''"))
        if "polling_station" not in cols:
            conn.execute(text("ALTER TABLE residents ADD COLUMN polling_station VARCHAR(300) DEFAULT ''"))
        if "search_key" not in cols:
            conn.execute(text("ALTER TABLE residents ADD COLUMN search_key VARCHAR(400) DEFAULT ''"))
        if "aadhaar_number" not in cols:
            conn.execute(text("ALTER TABLE residents ADD COLUMN aadhaar_number VARCHAR(20) DEFAULT ''"))
        if "aadhaar_front_url" not in cols:
            conn.execute(text("ALTER TABLE residents ADD COLUMN aadhaar_front_url VARCHAR(500) DEFAULT ''"))
        if "aadhaar_back_url" not in cols:
            conn.execute(text("ALTER TABLE residents ADD COLUMN aadhaar_back_url VARCHAR(500) DEFAULT ''"))
        conn.commit()


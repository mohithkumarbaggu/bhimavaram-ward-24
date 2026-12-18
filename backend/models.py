from datetime import datetime, timezone
from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
)
from sqlalchemy.orm import relationship
from database import Base


def utcnow():
    return datetime.now(timezone.utc)


class Household(Base):
    __tablename__ = "households"

    id = Column(Integer, primary_key=True, index=True)
    household_code = Column(String(64), unique=True, index=True, nullable=False)
    door_no = Column(String(64), index=True, nullable=False)
    street_name = Column(String(200), index=True, default="")
    locality = Column(String(200), default="Bhimavaram Ward 24")
    ward_no = Column(String(16), default="24", index=True)
    ration_card_no = Column(String(64), default="")
    ration_card_type = Column(String(64), default="")
    welfare_schemes = Column(Text, default="[]")
    notes = Column(Text, default="")
    created_at = Column(DateTime, default=utcnow)
    updated_at = Column(DateTime, default=utcnow, onupdate=utcnow)

    members = relationship("Resident", back_populates="household")


class Resident(Base):
    __tablename__ = "residents"

    id = Column(Integer, primary_key=True, index=True)
    household_id = Column(Integer, ForeignKey("households.id"), nullable=True, index=True)

    full_name = Column(String(200), index=True, nullable=False)
    telugu_name = Column(String(200), default="")
    guardian_name = Column(String(200), default="")
    search_key = Column(String(400), index=True, default="")
    relation_to_head = Column(String(64), default="Self")
    age = Column(Integer, nullable=True)
    gender = Column(String(32), default="")
    dob = Column(String(32), default="")
    phone = Column(String(32), index=True, default="")
    aadhaar_last4 = Column(String(8), default="")
    aadhaar_number = Column(String(20), index=True, default="")
    aadhaar_front_url = Column(String(500), default="")
    aadhaar_back_url = Column(String(500), default="")

    # Voter / Ward Roll fields
    epic_id = Column(String(64), index=True, default="")
    booth_no = Column(String(32), index=True, default="")
    serial_no = Column(String(32), default="")
    polling_station = Column(String(300), default="")

    # Address & Welfare
    occupation = Column(String(128), default="")
    caste = Column(String(120), default="")
    note = Column(Text, default="")
    tdp_member_id = Column(String(64), default="")
    tdp_card_url = Column(String(500), default="")
    welfare_schemes = Column(Text, default="[]")
    door_no = Column(String(64), index=True, default="")
    street_name = Column(String(200), index=True, default="")
    ward_no = Column(String(16), default="24", index=True)

    # Face Recognition
    photo_path = Column(String(500), default="")
    face_embedding = Column(Text, default="")
    face_enrolled = Column(Boolean, default=False, index=True)

    created_at = Column(DateTime, default=utcnow)
    updated_at = Column(DateTime, default=utcnow, onupdate=utcnow)

    household = relationship("Household", back_populates="members")
    scan_logs = relationship("ScanLog", back_populates="matched_resident")


class ScanLog(Base):
    __tablename__ = "scan_logs"

    id = Column(Integer, primary_key=True, index=True)
    scanned_at = Column(DateTime, default=utcnow, index=True)
    matched_resident_id = Column(Integer, ForeignKey("residents.id"), nullable=True)
    confidence = Column(Float, default=0.0)
    scan_type = Column(String(32), default="webcam")
    status = Column(String(32), default="no_match")

    matched_resident = relationship("Resident", back_populates="scan_logs")


class Worker(Base):
    __tablename__ = "workers"

    id = Column(Integer, primary_key=True, index=True)
    full_name = Column(String(200), nullable=False)
    phone = Column(String(32), default="")
    booth_no = Column(String(32), default="24/2")
    passcode_hash = Column(String(128), nullable=False)
    is_active = Column(Boolean, default=True)
    last_login_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=utcnow)


class ActivityLog(Base):
    __tablename__ = "activity_logs"

    id = Column(Integer, primary_key=True, index=True)
    actor_name = Column(String(200), default="System")
    actor_role = Column(String(32), default="admin")
    action = Column(String(64), nullable=False)
    details = Column(Text, default="")
    created_at = Column(DateTime, default=utcnow, index=True)


class HealthService(Base):
    __tablename__ = "health_services"

    id = Column(Integer, primary_key=True, index=True)
    resident_id = Column(Integer, ForeignKey("residents.id"), nullable=True)
    citizen_name = Column(String(200), nullable=False)
    epic_id = Column(String(64), index=True, default="")
    phone = Column(String(32), default="")
    service_type = Column(String(120), default="Medical Camp / Checkup")
    notes = Column(Text, default="")
    prescription = Column(Text, default="")
    status = Column(String(32), index=True, default="pending")
    actor_name = Column(String(200), default="Ward Admin")
    created_at = Column(DateTime, default=utcnow)
    updated_at = Column(DateTime, default=utcnow, onupdate=utcnow)


class WardAlert(Base):
    __tablename__ = "ward_alerts"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(200), nullable=False)
    category = Column(String(64), default="Urgent")
    booth_no = Column(String(64), default="All Booths")
    message = Column(Text, nullable=False)
    actor_name = Column(String(200), default="Ward Admin")
    created_at = Column(DateTime, default=utcnow)


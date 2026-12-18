import base64
import io
import json
import uuid
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any, Dict, List, Optional

import pandas as pd
from fastapi import Depends, FastAPI, File, Form, Header, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import func, or_
from sqlalchemy.orm import Session, joinedload

from database import BASE_DIR, SessionLocal, get_db, init_db
from face_engine import DEFAULT_COSINE_THRESHOLD, DEFAULT_MIN_CONFIDENCE, face_engine
from models import ActivityLog, Household, Resident, ScanLog, Worker
from schemas import HouseholdCreate, ResidentCreate, ResidentUpdate
from seed import seed_sample_data
from translit import phonetic_key, telugu_to_english

UPLOADS_DIR = BASE_DIR / "uploads"
PHOTOS_DIR = UPLOADS_DIR / "photos"
PHOTOS_DIR.mkdir(parents=True, exist_ok=True)


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    db = SessionLocal()
    try:
        if db.query(Resident).count() == 0 and db.query(Household).count() == 0:
            seed_sample_data(db)
    finally:
        db.close()
    yield


app = FastAPI(
    title="Bhimavaram Ward No. 24 — Ward Data & Face Scan Search API",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.mount("/uploads", StaticFiles(directory=str(UPLOADS_DIR)), name="uploads")


def parse_json_list(raw: Optional[str]) -> List[str]:
    if not raw:
        return []
    try:
        val = json.loads(raw)
        if isinstance(val, list):
            return [str(x).strip() for x in val if str(x).strip()]
    except Exception:
        pass
    return [x.strip() for x in raw.split(",") if x.strip()]


def serialize_resident(r: Resident, include_household: bool = True) -> Dict[str, Any]:
    data: Dict[str, Any] = {
        "id": r.id,
        "household_id": r.household_id,
        "full_name": r.full_name,
        "telugu_name": r.telugu_name or "",
        "guardian_name": r.guardian_name or "",
        "relation_to_head": r.relation_to_head or "Self",
        "age": r.age,
        "gender": r.gender or "",
        "dob": r.dob or "",
        "phone": r.phone or "",
        "aadhaar_last4": r.aadhaar_last4 or "",
        "aadhaar_number": r.aadhaar_number or "",
        "aadhaar_front_url": r.aadhaar_front_url or None,
        "aadhaar_back_url": r.aadhaar_back_url or None,
        "epic_id": r.epic_id or "",
        "booth_no": r.booth_no or "",
        "serial_no": r.serial_no or "",
        "polling_station": r.polling_station or "",
        "occupation": r.occupation or "",
        "caste": getattr(r, "caste", "") or "",
        "note": getattr(r, "note", "") or "",
        "tdp_member_id": getattr(r, "tdp_member_id", "") or "",
        "tdp_card_url": getattr(r, "tdp_card_url", "") or "",
        "welfare_schemes": parse_json_list(r.welfare_schemes),
        "door_no": r.door_no or "",
        "street_name": r.street_name or "",
        "ward_no": r.ward_no or "24",
        "photo_url": f"/uploads/photos/{Path(r.photo_path).name}" if r.photo_path else None,
        "face_enrolled": bool(r.face_enrolled),
        "created_at": r.created_at.isoformat() if r.created_at else None,
        "updated_at": r.updated_at.isoformat() if r.updated_at else None,
    }
    if include_household and r.household is not None:
        data["household"] = {
            "id": r.household.id,
            "household_code": r.household.household_code,
            "door_no": r.household.door_no,
            "street_name": r.household.street_name,
            "locality": r.household.locality,
            "ward_no": r.household.ward_no,
            "ration_card_no": r.household.ration_card_no,
            "ration_card_type": r.household.ration_card_type,
            "welfare_schemes": parse_json_list(r.household.welfare_schemes),
        }
    return data


def serialize_household(h: Household, include_members: bool = False) -> Dict[str, Any]:
    data: Dict[str, Any] = {
        "id": h.id,
        "household_code": h.household_code,
        "door_no": h.door_no,
        "street_name": h.street_name or "",
        "locality": h.locality or "Bhimavaram Ward 24",
        "ward_no": h.ward_no or "24",
        "ration_card_no": h.ration_card_no or "",
        "ration_card_type": h.ration_card_type or "",
        "welfare_schemes": parse_json_list(h.welfare_schemes),
        "notes": h.notes or "",
        "member_count": len(h.members) if h.members is not None else 0,
    }
    if include_members:
        data["members"] = [serialize_resident(m, include_household=False) for m in h.members]
    return data


def save_resident_photo_and_embedding(
    resident: Resident, image_bytes: bytes, require_face: bool = True
) -> Dict[str, Any]:
    try:
        bgr = face_engine.decode_image(image_bytes)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Invalid image file: {exc}")

    embedding, faces_meta = face_engine.detect_and_extract(bgr)
    if require_face and embedding is None:
        raise HTTPException(
            status_code=422,
            detail="No clear face detected in the image. Please ensure good lighting and face the camera directly.",
        )

    # Remove old photo if present
    if resident.photo_path:
        old_file = PHOTOS_DIR / Path(resident.photo_path).name
        if old_file.exists():
            old_file.unlink(missing_ok=True)

    filename = f"resident_{resident.id}_{uuid.uuid4().hex[:8]}.jpg"
    dest = PHOTOS_DIR / filename
    # Save normalized JPEG
    import cv2

    cv2.imwrite(str(dest), bgr, [int(cv2.IMWRITE_JPEG_QUALITY), 92])
    resident.photo_path = filename

    if embedding is not None:
        resident.face_embedding = json.dumps(embedding)
        resident.face_enrolled = True

    return {
        "face_detected": embedding is not None,
        "faces_count": len(faces_meta),
        "faces": faces_meta,
    }


@app.get("/api/health")
def health(db: Session = Depends(get_db)):
    return {
        "status": "ok",
        "ward": "Bhimavaram Municipality - Ward No. 24",
        "state": "Andhra Pradesh",
        "residents_count": db.query(Resident).count(),
        "enrolled_faces": db.query(Resident).filter(Resident.face_enrolled.is_(True)).count(),
    }


@app.get("/api/stats")
def get_stats(db: Session = Depends(get_db)):
    total_residents = db.query(Resident).count()
    enrolled_faces = db.query(Resident).filter(Resident.face_enrolled.is_(True)).count()
    total_households = db.query(Household).count()
    voters_linked = (
        db.query(Resident)
        .filter(Resident.epic_id.isnot(None), Resident.epic_id != "")
        .count()
    )
    recent_scans = db.query(ScanLog).count()

    street_rows = (
        db.query(Resident.street_name, func.count(Resident.id))
        .filter(Resident.street_name != "")
        .group_by(Resident.street_name)
        .order_by(func.count(Resident.id).desc())
        .limit(10)
        .all()
    )
    booth_rows = (
        db.query(Resident.booth_no, func.count(Resident.id))
        .filter(Resident.booth_no != "")
        .group_by(Resident.booth_no)
        .order_by(Resident.booth_no.asc())
        .all()
    )

    return {
        "total_residents": total_residents,
        "enrolled_faces": enrolled_faces,
        "total_households": total_households,
        "voters_linked": voters_linked,
        "total_scans": recent_scans,
        "streets": [{"name": s, "count": c} for s, c in street_rows],
        "booths": [{"booth_no": b, "count": c} for b, c in booth_rows],
    }


@app.get("/api/residents")
def list_residents(
    q: str = Query("", description="Search name, door no, phone, EPIC ID, street"),
    gender: str = Query("", description="Filter by gender"),
    booth_no: str = Query("", description="Filter by booth number"),
    face_enrolled: Optional[bool] = Query(None, description="Filter by face enrollment"),
    verification_status: str = Query("", description="Filter verified or pending details"),
    welfare_scheme: str = Query("", description="Filter by welfare scheme"),
    limit: int = Query(100, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    query = db.query(Resident).options(joinedload(Resident.household))

    if q.strip():
        term = f"%{q.strip()}%"
        pkey = phonetic_key(q.strip())
        filters = [
            Resident.full_name.ilike(term),
            Resident.telugu_name.ilike(term),
            Resident.guardian_name.ilike(term),
            Resident.door_no.ilike(term),
            Resident.street_name.ilike(term),
            Resident.phone.ilike(term),
            Resident.aadhaar_number.ilike(term),
            Resident.epic_id.ilike(term),
            Resident.booth_no.ilike(term),
            Resident.occupation.ilike(term),
        ]
        if pkey:
            filters.append(Resident.search_key.ilike(f"%{pkey}%"))
        query = query.filter(or_(*filters))

    if gender.strip():
        query = query.filter(Resident.gender.ilike(gender.strip()))
    if booth_no.strip():
        query = query.filter(Resident.booth_no == booth_no.strip())
    if face_enrolled is not None:
        query = query.filter(Resident.face_enrolled.is_(face_enrolled))
    if verification_status.strip().lower() == "verified":
        query = query.filter(
            Resident.phone != "",
            Resident.aadhaar_number != "",
            Resident.aadhaar_front_url != "",
            Resident.aadhaar_back_url != "",
        )
    elif verification_status.strip().lower() == "pending":
        query = query.filter(
            or_(
                Resident.phone == "",
                Resident.phone.is_(None),
                Resident.aadhaar_number == "",
                Resident.aadhaar_number.is_(None),
                Resident.aadhaar_front_url == "",
                Resident.aadhaar_front_url.is_(None),
                Resident.aadhaar_back_url == "",
                Resident.aadhaar_back_url.is_(None),
            )
        )
    if welfare_scheme.strip():
        query = query.filter(Resident.welfare_schemes.ilike(f"%{welfare_scheme.strip()}%"))

    total = query.count()
    rows = query.order_by(Resident.id.desc()).offset(offset).limit(limit).all()

    return {
        "total": total,
        "items": [serialize_resident(r) for r in rows],
    }


@app.get("/api/residents/{resident_id}")
def get_resident(resident_id: int, db: Session = Depends(get_db)):
    r = (
        db.query(Resident)
        .options(joinedload(Resident.household))
        .filter(Resident.id == resident_id)
        .first()
    )
    if not r:
        raise HTTPException(status_code=404, detail="Resident not found")

    data = serialize_resident(r)
    if r.household:
        siblings = (
            db.query(Resident)
            .filter(Resident.household_id == r.household_id, Resident.id != r.id)
            .all()
        )
        data["family_members"] = [serialize_resident(s, include_household=False) for s in siblings]
    else:
        data["family_members"] = []
    return data


@app.post("/api/residents")
def create_resident(payload: ResidentCreate, db: Session = Depends(get_db)):
    household_id = payload.household_id
    door_no = payload.door_no.strip()
    street_name = payload.street_name.strip()
    ward_no = payload.ward_no.strip() or "24"

    # Auto-link or create household if door_no is provided without household_id
    if household_id is None and door_no:
        existing_hh = (
            db.query(Household)
            .filter(Household.door_no == door_no, Household.ward_no == ward_no)
            .first()
        )
        if existing_hh:
            household_id = existing_hh.id
            if not street_name:
                street_name = existing_hh.street_name
        else:
            code = f"BVRM-W{ward_no}-HH{uuid.uuid4().hex[:5].upper()}"
            new_hh = Household(
                household_code=code,
                door_no=door_no,
                street_name=street_name,
                ward_no=ward_no,
                welfare_schemes=json.dumps(payload.welfare_schemes),
            )
            db.add(new_hh)
            db.flush()
            household_id = new_hh.id

    raw_name = payload.full_name.strip()
    telugu_name = payload.telugu_name.strip()
    if any("\u0c00" <= c <= "\u0c7f" for c in raw_name) and not telugu_name:
        telugu_name = raw_name
        full_name = telugu_to_english(raw_name)
    else:
        full_name = raw_name

    res = Resident(
        household_id=household_id,
        full_name=full_name,
        telugu_name=telugu_name,
        guardian_name=payload.guardian_name.strip(),
        search_key=f"{phonetic_key(full_name)} {phonetic_key(payload.guardian_name)}".strip(),
        relation_to_head=payload.relation_to_head.strip() or "Self",
        age=payload.age,
        gender=payload.gender.strip(),
        dob=payload.dob.strip(),
        phone=payload.phone.strip(),
        aadhaar_last4=(payload.aadhaar_number.strip()[-4:] if payload.aadhaar_number.strip() else payload.aadhaar_last4.strip()[:4]),
        aadhaar_number=payload.aadhaar_number.strip(),
        epic_id=payload.epic_id.strip().upper(),
        booth_no=payload.booth_no.strip(),
        serial_no=payload.serial_no.strip(),
        polling_station=payload.polling_station.strip(),
        occupation=payload.occupation.strip(),
        welfare_schemes=json.dumps(payload.welfare_schemes),
        door_no=door_no,
        street_name=street_name,
        ward_no=ward_no,
    )
    db.add(res)
    db.commit()
    db.refresh(res)
    return serialize_resident(res)


@app.put("/api/residents/{resident_id}")
def update_resident(
    resident_id: int,
    payload: ResidentUpdate,
    request: Request,
    db: Session = Depends(get_db),
):
    res = db.query(Resident).filter(Resident.id == resident_id).first()
    if not res:
        raise HTTPException(status_code=404, detail="Resident not found")

    actor_role = (request.headers.get("X-Actor-Role") or "admin").strip().lower()
    update_data = payload.model_dump(exclude_unset=True)
    if actor_role == "volunteer":
        update_data = {
            k: v
            for k, v in update_data.items()
            if k in {"phone", "aadhaar_number", "aadhaar_last4", "caste", "note", "tdp_member_id"}
        }
    for key, val in update_data.items():
        if key == "welfare_schemes" and val is not None:
            setattr(res, key, json.dumps(val))
        elif key == "epic_id" and isinstance(val, str):
            setattr(res, key, val.strip().upper())
        elif key == "aadhaar_last4" and isinstance(val, str):
            setattr(res, key, val.strip()[:4])
        elif isinstance(val, str):
            setattr(res, key, val.strip())
        else:
            setattr(res, key, val)

    db.commit()
    db.refresh(res)
    return serialize_resident(res)


@app.delete("/api/residents/{resident_id}")
def delete_resident(resident_id: int, db: Session = Depends(get_db)):
    res = db.query(Resident).filter(Resident.id == resident_id).first()
    if not res:
        raise HTTPException(status_code=404, detail="Resident not found")
    if res.photo_path:
        old_file = PHOTOS_DIR / Path(res.photo_path).name
        if old_file.exists():
            old_file.unlink(missing_ok=True)
    db.delete(res)
    db.commit()
    return {"deleted": True, "id": resident_id}


@app.post("/api/residents/{resident_id}/enroll-face")
async def enroll_face(
    resident_id: int,
    request: Request,
    file: Optional[UploadFile] = File(None),
    image_base64: Optional[str] = Form(None),
    db: Session = Depends(get_db),
):
    res = db.query(Resident).filter(Resident.id == resident_id).first()
    if not res:
        raise HTTPException(status_code=404, detail="Resident not found")

    image_bytes: Optional[bytes] = None
    if file is not None:
        image_bytes = await file.read()
    elif image_base64:
        raw_b64 = image_base64.split(",", 1)[-1]
        image_bytes = base64.b64decode(raw_b64)
    elif "application/json" in (request.headers.get("content-type") or ""):
        try:
            j = await request.json()
            if j.get("image_base64"):
                raw_b64 = str(j["image_base64"]).split(",", 1)[-1]
                image_bytes = base64.b64decode(raw_b64)
        except Exception:
            pass

    if not image_bytes:
        raise HTTPException(status_code=400, detail="No image provided")

    meta = save_resident_photo_and_embedding(res, image_bytes, require_face=True)
    db.commit()
    db.refresh(res)
    face_engine.invalidate_cache()

    return {
        "resident": serialize_resident(res),
        "detection": meta,
    }


@app.post("/api/residents/{resident_id}/aadhaar")
def update_resident_aadhaar(
    resident_id: int,
    payload: Dict[str, Any],
    db: Session = Depends(get_db),
):
    res = db.query(Resident).filter(Resident.id == resident_id).first()
    if not res:
        raise HTTPException(status_code=404, detail="Resident not found")

    aadhaar_num = "".join(c for c in str(payload.get("aadhaar_number", "")) if c.isdigit())
    if aadhaar_num:
        if len(aadhaar_num) != 12:
            raise HTTPException(status_code=400, detail="Aadhaar number must be exactly 12 digits.")
        res.aadhaar_number = aadhaar_num
        res.aadhaar_last4 = aadhaar_num[-4:]

    voter_key = (res.epic_id or f"ID_{resident_id}").strip().upper().replace("/", "_")
    voter_dir = PHOTOS_DIR / "voters" / voter_key
    voter_dir.mkdir(parents=True, exist_ok=True)

    for side, attr in [("front_base64", "aadhaar_front_url"), ("back_base64", "aadhaar_back_url")]:
        b64 = payload.get(side)
        if b64:
            raw_b64 = str(b64).split(",", 1)[-1]
            img_bytes = base64.b64decode(raw_b64)
            side_name = side.split("_")[0]
            fname = f"aadhaar_{side_name}.jpg"
            (voter_dir / fname).write_bytes(img_bytes)
            setattr(res, attr, f"/uploads/photos/voters/{voter_key}/{fname}")

    db.commit()
    db.refresh(res)
    _log_activity(
        db,
        actor_name="Ward Staff",
        actor_role="staff",
        action="AADHAAR_UPDATE",
        details=f"Updated Aadhaar for {res.full_name} ({res.epic_id or res.id})",
    )
    return {"resident": serialize_resident(res)}


@app.post("/api/face-search")
async def face_search(
    request: Request,
    file: Optional[UploadFile] = File(None),
    image_base64: Optional[str] = Form(None),
    scan_type: str = Form("webcam"),
    threshold: float = Form(DEFAULT_COSINE_THRESHOLD),
    min_confidence: float = Form(DEFAULT_MIN_CONFIDENCE),
    db: Session = Depends(get_db),
):
    emb_fast: Optional[List[float]] = None
    faces_meta: List[Dict[str, Any]] = []
    bgr = None

    if "application/json" in (request.headers.get("content-type") or ""):
        try:
            j = await request.json()
            if isinstance(j.get("embedding"), list) and len(j["embedding"]) > 0:
                emb_fast = [float(x) for x in j["embedding"]]
                faces_meta = [{"detection_score": 1.0}]
            scan_type = str(j.get("scan_type") or scan_type)
            threshold = float(j.get("threshold") or threshold)
            min_confidence = float(j.get("min_confidence") or min_confidence)
        except Exception:
            pass

    if emb_fast is None:
        image_bytes: Optional[bytes] = None
        if file is not None:
            image_bytes = await file.read()
        elif image_base64:
            raw_b64 = image_base64.split(",", 1)[-1]
            image_bytes = base64.b64decode(raw_b64)

        if not image_bytes:
            raise HTTPException(status_code=400, detail="No image provided")

        try:
            bgr = face_engine.decode_image(image_bytes)
        except Exception as exc:
            raise HTTPException(status_code=400, detail=f"Invalid image: {exc}")

        emb_fast, faces_meta = face_engine.detect_and_extract(bgr)
    if emb_fast is None:
        log = ScanLog(
            matched_resident_id=None,
            confidence=0.0,
            scan_type=scan_type,
            status="no_face",
        )
        db.add(log)
        db.commit()
        return {
            "face_detected": False,
            "faces": [],
            "matches": [],
            "message": "No face detected in frame.",
        }

    enrolled = (
        db.query(Resident.id, Resident.face_embedding)
        .filter(Resident.face_enrolled.is_(True), Resident.face_embedding != "")
        .all()
    )
    candidates = [(rid, emb) for rid, emb in enrolled]

    matches = face_engine.find_matches_multi(
        [emb_fast],
        candidates,
        threshold=threshold,
        min_confidence=min_confidence,
        top_k=5,
    )

    if not matches and bgr is not None:
        probes, _ = face_engine.detect_and_extract_probes(bgr)
        if len(probes) > 1:
            matches = face_engine.find_matches_multi(
                probes,
                candidates,
                threshold=threshold,
                min_confidence=min_confidence,
                top_k=5,
            )

    enriched_matches = []
    if matches:
        matched_ids = [m["resident_id"] for m in matches]
        residents_by_id = {
            r.id: r
            for r in db.query(Resident)
            .options(joinedload(Resident.household))
            .filter(Resident.id.in_(matched_ids))
            .all()
        }
        for m in matches:
            r = residents_by_id.get(m["resident_id"])
            if r:
                family = []
                if r.household_id:
                    fam_rows = (
                        db.query(Resident)
                        .filter(
                            Resident.household_id == r.household_id,
                            Resident.id != r.id,
                        )
                        .all()
                    )
                    family = [
                        serialize_resident(f, include_household=False) for f in fam_rows
                    ]
                res_dict = serialize_resident(r)
                res_dict["family_members"] = family
                enriched_matches.append(
                    {
                        "similarity": m["similarity"],
                        "confidence": m["confidence"],
                        "resident": res_dict,
                    }
                )

    top_match = enriched_matches[0] if enriched_matches else None
    log = ScanLog(
        matched_resident_id=top_match["resident"]["id"] if top_match else None,
        confidence=top_match["confidence"] if top_match else 0.0,
        scan_type=scan_type,
        status="matched" if top_match else "no_match",
    )
    db.add(log)
    db.commit()

    return {
        "face_detected": True,
        "faces": faces_meta,
        "enrolled_pool_size": len(enrolled),
        "matches": enriched_matches,
    }


@app.get("/api/scan-logs")
def get_scan_logs(limit: int = Query(25, ge=1, le=100), db: Session = Depends(get_db)):
    logs = (
        db.query(ScanLog)
        .options(joinedload(ScanLog.matched_resident))
        .order_by(ScanLog.scanned_at.desc())
        .limit(limit)
        .all()
    )
    return {
        "items": [
            {
                "id": l.id,
                "scanned_at": l.scanned_at.isoformat() if l.scanned_at else None,
                "confidence": l.confidence,
                "scan_type": l.scan_type,
                "status": l.status,
                "matched_resident": (
                    {
                        "id": l.matched_resident.id,
                        "full_name": l.matched_resident.full_name,
                        "door_no": l.matched_resident.door_no,
                        "photo_url": (
                            f"/uploads/photos/{Path(l.matched_resident.photo_path).name}"
                            if l.matched_resident.photo_path
                            else None
                        ),
                    }
                    if l.matched_resident
                    else None
                ),
            }
            for l in logs
        ]
    }


@app.get("/api/households")
def list_households(
    q: str = Query(""),
    limit: int = Query(100, ge=1, le=500),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
):
    query = db.query(Household).options(joinedload(Household.members))
    if q.strip():
        term = f"%{q.strip()}%"
        query = query.filter(
            or_(
                Household.household_code.ilike(term),
                Household.door_no.ilike(term),
                Household.street_name.ilike(term),
                Household.ration_card_no.ilike(term),
            )
        )
    total = query.count()
    rows = query.order_by(Household.door_no.asc()).offset(offset).limit(limit).all()
    return {
        "total": total,
        "items": [serialize_household(h, include_members=True) for h in rows],
    }


@app.post("/api/households")
def create_household(payload: HouseholdCreate, db: Session = Depends(get_db)):
    code = (
        payload.household_code.strip()
        if payload.household_code
        else f"BVRM-W{payload.ward_no}-HH{uuid.uuid4().hex[:5].upper()}"
    )
    hh = Household(
        household_code=code,
        door_no=payload.door_no.strip(),
        street_name=payload.street_name.strip(),
        locality=payload.locality.strip() or "Bhimavaram Ward 24",
        ward_no=payload.ward_no.strip() or "24",
        ration_card_no=payload.ration_card_no.strip(),
        ration_card_type=payload.ration_card_type.strip(),
        welfare_schemes=json.dumps(payload.welfare_schemes),
        notes=payload.notes.strip(),
    )
    db.add(hh)
    db.commit()
    db.refresh(hh)
    return serialize_household(hh, include_members=True)


@app.get("/api/import/template")
def download_import_template():
    sample = pd.DataFrame(
        [
            {
                "full_name": "Rama Krishna Rao",
                "telugu_name": "రామ కృష్ణ రావు",
                "relation_to_head": "Self",
                "age": 48,
                "gender": "Male",
                "phone": "9848001122",
                "aadhaar_last4": "1234",
                "epic_id": "AP241420999",
                "booth_no": "142",
                "serial_no": "999",
                "door_no": "24-5-10",
                "street_name": "Kovvada Road",
                "ward_no": "24",
                "occupation": "Business",
                "welfare_schemes": "Deepam-2, Arogyasri",
                "ration_card_no": "WAP051802400999",
                "ration_card_type": "Rice Card",
            }
        ]
    )
    buf = io.StringIO()
    sample.to_csv(buf, index=False)
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv",
        headers={
            "Content-Disposition": "attachment; filename=bhimavaram_ward24_template.csv"
        },
    )


@app.post("/api/import")
async def import_ward_data(
    file: UploadFile = File(...), db: Session = Depends(get_db)
):
    content = await file.read()
    filename = (file.filename or "").lower()
    try:
        if filename.endswith(".xlsx") or filename.endswith(".xls"):
            df = pd.read_excel(io.BytesIO(content))
        else:
            df = pd.read_csv(io.BytesIO(content))
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Could not parse file: {exc}")

    df.columns = [str(c).strip().lower().replace(" ", "_") for c in df.columns]
    if "full_name" not in df.columns and "name" not in df.columns:
        raise HTTPException(
            status_code=400,
            detail="File must contain a 'full_name' (or 'name') column.",
        )

    created_residents = 0
    created_households = 0

    def get_str(row: pd.Series, *keys: str, default: str = "") -> str:
        for k in keys:
            if k in row and pd.notna(row[k]):
                val = str(row[k]).strip()
                if val.endswith(".0") and val[:-2].isdigit():
                    val = val[:-2]
                return val
        return default

    for _, row in df.iterrows():
        full_name = get_str(row, "full_name", "name", "voter_name")
        if not full_name:
            continue

        door_no = get_str(row, "door_no", "house_no", "d_no")
        street_name = get_str(row, "street_name", "street", "locality")
        ward_no = get_str(row, "ward_no", "ward", default="24") or "24"
        schemes_raw = get_str(row, "welfare_schemes", "schemes")
        schemes_list = [s.strip() for s in schemes_raw.split(",") if s.strip()]

        household_id = None
        if door_no:
            hh = (
                db.query(Household)
                .filter(Household.door_no == door_no, Household.ward_no == ward_no)
                .first()
            )
            if not hh:
                hh = Household(
                    household_code=f"BVRM-W{ward_no}-HH{uuid.uuid4().hex[:5].upper()}",
                    door_no=door_no,
                    street_name=street_name,
                    ward_no=ward_no,
                    ration_card_no=get_str(row, "ration_card_no"),
                    ration_card_type=get_str(row, "ration_card_type"),
                    welfare_schemes=json.dumps(schemes_list),
                )
                db.add(hh)
                db.flush()
                created_households += 1
            household_id = hh.id

        age_val = None
        age_str = get_str(row, "age")
        if age_str.isdigit():
            age_val = int(age_str)

        res = Resident(
            household_id=household_id,
            full_name=full_name,
            telugu_name=get_str(row, "telugu_name"),
            relation_to_head=get_str(row, "relation_to_head", "relation", default="Self"),
            age=age_val,
            gender=get_str(row, "gender", "sex"),
            dob=get_str(row, "dob"),
            phone=get_str(row, "phone", "mobile"),
            aadhaar_last4=get_str(row, "aadhaar_last4")[:4],
            epic_id=get_str(row, "epic_id", "voter_id").upper(),
            booth_no=get_str(row, "booth_no", "part_no"),
            serial_no=get_str(row, "serial_no", "sl_no"),
            occupation=get_str(row, "occupation"),
            welfare_schemes=json.dumps(schemes_list),
            door_no=door_no,
            street_name=street_name,
            ward_no=ward_no,
        )
        db.add(res)
        created_residents += 1

    db.commit()
    return {
        "imported_residents": created_residents,
        "created_households": created_households,
    }


@app.get("/api/export")
def export_ward_data(
    format: str = Query("csv", pattern="^(csv|xlsx)$"),
    q: str = Query(""),
    db: Session = Depends(get_db),
):
    query = db.query(Resident).options(joinedload(Resident.household))
    if q.strip():
        term = f"%{q.strip()}%"
        query = query.filter(
            or_(
                Resident.full_name.ilike(term),
                Resident.door_no.ilike(term),
                Resident.street_name.ilike(term),
                Resident.phone.ilike(term),
                Resident.epic_id.ilike(term),
            )
        )
    rows = query.order_by(Resident.door_no.asc(), Resident.id.asc()).all()

    records = []
    for r in rows:
        records.append(
            {
                "ID": r.id,
                "Full Name": r.full_name,
                "Telugu Name": r.telugu_name or "",
                "Relation": r.relation_to_head or "",
                "Age": r.age or "",
                "Gender": r.gender or "",
                "Phone": r.phone or "",
                "EPIC ID": r.epic_id or "",
                "Booth No": r.booth_no or "",
                "Serial No": r.serial_no or "",
                "Door No": r.door_no or "",
                "Street": r.street_name or "",
                "Ward No": r.ward_no or "24",
                "Occupation": r.occupation or "",
                "Welfare Schemes": ", ".join(parse_json_list(r.welfare_schemes)),
                "Face Enrolled": "Yes" if r.face_enrolled else "No",
                "Household Code": r.household.household_code if r.household else "",
                "Ration Card": r.household.ration_card_no if r.household else "",
            }
        )

    df = pd.DataFrame(records)
    if format == "xlsx":
        buf = io.BytesIO()
        with pd.ExcelWriter(buf, engine="openpyxl") as writer:
            df.to_excel(writer, index=False, sheet_name="Ward_24_Residents")
        buf.seek(0)
        return StreamingResponse(
            buf,
            media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            headers={
                "Content-Disposition": "attachment; filename=bhimavaram_ward24_residents.xlsx"
            },
        )

    buf_str = io.StringIO()
    df.to_csv(buf_str, index=False)
    return StreamingResponse(
        iter([buf_str.getvalue()]),
        media_type="text/csv",
        headers={
            "Content-Disposition": "attachment; filename=bhimavaram_ward24_residents.csv"
        },
    )


@app.get("/api/residents/{resident_id}/qr")
def get_resident_qr(resident_id: int, db: Session = Depends(get_db)):
    import qrcode

    r = db.query(Resident).filter(Resident.id == resident_id).first()
    if not r:
        raise HTTPException(status_code=404, detail="Resident not found")

    payload = json.dumps(
        {
            "ward": r.ward_no or "24",
            "id": r.id,
            "epic": r.epic_id or "",
            "name": r.full_name,
            "door": r.door_no or "",
            "booth": r.booth_no or "",
            "sl": r.serial_no or "",
        },
        ensure_ascii=False,
    )
    img = qrcode.make(payload)
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    buf.seek(0)
    return StreamingResponse(
        buf,
        media_type="image/png",
        headers={
            "Content-Disposition": f"inline; filename=ward24_qr_{r.epic_id or r.id}.png"
        },
    )


@app.get("/api/qr-lookup")
def qr_lookup(code: str = Query(..., min_length=1), db: Session = Depends(get_db)):
    raw = code.strip()
    resident = None

    # 1. Try JSON payload generated by our QR generator
    if raw.startswith("{"):
        try:
            obj = json.loads(raw)
            rid = obj.get("id")
            epic = str(obj.get("epic", "")).strip().upper()
            if rid:
                resident = (
                    db.query(Resident)
                    .options(joinedload(Resident.household))
                    .filter(Resident.id == int(rid))
                    .first()
                )
            if not resident and epic:
                resident = (
                    db.query(Resident)
                    .options(joinedload(Resident.household))
                    .filter(Resident.epic_id == epic)
                    .first()
                )
        except Exception:
            pass

    # 2. Try BVRM24|ID:..|EPIC:.. format, plain EPIC / numeric ID, or embedded ECI EPIC regex
    if not resident:
        import re
        upper_raw = raw.upper()
        if raw.isdigit():
            resident = (
                db.query(Resident)
                .options(joinedload(Resident.household))
                .filter(Resident.id == int(raw))
                .first()
            )
        if not resident:
            resident = (
                db.query(Resident)
                .options(joinedload(Resident.household))
                .filter(Resident.epic_id == upper_raw)
                .first()
            )
        if not resident:
            m = re.search(r"\b([A-Z]{3}[0-9]{7})\b", upper_raw)
            if m:
                resident = (
                    db.query(Resident)
                    .options(joinedload(Resident.household))
                    .filter(Resident.epic_id == m.group(1))
                    .first()
                )

    if not resident:
        raise HTTPException(status_code=404, detail="No Ward 24 resident found for this QR code.")

    data = serialize_resident(resident)
    if resident.household_id:
        siblings = (
            db.query(Resident)
            .filter(Resident.household_id == resident.household_id, Resident.id != resident.id)
            .all()
        )
        data["family_members"] = [serialize_resident(s, include_household=False) for s in siblings]
    else:
        data["family_members"] = []

    return {"resident": data}


# --- Passcode Access Control (Ward Admin & Volunteer) ---
PASSCODE_FILE = BASE_DIR / "passcode.json"
DEFAULT_ADMIN_PASSCODE = "2424"
DEFAULT_VOLUNTEER_PASSCODE = "1124"


def _hash_passcode(code: str) -> str:
    import hashlib
    return hashlib.sha256(code.encode("utf-8")).hexdigest()


def _get_passcode_hashes() -> Dict[str, str]:
    defaults = {
        "admin_hash": _hash_passcode(DEFAULT_ADMIN_PASSCODE),
        "volunteer_hash": _hash_passcode(DEFAULT_VOLUNTEER_PASSCODE),
    }
    if PASSCODE_FILE.exists():
        try:
            data = json.loads(PASSCODE_FILE.read_text(encoding="utf-8"))
            if data.get("hash") and not data.get("admin_hash"):
                data["admin_hash"] = data["hash"]
            return {
                "admin_hash": data.get("admin_hash") or defaults["admin_hash"],
                "volunteer_hash": data.get("volunteer_hash") or defaults["volunteer_hash"],
            }
        except Exception:
            pass
    PASSCODE_FILE.write_text(json.dumps(defaults), encoding="utf-8")
    return defaults


def _log_activity(
    db: Session,
    actor_name: str,
    actor_role: str,
    action: str,
    details: str = "",
) -> None:
    try:
        db.add(
            ActivityLog(
                actor_name=actor_name or "System",
                actor_role=actor_role or "admin",
                action=action,
                details=details,
            )
        )
        db.commit()
    except Exception:
        db.rollback()


@app.post("/api/auth/verify")
def verify_passcode(payload: Dict[str, str], db: Session = Depends(get_db)):
    import hmac
    from datetime import datetime, timezone

    role = str(payload.get("role", "admin")).strip().lower()
    if role not in {"admin", "volunteer"}:
        role = "admin"
    code = str(payload.get("passcode", "")).strip()
    worker_name = str(payload.get("worker_name", "")).strip()
    if not code:
        raise HTTPException(status_code=400, detail="Passcode is required.")

    code_hash = _hash_passcode(code)
    hashes = _get_passcode_hashes()

    if role == "volunteer":
        # Check individual registered workers first
        workers = db.query(Worker).filter(Worker.is_active.is_(True)).all()
        matched_worker = None
        for w in workers:
            if hmac.compare_digest(code_hash, w.passcode_hash):
                if not worker_name or worker_name.lower() in w.full_name.lower() or worker_name == w.phone:
                    matched_worker = w
                    break
        if matched_worker:
            matched_worker.last_login_at = datetime.now(timezone.utc)
            db.commit()
            _log_activity(
                db,
                matched_worker.full_name,
                "volunteer",
                "LOGIN",
                f"Worker logged in (Booth {matched_worker.booth_no})",
            )
            return {
                "authenticated": True,
                "role": "volunteer",
                "display_name": matched_worker.full_name,
                "token": uuid.uuid4().hex,
            }
        # Fallback to shared volunteer passcode
        if not hmac.compare_digest(code_hash, hashes["volunteer_hash"]):
            raise HTTPException(status_code=401, detail="Invalid volunteer passcode. Please try again.")
        display = worker_name or "Ward Volunteer"
        _log_activity(db, display, "volunteer", "LOGIN", "Volunteer logged in (shared passcode)")
        return {
            "authenticated": True,
            "role": "volunteer",
            "display_name": display,
            "token": uuid.uuid4().hex,
        }

    if not hmac.compare_digest(code_hash, hashes["admin_hash"]):
        raise HTTPException(status_code=401, detail="Invalid admin passcode. Please try again.")
    _log_activity(db, "Ward Admin", "admin", "LOGIN", "Ward Admin logged in")
    return {
        "authenticated": True,
        "role": "admin",
        "display_name": "Ward Admin",
        "token": uuid.uuid4().hex,
    }


@app.post("/api/auth/change-passcode")
def change_passcode(payload: Dict[str, str]):
    import hmac

    target_role = str(payload.get("target_role", "admin")).strip().lower()
    current = str(payload.get("current_passcode", "")).strip()
    new_code = str(payload.get("new_passcode", "")).strip()
    if len(new_code) < 4:
        raise HTTPException(status_code=400, detail="New passcode must be at least 4 characters.")
    hashes = _get_passcode_hashes()
    if not hmac.compare_digest(_hash_passcode(current), hashes["admin_hash"]):
        raise HTTPException(status_code=401, detail="Current Ward Admin passcode is incorrect.")
    if target_role == "volunteer":
        hashes["volunteer_hash"] = _hash_passcode(new_code)
    else:
        hashes["admin_hash"] = _hash_passcode(new_code)
    PASSCODE_FILE.write_text(json.dumps(hashes), encoding="utf-8")
    return {"updated": True, "target_role": target_role}


def _require_admin(x_actor_role: Optional[str]):
    if (x_actor_role or "").lower() != "admin":
        raise HTTPException(status_code=403, detail="Ward Admin access required.")


@app.get("/api/admin/workers")
def list_workers(
    x_actor_role: Optional[str] = Header(None),
    db: Session = Depends(get_db),
):
    _require_admin(x_actor_role)
    rows = db.query(Worker).order_by(Worker.id.desc()).all()
    return {
        "items": [
            {
                "id": w.id,
                "full_name": w.full_name,
                "phone": w.phone or "",
                "booth_no": w.booth_no or "24/2",
                "is_active": bool(w.is_active),
                "last_login_at": w.last_login_at.isoformat() if w.last_login_at else None,
                "created_at": w.created_at.isoformat() if w.created_at else None,
            }
            for w in rows
        ]
    }


@app.post("/api/admin/workers")
def create_worker(
    payload: Dict[str, Any],
    x_actor_role: Optional[str] = Header(None),
    x_actor_name: Optional[str] = Header(None),
    db: Session = Depends(get_db),
):
    _require_admin(x_actor_role)
    name = str(payload.get("full_name", "")).strip()
    passcode = str(payload.get("passcode", "")).strip()
    if not name or len(passcode) < 4:
        raise HTTPException(
            status_code=400, detail="Worker name and a passcode (min 4 chars) are required."
        )
    w = Worker(
        full_name=name,
        phone=str(payload.get("phone", "")).strip(),
        booth_no=str(payload.get("booth_no", "24/2")).strip() or "24/2",
        passcode_hash=_hash_passcode(passcode),
        is_active=True,
    )
    db.add(w)
    db.commit()
    db.refresh(w)
    _log_activity(
        db,
        x_actor_name or "Ward Admin",
        "admin",
        "WORKER_ADDED",
        f"Added volunteer worker: {w.full_name} (Booth {w.booth_no})",
    )
    return {
        "id": w.id,
        "full_name": w.full_name,
        "phone": w.phone,
        "booth_no": w.booth_no,
        "is_active": bool(w.is_active),
    }


@app.patch("/api/admin/workers/{worker_id}")
def update_worker(
    worker_id: int,
    payload: Dict[str, Any],
    x_actor_role: Optional[str] = Header(None),
    x_actor_name: Optional[str] = Header(None),
    db: Session = Depends(get_db),
):
    _require_admin(x_actor_role)
    w = db.query(Worker).filter(Worker.id == worker_id).first()
    if not w:
        raise HTTPException(status_code=404, detail="Worker not found")
    if "is_active" in payload:
        w.is_active = bool(payload["is_active"])
    if payload.get("passcode"):
        code = str(payload["passcode"]).strip()
        if len(code) < 4:
            raise HTTPException(status_code=400, detail="Passcode must be at least 4 chars.")
        w.passcode_hash = _hash_passcode(code)
    db.commit()
    _log_activity(
        db,
        x_actor_name or "Ward Admin",
        "admin",
        "WORKER_UPDATED",
        f"Updated worker {w.full_name} (active={w.is_active})",
    )
    return {"updated": True, "id": w.id, "is_active": bool(w.is_active)}


@app.delete("/api/admin/workers/{worker_id}")
def delete_worker(
    worker_id: int,
    x_actor_role: Optional[str] = Header(None),
    x_actor_name: Optional[str] = Header(None),
    db: Session = Depends(get_db),
):
    _require_admin(x_actor_role)
    w = db.query(Worker).filter(Worker.id == worker_id).first()
    if not w:
        raise HTTPException(status_code=404, detail="Worker not found")
    wname = w.full_name
    db.delete(w)
    db.commit()
    _log_activity(
        db,
        x_actor_name or "Ward Admin",
        "admin",
        "WORKER_DELETED",
        f"Removed volunteer worker: {wname}",
    )
    return {"deleted": True}


@app.get("/api/admin/logs")
def list_admin_logs(
    limit: int = Query(100, ge=1, le=300),
    x_actor_role: Optional[str] = Header(None),
    db: Session = Depends(get_db),
):
    _require_admin(x_actor_role)
    logs = db.query(ActivityLog).order_by(ActivityLog.created_at.desc()).limit(limit).all()
    return {
        "items": [
            {
                "id": l.id,
                "actor_name": l.actor_name,
                "actor_role": l.actor_role,
                "action": l.action,
                "details": l.details,
                "created_at": l.created_at.isoformat() if l.created_at else None,
            }
            for l in logs
        ]
    }


@app.get("/api/supabase/status")
def supabase_status():
    from supabase_sync import get_supabase_config
    cfg = get_supabase_config()
    return {
        "supabase_url": cfg["url"],
        "has_secret_key": cfg["key"].startswith("sb_secret_") or len(cfg["key"]) > 100,
    }


@app.post("/api/supabase/sync")
def trigger_supabase_sync(
    upload_photos: bool = Query(True),
    upload_pdfs: bool = Query(True),
):
    from supabase_sync import sync_all_to_supabase
    try:
        return sync_all_to_supabase(upload_photos=upload_photos, upload_pdfs=upload_pdfs)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc))


FRONTEND_DIST = BASE_DIR.parent / "frontend" / "dist"
if FRONTEND_DIST.exists():
    app.mount("/", StaticFiles(directory=str(FRONTEND_DIST), html=True), name="frontend")


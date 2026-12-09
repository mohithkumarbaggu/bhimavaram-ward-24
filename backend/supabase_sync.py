import json
import os
import sys
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any, Dict, List, Optional

sys.path.insert(0, str(Path(__file__).resolve().parent))

from database import BASE_DIR, SessionLocal
from models import Household, Resident

DEFAULT_SUPABASE_URL = "https://icedyeuagmkgitkoznxr.supabase.co"
DEFAULT_PUBLISHABLE_KEY = "sb_publishable_NI0EpHVxbjk7gW5W8_1lXw_rhcmDwlY"


def get_supabase_config() -> Dict[str, str]:
    url = os.environ.get("SUPABASE_URL", DEFAULT_SUPABASE_URL).rstrip("/")
    key = (
        os.environ.get("SUPABASE_SECRET_KEY")
        or os.environ.get("SUPABASE_SERVICE_ROLE_KEY")
        or os.environ.get("SUPABASE_KEY")
        or DEFAULT_PUBLISHABLE_KEY
    )
    return {"url": url, "key": key}


def _http_request(
    url: str,
    method: str = "GET",
    headers: Optional[Dict[str, str]] = None,
    data: Optional[bytes] = None,
) -> bytes:
    req = urllib.request.Request(url, data=data, method=method)
    for k, v in (headers or {}).items():
        req.add_header(k, v)
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            return resp.read()
    except urllib.error.HTTPError as exc:
        body = exc.read().decode("utf-8", errors="replace")
        raise RuntimeError(f"Supabase {method} {url} failed ({exc.code}): {body}") from exc


def upload_storage_file(
    bucket: str, remote_path: str, file_path: Path, content_type: str
) -> str:
    cfg = get_supabase_config()
    endpoint = f"{cfg['url']}/storage/v1/object/{bucket}/{remote_path}"
    _http_request(
        endpoint,
        method="POST",
        headers={
            "apikey": cfg["key"],
            "Authorization": f"Bearer {cfg['key']}",
            "Content-Type": content_type,
            "x-upsert": "true",
        },
        data=file_path.read_bytes(),
    )
    return f"{cfg['url']}/storage/v1/object/public/{bucket}/{remote_path}"


def upsert_rows(table: str, rows: List[Dict[str, Any]], batch_size: int = 200) -> int:
    cfg = get_supabase_config()
    endpoint = f"{cfg['url']}/rest/v1/{table}"
    total = 0
    for i in range(0, len(rows), batch_size):
        chunk = rows[i : i + batch_size]
        _http_request(
            endpoint,
            method="POST",
            headers={
                "apikey": cfg["key"],
                "Authorization": f"Bearer {cfg['key']}",
                "Content-Type": "application/json",
                "Prefer": "resolution=merge-duplicates",
            },
            data=json.dumps(chunk).encode("utf-8"),
        )
        total += len(chunk)
    return total


def sync_all_to_supabase(upload_photos: bool = True, upload_pdfs: bool = True) -> Dict[str, Any]:
    cfg = get_supabase_config()
    db = SessionLocal()
    try:
        households = db.query(Household).all()
        residents = db.query(Resident).all()

        hh_rows = [
            {
                "id": h.id,
                "household_code": h.household_code,
                "door_no": h.door_no,
                "street_name": h.street_name or "",
                "locality": h.locality or "Bhimavaram Ward 24",
                "ward_no": h.ward_no or "24",
                "ration_card_no": h.ration_card_no or "",
                "ration_card_type": h.ration_card_type or "",
                "welfare_schemes": json.loads(h.welfare_schemes or "[]"),
                "notes": h.notes or "",
            }
            for h in households
        ]
        hh_count = upsert_rows("households", hh_rows)

        photos_dir = BASE_DIR / "uploads" / "photos"
        photos_uploaded = 0
        res_rows = []
        for r in residents:
            public_photo_url = ""
            if r.photo_path:
                local_photo = photos_dir / Path(r.photo_path).name
                if upload_photos and local_photo.exists():
                    public_photo_url = upload_storage_file(
                        "ward24-photos", local_photo.name, local_photo, "image/jpeg"
                    )
                    photos_uploaded += 1
                else:
                    public_photo_url = (
                        f"{cfg['url']}/storage/v1/object/public/ward24-photos/{Path(r.photo_path).name}"
                    )

            res_rows.append(
                {
                    "id": r.id,
                    "household_id": r.household_id,
                    "full_name": r.full_name,
                    "telugu_name": r.telugu_name or "",
                    "guardian_name": r.guardian_name or "",
                    "search_key": r.search_key or "",
                    "relation_to_head": r.relation_to_head or "Self",
                    "age": r.age,
                    "gender": r.gender or "",
                    "dob": r.dob or "",
                    "phone": r.phone or "",
                    "aadhaar_last4": r.aadhaar_last4 or "",
                    "epic_id": r.epic_id or "",
                    "booth_no": r.booth_no or "",
                    "serial_no": r.serial_no or "",
                    "polling_station": r.polling_station or "",
                    "occupation": r.occupation or "",
                    "welfare_schemes": json.loads(r.welfare_schemes or "[]"),
                    "door_no": r.door_no or "",
                    "street_name": r.street_name or "",
                    "ward_no": r.ward_no or "24",
                    "photo_path": r.photo_path or "",
                    "photo_url": public_photo_url,
                    "face_embedding": r.face_embedding or "",
                    "face_enrolled": bool(r.face_enrolled),
                }
            )
        res_count = upsert_rows("residents", res_rows)

        pdfs_uploaded = 0
        if upload_pdfs:
            data_dir = BASE_DIR / "data"
            for pdf in sorted(data_dir.glob("*.pdf")):
                upload_storage_file("ward24-pdfs", pdf.name, pdf, "application/pdf")
                pdfs_uploaded += 1

        return {
            "supabase_url": cfg["url"],
            "households_synced": hh_count,
            "residents_synced": res_count,
            "photos_uploaded": photos_uploaded,
            "pdfs_uploaded": pdfs_uploaded,
        }
    finally:
        db.close()


if __name__ == "__main__":
    print(json.dumps(sync_all_to_supabase(), indent=2))

import json
import os
import sys
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

sys.path.insert(0, str(Path(__file__).resolve().parent))

from database import BASE_DIR, SessionLocal
from models import Household, Resident

DEFAULT_SUPABASE_URL = "https://oyvxjmqnuipekqymmhsm.supabase.co"


def _load_dotenv() -> None:
    env_file = BASE_DIR / ".env"
    if not env_file.exists():
        return
    for line in env_file.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        os.environ.setdefault(k.strip(), v.strip())


def get_supabase_config() -> Dict[str, str]:
    _load_dotenv()
    url = os.environ.get("SUPABASE_URL", DEFAULT_SUPABASE_URL).rstrip("/")
    key = (
        os.environ.get("SUPABASE_SECRET_KEY")
        or os.environ.get("SUPABASE_SERVICE_ROLE_KEY")
        or os.environ.get("SUPABASE_KEY")
        or ""
    )
    return {"url": url, "key": key}


def _auth_headers(key: str, extra: Optional[Dict[str, str]] = None) -> Dict[str, str]:
    headers: Dict[str, str] = {"apikey": key}
    # Legacy JWT keys require Authorization: Bearer; sb_secret_ keys use apikey only
    if key.startswith("eyJ"):
        headers["Authorization"] = f"Bearer {key}"
    if extra:
        headers.update(extra)
    return headers


def _http_request(
    url: str,
    method: str = "GET",
    headers: Optional[Dict[str, str]] = None,
    data: Optional[bytes] = None,
    timeout: int = 60,
) -> bytes:
    req = urllib.request.Request(url, data=data, method=method)
    for k, v in (headers or {}).items():
        req.add_header(k, v)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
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
        headers=_auth_headers(
            cfg["key"],
            {"Content-Type": content_type, "x-upsert": "true"},
        ),
        data=file_path.read_bytes(),
        timeout=120,
    )
    return f"{cfg['url']}/storage/v1/object/public/{bucket}/{remote_path}"


def _clean_str(val: Optional[str]) -> str:
    return (val or "").replace("\x00", "")


def upsert_rows(table: str, rows: List[Dict[str, Any]], batch_size: int = 200) -> int:
    cfg = get_supabase_config()
    endpoint = f"{cfg['url']}/rest/v1/{table}"
    total = 0
    for i in range(0, len(rows), batch_size):
        chunk = rows[i : i + batch_size]
        _http_request(
            endpoint,
            method="POST",
            headers=_auth_headers(
                cfg["key"],
                {
                    "Content-Type": "application/json",
                    "Prefer": "resolution=merge-duplicates",
                },
            ),
            data=json.dumps(chunk).encode("utf-8"),
        )
        total += len(chunk)
    return total


def sync_all_to_supabase(upload_photos: bool = True, upload_pdfs: bool = True) -> Dict[str, Any]:
    cfg = get_supabase_config()
    if not cfg["key"]:
        raise RuntimeError("SUPABASE_SECRET_KEY is not configured.")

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
        print(f"Synced {hh_count} households...", flush=True)

        photos_dir = BASE_DIR / "uploads" / "photos"
        photos_uploaded = 0
        photo_tasks: List[Tuple[str, Path]] = []

        res_rows = []
        for r in residents:
            public_photo_url = ""
            if r.photo_path:
                fname = Path(r.photo_path).name
                public_photo_url = f"{cfg['url']}/storage/v1/object/public/ward24-photos/{fname}"
                local_photo = photos_dir / fname
                if upload_photos and local_photo.exists():
                    photo_tasks.append((fname, local_photo))

            res_rows.append(
                {
                    "id": r.id,
                    "household_id": r.household_id,
                    "full_name": _clean_str(r.full_name),
                    "telugu_name": _clean_str(r.telugu_name),
                    "guardian_name": _clean_str(r.guardian_name),
                    "search_key": _clean_str(r.search_key),
                    "relation_to_head": _clean_str(r.relation_to_head) or "Self",
                    "age": r.age,
                    "gender": _clean_str(r.gender),
                    "dob": _clean_str(r.dob),
                    "phone": _clean_str(r.phone),
                    "aadhaar_last4": _clean_str(r.aadhaar_last4),
                    "epic_id": _clean_str(r.epic_id),
                    "booth_no": _clean_str(r.booth_no),
                    "serial_no": _clean_str(r.serial_no),
                    "polling_station": _clean_str(r.polling_station),
                    "occupation": _clean_str(r.occupation),
                    "welfare_schemes": json.loads(r.welfare_schemes or "[]"),
                    "door_no": _clean_str(r.door_no),
                    "street_name": _clean_str(r.street_name),
                    "ward_no": _clean_str(r.ward_no) or "24",
                    "photo_path": _clean_str(r.photo_path),
                    "photo_url": public_photo_url,
                    "face_embedding": _clean_str(r.face_embedding),
                    "face_enrolled": bool(r.face_enrolled),
                }
            )

        res_count = upsert_rows("residents", res_rows)
        print(f"Synced {res_count} residents...", flush=True)

        if upload_photos and photo_tasks:
            with ThreadPoolExecutor(max_workers=16) as pool:
                futures = [
                    pool.submit(upload_storage_file, "ward24-photos", fname, path, "image/jpeg")
                    for fname, path in photo_tasks
                ]
                for idx, fut in enumerate(as_completed(futures), 1):
                    fut.result()
                    photos_uploaded += 1
                    if idx % 250 == 0:
                        print(f"Uploaded {idx}/{len(photo_tasks)} photos...", flush=True)

        pdfs_uploaded = 0
        pdf_errors: List[str] = []
        if upload_pdfs:
            data_dir = BASE_DIR / "data"
            for pdf in sorted(data_dir.glob("*.pdf")):
                try:
                    upload_storage_file("ward24-pdfs", pdf.name, pdf, "application/pdf")
                    pdfs_uploaded += 1
                except Exception as exc:
                    pdf_errors.append(f"{pdf.name}: {exc}")

        return {
            "supabase_url": cfg["url"],
            "households_synced": hh_count,
            "residents_synced": res_count,
            "photos_uploaded": photos_uploaded,
            "pdfs_uploaded": pdfs_uploaded,
            "pdf_errors": pdf_errors,
        }
    finally:
        db.close()


if __name__ == "__main__":
    print(json.dumps(sync_all_to_supabase(), indent=2))

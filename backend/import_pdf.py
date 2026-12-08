import json
import re
import sys
import uuid
from pathlib import Path
from typing import Dict, List, Optional, Tuple

import cv2
import fitz

sys.path.insert(0, str(Path(__file__).resolve().parent))

from database import BASE_DIR, SessionLocal, init_db
from face_engine import face_engine
from models import Household, Resident, ScanLog

PHOTOS_DIR = BASE_DIR / "uploads" / "photos"
PHOTOS_DIR.mkdir(parents=True, exist_ok=True)


def clean_val(text: str) -> str:
    return re.sub(r"\s+", " ", text.replace(":", " ").strip()).strip()


def extract_field_between(block: str, start_pat: str, end_pat: str) -> str:
    m = re.search(start_pat + r"[^\n:]*\n?\s*:\s*(.*?)(?=\n\s*(?:" + end_pat + r"))", block, re.S)
    if not m:
        return ""
    return re.sub(r"\s+", " ", m.group(1)).strip()


def parse_slip(slip_text: str) -> Optional[Dict]:
    # Focus on the detailed lower half of the voter slip
    idx = slip_text.find("పురపాలక సంఘం సాధారణ ఎన్నికలు")
    block = slip_text[idx:] if idx != -1 else slip_text

    epic_m = re.search(r"ఎపిక్[^\n:]*\n?\s*:\s*([A-Z0-9]+)", block)
    if not epic_m:
        return None
    epic_id = epic_m.group(1).strip().upper()

    serial_m = re.search(r"వరుస సంఖ్య[^\n:]*\n?\s*:\s*(\d+)", block)
    serial_no = serial_m.group(1).strip() if serial_m else ""

    booth_m = re.search(r"పోలింగ్ స్టేషన్ నెం[^\n:]*\n?\s*:\s*([^\n]+)", block)
    booth_no = booth_m.group(1).strip() if booth_m else "24/2"

    station_m = re.search(
        r"పోలింగ్ స్టేషన్ పేరు[^\n:]*\n?\s*:\s*(.*?)(?=\n\s*వరుస సంఖ్య)", block, re.S
    )
    polling_station = re.sub(r"\s+", " ", station_m.group(1)).strip() if station_m else ""

    name = extract_field_between(
        block,
        r"ఓటరు పేరు",
        r"(?:తండ్రి|తల్లి|భర్త|ఇతర|సంరక్ష|వయస్సు)",
    )

    guardian_name = ""
    relation = "Self"
    g_m = re.search(
        r"(తండ్రి[^\n:]*|తల్లి[^\n:]*|భర్త[^\n:]*|ఇతర[^\n:]*|సంరక్ష[^\n:]*)\n?\s*:\s*(.*?)(?=\n\s*వయస్సు)",
        block,
        re.S,
    )
    if g_m:
        g_label = g_m.group(1)
        guardian_name = re.sub(r"\s+", " ", g_m.group(2)).strip()
        if "తండ్రి" in g_label:
            relation = "Father: " + guardian_name
        elif "తల్లి" in g_label:
            relation = "Mother: " + guardian_name
        elif "భర్త" in g_label:
            relation = "Husband: " + guardian_name
        else:
            relation = guardian_name

    age_m = re.search(r"వయస్సు[^\n:]*\n?\s*:\s*(\d+)", block)
    age = int(age_m.group(1)) if age_m else None

    gender_m = re.search(r"లింగము[^\n:]*\n?\s*:\s*([^\n]+)", block)
    gender_raw = gender_m.group(1).strip() if gender_m else ""
    if "స్త్రీ" in gender_raw:
        gender = "Female"
    elif "పు" in gender_raw:
        gender = "Male"
    else:
        gender = "Other" if gender_raw else ""

    door_m = re.search(r"ఇంటి నెం[^\n:]*\n?\s*:\s*([^\n]+)", block)
    door_no = door_m.group(1).strip() if door_m else ""

    return {
        "full_name": name or f"Voter {epic_id}",
        "telugu_name": name,
        "guardian_name": guardian_name,
        "relation_to_head": relation[:64],
        "age": age,
        "gender": gender,
        "door_no": door_no[:64],
        "epic_id": epic_id,
        "booth_no": booth_no[:32],
        "serial_no": serial_no[:32],
        "polling_station": polling_station[:300],
        "ward_no": "24",
    }


def import_pdf(pdf_path: str, clear_existing: bool = True) -> Dict[str, int]:
    init_db()
    face_engine._load()
    db = SessionLocal()

    if clear_existing:
        # Remove old photos
        for f in PHOTOS_DIR.glob("*.jpg"):
            f.unlink(missing_ok=True)
        db.query(ScanLog).delete()
        db.query(Resident).delete()
        db.query(Household).delete()
        db.commit()

    doc = fitz.open(pdf_path)
    household_cache: Dict[str, Household] = {
        h.door_no: h for h in db.query(Household).all() if h.door_no
    }
    existing_epics = {
        r[0] for r in db.query(Resident.epic_id).filter(Resident.epic_id != "").all()
    }
    next_hh_num = db.query(Household).count() + 1

    imported = 0
    skipped_duplicates = 0
    faces_enrolled = 0
    households_created = 0

    for page_idx, page in enumerate(doc):
        txt = page.get_text("text")
        raw_slips = re.split(r"-{10,}\s*✂\s*-{10,}", txt)
        parsed_slips = [parse_slip(s) for s in raw_slips]
        parsed_slips = [s for s in parsed_slips if s is not None]

        # Extract voter photos on this page sorted top-to-bottom
        img_infos = [
            info
            for info in page.get_image_info(xrefs=True)
            if info["bbox"][0] > 450 and (info["bbox"][3] - info["bbox"][1]) > 30
        ]
        img_infos.sort(key=lambda x: x["bbox"][1])

        for i, slip in enumerate(parsed_slips):
            if slip["epic_id"] in existing_epics:
                skipped_duplicates += 1
                continue
            existing_epics.add(slip["epic_id"])

            hh_id = None
            door_no = slip["door_no"]
            area_name = f"Polling Station {slip['booth_no']} Area"
            if door_no:
                if door_no in household_cache:
                    hh_id = household_cache[door_no].id
                else:
                    code = f"BVRM-W24-HH{next_hh_num:04d}"
                    next_hh_num += 1
                    hh = Household(
                        household_code=code,
                        door_no=door_no,
                        street_name=area_name,
                        locality="Bhimavaram Ward 24",
                        ward_no="24",
                        notes=slip["polling_station"],
                    )
                    db.add(hh)
                    db.flush()
                    household_cache[door_no] = hh
                    hh_id = hh.id
                    households_created += 1

            res = Resident(
                household_id=hh_id,
                full_name=slip["full_name"],
                telugu_name=slip["telugu_name"],
                guardian_name=slip["guardian_name"],
                relation_to_head=slip["relation_to_head"],
                age=slip["age"],
                gender=slip["gender"],
                epic_id=slip["epic_id"],
                booth_no=slip["booth_no"],
                serial_no=slip["serial_no"],
                polling_station=slip["polling_station"],
                door_no=door_no,
                street_name=area_name,
                ward_no="24",
                welfare_schemes="[]",
            )
            db.add(res)
            db.flush()

            # Attach photo & compute face embedding if photo exists
            if i < len(img_infos):
                xref = img_infos[i]["xref"]
                try:
                    img_dict = doc.extract_image(xref)
                    img_bytes = img_dict["image"]
                    bgr = face_engine.decode_image(img_bytes)
                    filename = f"resident_{res.id}_{slip['epic_id']}.jpg"
                    cv2.imwrite(
                        str(PHOTOS_DIR / filename),
                        bgr,
                        [int(cv2.IMWRITE_JPEG_QUALITY), 92],
                    )
                    res.photo_path = filename

                    emb, _ = face_engine.detect_and_extract(bgr)
                    if emb is not None:
                        res.face_embedding = json.dumps(emb)
                        res.face_enrolled = True
                        faces_enrolled += 1
                except Exception:
                    pass

            imported += 1

        if (page_idx + 1) % 25 == 0:
            db.commit()
            print(f"Processed {page_idx + 1}/{len(doc)} pages ({imported} voters, {faces_enrolled} faces)...")

    db.commit()
    db.close()
    return {
        "pages": len(doc),
        "imported_residents": imported,
        "skipped_duplicates": skipped_duplicates,
        "faces_enrolled": faces_enrolled,
        "households_created": households_created,
    }


if __name__ == "__main__":
    import argparse

    parser = argparse.ArgumentParser()
    parser.add_argument("pdf", nargs="?", default=str(BASE_DIR / "data" / "24_2.pdf"))
    parser.add_argument("--append", action="store_true", help="Append without clearing existing records")
    args = parser.parse_args()
    summary = import_pdf(args.pdf, clear_existing=not args.append)
    print("IMPORT COMPLETE:", summary)


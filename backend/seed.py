import json
from sqlalchemy.orm import Session
from models import Household, Resident


SAMPLE_HOUSEHOLDS = [
    {
        "household_code": "BVRM-W24-HH001",
        "door_no": "24-1-102",
        "street_name": "Juvvalapalem Road",
        "locality": "Bhimavaram Ward 24",
        "ward_no": "24",
        "ration_card_no": "WAP051802400102",
        "ration_card_type": "Rice Card",
        "welfare_schemes": ["NTR Bharosa Pension", "Deepam-2", "Arogyasri"],
        "notes": "Senior citizen household near Sri Venkateswara Swamy Temple",
    },
    {
        "household_code": "BVRM-W24-HH002",
        "door_no": "24-2-45",
        "street_name": "Gunupudi Main Road",
        "locality": "Bhimavaram Ward 24",
        "ward_no": "24",
        "ration_card_no": "WAP051802400245",
        "ration_card_type": "Rice Card",
        "welfare_schemes": ["Talliki Vandanam", "Deepam-2"],
        "notes": "Near Municipal High School",
    },
    {
        "household_code": "BVRM-W24-HH003",
        "door_no": "24-3-18/A",
        "street_name": "Sriramapuram Colony",
        "locality": "Bhimavaram Ward 24",
        "ward_no": "24",
        "ration_card_no": "WAP051802400318",
        "ration_card_type": "Antyodaya",
        "welfare_schemes": ["NTR Bharosa Pension", "PM Awas Yojana", "Arogyasri"],
        "notes": "East facing house, Ward Secretariat Lane",
    },
    {
        "household_code": "BVRM-W24-HH004",
        "door_no": "24-4-77",
        "street_name": "Undi Road",
        "locality": "Bhimavaram Ward 24",
        "ward_no": "24",
        "ration_card_no": "",
        "ration_card_type": "None",
        "welfare_schemes": [],
        "notes": "Commercial-cum-residential building",
    },
]

SAMPLE_RESIDENTS = [
    {
        "household_code": "BVRM-W24-HH001",
        "full_name": "Suryanarayana Raju Penmetsa",
        "telugu_name": "పెన్మెత్స సూర్యనారాయణ రాజు",
        "relation_to_head": "Self",
        "age": 66,
        "gender": "Male",
        "dob": "1960-04-12",
        "phone": "9848123401",
        "aadhaar_last4": "4821",
        "epic_id": "AP241420108",
        "booth_no": "142",
        "serial_no": "108",
        "occupation": "Retired Teacher",
        "welfare_schemes": ["NTR Bharosa Pension", "Arogyasri"],
    },
    {
        "household_code": "BVRM-W24-HH001",
        "full_name": "Lakshmi Narasamma Penmetsa",
        "telugu_name": "పెన్మెత్స లక్ష్మీ నరసమ్మ",
        "relation_to_head": "Spouse",
        "age": 61,
        "gender": "Female",
        "dob": "1965-08-19",
        "phone": "9848123402",
        "aadhaar_last4": "4822",
        "epic_id": "AP241420109",
        "booth_no": "142",
        "serial_no": "109",
        "occupation": "Homemaker",
        "welfare_schemes": ["Deepam-2", "Arogyasri"],
    },
    {
        "household_code": "BVRM-W24-HH002",
        "full_name": "Venkata Ramana Rao Kancherla",
        "telugu_name": "కంచెర్ల వెంకట రమణ రావు",
        "relation_to_head": "Self",
        "age": 44,
        "gender": "Male",
        "dob": "1982-02-05",
        "phone": "9440567811",
        "aadhaar_last4": "7390",
        "epic_id": "AP241430042",
        "booth_no": "143",
        "serial_no": "42",
        "occupation": "Aquaculture Trader",
        "welfare_schemes": ["Deepam-2"],
    },
    {
        "household_code": "BVRM-W24-HH002",
        "full_name": "Padmavathi Kancherla",
        "telugu_name": "కంచెర్ల పద్మావతి",
        "relation_to_head": "Spouse",
        "age": 39,
        "gender": "Female",
        "dob": "1987-11-23",
        "phone": "9440567812",
        "aadhaar_last4": "7391",
        "epic_id": "AP241430043",
        "booth_no": "143",
        "serial_no": "43",
        "occupation": "Tailoring",
        "welfare_schemes": ["Talliki Vandanam", "Deepam-2"],
    },
    {
        "household_code": "BVRM-W24-HH003",
        "full_name": "Srinivasulu Nallamilli",
        "telugu_name": "నల్లమిల్లి శ్రీనివాసులు",
        "relation_to_head": "Self",
        "age": 52,
        "gender": "Male",
        "dob": "1974-06-15",
        "phone": "9989112233",
        "aadhaar_last4": "1156",
        "epic_id": "AP241440215",
        "booth_no": "144",
        "serial_no": "215",
        "occupation": "Electrician",
        "welfare_schemes": ["PM Awas Yojana", "Arogyasri"],
    },
    {
        "household_code": "BVRM-W24-HH003",
        "full_name": "Satyavati Nallamilli",
        "telugu_name": "నల్లమిల్లి సత్యవతి",
        "relation_to_head": "Mother",
        "age": 72,
        "gender": "Female",
        "dob": "1954-01-10",
        "phone": "9989112234",
        "aadhaar_last4": "1157",
        "epic_id": "AP241440216",
        "booth_no": "144",
        "serial_no": "216",
        "occupation": "Senior Citizen",
        "welfare_schemes": ["NTR Bharosa Pension", "Arogyasri"],
    },
    {
        "household_code": "BVRM-W24-HH004",
        "full_name": "Praveen Kumar Vegesna",
        "telugu_name": "వేగెస్న ప్రవీణ్ కుమార్",
        "relation_to_head": "Self",
        "age": 31,
        "gender": "Male",
        "dob": "1995-09-28",
        "phone": "9177445566",
        "aadhaar_last4": "9042",
        "epic_id": "AP241420311",
        "booth_no": "142",
        "serial_no": "311",
        "occupation": "Software Engineer",
        "welfare_schemes": [],
    },
]


def seed_sample_data(db: Session) -> dict:
    existing_count = db.query(Resident).count()
    if existing_count > 0:
        return {"seeded": False, "message": "Database already contains resident records."}

    hh_map = {}
    for hh_data in SAMPLE_HOUSEHOLDS:
        hh = Household(
            household_code=hh_data["household_code"],
            door_no=hh_data["door_no"],
            street_name=hh_data["street_name"],
            locality=hh_data["locality"],
            ward_no=hh_data["ward_no"],
            ration_card_no=hh_data["ration_card_no"],
            ration_card_type=hh_data["ration_card_type"],
            welfare_schemes=json.dumps(hh_data["welfare_schemes"]),
            notes=hh_data["notes"],
        )
        db.add(hh)
        db.flush()
        hh_map[hh.household_code] = hh

    for r_data in SAMPLE_RESIDENTS:
        hh = hh_map[r_data["household_code"]]
        res = Resident(
            household_id=hh.id,
            full_name=r_data["full_name"],
            telugu_name=r_data["telugu_name"],
            relation_to_head=r_data["relation_to_head"],
            age=r_data["age"],
            gender=r_data["gender"],
            dob=r_data["dob"],
            phone=r_data["phone"],
            aadhaar_last4=r_data["aadhaar_last4"],
            epic_id=r_data["epic_id"],
            booth_no=r_data["booth_no"],
            serial_no=r_data["serial_no"],
            occupation=r_data["occupation"],
            welfare_schemes=json.dumps(r_data["welfare_schemes"]),
            door_no=hh.door_no,
            street_name=hh.street_name,
            ward_no=hh.ward_no,
            face_enrolled=False,
        )
        db.add(res)

    db.commit()
    return {
        "seeded": True,
        "households_created": len(SAMPLE_HOUSEHOLDS),
        "residents_created": len(SAMPLE_RESIDENTS),
    }


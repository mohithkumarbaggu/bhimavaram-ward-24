from typing import List, Optional
from pydantic import BaseModel, Field


class HouseholdBase(BaseModel):
    household_code: Optional[str] = None
    door_no: str
    street_name: str = ""
    locality: str = "Bhimavaram Ward 24"
    ward_no: str = "24"
    ration_card_no: str = ""
    ration_card_type: str = ""
    welfare_schemes: List[str] = Field(default_factory=list)
    notes: str = ""


class HouseholdCreate(HouseholdBase):
    pass


class ResidentBase(BaseModel):
    full_name: str
    telugu_name: str = ""
    guardian_name: str = ""
    relation_to_head: str = "Self"
    age: Optional[int] = None
    gender: str = ""
    dob: str = ""
    phone: str = ""
    aadhaar_last4: str = ""
    aadhaar_number: str = ""
    epic_id: str = ""
    booth_no: str = ""
    serial_no: str = ""
    polling_station: str = ""
    occupation: str = ""
    caste: str = ""
    note: str = ""
    tdp_member_id: str = ""
    welfare_schemes: List[str] = Field(default_factory=list)
    door_no: str = ""
    street_name: str = ""
    ward_no: str = "24"
    household_id: Optional[int] = None


class ResidentCreate(ResidentBase):
    pass


class ResidentUpdate(BaseModel):
    full_name: Optional[str] = None
    telugu_name: Optional[str] = None
    guardian_name: Optional[str] = None
    relation_to_head: Optional[str] = None
    age: Optional[int] = None
    gender: Optional[str] = None
    dob: Optional[str] = None
    phone: Optional[str] = None
    aadhaar_last4: Optional[str] = None
    aadhaar_number: Optional[str] = None
    epic_id: Optional[str] = None
    booth_no: Optional[str] = None
    serial_no: Optional[str] = None
    polling_station: Optional[str] = None
    occupation: Optional[str] = None
    caste: Optional[str] = None
    note: Optional[str] = None
    tdp_member_id: Optional[str] = None
    welfare_schemes: Optional[List[str]] = None
    door_no: Optional[str] = None
    street_name: Optional[str] = None
    ward_no: Optional[str] = None
    household_id: Optional[int] = None


import re

VOWELS = {
    "\u0c05": "a",
    "\u0c06": "aa",
    "\u0c07": "i",
    "\u0c08": "ee",
    "\u0c09": "u",
    "\u0c0a": "oo",
    "\u0c0b": "ru",
    "\u0c0e": "e",
    "\u0c0f": "e",
    "\u0c10": "ai",
    "\u0c12": "o",
    "\u0c13": "o",
    "\u0c14": "au",
}

CONSONANTS = {
    "\u0c15": "k",
    "\u0c16": "kh",
    "\u0c17": "g",
    "\u0c18": "gh",
    "\u0c19": "ng",
    "\u0c1a": "ch",
    "\u0c1b": "chh",
    "\u0c1c": "j",
    "\u0c1d": "jh",
    "\u0c1e": "ny",
    "\u0c1f": "t",
    "\u0c20": "th",
    "\u0c21": "d",
    "\u0c22": "dh",
    "\u0c23": "n",
    "\u0c24": "t",
    "\u0c25": "th",
    "\u0c26": "d",
    "\u0c27": "dh",
    "\u0c28": "n",
    "\u0c2a": "p",
    "\u0c2b": "ph",
    "\u0c2c": "b",
    "\u0c2d": "bh",
    "\u0c2e": "m",
    "\u0c2f": "y",
    "\u0c30": "r",
    "\u0c31": "r",
    "\u0c32": "l",
    "\u0c33": "l",
    "\u0c35": "v",
    "\u0c36": "s",
    "\u0c37": "sh",
    "\u0c38": "s",
    "\u0c39": "h",
}

MATRAS = {
    "\u0c3e": "a",
    "\u0c3f": "i",
    "\u0c40": "i",
    "\u0c41": "u",
    "\u0c42": "u",
    "\u0c43": "ru",
    "\u0c46": "e",
    "\u0c47": "e",
    "\u0c48": "ai",
    "\u0c4a": "o",
    "\u0c4b": "o",
    "\u0c4c": "au",
}

VIRAMA = "\u0c4d"
ANUSVARA = "\u0c02"
VISARGA = "\u0c03"


def telugu_to_english(text: str) -> str:
    """Transliterate Telugu script to readable English/Romanized text."""
    if not text:
        return ""
    # If already ASCII/Latin, return cleaned
    if all(ord(c) < 128 for c in text):
        return re.sub(r"\s+", " ", text).strip()

    out = []
    i = 0
    n = len(text)
    while i < n:
        ch = text[i]
        if ch in VOWELS:
            out.append(VOWELS[ch])
            i += 1
        elif ch in CONSONANTS:
            base = CONSONANTS[ch]
            # Handle ksh (క్ష)
            if ch == "\u0c15" and i + 2 < n and text[i + 1] == VIRAMA and text[i + 2] == "\u0c37":
                base = "ksh"
                i += 2
            nxt = text[i + 1] if i + 1 < n else ""
            if nxt == VIRAMA:
                out.append(base)
                i += 2
            elif nxt in MATRAS:
                out.append(base + MATRAS[nxt])
                i += 2
            else:
                out.append(base + "a")
                i += 1
        elif ch == ANUSVARA:
            # Before p/b/m -> m, otherwise n
            nxt = text[i + 1] if i + 1 < n else ""
            if nxt in {"\u0c2a", "\u0c2b", "\u0c2c", "\u0c2d", "\u0c2e"}:
                out.append("m")
            else:
                out.append("n")
            i += 1
        elif ch == VISARGA:
            out.append("h")
            i += 1
        elif ch in MATRAS or ch == VIRAMA:
            i += 1
        else:
            out.append(ch)
            i += 1

    res = "".join(out)
    # Clean common Telugu ending 'ravu' -> 'rao' and collapse repeated vowels
    res = re.sub(r"ravu\b", "rao", res, flags=re.IGNORECASE)
    res = re.sub(r"([aeiou])\1{2,}", r"\1\1", res)
    res = re.sub(r"\s+", " ", res).strip()
    return res.title()


def phonetic_key(text: str) -> str:
    """
    Normalize English/Romanized text for forgiving Indian-name search:
    e.g., 'Subba Rao', 'Subbaravu', 'Lakshmi', 'Laxmi' all match cleanly.
    """
    if not text:
        return ""
    s = telugu_to_english(text).lower() if any("\u0c00" <= c <= "\u0c7f" for c in text) else text.lower()
    s = s.replace("rao", "ravu").replace("x", "ksh")
    s = s.replace("ee", "i").replace("oo", "u").replace("aa", "a")
    s = s.replace("ph", "f").replace("w", "v")
    s = re.sub(r"(k|g|c|j|t|d|p|b)h", r"\1", s)
    s = re.sub(r"sh", "s", s)
    s = re.sub(r"([a-z])\1+", r"\1", s)
    s = re.sub(r"[^a-z0-9]", "", s)
    return s


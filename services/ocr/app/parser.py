import re
from typing import Any, Dict, List


# Konversi teks harga struk (Rp, titik, koma, sen) jadi integer Rupiah
def parse_rupiah_int(raw: Any) -> int:
    """
    Converts Indonesian and generic receipt price strings into integer Rupiah.
    Examples handled:
      "15.000" -> 15000
      "15,000" -> 15000
      "Rp 15.000" -> 15000
      "Rp15.000,-" -> 15000
      "15000.00" -> 15000
      "15,000.00" -> 15000
    """
    if isinstance(raw, (int, float)):
        return max(0, int(round(raw)))
    if not isinstance(raw, str):
        return 0

    cleaned = raw.strip()
    if not cleaned:
        return 0

    # Strip currency symbols, trailing ",-", and spaces.
    cleaned = re.sub(r"(?i)rp\.?", "", cleaned)
    cleaned = cleaned.replace(",-", "").strip()

    # Drop decimal cents like ".00" or ",00" only when followed by exactly 2 digits at end.
    cleaned = re.sub(r"[.,]\d{2}$", "", cleaned)

    digits = re.sub(r"[^\d]", "", cleaned)
    return int(digits) if digits else 0


# Ekstrak angka kuantitas item dari teks OCR (minimal 1)
def parse_quantity(raw: Any) -> int:
    if isinstance(raw, int):
        return max(1, raw)
    if not isinstance(raw, str):
        return 1
    match = re.search(r"\d+", raw)
    if not match:
        return 1
    return max(1, int(match.group(0)))


# Ekstrak satu baris item menu (termasuk prefix '2x' & sub-item nested)
def _extract_menu_entry(entry: Dict[str, Any]) -> List[Dict[str, Any]]:
    extracted: List[Dict[str, Any]] = []
    name = str(entry.get("nm", "")).strip()
    raw_cnt = entry.get("cnt", None)

    # Sometimes Donut includes leading "2x " in nm while omitting cnt.
    inferred_qty = 1
    if raw_cnt is None and name:
        prefix_match = re.match(r"^(\d+)\s*[xX*]\s+(.+)$", name)
        if prefix_match:
            inferred_qty = max(1, int(prefix_match.group(1)))
            name = prefix_match.group(2).strip()

    quantity = parse_quantity(raw_cnt) if raw_cnt is not None else inferred_qty

    raw_price = entry.get("price", None)
    raw_unit = entry.get("unitprice", None)
    line_price = parse_rupiah_int(raw_price) if raw_price is not None else 0
    explicit_unit = parse_rupiah_int(raw_unit) if raw_unit is not None else 0

    if explicit_unit > 0 and line_price == 0:
        unit_price = explicit_unit
    elif quantity > 1 and line_price >= quantity:
        unit_price = line_price // quantity
    else:
        unit_price = line_price

    if name:
        extracted.append(
            {
                "name": name,
                "quantity": quantity,
                "price": max(0, unit_price),
            }
        )

    # CORD-v2 occasionally nests sub-items under "sub" (dict or list of dicts).
    sub = entry.get("sub")
    if isinstance(sub, dict):
        extracted.extend(_extract_menu_entry(sub))
    elif isinstance(sub, list):
        for child in sub:
            if isinstance(child, dict):
                extracted.extend(_extract_menu_entry(child))

    return extracted


# Normalisasi output mentah Donut CORD-v2 ke format JSON BayarenRek!
def normalize_cord_output(cord_data: Any) -> Dict[str, Any]:
    """
    Normalizes Donut CORD-v2 token2json output into BayarenRek!'s contract:
    { "items": [{ "name": str, "quantity": int, "price": int }], "totalAmount": int }
    """
    if not isinstance(cord_data, dict):
        return {"items": [], "totalAmount": 0}

    raw_menu = cord_data.get("menu", [])
    # Donut returns a dict instead of a list when a receipt has only 1 line item.
    if isinstance(raw_menu, dict):
        menu_entries = [raw_menu]
    elif isinstance(raw_menu, list):
        menu_entries = raw_menu
    else:
        menu_entries = []

    items: List[Dict[str, Any]] = []
    for entry in menu_entries:
        if not isinstance(entry, dict):
            continue
        items.extend(_extract_menu_entry(entry))

    # Drop zero-price header/noise lines when priced items exist.
    priced_items = [it for it in items if it["price"] > 0]
    if priced_items:
        items = priced_items

    total_block = cord_data.get("total", {})
    raw_total = (
        total_block.get("total_price", 0)
        if isinstance(total_block, dict)
        else 0
    )
    total_amount = parse_rupiah_int(raw_total)
    if total_amount == 0 and items:
        total_amount = sum(i["quantity"] * i["price"] for i in items)

    return {
        "items": items,
        "totalAmount": total_amount,
    }

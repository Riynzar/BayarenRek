import re
from typing import Any, Dict, List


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


def parse_quantity(raw: Any) -> int:
    if isinstance(raw, int):
        return max(1, raw)
    if not isinstance(raw, str):
        return 1
    match = re.search(r"\d+", raw)
    if not match:
        return 1
    return max(1, int(match.group(0)))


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
        name = str(entry.get("nm", "")).strip()
        if not name:
            continue
        quantity = parse_quantity(entry.get("cnt", 1))
        raw_line_or_unit_price = parse_rupiah_int(entry.get("price", 0))
        # CORD often records total line price; derive unit price cleanly if divisible.
        unit_price = (
            raw_line_or_unit_price // quantity
            if quantity > 1 and raw_line_or_unit_price >= quantity
            else raw_line_or_unit_price
        )
        items.append(
            {
                "name": name,
                "quantity": quantity,
                "price": max(0, unit_price),
            }
        )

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

import unittest
from app.parser import normalize_cord_output, parse_quantity, parse_rupiah_int


class TestCordParser(unittest.TestCase):
    def test_parse_rupiah_indonesian_formats(self):
        self.assertEqual(parse_rupiah_int("15.000"), 15000)
        self.assertEqual(parse_rupiah_int("15,000"), 15000)
        self.assertEqual(parse_rupiah_int("Rp 15.000"), 15000)
        self.assertEqual(parse_rupiah_int("Rp25.500,-"), 25500)
        self.assertEqual(parse_rupiah_int("12,500.00"), 12500)
        self.assertEqual(parse_rupiah_int(""), 0)

    def test_parse_quantity(self):
        self.assertEqual(parse_quantity("2x"), 2)
        self.assertEqual(parse_quantity("3 pcs"), 3)
        self.assertEqual(parse_quantity("invalid"), 1)

    def test_normalize_cord_output_list_and_single_dict(self):
        cord_list = {
            "menu": [
                {"nm": "Es Teh Manis", "cnt": "2x", "price": "Rp 10.000"},
                {"nm": "Ayam Penyet", "cnt": "1", "price": "18.000"},
            ],
            "total": {"total_price": "Rp 28.000"},
        }
        normalized = normalize_cord_output(cord_list)
        self.assertEqual(
            normalized,
            {
                "items": [
                    {"name": "Es Teh Manis", "quantity": 2, "price": 5000},
                    {"name": "Ayam Penyet", "quantity": 1, "price": 18000},
                ],
                "totalAmount": 28000,
            },
        )

        # Single item returned as dict by Donut
        cord_single = {
            "menu": {"nm": "Kopi Susu", "cnt": "1", "price": "15,000"},
            "total": {},
        }
        self.assertEqual(
            normalize_cord_output(cord_single),
            {
                "items": [{"name": "Kopi Susu", "quantity": 1, "price": 15000}],
                "totalAmount": 15000,
            },
        )


if __name__ == "__main__":
    unittest.main()

import unittest
from PIL import Image, ImageDraw
from app.preprocess import preprocess_receipt_image


def _draw_synthetic_receipt(width: int = 360, height: int = 560) -> Image.Image:
    img = Image.new("RGB", (width, height), (250, 248, 244))
    draw = ImageDraw.Draw(img)
    # Draw crisp dark horizontal text-like bands to mimic receipt rows.
    for y in range(60, height - 60, 42):
        draw.rectangle((32, y, width - 130, y + 12), fill=(25, 25, 25))
        draw.rectangle((width - 105, y, width - 32, y + 12), fill=(25, 25, 25))
    return img


class TestReceiptPreprocess(unittest.TestCase):
    def test_auto_deskews_and_crops_tilted_receipt_on_dark_table(self):
        receipt = _draw_synthetic_receipt()
        table = Image.new("RGB", (900, 960), (65, 50, 40))
        tilted = receipt.convert("RGBA").rotate(
            22, expand=True, resample=Image.Resampling.BICUBIC
        )
        table.paste(
            tilted,
            ((900 - tilted.width) // 2, (960 - tilted.height) // 2),
            tilted,
        )

        processed, applied_deg = preprocess_receipt_image(table, max_dim=1280)
        # Straightening a +22 deg CCW tilted receipt should rotate by roughly -22 deg (within 4 deg).
        self.assertLessEqual(abs(applied_deg - (-22.0)), 4.0)
        # Dark table margins should be trimmed cleanly, resulting in an upright portrait receipt.
        self.assertLess(processed.width, 600)
        self.assertGreater(processed.height, processed.width)

    def test_respects_exif_orientation_tag(self):
        receipt = _draw_synthetic_receipt(320, 520)
        # Rotate raw pixels 90 deg CCW and tag EXIF Orientation=8 (rotate 90 CW -> upright)
        # Actually EXIF 6 = 90 CW to upright (so raw image is rotated 90 CCW).
        sideways_raw = receipt.rotate(90, expand=True)
        exif = sideways_raw.getexif()
        exif[274] = 6  # Orientation: Rotate 90 CW
        # Round-trip through JPEG bytes to preserve EXIF header realistically.
        import io

        buf = io.BytesIO()
        sideways_raw.save(buf, format="JPEG", exif=exif.tobytes())
        buf.seek(0)
        loaded = Image.open(buf)

        processed, _deg = preprocess_receipt_image(loaded, max_dim=1280)
        # After EXIF transpose, height must exceed width again (portrait).
        self.assertGreater(processed.height, processed.width)

    def test_preserves_already_straight_full_frame_receipt(self):
        receipt = _draw_synthetic_receipt(400, 600)
        processed, applied_deg = preprocess_receipt_image(receipt, max_dim=1280)
        self.assertAlmostEqual(applied_deg, 0.0, delta=1.5)
        self.assertGreater(processed.height, processed.width)


if __name__ == "__main__":
    unittest.main()

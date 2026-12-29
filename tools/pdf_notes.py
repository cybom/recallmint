"""Convert trusted, text-based PDFs to a UTF-8 RecallMint note. No network, no OCR."""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

from pypdf import PdfReader
from pypdf.errors import PyPdfError


def length(text: str) -> int:
    """Use the same UTF-16 code unit count as the browser."""
    return len(text.encode("utf-16-le")) // 2


def extract(path: Path) -> str:
    if not path.is_file() or path.stat().st_size > 40_000_000:
        raise ValueError("Expected a PDF under 40 MB.")
    with path.open("rb") as handle:
        pdf = PdfReader(handle)
        if pdf.is_encrypted:
            raise ValueError("Use an unencrypted PDF.")
        pages: list[str] = []
        total = 0
        for i, page in enumerate(pdf.pages, 1):
            if i > 500:
                raise ValueError("Split documents over 500 pages first.")
            text = (page.extract_text() or "").replace("\f", " ").strip()
            if not text:
                print(f"Warning: no text on page {i} of {path.name}.", file=sys.stderr)
            total += length(text) + (3 if i > 1 else 0)
            if total > 300_000:
                raise ValueError("Source too long. Split the document into smaller files.")
            pages.append(text)
        if not any(pages):
            raise ValueError("No searchable text. Apply OCR separately and verify its output.")
        return "\n\f\n".join(pages)



def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("pdf", type=Path)
    parser.add_argument("out", type=Path)
    args = parser.parse_args()
    try:
        content = extract(args.pdf)
        with args.out.open("x", encoding="utf-8", newline="\n") as handle:
            handle.write(content + "\n")
        return 0
    except (OSError, PyPdfError, ValueError) as exc:
        print(f"recallmint: {exc}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    raise SystemExit(main())

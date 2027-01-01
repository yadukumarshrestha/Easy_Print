"""Easy Print Windows agent foundation.

This phase only lists printers installed in Windows. It does not download or
print customer files. Real print execution will be added after secure pairing
and a physical test with the shop printer.
"""
from __future__ import annotations

import argparse
import platform
import sys
from typing import Any


def discover_printers() -> list[dict[str, Any]]:
    """Return installed Windows printers using the Windows print subsystem."""
    if platform.system() != "Windows":
        raise RuntimeError("Printer discovery requires Windows.")

    try:
        import win32print  # type: ignore[import-not-found]
    except ImportError as exc:
        raise RuntimeError(
            "pywin32 is missing. Install dependencies with: "
            "python -m pip install -r agent/requirements.txt"
        ) from exc

    flags = win32print.PRINTER_ENUM_LOCAL | win32print.PRINTER_ENUM_CONNECTIONS
    entries = win32print.EnumPrinters(flags, None, 2)
    try:
        default_name = win32print.GetDefaultPrinter()
    except Exception:
        # A Windows PC may have printers installed but no default printer selected.
        default_name = ""

    printers: list[dict[str, Any]] = []
    for entry in entries:
        name = entry.get("pPrinterName", "")
        printers.append(
            {
                "name": name,
                "driver": entry.get("pDriverName", ""),
                "port": entry.get("pPortName", ""),
                "is_default": name == default_name,
                "status": entry.get("Status", 0),
            }
        )
    return printers


def main() -> int:
    parser = argparse.ArgumentParser(description="Easy Print Windows agent")
    parser.add_argument(
        "--list-printers",
        action="store_true",
        help="list printers installed in Windows",
    )
    args = parser.parse_args()

    if not args.list_printers:
        parser.print_help()
        return 0

    try:
        printers = discover_printers()
    except RuntimeError as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 1

    if not printers:
        print("No Windows printers were found.")
        return 0

    for printer in printers:
        marker = " (Default)" if printer["is_default"] else ""
        print(f"- {printer['name']}{marker}")
        print(f"  Driver: {printer['driver']}")
        print(f"  Port:   {printer['port']}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

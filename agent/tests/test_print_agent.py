"""Unit tests for the read-only Windows printer discovery function."""
from __future__ import annotations

import sys
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import print_agent  # noqa: E402


class PrinterDiscoveryTests(unittest.TestCase):
    def test_discover_printers_marks_default_and_handles_no_default(self) -> None:
        fake = SimpleNamespace(
            PRINTER_ENUM_LOCAL=2,
            PRINTER_ENUM_CONNECTIONS=4,
            EnumPrinters=lambda flags, name, level: [
                {
                    "pPrinterName": "USB Office Printer",
                    "pDriverName": "Generic Driver",
                    "pPortName": "USB001",
                    "Status": 0,
                },
                {
                    "pPrinterName": "Network Printer",
                    "pDriverName": "Network Driver",
                    "pPortName": "IP_192.0.2.20",
                    "Status": 0,
                },
            ],
            GetDefaultPrinter=lambda: "USB Office Printer",
        )
        with patch.object(print_agent.platform, "system", return_value="Windows"):
            with patch.dict(sys.modules, {"win32print": fake}):
                printers = print_agent.discover_printers()

        self.assertEqual(len(printers), 2)
        self.assertEqual(printers[0]["name"], "USB Office Printer")
        self.assertTrue(printers[0]["is_default"])
        self.assertFalse(printers[1]["is_default"])

    def test_discover_printers_when_no_default_is_configured(self) -> None:
        fake = SimpleNamespace(
            PRINTER_ENUM_LOCAL=2,
            PRINTER_ENUM_CONNECTIONS=4,
            EnumPrinters=lambda flags, name, level: [
                {"pPrinterName": "Printer A", "pDriverName": "Driver", "pPortName": "USB001"}
            ],
            GetDefaultPrinter=lambda: (_ for _ in ()).throw(RuntimeError("No default printer")),
        )
        with patch.object(print_agent.platform, "system", return_value="Windows"):
            with patch.dict(sys.modules, {"win32print": fake}):
                printers = print_agent.discover_printers()

        self.assertEqual(len(printers), 1)
        self.assertFalse(printers[0]["is_default"])

    def test_discovery_refuses_non_windows_system(self) -> None:
        with patch.object(print_agent.platform, "system", return_value="Linux"):
            with self.assertRaisesRegex(RuntimeError, "requires Windows"):
                print_agent.discover_printers()


if __name__ == "__main__":
    unittest.main()

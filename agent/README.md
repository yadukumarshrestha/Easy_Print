# Windows print agent

The current foundation detects printers already installed in Windows. It does not yet connect to Supabase or print files.

## Requirements

- Windows 10 or Windows 11
- Python 3.11+
- Printer driver installed and printer connected (USB is supported when Windows detects it)

## Setup

From the repository root in PowerShell:

    py -3 -m venv .venv
    .\.venv\Scripts\Activate.ps1
    python -m pip install -r agent/requirements.txt
    python agent/print_agent.py --list-printers

The program should list every locally installed or connected Windows printer and mark the default printer.

## Next implementation steps

1. Pair this computer with the owner dashboard using a revocable agent credential.
2. Poll only jobs assigned to this shop.
3. Download files using short-lived signed access.
4. Convert/prepare files and submit to the selected Windows printer.
5. Implement manual-duplex pause and paper-flip confirmation.
6. Clean local temporary files after completion or expiry.

Do not add the Supabase service-role key to this computer or repository. The eventual agent token must be kept in an ignored local config file.

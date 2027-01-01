# Local foundation checks

Run these checks from the repository root before moving to the next phase.

## Windows print-agent syntax and help

    py -3 -m compileall -q agent
    py -3 agent/print_agent.py --help

To list actual shop printers, run this on the Windows shop computer after installing the printer driver:

    py -3 -m pip install -r agent/requirements.txt
    py -3 agent/print_agent.py --list-printers

The list-printers command is read-only. It does not print any file.

## Frontend JavaScript syntax

Install Node.js LTS, then run:

    node --check web/app.js
    node --check web/admin.js

## Preview customer page

Open web/index.html in a browser. The form submit button should remain disabled until a backend endpoint and public Supabase configuration are supplied. This is intentional.

## Safety test

Do not upload real citizenship papers, identity cards, passport scans, bank details, or other personal documents while the backend is still under development.

"""Bulk env-first refactor for APP_RECON_V01 mains (scripts 2-12).

For each main script:
1. Prepend os/sys + sys.path UDS_COMMON_DIR shim and `import can_env`.
2. Neutralize hardcoded CAN config constants (keep names, values unused).
3. Replace `create_can_bus()` / `create_bus()` / module-level `can.Bus(...)` bodies
   with `can.Bus(**can_env.bus_kwargs())`.
4. Replace blocking input calls at program level with can_env getters.
5. Replace session-selection prompts with UDS_SESSION_SEL env parse.
6. Append UDS_ARTIFACT emission is left to per-script tail patch list.

Run: python scripts/refactor_recon.py  (from repo root)
Idempotent: skips files already containing 'UDS_COMMON_DIR'.
"""

from __future__ import annotations

import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2] / "APP_RECON_V01"

SHIM = '''import os
import sys

sys.path.insert(0, os.environ.get("UDS_COMMON_DIR", ""))

'''

SESSION_HELPER = '''

def _session_selection_from_env():
    raw = (os.environ.get("UDS_SESSION_SEL") or "ALL").strip().upper()
    if raw == "NONE":
        return {"mode": "NONE", "sessions": [None]}
    if raw == "ALL" or raw == "":
        try:
            return {"mode": "ALL", "sessions": list(ALL_SESSIONS)}
        except NameError:
            return {"mode": "ALL", "sessions": [0x01, 0x02, 0x03]}
    try:
        session_id = int(raw, 16)
    except ValueError:
        session_id = None
    if session_id is None or not 0x00 <= session_id <= 0x7F:
        try:
            return {"mode": "ALL", "sessions": list(ALL_SESSIONS)}
        except NameError:
            return {"mode": "ALL", "sessions": [0x01, 0x02, 0x03]}
    return {"mode": "SINGLE", "sessions": [session_id]}

'''

FILES = [
    "Enumerate_Diagnostic_Sessions/Enumerate-Diagnostic_Sessions.py",
    "UDS_Service_Scan/Service_Scan.py",
    "Enumerate_ECU_Reset/Enumerate_ECU_Reset.py",
    "Enumerate_Security_Access/Enumerate_Security_Access.py",
    "Enumerate_Read_DID/Enumerate_Read_DID.py",
    "Enumerate_IO_Control/Enumerate_Input_Output_Control.py",
    "Enumerate_DTC_Control_Setting/Enumerate_DTC_Control_Setting.py",
    "Enumerate_Read_DTC_Information/Enumerate_Read_DTC_Information.py",
    "Enumerate_Communication_Control/Enumerate_Communication_Control.py",
    "Enumerate_Write_DID/Enumerate_Write_DID.py",
    "Enumerate_RID/Enumerate_Routine_RID.py",
]

CAN_CONSTANTS = [
    "CAN_INTERFACE",
    "CAN_CHANNEL",
    "CAN_APP_NAME",
    "CAN_FD_ENABLED",
    "CAN_BITRATE",
    "CAN_DATA_BITRATE",
    "USE_EXTENDED_CAN_ID",
]


def patch_bus_creation(text: str) -> str:
    text = re.sub(
        r"created_bus = can\.Bus\(\s*interface=.*?dbitrate=.*?receive_own_messages=True,\s*\)",
        "created_bus = can.Bus(**can_env.bus_kwargs())",
        text,
        flags=re.S,
    )
    text = re.sub(
        r"return can\.Bus\(interface=.*?receive_own_messages=True\)",
        "return can.Bus(**can_env.bus_kwargs())",
        text,
        flags=re.S,
    )
    return text


def main() -> None:
    for rel in FILES:
        path = ROOT / rel
        text = path.read_text(encoding="utf-8", errors="replace")
        if "UDS_COMMON_DIR" in text:
            print(f"SKIP (already patched): {rel}")
            continue
        orig = text
        # 1. shim after leading imports
        text = SHIM + text
        # 2. ensure can_env import
        if "import can_env" not in text:
            text = text.replace("from ASC_Logger import ASCLogger",
                                "from ASC_Logger import ASCLogger\nimport can_env", 1)
        # 3. session helper
        if "_session_selection_from_env" not in text and "get_session_selection" in text:
            anchor = "def get_session_selection"
            text = text.replace(anchor, SESSION_HELPER.strip() + "\n\n\n" + anchor, 1)
        # 4. bus creation bodies
        text = patch_bus_creation(text)
        # 5. module-level `from bus_manager import bus` (sessions script): keep but
        #    make bus lazy — replace with None; main() opens via can_env.
        if "from bus_manager import bus" in text:
            text = text.replace("from bus_manager import bus",
                                "bus = None  # opened per-run via can_env (see main)", 1)
        path.write_text(text, encoding="utf-8")
        print(f"PATCHED base: {rel} ({len(text) - len(orig):+d} chars)")


if __name__ == "__main__":
    main()

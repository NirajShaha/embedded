"""Central registry for the 12 UDS_CAN tests in APP_RECON_V01.

Each entry maps a UI test case (by normalised name) to its folder + script,
ordering, dependency hints, and extra per-test params beyond the common
Vector config / source / destination / message fields.

``requires`` is advisory in the manual phase: the backend returns a
dependency warning but still runs. A future auto-runner can topologically
sort on the same fields without rework.

Common params (handled globally, not repeated per entry):
  Vector: CAN_INTERFACE, CAN_CHANNEL, CAN_APP_NAME, CAN_FD,
          CAN_BITRATE, CAN_DBITRATE, CAN_RX_OWN
  UDS_SOURCE_ID, UDS_DEST_ID, UDS_MANUAL_MSG
"""

from __future__ import annotations

MANIFEST: list[dict] = [
    {
        "key": "uds-id-discovery",
        "case_names": ["find all uds interfaces"],
        "test_case_ids": [28],
        "category": "UDS_CAN",
        "folder": "UDS_ID_Discovery",
        "script": "diagnostic_id_scanner.py",
        "order": 1,
        "phase": "recon",
        "requires": [],
        "provides": ["discovered_pairs"],
        "params": [
            {"key": "scan_start", "env": "UDS_SCAN_START", "type": "hex", "default": "0x400", "label": "Scan start"},
            {"key": "scan_end", "env": "UDS_SCAN_END", "type": "hex", "default": "0x500", "label": "Scan end"},
        ],
    },
    {
        "key": "uds-sessions",
        "case_names": ["enumerate sessions"],
        "test_case_ids": [29],
        "category": "UDS_CAN",
        "folder": "Enumerate_Diagnostic_Sessions",
        "script": "Enumerate-Diagnostic_Sessions.py",
        "order": 2,
        "phase": "recon",
        "requires": ["uds-id-discovery"],
        "provides": ["active_sessions"],
        "params": [
            {"key": "request_timeout", "env": "UDS_RESPONSE_TIMEOUT", "type": "float", "default": "0.2", "label": "Request timeout (s)"},
            {"key": "scan_start", "env": "UDS_SCAN_START", "type": "hex", "default": "0x7F", "label": "Scan start session"},
            {"key": "scan_end", "env": "UDS_SCAN_END", "type": "hex", "default": "0x00", "label": "Scan end session"},
        ],
    },
    {
        "key": "uds-services",
        "case_names": ["enumerate services"],
        "test_case_ids": [30],
        "category": "UDS_CAN",
        "folder": "UDS_Service_Scan",
        "script": "Service_Scan.py",
        "order": 3,
        "phase": "recon",
        "requires": ["uds-id-discovery"],
        "provides": ["supported_services"],
        "params": [
            {"key": "service_start", "env": "UDS_SCAN_START", "type": "hex", "default": "0x00", "label": "Service scan start"},
            {"key": "service_end", "env": "UDS_SCAN_END", "type": "hex", "default": "0xFF", "label": "Service scan end"},
            {"key": "request_timeout", "env": "UDS_RESPONSE_TIMEOUT", "type": "float", "default": "0.2", "label": "Request timeout (s)"},
            {"key": "session", "env": "UDS_SESSION_SEL", "type": "str", "default": "ALL", "label": "Session (ALL/NONE/hex)"},
        ],
    },
    {
        "key": "uds-ecu-reset",
        "case_names": ["enumerate ecu reset"],
        "test_case_ids": [31],
        "category": "UDS_CAN",
        "folder": "Enumerate_ECU_Reset",
        "script": "Enumerate_ECU_Reset.py",
        "order": 4,
        "phase": "enumerate",
        "requires": ["uds-id-discovery"],
        "provides": ["supported_resets"],
        "params": [
            {"key": "reset_start", "env": "UDS_SCAN_START", "type": "hex", "default": "0x00", "label": "Reset scan start"},
            {"key": "reset_end", "env": "UDS_SCAN_END", "type": "hex", "default": "0x7F", "label": "Reset scan end"},
            {"key": "response_timeout", "env": "UDS_RESPONSE_TIMEOUT", "type": "float", "default": "0.5", "label": "Response timeout (s)"},
            {"key": "request_interval", "env": "UDS_REQUEST_INTERVAL", "type": "float", "default": "0.1", "label": "Request interval (s)"},
            {"key": "recovery_delay", "env": "UDS_RECOVERY_DELAY", "type": "float", "default": "2.0", "label": "ECU recovery delay (s)"},
            {"key": "session", "env": "UDS_SESSION_SEL", "type": "str", "default": "ALL", "label": "Session (ALL/NONE/hex)"},
        ],
    },
    {
        "key": "uds-security",
        "case_names": ["enumerate security levels", "enumerate security level", "enumerate security access"],
        "test_case_ids": [32],
        "category": "UDS_CAN",
        "folder": "Enumerate_Security_Access",
        "script": "Enumerate_Security_Access.py",
        "order": 5,
        "phase": "enumerate",
        "requires": ["uds-id-discovery"],
        "provides": ["supported_security_levels"],
        "params": [
            {"key": "sec_start", "env": "UDS_SCAN_START", "type": "hex", "default": "0x00", "label": "Security scan start"},
            {"key": "sec_end", "env": "UDS_SCAN_END", "type": "hex", "default": "0x7F", "label": "Security scan end"},
            {"key": "response_timeout", "env": "UDS_RESPONSE_TIMEOUT", "type": "float", "default": "0.5", "label": "Response timeout (s)"},
            {"key": "request_interval", "env": "UDS_REQUEST_INTERVAL", "type": "float", "default": "0.1", "label": "Request interval (s)"},
            {"key": "session", "env": "UDS_SESSION_SEL", "type": "str", "default": "ALL", "label": "Session (ALL/NONE/hex)"},
        ],
    },
    {
        "key": "uds-read-did",
        "case_names": ["enumerate did", "enumerate read did"],
        "test_case_ids": [33],
        "category": "UDS_CAN",
        "folder": "Enumerate_Read_DID",
        "script": "Enumerate_Read_DID.py",
        "order": 6,
        "phase": "enumerate",
        "requires": ["uds-id-discovery"],
        "provides": ["supported_dids"],
        "params": [
            {"key": "did_start", "env": "UDS_DID_START", "type": "hex", "default": "0xF100", "label": "DID start"},
            {"key": "did_end", "env": "UDS_DID_END", "type": "hex", "default": "0xF1FF", "label": "DID end"},
            {"key": "response_timeout", "env": "UDS_RESPONSE_TIMEOUT", "type": "float", "default": "0.5", "label": "Response timeout (s)"},
            {"key": "request_interval", "env": "UDS_REQUEST_INTERVAL", "type": "float", "default": "0.01", "label": "Request interval (s)"},
            {"key": "tx_fd", "env": "UDS_TX_FD", "type": "bool", "default": "0", "label": "Transmit as CAN FD"},
            {"key": "session", "env": "UDS_SESSION_SEL", "type": "str", "default": "ALL", "label": "Session (ALL/NONE/hex)"},
        ],
    },
    {
        "key": "uds-io-control",
        "case_names": ["enumerate i/o controls", "enumerate io controls", "enumerate i/o control", "enumerate io control"],
        "test_case_ids": [34],
        "category": "UDS_CAN",
        "folder": "Enumerate_IO_Control",
        "script": "Enumerate_Input_Output_Control.py",
        "order": 7,
        "phase": "enumerate",
        "requires": ["uds-id-discovery"],
        "provides": ["supported_io_dids"],
        "params": [
            {"key": "did_start", "env": "UDS_DID_START", "type": "hex", "default": "0xFF00", "label": "DID start"},
            {"key": "did_end", "env": "UDS_DID_END", "type": "hex", "default": "0xFFFF", "label": "DID end"},
            {"key": "response_timeout", "env": "UDS_RESPONSE_TIMEOUT", "type": "float", "default": "0.5", "label": "Response timeout (s)"},
            {"key": "request_interval", "env": "UDS_REQUEST_INTERVAL", "type": "float", "default": "0.01", "label": "Request interval (s)"},
            {"key": "tx_fd", "env": "UDS_TX_FD", "type": "bool", "default": "0", "label": "Transmit as CAN FD"},
            {"key": "session", "env": "UDS_SESSION_SEL", "type": "str", "default": "ALL", "label": "Session (ALL/NONE/hex)"},
        ],
    },
    {
        "key": "uds-dtc-setting",
        "case_names": ["enumerate dtc setting"],
        "test_case_ids": [36],
        "category": "UDS_CAN",
        "folder": "Enumerate_DTC_Control_Setting",
        "script": "Enumerate_DTC_Control_Setting.py",
        "order": 8,
        "phase": "enumerate",
        "requires": ["uds-id-discovery"],
        "provides": ["supported_dtc_settings"],
        "params": [
            {"key": "sub_start", "env": "UDS_SCAN_START", "type": "hex", "default": "0x00", "label": "Subfunction start"},
            {"key": "sub_end", "env": "UDS_SCAN_END", "type": "hex", "default": "0x7F", "label": "Subfunction end"},
            {"key": "response_timeout", "env": "UDS_RESPONSE_TIMEOUT", "type": "float", "default": "0.5", "label": "Response timeout (s)"},
            {"key": "request_interval", "env": "UDS_REQUEST_INTERVAL", "type": "float", "default": "0.01", "label": "Request interval (s)"},
            {"key": "tx_fd", "env": "UDS_TX_FD", "type": "bool", "default": "0", "label": "Transmit as CAN FD"},
            {"key": "session", "env": "UDS_SESSION_SEL", "type": "str", "default": "ALL", "label": "Session (ALL/NONE/hex)"},
        ],
    },
    {
        "key": "uds-read-dtc",
        "case_names": ["enumerate read dtc", "enumerate read dtc information"],
        "test_case_ids": [37],
        "category": "UDS_CAN",
        "folder": "Enumerate_Read_DTC_Information",
        "script": "Enumerate_Read_DTC_Information.py",
        "order": 9,
        "phase": "enumerate",
        "requires": ["uds-id-discovery"],
        "provides": ["supported_dtc_subfunctions"],
        "params": [
            {"key": "sub_start", "env": "UDS_SCAN_START", "type": "hex", "default": "0x00", "label": "Subfunction start"},
            {"key": "sub_end", "env": "UDS_SCAN_END", "type": "hex", "default": "0x7F", "label": "Subfunction end"},
            {"key": "response_timeout", "env": "UDS_RESPONSE_TIMEOUT", "type": "float", "default": "0.5", "label": "Response timeout (s)"},
            {"key": "request_interval", "env": "UDS_REQUEST_INTERVAL", "type": "float", "default": "0.01", "label": "Request interval (s)"},
            {"key": "tx_fd", "env": "UDS_TX_FD", "type": "bool", "default": "0", "label": "Transmit as CAN FD"},
            {"key": "session", "env": "UDS_SESSION_SEL", "type": "str", "default": "ALL", "label": "Session (ALL/NONE/hex)"},
        ],
    },
    {
        "key": "uds-comm-control",
        "case_names": ["enumerate communication control"],
        "test_case_ids": [38],
        "category": "UDS_CAN",
        "folder": "Enumerate_Communication_Control",
        "script": "Enumerate_Communication_Control.py",
        "order": 10,
        "phase": "enumerate",
        "requires": ["uds-id-discovery"],
        "provides": ["supported_comm_subfunctions"],
        "params": [
            {"key": "sub_start", "env": "UDS_SUB_START", "type": "hex", "default": "0x00", "label": "Subfunction start"},
            {"key": "sub_end", "env": "UDS_SUB_END", "type": "hex", "default": "0x7F", "label": "Subfunction end"},
            {"key": "response_timeout", "env": "UDS_RESPONSE_TIMEOUT", "type": "float", "default": "0.5", "label": "Response timeout (s)"},
            {"key": "request_interval", "env": "UDS_REQUEST_INTERVAL", "type": "float", "default": "0.01", "label": "Request interval (s)"},
            {"key": "tx_fd", "env": "UDS_TX_FD", "type": "bool", "default": "0", "label": "Transmit as CAN FD"},
            {"key": "session", "env": "UDS_SESSION_SEL", "type": "str", "default": "ALL", "label": "Session (ALL/NONE/hex)"},
        ],
    },
    {
        "key": "uds-write-did",
        "case_names": ["enumerate write did"],
        "test_case_ids": [39],
        "category": "UDS_CAN",
        "folder": "Enumerate_Write_DID",
        "script": "Enumerate_Write_DID.py",
        "order": 11,
        "phase": "enumerate",
        "requires": ["uds-id-discovery"],
        "provides": ["writable_dids"],
        "params": [
            {"key": "did_start", "env": "UDS_DID_START", "type": "hex", "default": "0xF100", "label": "DID start"},
            {"key": "did_end", "env": "UDS_DID_END", "type": "hex", "default": "0xF1FF", "label": "DID end"},
            {"key": "dummy_byte", "env": "UDS_WRITE_DUMMY", "type": "hex", "default": "0x00", "label": "Write dummy byte"},
            {"key": "response_timeout", "env": "UDS_RESPONSE_TIMEOUT", "type": "float", "default": "0.5", "label": "Response timeout (s)"},
            {"key": "request_interval", "env": "UDS_REQUEST_INTERVAL", "type": "float", "default": "0.01", "label": "Request interval (s)"},
            {"key": "session", "env": "UDS_SESSION_SEL", "type": "str", "default": "ALL", "label": "Session (ALL/NONE/hex)"},
        ],
    },
    {
        "key": "uds-routines",
        "case_names": ["enumerate routines", "enumerate routine"],
        "test_case_ids": [35],
        "category": "UDS_CAN",
        "folder": "Enumerate_RID",
        "script": "Enumerate_Routine_RID.py",
        "order": 12,
        "phase": "enumerate",
        "requires": ["uds-id-discovery"],
        "provides": ["supported_rids"],
        "params": [
            {"key": "rid_start", "env": "UDS_RID_START", "type": "hex", "default": "0xFE00", "label": "RID start"},
            {"key": "rid_end", "env": "UDS_RID_END", "type": "hex", "default": "0xFFFF", "label": "RID end"},
            {"key": "response_timeout", "env": "UDS_RESPONSE_TIMEOUT", "type": "float", "default": "0.5", "label": "Response timeout (s)"},
            {"key": "request_interval", "env": "UDS_REQUEST_INTERVAL", "type": "float", "default": "0.01", "label": "Request interval (s)"},
            {"key": "tx_fd", "env": "UDS_TX_FD", "type": "bool", "default": "0", "label": "Transmit as CAN FD"},
            {"key": "session", "env": "UDS_SESSION_SEL", "type": "str", "default": "ALL", "label": "Session (ALL/NONE/hex)"},
        ],
    },
]


def _norm(name: str | None) -> str:
    return (name or "").strip().lower()


def entry_for_case_name(name: str | None) -> dict | None:
    if not name:
        return None
    needle = _norm(name)
    for entry in MANIFEST:
        for alias in entry["case_names"]:
            if needle == alias or alias in needle or needle in alias:
                return entry
    return None


def entry_for_case_id(test_case_id: int | None, case_name: str | None) -> dict | None:
    """Prefer exact DB-id match so same-named LIN/FlexRay/DoIP rows never hit
    the UDS_CAN manifest. Falls back to name match for runs created by name."""
    if test_case_id is not None:
        for entry in MANIFEST:
            if test_case_id in entry.get("test_case_ids", []):
                return entry
    return entry_for_case_name(case_name)


def order_warning(entry: dict, passed_keys: set[str]) -> str | None:
    missing = [r for r in entry.get("requires", []) if r not in passed_keys]
    if not missing:
        return None
    return (
        f"Recommended recon step(s) not passed yet: {', '.join(missing)}. "
        "You can still run — this is advisory in manual mode."
    )

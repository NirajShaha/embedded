# UDS Multi-Test Execution — Approach & Design

> **Status (implemented):** all 12 UDS_CAN tests in `APP_RECON_V01` are wired through
> `backend/app/execution/test_manifest.py` + `GET /executions/test-manifest`.
> Manual per-case Start; recon ordering (1-2-3) is advisory warning only.

User flow: select categories → open **Run Test Cases** → fill Vector config + message + source/dest ID → backend runs **only that test's script + helpers** → streams output → user manually starts the next case.

## 1. Current State

| Area       | File                                                             | What exists                                                                                                                                                                                                                                    |
| ---------- | ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Script map | `backend/app/execution/script_runtime.py:44-62`                  | `SCRIPT_BY_NAME = {"find all uds interfaces": "diagnostic_id_scanner.py"}` + `script_for_case_name()`                                                                                                                                          |
| Launcher   | `backend/app/execution/script_runtime.py:_spawn()`               | `subprocess.Popen([sys.executable, "-u", TTL_CANoe/<script>], cwd=TTL_CANoe, stdin=DEVNULL, stdout=PIPE)`, one process per case + independent `trace_window.py` process, websocket streaming by `case_id`                                      |
| Env bridge | `backend/app/routers/script_executions.py:40-84,214-224`         | `VectorConfig` → `CAN_*` env; `source_id/destination_id` → `UDS_SOURCE_ID/UDS_SCAN_START` + `UDS_DEST_ID/UDS_SCAN_END`; `manual_message` → `UDS_MANUAL_MSG`                                                                                    |
| Defaults   | `TTL_CANoe/can_env.py:46-85`                                     | `bus_kwargs(), source_id(0x471), destination_id(0x479), scan_start(0x400), scan_end(0x500), request_bytes("02 10 03 …")` — empty env falls back to hardcoded defaults, so `python diagnostic_id_scanner.py` still works standalone             |
| Scripts    | `TTL_CANoe/*.py` (21 files, flat, no subdirs)                    | Only grouping is filename prefix (`Enumerate_*`, `Service_Scan.py`, `diagnostic_id_scanner.py`). All other `Enumerate_*` still use blocking `input()/get_hex_input()` + hardcoded `vector/ch0/500k/2M` → hang under `stdin=DEVNULL`, not wired |
| Taxonomy   | `backend/app/models.py:120-303`, `routers/test_cases.py:233-329` | DB `Category/Objective/Protocol/...` + `/categories,/types` endpoints exist but are **not linked** to scripts. Run linkage is only `test_run_cases.test_case_name → script_for_case_name()`                                                    |

## 2. Approach Options

### Option A — Central Manifest + Param Schema (recommended)

One registry (`backend/app/execution/test_manifest.py` or `.json`) maps `case_name → script + category + params[]`. Backend validates input, builds env, spawns only that script. Frontend fetches the manifest to render the form dynamically.

- Fits the existing `can_env` + `SCRIPT_BY_NAME` pattern, incremental change.
- One place to validate params and keep script defaults.
- Subprocess-per-case keeps isolation (bus/driver crash can't kill backend).

### Option B — Folder-Convention Auto-Discovery

`TTL_CANoe/<Category>/<Test>/params.yaml + script.py`, backend scans folders at startup.

- No central file, but validation is scattered and renames break wiring silently.

### Option C — Plugin Classes (in-process import)

Each test becomes `class ReadDidTest(BaseUDSTest)` imported by the backend.

- Faster, no subprocess, but a bus crash or native Vector driver fault takes down the backend. Rejected.

**Decision: Option A with Manual-Next execution** — user clicks Start on one case, sees output, then manually starts the next. No auto-queue scheduler for now.

## 3. Test Categorization

The manifest is the source of truth; DB `action_test_case` strings align to it (normalized lowercase match). Shared helpers for all tests, imported normally via `cwd=TTL_CANoe`, no per-test sandbox: `can_env.py`, `bus_manager.py`, `ASC_Logger.py`, `can_tp.py`.

### UDS_CAN / Discovery

| Test case                    | Script                     | Notes                                   |
| ---------------------------- | -------------------------- | --------------------------------------- |
| Find all UDS interfaces      | `diagnostic_id_scanner.py` | Already wired; scan range `0x400–0x500` |
| Service Scan (SID 0x00–0xFF) | `Service_Scan.py`          | SID sweep `0x00–0xFF`                   |
| Offline ASC Discovery Parse  | `UDS_Discovery_Parser.py`  | Offline `.asc` parse, no bus            |

### UDS_CAN / Session & Control

| Test case                       | Script                               |
| ------------------------------- | ------------------------------------ |
| Enumerate Diagnostic Sessions   | `Enumerate-Diagnostic_Sessions.py`   |
| Enumerate ECU Reset             | `Enumerate_ECU_Reset.py`             |
| Enumerate Communication Control | `Enumerate_Communication_Control.py` |
| Enumerate DTC Control Setting   | `Enumerate_DTC_Control_Setting.py`   |

### UDS_CAN / Data & Routines

| Test case                      | Script                              | Extra params                         |
| ------------------------------ | ----------------------------------- | ------------------------------------ |
| Enumerate Read DID             | `Enumerate_Read_DID.py`             | `DID_START 0xFE00`, `DID_END 0xFFFF` |
| Enumerate Write DID            | `Enumerate_Write_DID.py`            | DID + payload                        |
| Enumerate Read DTC Information | `Enumerate_Read_DTC_Information.py` | Subfunction range                    |
| Enumerate Input Output Control | `Enumerate_Input_Output_Control.py` | Control params                       |
| Enumerate Routine (RID)        | `Enumerate_Routine_RID.py`          | RID range                            |
| Enumerate Security Access      | `Enumerate_Security_Access.py`      | Level / seed params                  |

## 4. Param Handling

Two layers per test:

1. **Common (same for all):** `interface, channel, app_name, fd, bitrate, dbitrate, receive_own_messages, source_id, destination_id, manual_message`.
2. **Extra (per test):** whatever is `input()` today — scan ranges, subfunctions, DID/RID ranges, session types. Declared in the manifest:

```python
{
  "key": "uds-read-did",
  "case_name": "Enumerate Read DID",
  "category": "UDS_CAN / Data & Routines",
  "script": "Enumerate_Read_DID.py",
  "params": [
    {"key": "did_start", "env": "UDS_DID_START", "type": "hex", "default": "0xFE00", "label": "DID start"},
    {"key": "did_end",   "env": "UDS_DID_END",   "type": "hex", "default": "0xFFFF", "label": "DID end"},
  ]
}
```

Resolution rule:

- Frontend sends a value → backend sets `ENV[VAR]` → `can_env` reads it.
- Frontend leaves blank/omitted → backend omits the var → `can_env.get_hex(VAR, <default>)` uses the script's built-in default.
- Never pass `"None"` strings. Add generic helpers to `can_env.py`: `get_hex(name, default)`, `get_int(name, default)`, `get_str(name, default)`.

Key env vars:

| Frontend field                                   | Env var                                                                                               | `can_env` default                                |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------------------- | ------------------------------------------------ |
| Vector interface/channel/app/fd/bitrate/dbitrate | `CAN_INTERFACE`, `CAN_CHANNEL`, `CAN_APP_NAME`, `CAN_FD`, `CAN_BITRATE`, `CAN_DBITRATE`, `CAN_RX_OWN` | `vector / 0 / Python / 1 / 500000 / 2000000 / 1` |
| Source ID                                        | `UDS_SOURCE_ID` (+ `UDS_SCAN_START` for discovery)                                                    | `0x471` (`0x400`)                                |
| Destination ID                                   | `UDS_DEST_ID` (+ `UDS_SCAN_END` for discovery)                                                        | `0x479` (`0x500`)                                |
| Message                                          | `UDS_MANUAL_MSG`                                                                                      | `02 10 03 00 00 00 00 00`                        |
| Per-test extra                                   | `UDS_<NAME>` per manifest                                                                             | Per-script hardcoded value                       |

## 5. Script Refactor Pattern

Required for every `Enumerate_*` / `Service_Scan.py` before wiring:

```python
import can_env

src = can_env.source_id(0x471)
did_start = can_env.get_hex("UDS_DID_START", 0xFE00)
bus = can.Bus(**can_env.bus_kwargs())
print("...", flush=True)
```

- Remove all blocking `input()` calls (backend spawns with `stdin=DEVNULL`).
- Use `can.Bus(**can_env.bus_kwargs())` (or via `bus_manager.py`).
- `print(..., flush=True)` for live streaming; exit `0` = pass, non-zero = fail.
- Direct run keeps old behavior through defaults.

## 6. Backend Changes

- New `backend/app/execution/test_manifest.py` + `GET /executions/test-manifest` returning categories, entries, and param schemas.
- `script_for_case_name()` looks up the manifest (keep normalized-name matching for backward compat).
- `CaseStartPayload` gains `extra_params: dict[str, str] | None`; new `_build_env(entry, payload)` merges vector env + source/dest/manual + validated extras. Unknown keys rejected; invalid hex → `422` with the field label.
- No scheduler change — reuse `manager.start_case(run_id, case_id, label, script, env)`, one subprocess per user Start click. `_finish_case()` marks passed/failed on exit.

## 7. Frontend Changes (Run Test Cases Page)

- Fetch manifest, group by `category` for the selection step.
- Per selected case show: Vector config + Source ID + Destination ID + Message (placeholders = defaults, empty = use default) plus dynamic `entry.params` inputs.
- Start button per case → `POST /{run_id}/cases/{case_id}/start` with `{config, source_id, destination_id, manual_message, extra_params}`.
- Stream output via existing `script-stream` websocket filtered by `case_id`. Disable Start while that case is `running`; after `[exited]` the user may start the next case.

## 8. Isolation Guarantee

Per click only `TTL_CANoe/<entry.script>` plus its normal imports run, with only that case's env, `PYTHONUNBUFFERED=1`, `cwd=TTL_CANoe`. No other test files are touched.

## 9. Rollout Order

1. Add `get_hex/get_int/get_str` to `can_env.py`; create `test_manifest.py` with 2–3 entries.
2. Add manifest endpoint + `extra_params` handling.
3. Refactor one script (`Enumerate_Read_DID.py`) to `can_env`; verify empty form (defaults), custom form (override), and direct `python` run.
4. Repeat for remaining scripts; align DB `action_test_case` strings to manifest names.

## 10. Verification

1. `GET /executions/test-manifest` lists all categories with correct script + defaults.
2. Start Find-all with empty form → uses `0x400–0x500 / 02 10 03` defaults, streams, exits 0.
3. Same test with custom source/dest/message → override reflected in output/CSV.
4. Start Read-DID with custom range → only that script runs, `input()` never blocks, output tagged with correct `case_id`.
5. Run case A to completion, then manually start case B → fresh env, A output preserved in ring buffer.
6. Unwired name → `422`; bad hex → `422` with field name; direct script run still works with defaults.

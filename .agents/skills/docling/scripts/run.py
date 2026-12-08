"""Locate an isolated Docling runtime without importing it into system Python."""
from pathlib import Path
import os
import subprocess
import sys
import json


def runtime_candidates():
    configured = os.environ.get("DOCLING_PYTHON")
    if configured:
        return [Path(configured)]
    executable = "Scripts/python.exe" if os.name == "nt" else "bin/python"
    codex = Path(os.environ.get("CODEX_HOME", str(Path.home() / ".codex")))
    return [Path.cwd() / ".venv-docling" / executable,
            codex / "runtimes/docling" / executable]


if __name__ == "__main__":
    python = next((p for p in runtime_candidates() if p.is_file()), None)
    if python is None:
        print(json.dumps({"error": "Runtime Docling belum terpasang. Jalankan setup Docling dengan Python 3.12+.", "code": "unavailable"}))
        raise SystemExit(3)
    worker = Path(__file__).with_name("convert_text.py")
    child_env = {key: value for key, value in os.environ.items()
                 if key in {"PATH", "HOME", "USERPROFILE", "SYSTEMROOT", "TMPDIR", "TEMP", "LANG", "LC_ALL"}}
    child_env.update(PYTHONDONTWRITEBYTECODE="1", PYTHONUTF8="1", HF_HUB_OFFLINE="1", TRANSFORMERS_OFFLINE="1")
    result = subprocess.run([str(python), str(worker), *sys.argv[1:]], env=child_env)
    raise SystemExit(result.returncode)

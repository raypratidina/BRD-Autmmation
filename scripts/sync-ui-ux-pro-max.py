"""Build the Node runtime index from the project's vendored UI UX Pro Max data.

Maintenance only: the application uses the committed JSON, without Python.
"""
from pathlib import Path
import csv
import hashlib
import json

ROOT = Path(__file__).resolve().parent.parent
SKILL = ROOT / ".agents/skills/ui-ux-pro-max"
SOURCES = [("ux", "ux-guidelines.csv"), ("app", "app-interface.csv")]


def build_index():
    provenance = json.loads((SKILL / "UPSTREAM.json").read_text(encoding="utf-8"))
    digest = hashlib.sha256()
    rules = []
    for domain, filename in SOURCES:
        path = SKILL / "data" / filename
        digest.update(filename.encode() + b"\0" + path.read_bytes())
        with path.open(encoding="utf-8", newline="") as stream:
            for row in csv.DictReader(stream):
                rules.append({
                    "id": f"{domain}:{row['No']}",
                    "domain": domain,
                    "category": row["Category"],
                    "title": row["Issue"],
                    "platform": row["Platform"],
                    "description": row["Description"],
                    "recommendation": row["Do"],
                    "avoid": row["Don't"],
                    "severity": row["Severity"],
                    "keywords": row.get("Keywords", ""),
                })
    return {
        "skill": "ui-ux-pro-max",
        "source": provenance["source"],
        "snapshotDate": provenance["snapshotDate"],
        "datasetSha256": digest.hexdigest(),
        "rules": rules,
    }


if __name__ == "__main__":
    data = build_index()
    output = ROOT / "src/lib/engine/ui-ux-pro-max/data.json"
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Indexed {len(data['rules'])} UI UX Pro Max guidelines into {output.relative_to(ROOT)}")

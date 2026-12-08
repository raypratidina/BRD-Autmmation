# Runtime and API

Upstream: https://github.com/docling-project/docling (MIT). Runtime dependencies are pinned in `scripts/requirements.txt`.

The application uses `PyPdfiumDocumentBackend.get_text_cells()` through Docling's `InputDocument` for PDF text. It does not use `DocumentConverter` or `StandardPdfPipeline`, which can invoke visual layout models even with OCR disabled. Each PDF page is unloaded after extracting text. Text is exported using a `DoclingDocument`.

DOCX is sanitized in memory before `MsWordDocumentBackend.convert()`: media/binary members are not read, visual XML nodes are removed, and references to discarded parts are removed. The XML parser disables entities, DTD loading, and network access. Archive member counts and uncompressed XML sizes are bounded. Backend local/remote fetching and chart rendering are disabled. Conversion fails if pictures remain.

`convert_text.py --name file.pdf` reads binary document bytes from stdin and emits one JSON object. `--input path` reads a local file. `--check` verifies imports and returns runtime versions. A nonzero exit with `code=invalid_input` indicates unreadable/unsupported/no-text input; `code=unavailable` indicates a missing dependency. The Node bridge enforces a process timeout and output bounds and does not pass AI API keys to the worker.

BRD-to-UI supports `BRD_PARSER=auto` (default: prefer Docling, fall back only if unavailable), `docling` (require Docling), and `builtin` (Node text parser). `DOCLING_PYTHON` selects an installed Python environment; otherwise the application checks its own `.venv-docling`. Plain Markdown/TXT and manual prompts keep using the Node text sanitizer.

For a fresh project checkout, run `npm run setup:docling -- --python /path/to/python3.12`. This creates a project-local environment. `npm run check:docling` checks the Codex launcher; application status is recorded in each result's parser metadata. An explicit `DOCLING_PYTHON` overrides automatic discovery, so keep it consistent with the project runtime.


BRD-to-UI upload coverage is implemented separately in `src/lib/engine/document-coverage.ts` and the generator. Every uploaded document draft receives an initial audit against original extracted/sanitized text. If requirements are missing, one repair request is allowed, then a schema-valid repair proceeds directly to component mapping without a second semantic audit. The AI-selected requirements must carry exact source quotes and valid draft target IDs. Incomplete initial audits trigger that one repair rather than a second completeness gate. The result is labeled repaired_unverified; initial quotes and target IDs are retained as historical evidence, not proof of the repaired draft. Invalid audit responses, invalid repair JSON, and provider failures still surface as technical errors. This is semantic AI assistance, not a Docling guarantee of completeness. Manual prompts and revisions do not carry an upload audit claim.


For Groq requests, long extracted text is partitioned without character loss, drafts are generated per part and merged locally, and initial audits compare each source/draft part. Request budgets include instructions/schema/output allowance, and per-model minute pacing respects a configured account budget. Completed parts may be shown as provisional previews; incomplete generation or unavailable audits/repair must remain explicitly labeled. Docling itself remains a text-only extractor and does not make provider requests.

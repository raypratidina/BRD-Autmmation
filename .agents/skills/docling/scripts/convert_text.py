"""Docling PDF/DOCX text-only adapter. No OCR, rendering, or visual pipeline."""
from __future__ import annotations

import argparse
import contextlib
import io
import json
import math
import posixpath
import sys
import zipfile
from importlib.metadata import version
from pathlib import Path, PurePosixPath

MAX_BYTES = 20 * 1024 * 1024
MAX_PAGES = 30
MAX_XML_BYTES = 8 * 1024 * 1024
MAX_TOTAL_XML_BYTES = 64 * 1024 * 1024
VISUAL_PREFIXES = ("word/media/", "word/embeddings/", "word/charts/", "word/diagrams/")
VISUAL_TAGS = {"drawing", "pict", "object", "altChunk", "blip", "imagedata", "chart"}


class TextInputError(ValueError):
    pass


def sanitize_docx(raw: bytes) -> bytes:
    from lxml import etree

    parser = etree.XMLParser(resolve_entities=False, load_dtd=False, no_network=True)
    output = io.BytesIO()
    with zipfile.ZipFile(io.BytesIO(raw)) as archive:
        members = archive.infolist()
        if len(members) > 2000:
            raise TextInputError("DOCX memiliki terlalu banyak bagian arsip.")
        types_info = archive.getinfo("[Content_Types].xml")
        if types_info.file_size > MAX_XML_BYTES:
            raise TextInputError("Metadata DOCX melebihi batas ekstraksi.")
        types_payload = archive.read(types_info)
        if b"<!DOCTYPE" in types_payload.upper() or b"<!ENTITY" in types_payload.upper():
            raise TextInputError("Deklarasi DTD/entity tidak didukung pada DOCX.")
        types_root = etree.fromstring(types_payload, parser=parser)
        defaults = {item.get("Extension"): item.get("ContentType", "") for item in types_root if item.get("Extension")}
        overrides = {item.get("PartName").lstrip("/"): item.get("ContentType", "") for item in types_root if item.get("PartName")}
        retained = {"[Content_Types].xml": types_root}
        total = types_info.file_size
        for item in members:
            name = item.filename
            if name.startswith("/") or ".." in PurePosixPath(name).parts:
                raise TextInputError("Struktur arsip DOCX tidak valid.")
            mime = overrides.get(name, defaults.get(name.rsplit(".", 1)[-1], ""))
            if name == "[Content_Types].xml" or mime.startswith(("image/", "audio/", "video/")) or name.startswith(VISUAL_PREFIXES) or not name.endswith((".xml", ".rels")):
                continue  # Never open or decompress media/binary members.
            total += item.file_size
            if item.file_size > MAX_XML_BYTES or total > MAX_TOTAL_XML_BYTES:
                raise TextInputError("Teks DOCX melebihi batas ekstraksi.")
            payload = archive.read(item)
            if b"<!DOCTYPE" in payload.upper() or b"<!ENTITY" in payload.upper():
                raise TextInputError("Deklarasi DTD/entity tidak didukung pada DOCX.")
            retained[name] = etree.fromstring(payload, parser=parser)
        if "word/document.xml" not in retained or "[Content_Types].xml" not in retained:
            raise TextInputError("Struktur DOCX tidak lengkap.")
        for name, root in retained.items():
            for node in list(root.iter()):
                if not isinstance(node.tag, str):
                    continue
                local = etree.QName(node).localname
                if local in VISUAL_TAGS and node.getparent() is not None:
                    node.getparent().remove(node)
            if name.endswith(".rels"):
                base = posixpath.dirname(name).replace("_rels", "")
                for rel in list(root):
                    target = rel.get("Target", "")
                    relationship = rel.get("Type", "").rsplit("/", 1)[-1]
                    resolved = (target.lstrip("/") if target.startswith("/") else posixpath.normpath(posixpath.join(base, target)))
                    if relationship in {"image", "chart", "oleObject", "package", "diagramData", "diagramLayout", "diagramQuickStyle", "diagramColors"} or (rel.get("TargetMode") != "External" and resolved not in retained):
                        root.remove(rel)
            if name == "[Content_Types].xml":
                for item in list(root):
                    if item.get("ContentType", "").startswith("image/") or (item.get("PartName") and item.get("PartName").lstrip("/") not in retained):
                        root.remove(item)
        with zipfile.ZipFile(output, "w", zipfile.ZIP_DEFLATED) as clean:
            for name, root in retained.items():
                clean.writestr(name, etree.tostring(root, xml_declaration=True, encoding="UTF-8"))
    return output.getvalue()


def check_runtime():
    from docling.backend.pypdfium2_backend import PyPdfiumDocumentBackend
    from docling.backend.msword_backend import MsWordDocumentBackend
    from docling.datamodel.document import InputDocument
    return {"available": True, "parser": "docling", "version": version("docling-slim"),
            "coreVersion": version("docling-core"), "textOnly": True, "ocr": False, "images": False}


def convert_document(raw: bytes, filename: str):
    if not raw:
        raise TextInputError("File BRD kosong.")
    if len(raw) > MAX_BYTES:
        raise TextInputError("Ukuran file maksimal 20 MB.")
    suffix = Path(filename).suffix.lower()
    if suffix not in {".pdf", ".docx"}:
        raise TextInputError("Docling teks saja menerima PDF dan DOCX, tanpa file gambar.")
    from docling.datamodel.document import InputDocument
    from docling.datamodel.base_models import InputFormat
    from docling_core.types.doc import DoclingDocument, DocItemLabel

    if suffix == ".pdf":
        from docling.backend.pypdfium2_backend import PyPdfiumDocumentBackend
        from docling.datamodel.backend_options import PdfBackendOptions

        source = InputDocument(path_or_stream=io.BytesIO(raw), format=InputFormat.PDF,
                               backend=PyPdfiumDocumentBackend, filename=filename,
                               backend_options=PdfBackendOptions(enable_remote_fetch=False, enable_local_fetch=False))
        backend = source._backend
        if not source.valid or backend is None:
            raise TextInputError("Dokumen PDF tidak dapat dibaca.")
        try:
            page_count = backend.page_count()
            if page_count > MAX_PAGES:
                raise TextInputError("PDF maksimal 30 halaman per proses.")
            document = DoclingDocument(name="text-only")
            for number in range(page_count):
                page = backend.load_page(number)
                try:
                    text = "\n".join(cell.text for cell in page.get_text_cells() if cell.text.strip())
                    if text.strip():
                        document.add_text(label=DocItemLabel.TEXT, text=text)
                finally:
                    page.unload()
            text = document.export_to_markdown()
        finally:
            backend.unload()
    else:
        from docling.backend.msword_backend import MsWordDocumentBackend
        from docling.datamodel.backend_options import MsWordBackendOptions

        sanitized = sanitize_docx(raw)
        source = InputDocument(path_or_stream=io.BytesIO(sanitized), format=InputFormat.DOCX,
                               backend=MsWordDocumentBackend, filename=filename,
                               backend_options=MsWordBackendOptions(enable_remote_fetch=False, enable_local_fetch=False, render_chart_images=False))
        backend = source._backend
        if not source.valid or backend is None:
            raise TextInputError("Dokumen DOCX tidak dapat dibaca.")
        try:
            document = backend.convert()
            if document.pictures:
                raise TextInputError("Mode teks saja tidak memproses elemen visual DOCX.")
            text = document.export_to_markdown()
        finally:
            backend.unload()
        page_count = max(1, math.ceil(len(text.split()) / 400))
    if not text.strip():
        raise TextInputError("Dokumen tidak memiliki teks yang dapat dibaca. Gambar dan PDF hasil scan tidak diproses.")
    return {"text": text, "pageCount": page_count, "warnings": [], "parser": "docling",
            "version": version("docling-slim"), "textOnly": True, "ocr": False, "images": False}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", type=str)
    parser.add_argument("--name", type=str)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    try:
        with contextlib.redirect_stdout(sys.stderr):
            if args.check:
                result = check_runtime()
            else:
                if args.input and "://" in args.input:
                    raise TextInputError("Gunakan file lokal; URL tidak didukung.")
                filename = args.name or (Path(args.input).name if args.input else "")
                filename = filename.replace("\\", "/").rsplit("/", 1)[-1]
                if Path(filename).suffix.lower() not in {".pdf", ".docx"}:
                    raise TextInputError("Docling teks saja menerima PDF dan DOCX, tanpa file gambar.")
                if args.input:
                    with open(args.input, "rb") as stream:
                        raw = stream.read(MAX_BYTES + 1)
                else:
                    raw = sys.stdin.buffer.read(MAX_BYTES + 1)
                result = convert_document(raw, filename)
        print(json.dumps(result, ensure_ascii=False))
        return 0
    except ImportError:
        print(json.dumps({"error": "Dependensi Docling belum lengkap. Jalankan setup Docling.", "code": "unavailable"}))
        return 3
    except TextInputError as error:
        print(json.dumps({"error": str(error), "code": "invalid_input"}))
        return 2
    except Exception:
        print(json.dumps({"error": "Dokumen tidak dapat dibaca oleh parser teks Docling.", "code": "invalid_input"}))
        return 2


if __name__ == "__main__":
    raise SystemExit(main())

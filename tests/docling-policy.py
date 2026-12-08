"""Exercise real Docling while rendering, media reads, and networking are blocked."""
from pathlib import Path
from unittest.mock import patch
import base64
import importlib.util
import json
import socket
import sys
import zipfile

root = Path(__file__).resolve().parent.parent
spec = importlib.util.spec_from_file_location("docling_text_adapter", root / ".agents/skills/docling/scripts/convert_text.py")
adapter = importlib.util.module_from_spec(spec)
spec.loader.exec_module(adapter)
adapter.check_runtime()
from docling.backend.pypdfium2_backend import PyPdfiumPageBackend
import pypdfium2
from PIL import Image

fixtures = {key: base64.b64decode(value) for key, value in json.load(sys.stdin).items()}
original_read = zipfile.ZipFile.read


def guarded_zip_read(archive, name, *args, **kwargs):
    path = name.filename if isinstance(name, zipfile.ZipInfo) else name
    assert not path.startswith("word/media/") and path != "word/picture.xml", "Media member must never be read"
    return original_read(archive, name, *args, **kwargs)


denied = AssertionError("Text-only conversion attempted rendering, image decoding, or networking")
with patch.object(Image, "open", side_effect=denied), \
     patch.object(pypdfium2.PdfPage, "render", side_effect=denied), \
     patch.object(PyPdfiumPageBackend, "get_page_image", side_effect=denied), \
     patch.object(PyPdfiumPageBackend, "get_embedded_image", side_effect=denied), \
     patch.object(PyPdfiumPageBackend, "get_bitmap_rects", side_effect=denied), \
     patch.object(socket.socket, "connect", side_effect=denied), \
     patch.object(socket, "create_connection", side_effect=denied), \
     patch.object(zipfile.ZipFile, "read", guarded_zip_read):
    for name in ("mixed.pdf", "mixed.docx"):
        result = adapter.convert_document(fixtures[name], name)
        assert result["parser"] == "docling" and result["textOnly"] is True
        assert result["ocr"] is False and result["images"] is False
        assert "BRD Aplikasi Android" in result["text"]
        assert "IMAGE_ONLY_SECRET" not in result["text"]
        if name.endswith("docx"):
            assert "Pelaporan" in result["text"] and "|" in result["text"]
    for name in ("scan.pdf", "empty.docx"):
        try:
            adapter.convert_document(fixtures[name], name)
        except adapter.TextInputError as error:
            assert "tidak memiliki teks" in str(error)
        else:
            raise AssertionError("Image-only input must be rejected")
print(json.dumps({"passed": True, "rendering": "blocked", "mediaReads": "blocked", "network": "blocked"}))

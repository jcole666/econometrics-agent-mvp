"""把 Markdown 报告打成简易 .docx（OOXML zip），不依赖 python-docx。"""

from __future__ import annotations

import io
import re
import zipfile
from xml.sax.saxutils import escape


def markdown_to_docx_bytes(markdown: str, title: str = "分析报告") -> bytes:
    body = _markdown_to_paragraphs(markdown or "")
    document_xml = _document_xml(title=title or "分析报告", paragraphs=body)
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("[Content_Types].xml", _CONTENT_TYPES)
        zf.writestr("_rels/.rels", _ROOT_RELS)
        zf.writestr("word/_rels/document.xml.rels", _DOCUMENT_RELS)
        zf.writestr("word/document.xml", document_xml)
    return buffer.getvalue()


def _markdown_to_paragraphs(markdown: str) -> list[dict[str, str]]:
    paragraphs: list[dict[str, str]] = []
    for raw in markdown.replace("\r\n", "\n").split("\n"):
        line = raw.rstrip()
        if not line.strip():
            continue
        if line.startswith("### "):
            paragraphs.append({"style": "Heading3", "text": line[4:].strip()})
        elif line.startswith("## "):
            paragraphs.append({"style": "Heading2", "text": line[3:].strip()})
        elif line.startswith("# "):
            paragraphs.append({"style": "Heading1", "text": line[2:].strip()})
        elif re.match(r"^[-*•]\s+", line):
            paragraphs.append({"style": "ListBullet", "text": re.sub(r"^[-*•]\s+", "", line).strip()})
        elif line.startswith("|") and line.endswith("|"):
            # 表格行压成纯文本，避免复杂 tbl 结构
            cells = [c.strip() for c in line.strip("|").split("|")]
            if all(re.fullmatch(r":?-{3,}:?", c or "") for c in cells):
                continue
            paragraphs.append({"style": "Normal", "text": " | ".join(cells)})
        else:
            paragraphs.append({"style": "Normal", "text": line.strip()})
    if not paragraphs:
        paragraphs.append({"style": "Normal", "text": "（空报告）"})
    return paragraphs


def _document_xml(*, title: str, paragraphs: list[dict[str, str]]) -> str:
    parts = [
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',
        '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">',
        "<w:body>",
        _paragraph("Heading1", title),
    ]
    for item in paragraphs:
        parts.append(_paragraph(item["style"], item["text"]))
    parts.append(
        "<w:sectPr><w:pgSz w:w=\"11906\" w:h=\"16838\"/>"
        "<w:pgMar w:top=\"1440\" w:right=\"1440\" w:bottom=\"1440\" w:left=\"1440\"/></w:sectPr>"
    )
    parts.append("</w:body></w:document>")
    return "".join(parts)


def _paragraph(style: str, text: str) -> str:
    safe = escape(text)
    return (
        "<w:p>"
        f'<w:pPr><w:pStyle w:val="{escape(style)}"/></w:pPr>'
        f"<w:r><w:t xml:space=\"preserve\">{safe}</w:t></w:r>"
        "</w:p>"
    )


_CONTENT_TYPES = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>
"""

_ROOT_RELS = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>
"""

_DOCUMENT_RELS = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
</Relationships>
"""

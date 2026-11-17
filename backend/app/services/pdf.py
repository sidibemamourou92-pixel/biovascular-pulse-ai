"""Branded PDF documents (ReportLab).

Print palette: white paper, navy ink, a darker brand cyan for lines and text accents
(the screen cyan #00D4FF is too light on white). Text uses the Bitstream Vera fonts that
ship with ReportLab, embedded as subsets, so accents and the typographic symbols used in
reports render on any viewer. Reports are generated on demand and never stored.
"""

from __future__ import annotations

import io
import math
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path
from xml.sax.saxutils import escape

import reportlab
from reportlab.graphics.shapes import Drawing, Line, Polygon, PolyLine, Rect, String
from reportlab.lib import colors
from reportlab.lib.enums import TA_LEFT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas
from reportlab.platypus import (
    Flowable,
    KeepTogether,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

NAVY = colors.HexColor("#071426")
INK = colors.HexColor("#0D1F35")
MUTED = colors.HexColor("#5B6B7C")
LINE = colors.HexColor("#D5DDE6")
ZEBRA = colors.HexColor("#F3F6F9")
CYAN = colors.HexColor("#00D4FF")  # brand accent (fills, logo)
CYAN_PRINT = colors.HexColor("#0087A8")  # text and lines on white
AMBER_PRINT = colors.HexColor("#8A5A00")
GREEN_PRINT = colors.HexColor("#0E7C5C")

_FONT_DIR = Path(reportlab.__file__).parent / "fonts"
_FONTS_READY = False


def _register_fonts() -> None:
    global _FONTS_READY
    if _FONTS_READY:
        return
    pdfmetrics.registerFont(TTFont("BVP", str(_FONT_DIR / "Vera.ttf")))
    pdfmetrics.registerFont(TTFont("BVP-Bold", str(_FONT_DIR / "VeraBd.ttf")))
    pdfmetrics.registerFontFamily("BVP", normal="BVP", bold="BVP-Bold", italic="BVP", boldItalic="BVP-Bold")
    _FONTS_READY = True


def text(value: object) -> str:
    """Escape for Paragraph markup; replace the few symbols the font lacks."""
    return escape(str(value)).replace("→", "->")


def styles() -> dict[str, ParagraphStyle]:
    _register_fonts()
    base = ParagraphStyle("body", fontName="BVP", fontSize=9, leading=12.5, textColor=INK, alignment=TA_LEFT)
    return {
        "body": base,
        "small": ParagraphStyle("small", parent=base, fontSize=7.5, leading=10, textColor=MUTED),
        "title": ParagraphStyle("title", parent=base, fontName="BVP-Bold", fontSize=19, leading=23, textColor=NAVY),
        "subtitle": ParagraphStyle("subtitle", parent=base, fontSize=10, leading=14, textColor=MUTED),
        "h2": ParagraphStyle(
            "h2",
            parent=base,
            fontName="BVP-Bold",
            fontSize=11.5,
            leading=15,
            textColor=NAVY,
            spaceBefore=10,
            spaceAfter=4,
        ),
        "cell": ParagraphStyle("cell", parent=base, fontSize=8, leading=10.5),
        "cell_muted": ParagraphStyle("cell_muted", parent=base, fontSize=8, leading=10.5, textColor=MUTED),
        "head": ParagraphStyle(
            "head", parent=base, fontName="BVP-Bold", fontSize=7.5, leading=10, textColor=colors.white
        ),
        "tile_label": ParagraphStyle("tile_label", parent=base, fontSize=7.5, leading=10, textColor=MUTED),
        "tile_value": ParagraphStyle(
            "tile_value", parent=base, fontName="BVP-Bold", fontSize=15, leading=19, textColor=NAVY
        ),
        "tile_note": ParagraphStyle("tile_note", parent=base, fontSize=7, leading=9.5, textColor=MUTED),
    }


STATUS_STYLE = {
    "ESTIMATED": ("Estimated", CYAN_PRINT),
    "EXPERIMENTAL": ("Experimental", AMBER_PRINT),
    "MEASURED": ("Measured", GREEN_PRINT),
    "UNAVAILABLE": ("Unavailable", MUTED),
}


def status_markup(status: str) -> str:
    label, color = STATUS_STYLE.get(status, (status.title(), MUTED))
    return f'<font color="{color.hexval().replace("0x", "#")}"><b>{text(label)}</b></font>'


# --- page frame ---------------------------------------------------------------------------------


def _logo(c: canvas.Canvas, x: float, y: float, size: float) -> None:
    """The pulse mark: navy rounded square with a cyan pulse line."""
    c.saveState()
    c.setFillColor(NAVY)
    c.roundRect(x, y, size, size, size * 0.24, stroke=0, fill=1)
    c.setStrokeColor(CYAN)
    c.setLineWidth(size * 0.075)
    c.setLineJoin(1)
    c.setLineCap(1)
    s = size
    points = [(0.14, 0.48), (0.34, 0.48), (0.42, 0.70), (0.52, 0.26), (0.61, 0.56), (0.67, 0.48), (0.86, 0.48)]
    path = c.beginPath()
    path.moveTo(x + points[0][0] * s, y + points[0][1] * s)
    for px, py in points[1:]:
        path.lineTo(x + px * s, y + py * s)
    c.drawPath(path, stroke=1, fill=0)
    c.restoreState()


class _BrandedCanvas(canvas.Canvas):
    """Draws the header and footer on every page, with "page N of M"."""

    report_label = ""
    generated_at = ""

    def __init__(self, *args, **kwargs) -> None:
        super().__init__(*args, **kwargs)
        self._pages: list[dict] = []

    def showPage(self) -> None:
        self._pages.append(dict(self.__dict__))
        self._startPage()

    def save(self) -> None:
        total = len(self._pages)
        for state in self._pages:
            self.__dict__.update(state)
            self._frame(total)
            super().showPage()
        super().save()

    def _frame(self, total: int) -> None:
        width, height = A4
        left, right = 18 * mm, width - 18 * mm
        top = height - 14 * mm
        _logo(self, left, top - 7 * mm, 7 * mm)
        self.setFont("BVP-Bold", 10.5)
        self.setFillColor(NAVY)
        self.drawString(left + 9.5 * mm, top - 4.6 * mm, "BioVascular")
        offset = self.stringWidth("BioVascular ", "BVP-Bold", 10.5)
        self.setFillColor(CYAN_PRINT)
        self.drawString(left + 9.5 * mm + offset, top - 4.6 * mm, "Pulse")
        offset += self.stringWidth("Pulse ", "BVP-Bold", 10.5)
        self.setFillColor(NAVY)
        self.drawString(left + 9.5 * mm + offset, top - 4.6 * mm, "AI")
        self.setFont("BVP", 8)
        self.setFillColor(MUTED)
        self.drawRightString(right, top - 4.6 * mm, self.report_label)
        self.setStrokeColor(CYAN)
        self.setLineWidth(1.2)
        self.line(left, top - 10 * mm, right, top - 10 * mm)

        bottom = 11 * mm
        self.setStrokeColor(LINE)
        self.setLineWidth(0.5)
        self.line(left, bottom + 5 * mm, right, bottom + 5 * mm)
        self.setFont("BVP", 7)
        self.setFillColor(MUTED)
        self.drawString(left, bottom + 1.5 * mm, "Wellness and research use only. Not a medical device; no diagnosis.")
        self.drawRightString(
            right, bottom + 1.5 * mm, f"Generated {self.generated_at} · Page {self._pageNumber} of {total}"
        )


@dataclass
class Document:
    title: str
    label: str  # shown in the header of every page
    story: list[Flowable]

    def render(self) -> bytes:
        _register_fonts()
        buffer = io.BytesIO()
        doc = SimpleDocTemplate(
            buffer,
            pagesize=A4,
            leftMargin=18 * mm,
            rightMargin=18 * mm,
            topMargin=30 * mm,
            bottomMargin=22 * mm,
            title=self.title,
            author="BioVascular Pulse AI",
            creator="BioVascular Pulse AI",
            subject=self.label,
        )
        label, generated = self.label, datetime.now(UTC).strftime("%Y-%m-%d %H:%M UTC")

        class _Canvas(_BrandedCanvas):
            report_label = label
            generated_at = generated

        doc.build(list(self.story), canvasmaker=_Canvas)
        return buffer.getvalue()


# --- building blocks ---------------------------------------------------------------------------

CONTENT_WIDTH = A4[0] - 36 * mm


def heading(title: str, subtitle: str | None = None, meta: str | None = None) -> list[Flowable]:
    st = styles()
    items: list[Flowable] = [Paragraph(text(title), st["title"])]
    if subtitle:
        items += [Spacer(1, 2), Paragraph(text(subtitle), st["subtitle"])]
    if meta:
        items += [Spacer(1, 2), Paragraph(text(meta), st["small"])]
    items.append(Spacer(1, 8))
    return items


def section(title: str) -> Paragraph:
    return Paragraph(text(title), styles()["h2"])


@dataclass
class Tile:
    label: str
    value: str
    note: str = ""
    status: str | None = None


def tiles(items: Sequence[Tile]) -> Table:
    st = styles()
    cells = []
    for tile in items:
        label = text(tile.label) + (f"  {status_markup(tile.status)}" if tile.status else "")
        cells.append(
            [
                Paragraph(label, st["tile_label"]),
                Paragraph(text(tile.value), st["tile_value"]),
                Paragraph(text(tile.note), st["tile_note"]),
            ]
        )
    width = CONTENT_WIDTH / max(1, len(cells))
    table = Table([cells], colWidths=[width] * len(cells))
    table.setStyle(
        TableStyle(
            [
                ("BOX", (0, 0), (-1, -1), 0.6, LINE),
                ("INNERGRID", (0, 0), (-1, -1), 0.6, LINE),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("TOPPADDING", (0, 0), (-1, -1), 7),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 7),
                ("LEFTPADDING", (0, 0), (-1, -1), 8),
                ("RIGHTPADDING", (0, 0), (-1, -1), 8),
            ]
        )
    )
    return table


def data_table(
    header: Sequence[str],
    rows: Sequence[Sequence[str]],
    widths: Sequence[float],
    *,
    align_right: Sequence[int] = (),
    muted_rows: Sequence[int] = (),
) -> Table:
    """A branded table. Cells are markup strings (already escaped with ``text``)."""
    st = styles()
    data = [[Paragraph(text(h), st["head"]) for h in header]]
    for index, row in enumerate(rows):
        style = st["cell_muted"] if index in muted_rows else st["cell"]
        data.append([Paragraph(cell, style) for cell in row])
    total = sum(widths)
    table = Table(data, colWidths=[CONTENT_WIDTH * w / total for w in widths], repeatRows=1)
    commands = [
        ("BACKGROUND", (0, 0), (-1, 0), NAVY),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("TOPPADDING", (0, 0), (-1, -1), 4),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
        ("LEFTPADDING", (0, 0), (-1, -1), 5),
        ("RIGHTPADDING", (0, 0), (-1, -1), 5),
        ("LINEBELOW", (0, 1), (-1, -1), 0.4, LINE),
    ]
    for index in range(1, len(data)):
        if index % 2 == 0:
            commands.append(("BACKGROUND", (0, index), (-1, index), ZEBRA))
    for column in align_right:
        commands.append(("ALIGN", (column, 0), (column, -1), "RIGHT"))
    table.setStyle(TableStyle(commands))
    return table


def notes(lines: Sequence[str]) -> Table:
    st = styles()
    rows = [[Paragraph("•", st["small"]), Paragraph(text(line), st["small"])] for line in lines]
    table = Table(rows, colWidths=[4 * mm, CONTENT_WIDTH - 4 * mm])
    table.setStyle(
        TableStyle(
            [
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("LEFTPADDING", (0, 0), (-1, -1), 0),
                ("RIGHTPADDING", (0, 0), (-1, -1), 2),
                ("TOPPADDING", (0, 0), (-1, -1), 1),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 1),
            ]
        )
    )
    return table


def paragraph(value: str, style: str = "body") -> Paragraph:
    return Paragraph(text(value), styles()[style])


# --- trend chart ---------------------------------------------------------------------------------


def _nice_ticks(low: float, high: float, count: int = 5) -> list[float]:
    if math.isclose(low, high):
        low, high = low - 5, high + 5
    raw = (high - low) / max(1, count - 1)
    magnitude = 10 ** math.floor(math.log10(raw))
    step = next(m * magnitude for m in (1, 2, 2.5, 5, 10) if m * magnitude >= raw)
    start = math.floor(low / step) * step
    ticks = []
    value = start
    while value <= high + step * 0.5:
        ticks.append(round(value, 6))
        value += step
    return ticks


@dataclass
class TrendPoint:
    label: str
    value: float | None
    low: float | None = None
    high: float | None = None


def trend_chart(points: Sequence[TrendPoint], *, unit: str, band_label: str, height: float = 58 * mm) -> KeepTogether:
    """Single cyan series with an optional range band; missing points leave gaps."""
    _register_fonts()
    width = CONTENT_WIDTH
    left, right, top, bottom = 30.0, 8.0, 16.0, 22.0
    drawing = Drawing(width, height)
    plot_w, plot_h = width - left - right, height - top - bottom
    values = [v for p in points for v in (p.value, p.low, p.high) if v is not None]
    ticks = _nice_ticks(min(values), max(values)) if values else [0, 1]
    y_min, y_max = ticks[0], ticks[-1]

    def x_at(index: int) -> float:
        return left + (plot_w * (index + 0.5) / max(1, len(points)))

    def y_at(value: float) -> float:
        return bottom + plot_h * (value - y_min) / ((y_max - y_min) or 1)

    for tick in ticks:
        y = y_at(tick)
        drawing.add(Line(left, y, left + plot_w, y, strokeColor=LINE, strokeWidth=0.5))
        drawing.add(
            String(left - 4, y - 2.5, f"{tick:g}", fontName="BVP", fontSize=7, fillColor=MUTED, textAnchor="end")
        )
    drawing.add(String(4, top + plot_h + bottom - 2, unit, fontName="BVP", fontSize=7, fillColor=MUTED))

    # Range band, one polygon per run of consecutive points with a range.
    run: list[int] = []
    for index in [*range(len(points)), -1]:
        p = points[index] if index >= 0 else None
        if p is not None and p.low is not None and p.high is not None:
            run.append(index)
            continue
        if len(run) == 1:
            i = run[0]
            drawing.add(
                Rect(
                    x_at(i) - 2.5,
                    y_at(points[i].low),
                    5,
                    max(0.5, y_at(points[i].high) - y_at(points[i].low)),
                    fillColor=CYAN,
                    fillOpacity=0.18,
                    strokeColor=None,
                )
            )
        elif len(run) > 1:
            upper = [c for i in run for c in (x_at(i), y_at(points[i].high))]
            lower = [c for i in reversed(run) for c in (x_at(i), y_at(points[i].low))]
            drawing.add(Polygon(upper + lower, fillColor=CYAN, fillOpacity=0.18, strokeColor=None))
        run = []

    # Median line in runs; isolated points as markers.
    run = []
    for index in [*range(len(points)), -1]:
        p = points[index] if index >= 0 else None
        if p is not None and p.value is not None:
            run.append(index)
            continue
        if len(run) > 1:
            drawing.add(
                PolyLine(
                    [c for i in run for c in (x_at(i), y_at(points[i].value))],
                    strokeColor=CYAN_PRINT,
                    strokeWidth=1.6,
                    strokeLineJoin=1,
                    strokeLineCap=1,
                )
            )
        for i in run:
            drawing.add(
                Rect(x_at(i) - 1.6, y_at(points[i].value) - 1.6, 3.2, 3.2, fillColor=CYAN_PRINT, strokeColor=None)
            )
        run = []

    drawing.add(Line(left, bottom, left + plot_w, bottom, strokeColor=MUTED, strokeWidth=0.6))
    step = max(1, math.ceil(len(points) / 8))
    for index in range(0, len(points), step):
        drawing.add(
            String(
                x_at(index),
                bottom - 10,
                points[index].label,
                fontName="BVP",
                fontSize=6.5,
                fillColor=MUTED,
                textAnchor="middle",
            )
        )
    legend_y = 2
    drawing.add(Line(left, legend_y + 2.5, left + 14, legend_y + 2.5, strokeColor=CYAN_PRINT, strokeWidth=1.6))
    drawing.add(String(left + 18, legend_y, "median", fontName="BVP", fontSize=7, fillColor=MUTED))
    drawing.add(Rect(left + 52, legend_y, 14, 5, fillColor=CYAN, fillOpacity=0.18, strokeColor=None))
    drawing.add(String(left + 70, legend_y, band_label, fontName="BVP", fontSize=7, fillColor=MUTED))
    return KeepTogether([drawing])

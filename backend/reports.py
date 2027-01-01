import csv
import io
import json

from fastapi import Response
from reportlab.pdfgen.canvas import Canvas

from .models import Metrics


def export(row, fmt):
    record = json.dumps(row, indent=2)
    if fmt == "json":
        return Response(record, media_type="application/json")
    if fmt == "txt":
        return Response(record + "\n", media_type="text/plain")
    if fmt == "csv":
        out = io.StringIO()
        writer = csv.writer(out)
        writer.writerow(["id", "mode", "status", "phase", *Metrics.model_fields])
        for phase in ["baseline", "chaos", "recovery"]:
            data = (row["result"] or {}).get(phase)
            if data:
                writer.writerow(
                    [
                        row["id"],
                        "simulation",
                        row["status"],
                        phase,
                        *[data[k] for k in Metrics.model_fields],
                    ]
                )
        return Response(out.getvalue(), media_type="text/csv")
    buf = io.BytesIO()
    pdf = Canvas(buf)
    for i, line in enumerate(record.splitlines()):
        if i and i % 50 == 0:
            pdf.showPage()
        pdf.setFont("Courier", 10)
        pdf.drawString(35, 800 - 15 * (i % 50), line)
    pdf.save()
    return Response(buf.getvalue(), media_type="application/pdf")

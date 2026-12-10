from __future__ import annotations

import logging
import sys

from app.core.request_context import RequestIdFilter


class QueryStringRedactionFilter(logging.Filter):
    """Drop query strings from access-log lines.

    Secrets never belong in URLs (invitation tokens travel in URL fragments and
    request bodies, API keys in a header), but a client may still put one there
    by mistake; the request is refused and nothing of it should be written to a log.
    """

    def filter(self, record: logging.LogRecord) -> bool:
        # uvicorn.access: (client_addr, method, full_path, http_version, status_code)
        if isinstance(record.args, tuple) and len(record.args) >= 3 and isinstance(record.args[2], str):
            path = record.args[2]
            if "?" in path:
                record.args = (*record.args[:2], path.split("?", 1)[0] + "?[redacted]", *record.args[3:])
        return True


def configure_logging(level: str = "INFO") -> None:
    handler = logging.StreamHandler(sys.stdout)
    handler.addFilter(RequestIdFilter())
    handler.setFormatter(logging.Formatter("%(asctime)s %(levelname)s [%(name)s] [req=%(request_id)s] %(message)s"))
    root = logging.getLogger()
    root.handlers = [handler]
    root.setLevel(level.upper())
    access = logging.getLogger("uvicorn.access")
    if not any(isinstance(f, QueryStringRedactionFilter) for f in access.filters):
        access.addFilter(QueryStringRedactionFilter())

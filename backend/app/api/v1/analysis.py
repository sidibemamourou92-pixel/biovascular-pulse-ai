"""Server-side signal extraction with the Python reference engine.

Stateless: the derived samples are processed in memory and discarded. Only the
fact that processing took place is audited (no signal data).
"""

from __future__ import annotations

from fastapi import APIRouter, Request

from app.api.deps import CurrentUser, DbSession
from app.core.errors import ValidationFailedError
from app.core.rate_limit import enforce_rate_limit
from app.schemas.analysis import EngineOut, RppgAlgorithmOut, RppgErrorOut, RppgRequest, RppgResponse, SegmentOut
from app.services.audit import record_audit
from app.signal import ENGINE_NAME, ENGINE_VERSION, PipelineConfig, SignalValidationError, extract_pulse_signals

router = APIRouter(prefix="/analysis", tags=["analysis"])


@router.post(
    "/rppg",
    response_model=RppgResponse,
    summary="Extract rPPG signals from derived colour samples (reference engine)",
    description=(
        "Runs the Python reference implementation of GREEN, CHROM, POS and ICA on per-frame mean skin "
        "colours. Requires explicit consent; accepts derived values only (never video) and stores nothing. "
        "The result is an experimental waveform in arbitrary units — no physiological value is derived."
    ),
)
def extract_rppg(data: RppgRequest, user: CurrentUser, request: Request, db: DbSession) -> RppgResponse:
    enforce_rate_limit(f"analysis:rppg:{user.id}", limit=60, window_seconds=3600)
    s = data.samples
    try:
        result = extract_pulse_signals(
            s.t_ms,
            s.rgb,
            background=s.background_rgb,
            valid=s.valid,
            center_xy=s.center_xy,
            face_width=s.face_width,
            algorithms=data.algorithms,
            config=PipelineConfig(fs=data.fs, band=tuple(data.band_hz)),
        )
    except SignalValidationError as exc:
        raise ValidationFailedError(exc.message, code=f"signal_{exc.code}") from exc

    record_audit(
        db,
        "analysis.rppg_processed",
        request=request,
        actor_user_id=user.id,
        details={"samples": len(s.t_ms), "algorithms": data.algorithms, "stored": False},
    )
    db.commit()

    return RppgResponse(
        engine=EngineOut(name=ENGINE_NAME, version=ENGINE_VERSION),
        fs=result.fs,
        band_hz=result.band,
        segment=SegmentOut(start_ms=result.segment_start_ms, end_ms=result.segment_end_ms),
        results={
            name: RppgAlgorithmOut(
                t_ms=r.t_ms.tolist(),
                signal=r.signal.tolist(),
                flat=r.flat,
                illumination_compensated=r.illumination_compensated,
            )
            for name, r in result.results.items()
        },
        errors={name: RppgErrorOut(code=e.code, message=e.message) for name, e in result.errors.items()},
        motion_mask=result.motion_mask.tolist(),
    )

"""Server-side signal extraction and heart-rate estimation with the Python reference engine.

Stateless: the derived samples are processed in memory and discarded. Only the
fact that processing took place is audited (no signal data).
"""

from __future__ import annotations

from fastapi import APIRouter, Request

from app.api.deps import CurrentUser, DbSession
from app.core.errors import ValidationFailedError
from app.core.rate_limit import enforce_rate_limit
from app.schemas.analysis import (
    EngineOut,
    HeartRateOut,
    HeartRateWindowOut,
    ModulationOut,
    PrvOut,
    RespirationOut,
    RppgAlgorithmOut,
    RppgErrorOut,
    RppgRequest,
    RppgResponse,
    SegmentOut,
)
from app.services.audit import record_audit
from app.signal import ENGINE_NAME, ENGINE_VERSION, PipelineConfig, SignalValidationError, extract_pulse_signals
from app.signal.heart_rate import FAILURE_MESSAGES, HeartRateEstimate, analyze_heart_rate
from app.signal.prv import PRV_FAILURE_MESSAGES, PrvEstimate
from app.signal.respiration import RESPIRATION_FAILURE_MESSAGES, RespirationEstimate
from app.signal.variability import analyze_variability

router = APIRouter(prefix="/analysis", tags=["analysis"])


def heart_rate_out(e: HeartRateEstimate) -> HeartRateOut:
    return HeartRateOut(
        status=e.status,
        failure_reason=e.failure_reason,
        failure_message=FAILURE_MESSAGES.get(e.failure_reason) if e.failure_reason else None,
        heart_rate_bpm=e.heart_rate_bpm,
        confidence=e.confidence,
        quality_class=e.quality_class,
        duration_s=e.duration_s,
        snr_db=e.snr_db,
        coverage=e.coverage,
        stability=e.stability,
        peak_heart_rate_bpm=e.peak_heart_rate_bpm,
        peak_agreement=e.peak_agreement,
        beats=e.beats,
        windows=[
            HeartRateWindowOut(
                start_ms=w.start_ms,
                end_ms=w.end_ms,
                status=w.status,
                heart_rate_bpm=w.heart_rate_bpm,
                snr_db=w.snr_db,
                motion_fraction=w.motion_fraction,
            )
            for w in e.windows
        ],
    )


def prv_out(p: PrvEstimate) -> PrvOut:
    return PrvOut(
        status=p.status,
        failure_reason=p.failure_reason,
        failure_message=PRV_FAILURE_MESSAGES.get(p.failure_reason) if p.failure_reason else None,
        duration_s=p.duration_s,
        beats=p.beats,
        intervals_total=p.intervals_total,
        intervals_accepted=p.intervals_accepted,
        artifact_fraction=p.artifact_fraction,
        successive_differences=p.successive_differences,
        timing_noise_ms=p.timing_noise_ms,
        rmssd_noise_floor_ms=p.rmssd_noise_floor_ms,
        mean_ibi_ms=p.mean_ibi_ms,
        mean_hr_bpm=p.mean_hr_bpm,
        sdnn_ms=p.sdnn_ms,
        rmssd_ms=p.rmssd_ms,
        pnn50_pct=p.pnn50_pct,
        sdnn_note=p.sdnn_note,
    )


def respiration_out(r: RespirationEstimate) -> RespirationOut:
    return RespirationOut(
        status=r.status,
        failure_reason=r.failure_reason,
        failure_message=RESPIRATION_FAILURE_MESSAGES.get(r.failure_reason) if r.failure_reason else None,
        rate_per_min=r.rate_per_min,
        band_per_min=r.band_per_min,
        modulations=[
            ModulationOut(
                kind=m.kind,
                valid=m.valid,
                rate_per_min=m.rate_per_min,
                concentration=m.concentration,
                at_band_edge=m.at_band_edge,
                depth=m.depth,
                noise_floor=m.noise_floor,
            )
            for m in r.modulations
        ],
    )


@router.post(
    "/rppg",
    response_model=RppgResponse,
    summary="Extract rPPG signals from derived colour samples (reference engine)",
    description=(
        "Runs the Python reference implementation of GREEN, CHROM, POS and ICA on per-frame mean skin "
        "colours, then estimates heart rate per algorithm (windowed spectral estimate, blind SNR, explicit "
        "failure when quality is insufficient). Requires explicit consent; accepts derived values only (never "
        "video) and stores nothing."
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
    estimates = analyze_heart_rate(result)
    variability = analyze_variability(result, estimates, source_fps=data.source_fps)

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
        heart_rate={name: heart_rate_out(e) for name, e in estimates.items()},
        prv={name: prv_out(v.prv) for name, v in variability.items()},
        respiration={name: respiration_out(v.respiration) for name, v in variability.items()},
    )

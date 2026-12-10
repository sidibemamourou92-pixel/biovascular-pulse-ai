"""Schemas for server-side rPPG signal extraction (reference engine).

Only *derived* per-frame values are accepted — mean skin colour, background
colour and head position. There is deliberately no field that could carry
video frames or images.
"""

from __future__ import annotations

from typing import Annotated, Literal

from pydantic import Field, field_validator, model_validator

from app.schemas.common import ApiModel

MAX_SAMPLES = 7200  # 120 s at 60 fps
MAX_DURATION_MS = 120_000

AlgorithmName = Literal["GREEN", "CHROM", "POS", "ICA"]
FiniteFloat = Annotated[float, Field(allow_inf_nan=False)]
Colour = Annotated[list[Annotated[float, Field(allow_inf_nan=False, ge=0, le=255)]], Field(min_length=3, max_length=3)]
Pair = Annotated[list[FiniteFloat], Field(min_length=2, max_length=2)]

DISCLAIMER = (
    "Waveforms are experimental signals in arbitrary units. Heart-rate values are camera-based estimates, "
    "reported only when signal quality allows; they are not validated against a reference device yet. "
    "Pulse-rate variability and breathing rate are experimental; camera PRV is not ECG-derived HRV. "
    "BioVascular Pulse AI is not a medical device."
)


class RppgSamples(ApiModel):
    t_ms: list[FiniteFloat] = Field(
        min_length=2, max_length=MAX_SAMPLES, description="Capture times, strictly increasing."
    )
    rgb: list[Colour] = Field(description="Mean skin colour per frame (0–255).")
    background_rgb: list[Colour] | None = Field(default=None, description="Mean colour outside the face per frame.")
    valid: list[bool] | None = Field(default=None, description="Frame usable (one face, enough skin pixels).")
    center_xy: list[Pair] | None = Field(default=None, description="Face centre in pixels.")
    face_width: list[FiniteFloat] | None = Field(default=None, description="Face width in pixels.")

    @model_validator(mode="after")
    def _consistent(self) -> RppgSamples:
        n = len(self.t_ms)
        for name in ("rgb", "background_rgb", "valid", "center_xy", "face_width"):
            values = getattr(self, name)
            if values is not None and len(values) != n:
                raise ValueError(f"'{name}' must have the same length as 't_ms' ({n}).")
        if (self.center_xy is None) != (self.face_width is None):
            raise ValueError("'center_xy' and 'face_width' must be provided together.")
        if self.t_ms[-1] - self.t_ms[0] > MAX_DURATION_MS:
            raise ValueError(f"At most {MAX_DURATION_MS // 1000} s of samples can be processed.")
        return self


class RppgRequest(ApiModel):
    consent: bool = Field(
        description=(
            "Explicit consent to process these derived colour values on the server. "
            "They are processed in memory and not stored."
        )
    )
    fs: float = Field(default=30.0, ge=10, le=240, description="Uniform resampling rate, Hz.")
    band_hz: tuple[FiniteFloat, FiniteFloat] = Field(default=(0.7, 4.0), description="Pulse pass band, Hz.")
    algorithms: list[AlgorithmName] = Field(default=["GREEN", "CHROM", "POS", "ICA"], min_length=1, max_length=4)
    source_fps: FiniteFloat | None = Field(
        default=None, gt=0, le=240, description="Mean camera frame rate (beat timing for PRV needs ≥ 25 fps)."
    )
    samples: RppgSamples

    @field_validator("consent")
    @classmethod
    def _consent(cls, value: bool) -> bool:
        if not value:
            raise ValueError("Consent is required to process signal data on the server.")
        return value

    @field_validator("algorithms")
    @classmethod
    def _unique(cls, value: list[str]) -> list[str]:
        if len(set(value)) != len(value):
            raise ValueError("Algorithms must be unique.")
        return value


class EngineOut(ApiModel):
    name: str
    version: str


class SegmentOut(ApiModel):
    start_ms: float
    end_ms: float


class RppgAlgorithmOut(ApiModel):
    t_ms: list[float]
    signal: list[float]
    flat: bool
    illumination_compensated: bool


class RppgErrorOut(ApiModel):
    code: str
    message: str


class HeartRateWindowOut(ApiModel):
    start_ms: float
    end_ms: float
    status: Literal["valid", "flat", "motion", "band_edge", "low_snr"]
    heart_rate_bpm: float | None
    snr_db: float | None
    motion_fraction: float


class HeartRateOut(ApiModel):
    """Heart-rate estimate for one algorithm. ``heart_rate_bpm`` is null whenever ``status`` is "failed"."""

    status: Literal["ok", "failed"]
    failure_reason: str | None
    failure_message: str | None
    heart_rate_bpm: float | None
    confidence: float
    quality_class: str
    duration_s: float
    snr_db: float | None
    coverage: float
    stability: float | None
    peak_heart_rate_bpm: float | None
    peak_agreement: bool | None
    beats: int
    windows: list[HeartRateWindowOut]


class PrvOut(ApiModel):
    """Camera pulse-rate variability (EXPERIMENTAL; not ECG-derived HRV). Indices are null unless status is "ok"."""

    status: Literal["ok", "failed"]
    failure_reason: str | None
    failure_message: str | None
    duration_s: float
    beats: int
    intervals_total: int
    intervals_accepted: int
    artifact_fraction: float
    successive_differences: int
    timing_noise_ms: float | None
    rmssd_noise_floor_ms: float | None
    mean_ibi_ms: float | None
    mean_hr_bpm: float | None
    sdnn_ms: float | None
    rmssd_ms: float | None
    pnn50_pct: float | None
    sdnn_note: str | None


class ModulationOut(ApiModel):
    kind: Literal["AM", "FM"]
    valid: bool
    rate_per_min: float | None
    concentration: float
    at_band_edge: bool
    depth: float
    noise_floor: float | None


class RespirationOut(ApiModel):
    """Breathing rate from respiratory modulation of the pulse (EXPERIMENTAL)."""

    status: Literal["ok", "failed"]
    failure_reason: str | None
    failure_message: str | None
    rate_per_min: float | None
    band_per_min: tuple[float, float] | None
    modulations: list[ModulationOut]


class RppgResponse(ApiModel):
    engine: EngineOut
    fs: float
    band_hz: tuple[float, float]
    segment: SegmentOut
    results: dict[str, RppgAlgorithmOut]
    errors: dict[str, RppgErrorOut]
    motion_mask: list[bool]
    heart_rate: dict[str, HeartRateOut]
    prv: dict[str, PrvOut]
    respiration: dict[str, RespirationOut]
    disclaimer: str = DISCLAIMER

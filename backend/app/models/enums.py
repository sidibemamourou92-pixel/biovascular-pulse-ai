"""Domain enumerations shared by models, schemas and services.

Values equal names so that stored strings are self-describing.
"""

from __future__ import annotations

from enum import StrEnum


class UserRole(StrEnum):
    SUPER_ADMIN = "SUPER_ADMIN"
    PERSONAL_USER = "PERSONAL_USER"
    PROFESSIONAL = "PROFESSIONAL"
    RESEARCHER = "RESEARCHER"
    ENTERPRISE_ADMIN = "ENTERPRISE_ADMIN"
    ENTERPRISE_MEMBER = "ENTERPRISE_MEMBER"


class AccountType(StrEnum):
    """Account types a visitor may self-register with."""

    PERSONAL = "PERSONAL"
    PROFESSIONAL = "PROFESSIONAL"
    RESEARCH = "RESEARCH"
    ENTERPRISE = "ENTERPRISE"


class AuthTokenPurpose(StrEnum):
    EMAIL_VERIFICATION = "EMAIL_VERIFICATION"
    PASSWORD_RESET = "PASSWORD_RESET"


class OrganizationType(StrEnum):
    ENTERPRISE = "ENTERPRISE"
    RESEARCH = "RESEARCH"
    PROFESSIONAL_PRACTICE = "PROFESSIONAL_PRACTICE"


class OrgMemberRole(StrEnum):
    ADMIN = "ADMIN"
    MEMBER = "MEMBER"


class OrgMemberStatus(StrEnum):
    INVITED = "INVITED"
    ACTIVE = "ACTIVE"
    SUSPENDED = "SUSPENDED"


class VerificationStatus(StrEnum):
    PENDING = "PENDING"
    VERIFIED = "VERIFIED"
    REJECTED = "REJECTED"


class ParticipantStatus(StrEnum):
    INVITED = "INVITED"
    ACTIVE = "ACTIVE"
    WITHDRAWN = "WITHDRAWN"


class ConsentType(StrEnum):
    TERMS_AND_PRIVACY = "TERMS_AND_PRIVACY"
    # Storing derived physiological measurements in the cloud (never raw video).
    CLOUD_MEASUREMENT_STORAGE = "CLOUD_MEASUREMENT_STORAGE"
    PROFESSIONAL_ACCESS = "PROFESSIONAL_ACCESS"
    RESEARCH_USE = "RESEARCH_USE"
    ORGANIZATION_AGGREGATE = "ORGANIZATION_AGGREGATE"


class MeasurementContext(StrEnum):
    PERSONAL = "PERSONAL"
    PROFESSIONAL = "PROFESSIONAL"
    RESEARCH = "RESEARCH"
    ENTERPRISE = "ENTERPRISE"


class SessionStatus(StrEnum):
    PENDING = "PENDING"
    IN_PROGRESS = "IN_PROGRESS"
    COMPLETED = "COMPLETED"
    # The recording finished but the signal did not meet quality thresholds;
    # no physiological values are reported.
    FAILED = "FAILED"
    CANCELLED = "CANCELLED"


class ProcessingMode(StrEnum):
    BROWSER = "BROWSER"
    SERVER = "SERVER"


class MetricType(StrEnum):
    HEART_RATE = "HEART_RATE"
    PRV_MEAN_IBI = "PRV_MEAN_IBI"
    PRV_SDNN = "PRV_SDNN"
    PRV_RMSSD = "PRV_RMSSD"
    PRV_PNN50 = "PRV_PNN50"
    PRV_LF_HF_RATIO = "PRV_LF_HF_RATIO"
    RESPIRATORY_RATE = "RESPIRATORY_RATE"


class ValueStatus(StrEnum):
    """How a reported value should be interpreted. Shown verbatim in the UI."""

    MEASURED = "MEASURED"
    ESTIMATED = "ESTIMATED"
    EXPERIMENTAL = "EXPERIMENTAL"
    UNAVAILABLE = "UNAVAILABLE"


class SignalSource(StrEnum):
    """Origin of a physiological signal. Camera-derived pulse-rate variability
    (PRV) must never be presented as ECG-derived heart-rate variability (HRV)."""

    CAMERA_RPPG = "CAMERA_RPPG"
    CONTACT_PPG = "CONTACT_PPG"
    ECG = "ECG"


class QualityClass(StrEnum):
    EXCELLENT = "EXCELLENT"
    GOOD = "GOOD"
    FAIR = "FAIR"
    POOR = "POOR"
    UNUSABLE = "UNUSABLE"


class PlanAudience(StrEnum):
    PERSONAL = "PERSONAL"
    PROFESSIONAL = "PROFESSIONAL"
    ENTERPRISE = "ENTERPRISE"


class SubscriptionStatus(StrEnum):
    TRIALING = "TRIALING"
    ACTIVE = "ACTIVE"
    PAST_DUE = "PAST_DUE"
    CANCELED = "CANCELED"
    INCOMPLETE = "INCOMPLETE"


class BillingInterval(StrEnum):
    NONE = "NONE"
    MONTH = "MONTH"
    YEAR = "YEAR"


class PaymentStatus(StrEnum):
    PENDING = "PENDING"
    SUCCEEDED = "SUCCEEDED"
    FAILED = "FAILED"
    REFUNDED = "REFUNDED"


class ReportType(StrEnum):
    SESSION = "SESSION"
    PERIOD_SUMMARY = "PERIOD_SUMMARY"
    ORGANIZATION_AGGREGATE = "ORGANIZATION_AGGREGATE"


class ReportFormat(StrEnum):
    PDF = "PDF"
    CSV = "CSV"


class ReportStatus(StrEnum):
    PENDING = "PENDING"
    READY = "READY"
    FAILED = "FAILED"


class ContactTopic(StrEnum):
    GENERAL = "GENERAL"
    SALES = "SALES"
    RESEARCH = "RESEARCH"
    SUPPORT = "SUPPORT"
    PRIVACY = "PRIVACY"

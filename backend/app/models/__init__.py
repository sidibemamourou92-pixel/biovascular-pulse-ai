"""Import every model so that ``Base.metadata`` is complete (used by Alembic)."""

from app.db.base import Base
from app.models.billing import BillingEvent, PaymentTransaction, Subscription, SubscriptionPlan
from app.models.measurement import MeasurementSession, PhysiologicalMeasurement, SignalQualityRecord
from app.models.misc import AuditLog, ContactRequest, GeneratedReport
from app.models.organization import ApiKey, Department, Organization, OrganizationInvitation, OrganizationMember
from app.models.professional import ConsentRecord, Participant, ParticipantInvitation, ProfessionalProfile
from app.models.user import AuthToken, User, UserSession

__all__ = [
    "ApiKey",
    "AuditLog",
    "AuthToken",
    "Base",
    "BillingEvent",
    "ConsentRecord",
    "ContactRequest",
    "Department",
    "GeneratedReport",
    "MeasurementSession",
    "Organization",
    "OrganizationInvitation",
    "OrganizationMember",
    "Participant",
    "ParticipantInvitation",
    "PaymentTransaction",
    "PhysiologicalMeasurement",
    "ProfessionalProfile",
    "SignalQualityRecord",
    "Subscription",
    "SubscriptionPlan",
    "User",
    "UserSession",
]

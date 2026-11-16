from __future__ import annotations

import uuid
from datetime import datetime

from app.models.enums import OrganizationType, OrgMemberRole, OrgMemberStatus
from app.schemas.common import ApiModel


class OrganizationOut(ApiModel):
    id: uuid.UUID
    name: str
    slug: str
    type: OrganizationType
    data_region: str
    created_at: datetime
    my_role: OrgMemberRole
    member_count: int
    department_count: int


class MemberOut(ApiModel):
    id: uuid.UUID
    user_id: uuid.UUID
    full_name: str
    email: str
    role: OrgMemberRole
    status: OrgMemberStatus
    department: str | None
    joined_at: datetime

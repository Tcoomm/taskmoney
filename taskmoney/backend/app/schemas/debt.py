from datetime import date, datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field

from app.models.debt import DebtStatus, DebtType


class DebtBase(BaseModel):
    person_name: str = Field(min_length=1, max_length=140)
    amount: Decimal = Field(gt=0, max_digits=12, decimal_places=2)
    type: DebtType
    status: DebtStatus = DebtStatus.ACTIVE
    due_date: date | None = None
    description: str | None = None


class DebtCreate(DebtBase):
    pass


class DebtUpdate(BaseModel):
    person_name: str | None = Field(default=None, min_length=1, max_length=140)
    amount: Decimal | None = Field(default=None, gt=0, max_digits=12, decimal_places=2)
    type: DebtType | None = None
    status: DebtStatus | None = None
    due_date: date | None = None
    description: str | None = None


class DebtRead(DebtBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    user_id: int
    created_at: datetime

from datetime import date, datetime
from decimal import Decimal
from enum import StrEnum

from sqlalchemy import Date, DateTime, Enum, ForeignKey, Numeric, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base, utc_now


class DebtType(StrEnum):
    I_OWE = "i_owe"
    OWES_ME = "owes_me"


class DebtStatus(StrEnum):
    ACTIVE = "active"
    CLOSED = "closed"


class Debt(Base):
    __tablename__ = "debts"

    id: Mapped[int] = mapped_column(primary_key=True, index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    person_name: Mapped[str] = mapped_column(String(140), nullable=False)
    amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    type: Mapped[DebtType] = mapped_column(
        Enum(DebtType, name="debt_type", values_callable=lambda enum_cls: [item.value for item in enum_cls]),
        index=True,
    )
    status: Mapped[DebtStatus] = mapped_column(
        Enum(DebtStatus, name="debt_status", values_callable=lambda enum_cls: [item.value for item in enum_cls]),
        default=DebtStatus.ACTIVE,
        nullable=False,
        index=True,
    )
    due_date: Mapped[date | None] = mapped_column(Date, nullable=True, index=True)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)

    user = relationship("User", back_populates="debts")

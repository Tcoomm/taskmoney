from fastapi import APIRouter, Depends, Response, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import ensure_owner, get_current_user, get_db
from app.models.debt import Debt
from app.models.user import User
from app.schemas.debt import DebtCreate, DebtRead, DebtUpdate

router = APIRouter(prefix="/debts", tags=["Debts"])


@router.get("", response_model=list[DebtRead])
async def list_debts(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list[Debt]:
    result = await db.execute(
        select(Debt)
        .where(Debt.user_id == current_user.id)
        .order_by(Debt.status.asc(), Debt.due_date.is_(None), Debt.due_date.asc(), Debt.created_at.desc())
    )
    return list(result.scalars().all())


@router.post("", response_model=DebtRead, status_code=status.HTTP_201_CREATED)
async def create_debt(
    payload: DebtCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Debt:
    debt = Debt(user_id=current_user.id, **payload.model_dump())
    db.add(debt)
    await db.commit()
    await db.refresh(debt)
    return debt


@router.patch("/{debt_id}", response_model=DebtRead)
async def update_debt(
    debt_id: int,
    payload: DebtUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Debt:
    result = await db.execute(select(Debt).where(Debt.id == debt_id))
    debt = ensure_owner(result.scalar_one_or_none(), current_user)
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(debt, field, value)
    await db.commit()
    await db.refresh(debt)
    return debt


@router.delete("/{debt_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_debt(
    debt_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Response:
    result = await db.execute(select(Debt).where(Debt.id == debt_id))
    debt = ensure_owner(result.scalar_one_or_none(), current_user)
    await db.delete(debt)
    await db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)

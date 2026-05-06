from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import ensure_owner, get_current_user, get_db
from app.models.finance import Category, Transaction, TransactionType
from app.models.user import User
from app.repositories import finance_repository
from app.schemas.finance import TransactionCreate, TransactionRead, TransactionUpdate

router = APIRouter(prefix="/transactions", tags=["Transactions"])


async def _validate_category(
    db: AsyncSession,
    current_user: User,
    category_id: int | None,
    transaction_type: TransactionType,
) -> Category | None:
    if category_id is None:
        return None
    category = ensure_owner(await finance_repository.get_category(db, category_id), current_user)
    if category.type != transaction_type:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Category type must match transaction type",
        )
    return category


@router.get("", response_model=list[TransactionRead])
async def list_transactions(
    type: TransactionType | None = None,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list[Transaction]:
    return await finance_repository.list_transactions(db, current_user.id, type)


@router.post("", response_model=TransactionRead, status_code=status.HTTP_201_CREATED)
async def create_transaction(
    payload: TransactionCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Transaction:
    await _validate_category(db, current_user, payload.category_id, payload.type)
    return await finance_repository.create_transaction(db, current_user.id, payload)


@router.get("/{transaction_id}", response_model=TransactionRead)
async def get_transaction(
    transaction_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Transaction:
    transaction = await finance_repository.get_transaction(db, transaction_id)
    return ensure_owner(transaction, current_user)


@router.patch("/{transaction_id}", response_model=TransactionRead)
async def update_transaction(
    transaction_id: int,
    payload: TransactionUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Transaction:
    transaction = ensure_owner(await finance_repository.get_transaction(db, transaction_id), current_user)
    data = payload.model_dump(exclude_unset=True)
    next_type = data.get("type", transaction.type)
    next_category_id = data.get("category_id", transaction.category_id)
    await _validate_category(db, current_user, next_category_id, next_type)
    return await finance_repository.update_transaction(db, transaction, payload)


@router.delete("/{transaction_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_transaction(
    transaction_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Response:
    transaction = ensure_owner(await finance_repository.get_transaction(db, transaction_id), current_user)
    await finance_repository.delete_transaction(db, transaction)
    return Response(status_code=status.HTTP_204_NO_CONTENT)

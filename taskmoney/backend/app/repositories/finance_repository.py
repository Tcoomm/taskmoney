from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models.finance import Category, Transaction, TransactionType
from app.schemas.finance import (
    CategoryCreate,
    CategoryUpdate,
    TransactionCreate,
    TransactionUpdate,
)


async def list_categories(
    db: AsyncSession,
    user_id: int,
    type: TransactionType | None = None,
) -> list[Category]:
    query = select(Category).where(Category.user_id == user_id).order_by(Category.type, Category.name)
    if type is not None:
        query = query.where(Category.type == type)
    result = await db.execute(query)
    return list(result.scalars().all())


async def get_category(db: AsyncSession, category_id: int) -> Category | None:
    result = await db.execute(select(Category).where(Category.id == category_id))
    return result.scalar_one_or_none()


async def create_category(db: AsyncSession, user_id: int, payload: CategoryCreate) -> Category:
    category = Category(user_id=user_id, **payload.model_dump())
    db.add(category)
    await db.commit()
    await db.refresh(category)
    return category


async def update_category(db: AsyncSession, category: Category, payload: CategoryUpdate) -> Category:
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(category, field, value)
    await db.commit()
    await db.refresh(category)
    return category


async def delete_category(db: AsyncSession, category: Category) -> None:
    await db.delete(category)
    await db.commit()


async def list_transactions(
    db: AsyncSession,
    user_id: int,
    type: TransactionType | None = None,
) -> list[Transaction]:
    query = (
        select(Transaction)
        .options(selectinload(Transaction.category))
        .where(Transaction.user_id == user_id)
        .order_by(Transaction.date.desc(), Transaction.created_at.desc())
    )
    if type is not None:
        query = query.where(Transaction.type == type)
    result = await db.execute(query)
    return list(result.scalars().all())


async def get_transaction(db: AsyncSession, transaction_id: int) -> Transaction | None:
    result = await db.execute(
        select(Transaction)
        .options(selectinload(Transaction.category))
        .where(Transaction.id == transaction_id)
    )
    return result.scalar_one_or_none()


async def create_transaction(db: AsyncSession, user_id: int, payload: TransactionCreate) -> Transaction:
    transaction = Transaction(user_id=user_id, **payload.model_dump())
    db.add(transaction)
    await db.commit()
    created = await get_transaction(db, transaction.id)
    assert created is not None
    return created


async def update_transaction(
    db: AsyncSession,
    transaction: Transaction,
    payload: TransactionUpdate,
) -> Transaction:
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(transaction, field, value)
    await db.commit()
    updated = await get_transaction(db, transaction.id)
    assert updated is not None
    return updated


async def delete_transaction(db: AsyncSession, transaction: Transaction) -> None:
    await db.delete(transaction)
    await db.commit()

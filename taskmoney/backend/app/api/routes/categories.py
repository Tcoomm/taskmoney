from fastapi import APIRouter, Depends, Response, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import ensure_owner, get_current_user, get_db
from app.models.finance import Category, TransactionType
from app.models.user import User
from app.repositories import finance_repository
from app.schemas.finance import CategoryCreate, CategoryRead, CategoryUpdate

router = APIRouter(prefix="/categories", tags=["Categories"])


@router.get("", response_model=list[CategoryRead])
async def list_categories(
    type: TransactionType | None = None,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> list[Category]:
    return await finance_repository.list_categories(db, current_user.id, type)


@router.post("", response_model=CategoryRead, status_code=status.HTTP_201_CREATED)
async def create_category(
    payload: CategoryCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Category:
    return await finance_repository.create_category(db, current_user.id, payload)


@router.patch("/{category_id}", response_model=CategoryRead)
async def update_category(
    category_id: int,
    payload: CategoryUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Category:
    category = ensure_owner(await finance_repository.get_category(db, category_id), current_user)
    return await finance_repository.update_category(db, category, payload)


@router.delete("/{category_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_category(
    category_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Response:
    category = ensure_owner(await finance_repository.get_category(db, category_id), current_user)
    await finance_repository.delete_category(db, category)
    return Response(status_code=status.HTTP_204_NO_CONTENT)

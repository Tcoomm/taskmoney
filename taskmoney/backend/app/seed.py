import asyncio
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal

from sqlalchemy import select

from app.core.database import AsyncSessionLocal
from app.core.security import get_password_hash
from app.models.debt import Debt, DebtStatus, DebtType
from app.models.finance import Category, Transaction, TransactionType
from app.models.goal import Goal
from app.models.subscription import BillingPeriod, Subscription
from app.models.task import Task, TaskPriority, TaskStatus
from app.models.user import User

DEMO_EMAIL = "demo@taskmoney.app"
DEMO_PASSWORD = "DemoPass123!"


async def seed_demo_data() -> None:
    async with AsyncSessionLocal() as db:
        result = await db.execute(select(User).where(User.email == DEMO_EMAIL))
        user = result.scalar_one_or_none()
        if user is None:
            user = User(
                email=DEMO_EMAIL,
                username="demo",
                hashed_password=get_password_hash(DEMO_PASSWORD),
            )
            db.add(user)
            await db.flush()

        has_transactions = await db.execute(select(Transaction.id).where(Transaction.user_id == user.id).limit(1))
        if has_transactions.scalar_one_or_none() is not None:
            await db.commit()
            return

        today = date.today()
        now = datetime.now(timezone.utc)

        salary = Category(user_id=user.id, name="Salary", type=TransactionType.INCOME, color="#16a34a", icon="banknote")
        freelance = Category(user_id=user.id, name="Freelance", type=TransactionType.INCOME, color="#0ea5e9", icon="laptop")
        groceries = Category(user_id=user.id, name="Groceries", type=TransactionType.EXPENSE, color="#f97316", icon="shopping-basket")
        transport = Category(user_id=user.id, name="Transport", type=TransactionType.EXPENSE, color="#6366f1", icon="train")
        rent = Category(user_id=user.id, name="Rent", type=TransactionType.EXPENSE, color="#ef4444", icon="home")
        education = Category(user_id=user.id, name="Education", type=TransactionType.EXPENSE, color="#14b8a6", icon="book-open")
        db.add_all([salary, freelance, groceries, transport, rent, education])
        await db.flush()

        db.add_all(
            [
                Transaction(
                    user_id=user.id,
                    type=TransactionType.INCOME,
                    amount=Decimal("5200.00"),
                    category_id=salary.id,
                    title="Monthly salary",
                    date=today.replace(day=1),
                ),
                Transaction(
                    user_id=user.id,
                    type=TransactionType.INCOME,
                    amount=Decimal("850.00"),
                    category_id=freelance.id,
                    title="Landing page project",
                    date=today - timedelta(days=4),
                ),
                Transaction(
                    user_id=user.id,
                    type=TransactionType.EXPENSE,
                    amount=Decimal("1600.00"),
                    category_id=rent.id,
                    title="Apartment rent",
                    date=today.replace(day=2),
                ),
                Transaction(
                    user_id=user.id,
                    type=TransactionType.EXPENSE,
                    amount=Decimal("96.40"),
                    category_id=groceries.id,
                    title="Weekly groceries",
                    date=today - timedelta(days=1),
                ),
                Transaction(
                    user_id=user.id,
                    type=TransactionType.EXPENSE,
                    amount=Decimal("42.70"),
                    category_id=transport.id,
                    title="Metro card",
                    date=today - timedelta(days=2),
                ),
                Transaction(
                    user_id=user.id,
                    type=TransactionType.EXPENSE,
                    amount=Decimal("129.00"),
                    category_id=education.id,
                    title="SQLAlchemy course",
                    date=today - timedelta(days=5),
                ),
                Transaction(
                    user_id=user.id,
                    type=TransactionType.EXPENSE,
                    amount=Decimal("78.20"),
                    category_id=groceries.id,
                    title="Dinner with friends",
                    date=today - timedelta(days=8),
                ),
            ]
        )

        db.add_all(
            [
                Task(
                    user_id=user.id,
                    title="Review monthly budget",
                    description="Check overspending categories and set limits.",
                    priority=TaskPriority.HIGH,
                    status=TaskStatus.IN_PROGRESS,
                    due_date=now + timedelta(days=1),
                ),
                Task(
                    user_id=user.id,
                    title="Pay credit card",
                    priority=TaskPriority.URGENT,
                    status=TaskStatus.TODO,
                    due_date=now - timedelta(days=1),
                ),
                Task(
                    user_id=user.id,
                    title="Plan portfolio case study",
                    priority=TaskPriority.MEDIUM,
                    status=TaskStatus.TODO,
                    due_date=now + timedelta(days=3),
                ),
                Task(
                    user_id=user.id,
                    title="Archive old receipts",
                    priority=TaskPriority.LOW,
                    status=TaskStatus.DONE,
                    due_date=now - timedelta(days=2),
                ),
            ]
        )

        db.add_all(
            [
                Goal(
                    user_id=user.id,
                    title="Emergency fund",
                    target_amount=Decimal("10000.00"),
                    current_amount=Decimal("4250.00"),
                    deadline=today + timedelta(days=180),
                    description="Six months of fixed expenses.",
                ),
                Goal(
                    user_id=user.id,
                    title="New laptop",
                    target_amount=Decimal("2600.00"),
                    current_amount=Decimal("1450.00"),
                    deadline=today + timedelta(days=75),
                ),
            ]
        )

        db.add_all(
            [
                Debt(
                    user_id=user.id,
                    person_name="Alex",
                    amount=Decimal("320.00"),
                    type=DebtType.OWES_ME,
                    status=DebtStatus.ACTIVE,
                    due_date=today + timedelta(days=10),
                    description="Trip tickets split.",
                ),
                Debt(
                    user_id=user.id,
                    person_name="Maya",
                    amount=Decimal("180.00"),
                    type=DebtType.I_OWE,
                    status=DebtStatus.ACTIVE,
                    due_date=today + timedelta(days=5),
                    description="Shared birthday gift.",
                ),
            ]
        )

        db.add_all(
            [
                Subscription(
                    user_id=user.id,
                    title="Notion",
                    amount=Decimal("10.00"),
                    billing_period=BillingPeriod.MONTHLY,
                    next_payment_date=today + timedelta(days=3),
                    category="Productivity",
                ),
                Subscription(
                    user_id=user.id,
                    title="Spotify",
                    amount=Decimal("11.99"),
                    billing_period=BillingPeriod.MONTHLY,
                    next_payment_date=today + timedelta(days=12),
                    category="Entertainment",
                ),
                Subscription(
                    user_id=user.id,
                    title="Cloud storage",
                    amount=Decimal("99.00"),
                    billing_period=BillingPeriod.YEARLY,
                    next_payment_date=today + timedelta(days=24),
                    category="Infrastructure",
                ),
            ]
        )

        await db.commit()


if __name__ == "__main__":
    asyncio.run(seed_demo_data())

from collections import defaultdict
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal

from sqlalchemy import Select, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.debt import Debt, DebtStatus
from app.models.finance import Category, Transaction, TransactionType
from app.models.goal import Goal
from app.models.subscription import Subscription
from app.models.task import Task, TaskStatus
from app.schemas.dashboard import (
    CategoryAmount,
    DailyExpensePoint,
    DashboardSummary,
    MonthlyCashflowPoint,
)


def _month_bounds(today: date) -> tuple[date, date]:
    start = today.replace(day=1)
    if start.month == 12:
        next_month = start.replace(year=start.year + 1, month=1)
    else:
        next_month = start.replace(month=start.month + 1)
    return start, next_month


def _last_month_starts(today: date, count: int = 6) -> list[date]:
    month = today.replace(day=1)
    starts: list[date] = []
    for _ in range(count):
        starts.append(month)
        if month.month == 1:
            month = month.replace(year=month.year - 1, month=12)
        else:
            month = month.replace(month=month.month - 1)
    return list(reversed(starts))


def _task_order(query: Select[tuple[Task]]) -> Select[tuple[Task]]:
    return query.order_by(Task.due_date.asc(), Task.priority.desc(), Task.created_at.desc())


async def _sum_transactions(
    db: AsyncSession,
    user_id: int,
    transaction_type: TransactionType,
    start: date,
    end: date,
) -> Decimal:
    result = await db.execute(
        select(func.coalesce(func.sum(Transaction.amount), 0)).where(
            Transaction.user_id == user_id,
            Transaction.type == transaction_type,
            Transaction.date >= start,
            Transaction.date < end,
        )
    )
    return Decimal(result.scalar_one())


async def _category_amounts(
    db: AsyncSession,
    user_id: int,
    transaction_type: TransactionType,
    start: date,
    end: date,
) -> list[CategoryAmount]:
    result = await db.execute(
        select(
            Transaction.category_id,
            func.coalesce(Category.name, "Uncategorized"),
            func.coalesce(Category.color, "#64748b"),
            func.coalesce(func.sum(Transaction.amount), 0),
        )
        .outerjoin(Category, Transaction.category_id == Category.id)
        .where(
            Transaction.user_id == user_id,
            Transaction.type == transaction_type,
            Transaction.date >= start,
            Transaction.date < end,
        )
        .group_by(Transaction.category_id, Category.name, Category.color)
        .order_by(func.sum(Transaction.amount).desc())
    )
    return [
        CategoryAmount(
            category_id=row[0],
            category_name=row[1],
            color=row[2],
            amount=Decimal(row[3]),
        )
        for row in result.all()
    ]


async def _daily_expenses(
    db: AsyncSession,
    user_id: int,
    start: date,
    today: date,
) -> list[DailyExpensePoint]:
    result = await db.execute(
        select(Transaction.date, func.coalesce(func.sum(Transaction.amount), 0))
        .where(
            Transaction.user_id == user_id,
            Transaction.type == TransactionType.EXPENSE,
            Transaction.date >= start,
            Transaction.date <= today,
        )
        .group_by(Transaction.date)
        .order_by(Transaction.date)
    )
    values = {row[0]: Decimal(row[1]) for row in result.all()}
    points: list[DailyExpensePoint] = []
    current = start
    while current <= today:
        points.append(DailyExpensePoint(date=current.isoformat(), amount=values.get(current, Decimal("0"))))
        current += timedelta(days=1)
    return points


async def _monthly_cashflow(db: AsyncSession, user_id: int, today: date) -> list[MonthlyCashflowPoint]:
    month_starts = _last_month_starts(today)
    earliest = month_starts[0]
    result = await db.execute(
        select(Transaction.date, Transaction.type, Transaction.amount).where(
            Transaction.user_id == user_id,
            Transaction.date >= earliest,
        )
    )
    buckets: dict[str, dict[str, Decimal]] = defaultdict(lambda: {"income": Decimal("0"), "expense": Decimal("0")})
    for month_start in month_starts:
        buckets[month_start.strftime("%Y-%m")]
    for transaction_date, transaction_type, amount in result.all():
        key = transaction_date.strftime("%Y-%m")
        if transaction_type == TransactionType.INCOME:
            buckets[key]["income"] += Decimal(amount)
        else:
            buckets[key]["expense"] += Decimal(amount)
    return [
        MonthlyCashflowPoint(
            month=month_start.strftime("%b %Y"),
            income=buckets[month_start.strftime("%Y-%m")]["income"],
            expense=buckets[month_start.strftime("%Y-%m")]["expense"],
        )
        for month_start in month_starts
    ]


async def get_dashboard_summary(db: AsyncSession, user_id: int) -> DashboardSummary:
    now = datetime.now(timezone.utc)
    today = now.date()
    month_start, month_end = _month_bounds(today)
    upcoming_limit = now + timedelta(days=7)
    subscription_limit = today + timedelta(days=30)

    total_income = await _sum_transactions(db, user_id, TransactionType.INCOME, month_start, month_end)
    total_expense = await _sum_transactions(db, user_id, TransactionType.EXPENSE, month_start, month_end)

    upcoming_tasks_result = await db.execute(
        _task_order(
            select(Task).where(
                Task.user_id == user_id,
                Task.status.notin_([TaskStatus.DONE, TaskStatus.CANCELLED]),
                Task.due_date.is_not(None),
                Task.due_date >= now,
                Task.due_date <= upcoming_limit,
            )
        ).limit(8)
    )
    overdue_tasks_result = await db.execute(
        _task_order(
            select(Task).where(
                Task.user_id == user_id,
                Task.status.notin_([TaskStatus.DONE, TaskStatus.CANCELLED]),
                Task.due_date.is_not(None),
                Task.due_date < now,
            )
        ).limit(8)
    )
    goals_result = await db.execute(
        select(Goal)
        .where(Goal.user_id == user_id, Goal.current_amount < Goal.target_amount)
        .order_by(Goal.deadline.is_(None), Goal.deadline.asc(), Goal.created_at.desc())
        .limit(6)
    )
    debts_result = await db.execute(
        select(Debt)
        .where(Debt.user_id == user_id, Debt.status == DebtStatus.ACTIVE)
        .order_by(Debt.due_date.is_(None), Debt.due_date.asc(), Debt.created_at.desc())
        .limit(8)
    )
    subscriptions_result = await db.execute(
        select(Subscription)
        .where(
            Subscription.user_id == user_id,
            Subscription.is_active.is_(True),
            Subscription.next_payment_date <= subscription_limit,
        )
        .order_by(Subscription.next_payment_date.asc())
        .limit(8)
    )

    return DashboardSummary(
        total_income_current_month=total_income,
        total_expense_current_month=total_expense,
        balance_current_month=total_income - total_expense,
        expense_by_category=await _category_amounts(
            db,
            user_id,
            TransactionType.EXPENSE,
            month_start,
            month_end,
        ),
        income_by_category=await _category_amounts(
            db,
            user_id,
            TransactionType.INCOME,
            month_start,
            month_end,
        ),
        upcoming_tasks=list(upcoming_tasks_result.scalars().all()),
        overdue_tasks=list(overdue_tasks_result.scalars().all()),
        active_goals=list(goals_result.scalars().all()),
        active_debts=list(debts_result.scalars().all()),
        upcoming_subscriptions=list(subscriptions_result.scalars().all()),
        daily_expenses_chart=await _daily_expenses(db, user_id, month_start, today),
        monthly_cashflow_chart=await _monthly_cashflow(db, user_id, today),
    )

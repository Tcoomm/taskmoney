from decimal import Decimal

from pydantic import BaseModel

from app.schemas.debt import DebtRead
from app.schemas.goal import GoalRead
from app.schemas.subscription import SubscriptionRead
from app.schemas.task import TaskRead


class CategoryAmount(BaseModel):
    category_id: int | None
    category_name: str
    color: str
    amount: Decimal


class DailyExpensePoint(BaseModel):
    date: str
    amount: Decimal


class MonthlyCashflowPoint(BaseModel):
    month: str
    income: Decimal
    expense: Decimal


class DashboardSummary(BaseModel):
    total_income_current_month: Decimal
    total_expense_current_month: Decimal
    balance_current_month: Decimal
    expense_by_category: list[CategoryAmount]
    income_by_category: list[CategoryAmount]
    upcoming_tasks: list[TaskRead]
    overdue_tasks: list[TaskRead]
    active_goals: list[GoalRead]
    active_debts: list[DebtRead]
    upcoming_subscriptions: list[SubscriptionRead]
    daily_expenses_chart: list[DailyExpensePoint]
    monthly_cashflow_chart: list[MonthlyCashflowPoint]

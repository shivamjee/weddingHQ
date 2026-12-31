// Barrel export for the foundation collection types (FEATURES.md §1).
// Later phases add their own (budgets, contacts, expenses, households, …).
export type { Side, Role } from "./common";
export { SIDES } from "./common";
export type { User } from "./user";
export type { Tenant, TenantWithId, SideInfo } from "./tenant";
export type { Membership, MembershipWithId } from "./membership";
export type { Event, EventWithId } from "./event";
export type { Category, CategoryWithId } from "./category";
export type { CurrencySettings, GuestTargetSettings, InviteMessages } from "./settings";
export type { BudgetAllocation, BudgetAllocationWithId, BudgetTotals } from "./budget";
export type { Contact, ContactWithId, ContactType } from "./contact";
export { CONTACT_TYPES, CONTACT_TYPE_LABELS } from "./contact";
export type { Question, QuestionWithId, QuestionStatus } from "./question";
export { QUESTION_STATUSES, QUESTION_STATUS_LABELS } from "./question";
export type {
  Comparison,
  ComparisonWithId,
  ComparisonOption,
  ComparisonOptionWithId,
  Criterion,
  CriterionType,
  OptionStatus,
  ValueMeta,
  ValueSource,
} from "./comparison";
export {
  CRITERION_TYPES,
  CRITERION_TYPE_LABELS,
  OPTION_STATUSES,
  OPTION_STATUS_LABELS,
} from "./comparison";
export type {
  Household,
  HouseholdWithId,
  Tier,
  HouseholdStatus,
  RsvpEntry,
  RsvpStatus,
} from "./household";
export {
  RSVP_STATUSES,
  RSVP_STATUS_LABELS,
  TIERS,
  TIER_LABELS,
  HOUSEHOLD_STATUSES,
  HOUSEHOLD_STATUS_LABELS,
} from "./household";
export type { Guest, GuestWithId, AgeGroup, GuestTravel, TravelLeg, TravelMode } from "./guest";
export { AGE_GROUPS, AGE_GROUP_LABELS, TRAVEL_MODES, TRAVEL_MODE_LABELS } from "./guest";
export type {
  GuestTotals,
  GuestTotalsSlice,
  GuestLogAction,
  GuestLogEntry,
  GuestLogEntryWithId,
} from "./guestTotals";
export type { Expense, ExpenseWithId, ExpenseStatus, SplitMode, Share } from "./expense";
export { EXPENSE_STATUSES, EXPENSE_STATUS_LABELS, SPLIT_MODES, SPLIT_MODE_LABELS } from "./expense";
export type { Settlement, SettlementWithId } from "./settlement";
export type { ExpenseTotals, ExpenseTotalsSlice, Balances } from "./expenseTotals";
export type { Task, TaskWithId, TaskStatus, TaskPriority, ChecklistItem } from "./task";
export {
  TASK_STATUSES,
  TASK_STATUS_LABELS,
  OPEN_TASK_STATUSES,
  TASK_PRIORITIES,
  TASK_PRIORITY_LABELS,
} from "./task";
export type { Shagun, ShagunWithId, ShagunKind } from "./shagun";
export { SHAGUN_KINDS, SHAGUN_KIND_LABELS } from "./shagun";
export type { GiftItem, GiftItemWithId, GiftPick, HouseholdGifts } from "./gift";

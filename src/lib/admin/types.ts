export interface Dashboard {
  users_total: number;
  users_new_30d: number;
  subs_active: number;
  subs_expired: number;
  subs_pending: number;
  subs_disabled: number;
  payments_validated: number;
  payments_pending: number;
  revenue_month: number;
  revenue_total: number;
  documents_total: number;
  generated_at: string;
}

export interface MonthlyRow {
  month: string;
  signups: number;
  users_cumulative: number;
  active_subscribers: number;
  expirations: number;
  payments_validated: number;
  revenue_collected: number;
  amount_declared: number;
  amount_pending: number;
  amount_rejected: number;
}

export interface UserRow {
  id: string;
  email: string;
  name: string | null;
  company_name: string | null;
  phone: string | null;
  role: string;
  account_status: string;
  created_at: string;
  subscription_state: string;
  subscription_end: string | null;
  devis_count: number;
  factures_count: number;
  total_count: number;
}

export interface SubscriptionRow {
  user_id: string;
  email: string;
  company_name: string | null;
  state: string;
  start_date: string | null;
  end_date: string | null;
  last_renewed_at: string | null;
  activations: number;
  total_count: number;
}

export interface PaymentRow {
  id: string;
  user_id: string;
  email: string;
  company_name: string | null;
  method: "flooz" | "tmoney";
  amount_declared: number;
  months: number;
  reference: string | null;
  has_proof: boolean;
  status: string;
  declared_at: string;
  reviewed_at: string | null;
  reviewer_email: string | null;
  amount_validated: number | null;
  rejection_reason: string | null;
  total_count: number;
}

export interface CodeRow {
  id: string;
  code_hint: string;
  state: string;
  duration_days: number;
  expires_at: string;
  note: string | null;
  created_at: string;
  created_by_email: string | null;
  used_by: string | null;
  used_by_email: string | null;
  used_at: string | null;
  total_count: number;
}

export interface AuditRow {
  id: number;
  created_at: string;
  actor_id: string | null;
  actor_email: string | null;
  actor_role: string;
  action: string;
  target_user_id: string | null;
  target_email: string | null;
  details: Record<string, unknown>;
  total_count: number;
}

/** Les compteurs SQL bigint arrivent en chaîne : conversion sûre. */
export const n = (v: unknown) => Number(v ?? 0);

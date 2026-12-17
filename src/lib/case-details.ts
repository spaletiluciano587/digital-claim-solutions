export type SignupIntent = "account" | "case";

export interface CaseDetails {
  amountLost: string;
  approximateDates: string;
  companyNames: string;
  personNames: string;
  bankNames: string;
  cryptoExchanges: string;
}

export const EMPTY_CASE_DETAILS: CaseDetails = {
  amountLost: "",
  approximateDates: "",
  companyNames: "",
  personNames: "",
  bankNames: "",
  cryptoExchanges: "",
};

export function normalizeSignupIntent(value: unknown): SignupIntent {
  return value === "case" ? "case" : "account";
}

export function mapCaseDetailsRow(row?: {
  case_amount_lost?: string | null;
  case_approximate_dates?: string | null;
  case_company_names?: string | null;
  case_person_names?: string | null;
  case_bank_names?: string | null;
  case_crypto_exchanges?: string | null;
} | null): CaseDetails {
  if (!row) return { ...EMPTY_CASE_DETAILS };
  return {
    amountLost: row.case_amount_lost?.trim() ?? "",
    approximateDates: row.case_approximate_dates?.trim() ?? "",
    companyNames: row.case_company_names?.trim() ?? "",
    personNames: row.case_person_names?.trim() ?? "",
    bankNames: row.case_bank_names?.trim() ?? "",
    cryptoExchanges: row.case_crypto_exchanges?.trim() ?? "",
  };
}

export function nextClientPath(client: {
  profileCompleted: boolean;
  signupIntent: SignupIntent;
  caseDetailsCompleted: boolean;
}): string {
  if (!client.profileCompleted) return "/onboarding";
  if (client.signupIntent === "case" && !client.caseDetailsCompleted) {
    return "/case-details";
  }
  return "/account";
}

export function sanitizeCaseText(
  value: unknown,
  { required, max = 2000 }: { required: boolean; max?: number },
): { ok: true; value: string } | { ok: false; error: string } {
  if (typeof value !== "string") {
    return { ok: false, error: "Invalid case details." };
  }
  const trimmed = value.trim();
  if (required && trimmed.length < 1) {
    return { ok: false, error: "Please fill in every case detail field." };
  }
  if (trimmed.length > max) {
    return {
      ok: false,
      error: `Each answer must be ${max} characters or less.`,
    };
  }
  return { ok: true, value: trimmed };
}

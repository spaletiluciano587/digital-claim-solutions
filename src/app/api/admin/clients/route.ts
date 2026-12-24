import { NextRequest, NextResponse } from "next/server";
import {
  hasAnyBalance,
  mapDetailsRow,
  type AccountDetailsRow,
} from "@/lib/account-balances";
import {
  getStaffRole,
  isStaffAuthenticated,
  MANAGER_CLIENT_WINDOW_HOURS,
} from "@/lib/admin-auth";
import {
  mapCaseDetailsRow,
  normalizeSignupIntent,
} from "@/lib/case-details";
import { sql } from "@/lib/db";

interface ClientListRow extends AccountDetailsRow {
  id: string;
  email: string;
  first_name: string;
  middle_name: string;
  last_name: string;
  phone: string;
  country: string;
  age: number | null;
  profile_completed: boolean;
  verification_status?: string | null;
  created_at: string | Date;
  signup_intent?: string | null;
  case_details_completed?: boolean | null;
  case_amount_lost?: string | null;
  case_approximate_dates?: string | null;
  case_company_names?: string | null;
  case_person_names?: string | null;
  case_bank_names?: string | null;
  case_crypto_exchanges?: string | null;
}

function formatFullName(parts: {
  firstName: string;
  middleName: string;
  lastName: string;
}): string {
  return [parts.firstName, parts.middleName, parts.lastName]
    .map((p) => p.trim())
    .filter(Boolean)
    .join(" ");
}

export async function GET(req: NextRequest) {
  if (!isStaffAuthenticated(req)) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const role = getStaffRole(req);
  const managerOnlyRecent = role === "manager";

  const rows = await sql<ClientListRow>(
    managerOnlyRecent
      ? `select c.id, c.email, c.first_name, c.middle_name, c.last_name,
            c.phone, c.country, c.age, c.profile_completed, c.verification_status, c.created_at,
            c.signup_intent, c.case_details_completed,
            c.case_amount_lost, c.case_approximate_dates, c.case_company_names,
            c.case_person_names, c.case_bank_names, c.case_crypto_exchanges,
            d.amount_eur, d.amount_usd, d.amount_cad, d.amount_gbp, d.amount_aud,
            d.amount_btc, d.amount_eth, d.amount_usdt, d.amount_sol,
            d.asset_id, d.asset_symbol, d.amount, d.wallet_address, d.client_note,
            d.active_balance
     from clients c
     left join client_account_details d on d.client_id = c.id
     where c.created_at >= now() - ($1::int * interval '1 hour')
     order by c.created_at desc`
      : `select c.id, c.email, c.first_name, c.middle_name, c.last_name,
            c.phone, c.country, c.age, c.profile_completed, c.verification_status, c.created_at,
            c.signup_intent, c.case_details_completed,
            c.case_amount_lost, c.case_approximate_dates, c.case_company_names,
            c.case_person_names, c.case_bank_names, c.case_crypto_exchanges,
            d.amount_eur, d.amount_usd, d.amount_cad, d.amount_gbp, d.amount_aud,
            d.amount_btc, d.amount_eth, d.amount_usdt, d.amount_sol,
            d.asset_id, d.asset_symbol, d.amount, d.wallet_address, d.client_note,
            d.active_balance
     from clients c
     left join client_account_details d on d.client_id = c.id
     order by c.created_at desc`,
    managerOnlyRecent ? [MANAGER_CLIENT_WINDOW_HOURS] : [],
  );

  const clients = rows.map((row) => {
    const firstName = row.first_name ?? "";
    const middleName = row.middle_name ?? "";
    const lastName = row.last_name ?? "";
    const balances = mapDetailsRow(row);
    const signupIntent = normalizeSignupIntent(row.signup_intent);

    return {
      id: row.id,
      email: row.email,
      firstName,
      middleName,
      lastName,
      fullName: formatFullName({ firstName, middleName, lastName }),
      phone: row.phone ?? "",
      country: row.country ?? "",
      age:
        row.age === null || row.age === undefined ? null : Number(row.age),
      profileCompleted: Boolean(row.profile_completed),
      verificationStatus:
        row.verification_status === "pending" ||
        row.verification_status === "verified"
          ? row.verification_status
          : "unverified",
      createdAt:
        row.created_at instanceof Date
          ? row.created_at.toISOString()
          : String(row.created_at),
      signupIntent,
      caseDetailsCompleted: Boolean(row.case_details_completed),
      caseDetails: mapCaseDetailsRow(row),
      balances,
      hasBalances: hasAnyBalance(balances),
    };
  });

  return NextResponse.json({ clients, total: clients.length });
}

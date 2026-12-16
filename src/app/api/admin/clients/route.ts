import { NextRequest, NextResponse } from "next/server";
import {
  hasAnyBalance,
  mapDetailsRow,
  type AccountDetailsRow,
} from "@/lib/account-balances";
import { isAdminAuthenticated } from "@/lib/admin-auth";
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
  if (!isAdminAuthenticated(req)) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const rows = await sql<ClientListRow>(
    `select c.id, c.email, c.first_name, c.middle_name, c.last_name,
            c.phone, c.country, c.age, c.profile_completed, c.verification_status, c.created_at,
            d.amount_eur, d.amount_usd, d.amount_cad, d.amount_gbp,
            d.amount_btc, d.amount_eth, d.amount_usdt, d.amount_sol,
            d.asset_id, d.asset_symbol, d.amount, d.wallet_address, d.client_note
     from clients c
     left join client_account_details d on d.client_id = c.id
     order by c.created_at desc`,
  );

  const clients = rows.map((row) => {
    const firstName = row.first_name ?? "";
    const middleName = row.middle_name ?? "";
    const lastName = row.last_name ?? "";
    const balances = mapDetailsRow(row);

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
      balances,
      hasBalances: hasAnyBalance(balances),
    };
  });

  return NextResponse.json({ clients, total: clients.length });
}

import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { sql } from "@/lib/db";

interface ClientListRow {
  id: string;
  email: string;
  first_name: string;
  middle_name: string;
  last_name: string;
  phone: string;
  country: string;
  age: number | null;
  profile_completed: boolean;
  created_at: string | Date;
  asset_id: string | null;
  asset_symbol: string | null;
  amount: string | number | null;
  wallet_address: string | null;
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
            c.phone, c.country, c.age, c.profile_completed, c.created_at,
            d.asset_id, d.asset_symbol, d.amount, d.wallet_address
     from clients c
     left join client_account_details d on d.client_id = c.id
     order by c.created_at desc`,
  );

  const clients = rows.map((row) => {
    const firstName = row.first_name ?? "";
    const middleName = row.middle_name ?? "";
    const lastName = row.last_name ?? "";
    const amountRaw =
      row.amount === null || row.amount === undefined
        ? null
        : Number(row.amount);
    const amount =
      amountRaw !== null && Number.isFinite(amountRaw) && amountRaw > 0
        ? amountRaw
        : null;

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
      createdAt:
        row.created_at instanceof Date
          ? row.created_at.toISOString()
          : String(row.created_at),
      details: {
        assetId: row.asset_id ?? "",
        assetSymbol: row.asset_symbol ?? "",
        amount,
        walletAddress: row.wallet_address ?? "",
      },
    };
  });

  return NextResponse.json({ clients, total: clients.length });
}

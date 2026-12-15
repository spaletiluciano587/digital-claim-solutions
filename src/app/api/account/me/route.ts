import { NextRequest, NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { getAuthenticatedClient } from "@/lib/client-auth";

interface AccountDetailsRow {
  asset_id: string | null;
  asset_symbol: string | null;
  amount: string | number | null;
  wallet_address: string | null;
  client_note: string | null;
}

export async function GET(req: NextRequest) {
  const client = await getAuthenticatedClient(req);
  if (!client) {
    return NextResponse.json({ authenticated: false, client: null, details: null });
  }

  const detailRows = await sql<AccountDetailsRow>(
    `select asset_id, asset_symbol, amount, wallet_address, client_note
     from client_account_details
     where client_id = $1
     limit 1`,
    [client.id],
  );

  const row = detailRows[0];
  const amount =
    row && row.amount !== null && row.amount !== undefined
      ? Number(row.amount)
      : null;

  return NextResponse.json({
    authenticated: true,
    client,
    details: row
      ? {
          assetId: row.asset_id ?? "",
          assetSymbol: row.asset_symbol ?? "",
          amount: amount && amount > 0 ? amount : null,
          walletAddress: row.wallet_address ?? "",
          clientNote: row.client_note ?? "",
        }
      : null,
  });
}

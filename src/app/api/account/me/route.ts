import { NextRequest, NextResponse } from "next/server";
import {
  mapDetailsRow,
  type AccountDetailsRow,
} from "@/lib/account-balances";
import { getAuthenticatedClient } from "@/lib/client-auth";
import { sql } from "@/lib/db";

export async function GET(req: NextRequest) {
  const client = await getAuthenticatedClient(req);
  if (!client) {
    return NextResponse.json({
      authenticated: false,
      client: null,
      balances: null,
    });
  }

  const detailRows = await sql<AccountDetailsRow>(
    `select amount_eur, amount_usd, amount_cad, amount_gbp, amount_aud,
            amount_btc, amount_eth, amount_usdt, amount_sol,
            asset_id, asset_symbol, amount, wallet_address, client_note,
            active_balance
     from client_account_details
     where client_id = $1
     limit 1`,
    [client.id],
  );

  return NextResponse.json({
    authenticated: true,
    client,
    balances: mapDetailsRow(detailRows[0]),
  });
}

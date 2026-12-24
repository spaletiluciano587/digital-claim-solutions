import { NextRequest, NextResponse } from "next/server";
import {
  CRYPTO_BALANCE_ASSETS,
  EMPTY_BALANCES,
  mapDetailsRow,
  parseNonNegativeNumber,
  primaryCryptoForLegacy,
  type AccountDetailsRow,
} from "@/lib/account-balances";
import {
  canStaffAccessClient,
  isStaffAuthenticated,
} from "@/lib/admin-auth";
import { normalizeSignupIntent } from "@/lib/case-details";
import { sql } from "@/lib/db";
import { verifySameOriginWrite } from "@/lib/security";

interface ClientRow {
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

function mapClient(row: ClientRow) {
  const firstName = row.first_name ?? "";
  const middleName = row.middle_name ?? "";
  const lastName = row.last_name ?? "";
  return {
    id: row.id,
    email: row.email,
    firstName,
    middleName,
    lastName,
    fullName: formatFullName({ firstName, middleName, lastName }),
    phone: row.phone ?? "",
    country: row.country ?? "",
    age: row.age === null || row.age === undefined ? null : Number(row.age),
    profileCompleted: Boolean(row.profile_completed),
    verificationStatus:
      row.verification_status === "pending" ||
      row.verification_status === "verified"
        ? row.verification_status
        : "unverified",
    signupIntent: normalizeSignupIntent(row.signup_intent),
    caseDetailsCompleted: Boolean(row.case_details_completed),
    createdAt:
      row.created_at instanceof Date
        ? row.created_at.toISOString()
        : String(row.created_at),
  };
}

async function loadClient(id: string) {
  const clients = await sql<ClientRow>(
    `select id, email, first_name, middle_name, last_name, phone, country,
            age, profile_completed, verification_status, created_at,
            signup_intent, case_details_completed
     from clients
     where id = $1
     limit 1`,
    [id],
  );
  return clients[0] ?? null;
}

async function loadBalances(clientId: string) {
  const rows = await sql<AccountDetailsRow>(
    `select amount_eur, amount_usd, amount_cad, amount_gbp, amount_aud,
            amount_btc, amount_eth, amount_usdt, amount_sol,
            asset_id, asset_symbol, amount, wallet_address, client_note,
            active_balance
     from client_account_details
     where client_id = $1
     limit 1`,
    [clientId],
  );
  return mapDetailsRow(rows[0]);
}

export async function GET(
  req: NextRequest,
  ctx: { params: Promise<{ id: string }> },
) {
  if (!isStaffAuthenticated(req)) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const { id } = await ctx.params;
  if (!id || id.length > 80) {
    return NextResponse.json({ error: "Client not found." }, { status: 404 });
  }

  const client = await loadClient(id);
  if (!client || !canStaffAccessClient(req, client.created_at)) {
    return NextResponse.json({ error: "Client not found." }, { status: 404 });
  }

  const balances = await loadBalances(id);
  return NextResponse.json({
    client: mapClient(client),
    balances,
  });
}

export async function PATCH(
  req: NextRequest,
  ctx: { params: Promise<{ id: string }> },
) {
  if (!verifySameOriginWrite(req)) {
    return NextResponse.json(
      { error: "Forbidden request origin." },
      { status: 403 },
    );
  }
  if (!isStaffAuthenticated(req)) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const { id } = await ctx.params;
  if (!id || id.length > 80) {
    return NextResponse.json({ error: "Client not found." }, { status: 404 });
  }

  const client = await loadClient(id);
  if (!client || !canStaffAccessClient(req, client.created_at)) {
    return NextResponse.json({ error: "Client not found." }, { status: 404 });
  }

  const payload = (await req.json().catch(() => null)) as Record<
    string,
    unknown
  > | null;
  if (!payload) {
    return NextResponse.json({ error: "Invalid balance data." }, { status: 400 });
  }

  const eur = parseNonNegativeNumber(payload.amountEur, "EUR amount");
  if (!eur.ok) return NextResponse.json({ error: eur.error }, { status: 400 });
  const usd = parseNonNegativeNumber(payload.amountUsd, "USD amount");
  if (!usd.ok) return NextResponse.json({ error: usd.error }, { status: 400 });
  const cad = parseNonNegativeNumber(payload.amountCad, "CAD amount");
  if (!cad.ok) return NextResponse.json({ error: cad.error }, { status: 400 });
  const gbp = parseNonNegativeNumber(payload.amountGbp, "GBP amount");
  if (!gbp.ok) return NextResponse.json({ error: gbp.error }, { status: 400 });
  const aud = parseNonNegativeNumber(payload.amountAud, "AUD amount");
  if (!aud.ok) return NextResponse.json({ error: aud.error }, { status: 400 });
  const btc = parseNonNegativeNumber(payload.amountBtc, "BTC amount", 21_000_000);
  if (!btc.ok) return NextResponse.json({ error: btc.error }, { status: 400 });
  const eth = parseNonNegativeNumber(payload.amountEth, "ETH amount");
  if (!eth.ok) return NextResponse.json({ error: eth.error }, { status: 400 });
  const usdt = parseNonNegativeNumber(payload.amountUsdt, "USDT amount");
  if (!usdt.ok) return NextResponse.json({ error: usdt.error }, { status: 400 });
  const sol = parseNonNegativeNumber(payload.amountSol, "SOL amount");
  if (!sol.ok) return NextResponse.json({ error: sol.error }, { status: 400 });

  const walletAddress =
    typeof payload.walletAddress === "string"
      ? payload.walletAddress.trim()
      : "";
  const clientNote =
    typeof payload.clientNote === "string" ? payload.clientNote.trim() : "";
  const activeBalance =
    typeof payload.activeBalance === "string"
      ? payload.activeBalance.trim()
      : "";

  if (walletAddress.length > 256) {
    return NextResponse.json(
      { error: "Wallet address must be 256 characters or less." },
      { status: 400 },
    );
  }
  if (clientNote.length > 4000) {
    return NextResponse.json(
      { error: "Note must be 4000 characters or less." },
      { status: 400 },
    );
  }
  if (activeBalance.length > 120) {
    return NextResponse.json(
      { error: "Active balance must be 120 characters or less." },
      { status: 400 },
    );
  }

  const balances = {
    ...EMPTY_BALANCES,
    amountEur: eur.value,
    amountUsd: usd.value,
    amountCad: cad.value,
    amountGbp: gbp.value,
    amountAud: aud.value,
    amountBtc: btc.value,
    amountEth: eth.value,
    amountUsdt: usdt.value,
    amountSol: sol.value,
    walletAddress,
    clientNote,
    activeBalance,
  };

  const legacy = primaryCryptoForLegacy(balances);
  const legacyAsset = CRYPTO_BALANCE_ASSETS.find((a) => a.id === legacy.assetId);

  await sql(
    `insert into client_account_details (
       client_id, amount_eur, amount_usd, amount_cad, amount_gbp, amount_aud,
       amount_btc, amount_eth, amount_usdt, amount_sol,
       asset_id, asset_symbol, amount, wallet_address, client_note,
       active_balance, updated_at
     ) values (
       $1, $2, $3, $4, $5, $6,
       $7, $8, $9, $10,
       $11, $12, $13, $14, $15, $16, now()
     )
     on conflict (client_id) do update set
       amount_eur = excluded.amount_eur,
       amount_usd = excluded.amount_usd,
       amount_cad = excluded.amount_cad,
       amount_gbp = excluded.amount_gbp,
       amount_aud = excluded.amount_aud,
       amount_btc = excluded.amount_btc,
       amount_eth = excluded.amount_eth,
       amount_usdt = excluded.amount_usdt,
       amount_sol = excluded.amount_sol,
       asset_id = excluded.asset_id,
       asset_symbol = excluded.asset_symbol,
       amount = excluded.amount,
       wallet_address = excluded.wallet_address,
       client_note = excluded.client_note,
       active_balance = excluded.active_balance,
       updated_at = now()`,
    [
      id,
      balances.amountEur,
      balances.amountUsd,
      balances.amountCad,
      balances.amountGbp,
      balances.amountAud,
      balances.amountBtc,
      balances.amountEth,
      balances.amountUsdt,
      balances.amountSol,
      legacy.assetId || null,
      legacyAsset?.symbol ?? null,
      legacy.amount > 0 ? legacy.amount : null,
      balances.walletAddress || null,
      balances.clientNote || null,
      balances.activeBalance || null,
    ],
  );

  return NextResponse.json({
    ok: true,
    client: mapClient(client),
    balances,
  });
}

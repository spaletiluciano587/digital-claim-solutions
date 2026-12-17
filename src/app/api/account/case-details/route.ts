import { NextRequest, NextResponse } from "next/server";
import { sanitizeCaseText } from "@/lib/case-details";
import { getAuthenticatedClient, mapClientRow } from "@/lib/client-auth";
import { sql } from "@/lib/db";
import { verifySameOriginWrite } from "@/lib/security";

export async function POST(req: NextRequest) {
  if (!verifySameOriginWrite(req)) {
    return NextResponse.json(
      { error: "Forbidden request origin." },
      { status: 403 },
    );
  }

  const client = await getAuthenticatedClient(req);
  if (!client) {
    return NextResponse.json(
      { error: "Please sign in to submit your case details." },
      { status: 401 },
    );
  }

  if (!client.profileCompleted) {
    return NextResponse.json(
      { error: "Complete your personal details before case intake." },
      { status: 400 },
    );
  }

  const payload = (await req.json().catch(() => null)) as {
    amountLost?: unknown;
    approximateDates?: unknown;
    companyNames?: unknown;
    personNames?: unknown;
    bankNames?: unknown;
    cryptoExchanges?: unknown;
  } | null;

  if (!payload) {
    return NextResponse.json(
      { error: "Invalid case details." },
      { status: 400 },
    );
  }

  const amountLost = sanitizeCaseText(payload.amountLost, { required: true });
  if (!amountLost.ok) {
    return NextResponse.json({ error: amountLost.error }, { status: 400 });
  }
  const approximateDates = sanitizeCaseText(payload.approximateDates, {
    required: true,
  });
  if (!approximateDates.ok) {
    return NextResponse.json(
      { error: approximateDates.error },
      { status: 400 },
    );
  }
  const companyNames = sanitizeCaseText(payload.companyNames, {
    required: true,
  });
  if (!companyNames.ok) {
    return NextResponse.json({ error: companyNames.error }, { status: 400 });
  }
  const personNames = sanitizeCaseText(payload.personNames, { required: true });
  if (!personNames.ok) {
    return NextResponse.json({ error: personNames.error }, { status: 400 });
  }
  const bankNames = sanitizeCaseText(payload.bankNames, { required: true });
  if (!bankNames.ok) {
    return NextResponse.json({ error: bankNames.error }, { status: 400 });
  }
  const cryptoExchanges = sanitizeCaseText(payload.cryptoExchanges, {
    required: true,
  });
  if (!cryptoExchanges.ok) {
    return NextResponse.json({ error: cryptoExchanges.error }, { status: 400 });
  }

  const updated = await sql<{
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
    signup_intent?: string | null;
    case_details_completed?: boolean | null;
    case_amount_lost?: string | null;
    case_approximate_dates?: string | null;
    case_company_names?: string | null;
    case_person_names?: string | null;
    case_bank_names?: string | null;
    case_crypto_exchanges?: string | null;
  }>(
    `update clients
     set case_amount_lost = $2,
         case_approximate_dates = $3,
         case_company_names = $4,
         case_person_names = $5,
         case_bank_names = $6,
         case_crypto_exchanges = $7,
         case_details_completed = true,
         signup_intent = 'case',
         updated_at = now()
     where id = $1
     returning id, email, first_name, middle_name, last_name, phone, country, age,
               profile_completed, verification_status, signup_intent, case_details_completed,
               case_amount_lost, case_approximate_dates, case_company_names,
               case_person_names, case_bank_names, case_crypto_exchanges`,
    [
      client.id,
      amountLost.value,
      approximateDates.value,
      companyNames.value,
      personNames.value,
      bankNames.value,
      cryptoExchanges.value,
    ],
  );

  return NextResponse.json({
    ok: true,
    client: mapClientRow(updated[0]),
  });
}

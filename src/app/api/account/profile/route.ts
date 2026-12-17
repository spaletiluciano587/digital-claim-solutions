import { NextRequest, NextResponse } from "next/server";
import { sql } from "@/lib/db";
import { getAuthenticatedClient, mapClientRow } from "@/lib/client-auth";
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
      { error: "Please sign in to complete your profile." },
      { status: 401 },
    );
  }

  const payload = (await req.json().catch(() => null)) as {
    firstName?: unknown;
    middleName?: unknown;
    lastName?: unknown;
    phone?: unknown;
    country?: unknown;
    age?: unknown;
  } | null;

  if (!payload) {
    return NextResponse.json(
      { error: "Invalid profile data." },
      { status: 400 },
    );
  }

  const firstName =
    typeof payload.firstName === "string" ? payload.firstName.trim() : "";
  const middleName =
    typeof payload.middleName === "string" ? payload.middleName.trim() : "";
  const lastName =
    typeof payload.lastName === "string" ? payload.lastName.trim() : "";
  const phone = typeof payload.phone === "string" ? payload.phone.trim() : "";
  const country =
    typeof payload.country === "string" ? payload.country.trim() : "";
  const parsedAge = Number(payload.age);

  if (firstName.length < 1 || firstName.length > 60) {
    return NextResponse.json(
      { error: "Enter your first name (1 to 60 characters)." },
      { status: 400 },
    );
  }
  if (middleName.length > 60) {
    return NextResponse.json(
      { error: "Middle name must be 60 characters or less." },
      { status: 400 },
    );
  }
  if (lastName.length < 1 || lastName.length > 60) {
    return NextResponse.json(
      { error: "Enter your last name (1 to 60 characters)." },
      { status: 400 },
    );
  }
  if (phone.length > 0 && (phone.length < 6 || phone.length > 30)) {
    return NextResponse.json(
      { error: "Enter a valid phone number, or leave it blank." },
      { status: 400 },
    );
  }
  if (country.length < 2 || country.length > 80) {
    return NextResponse.json(
      { error: "Select or enter your country." },
      { status: 400 },
    );
  }
  if (country.toLowerCase() === "georgia") {
    return NextResponse.json(
      { error: "Please select another country." },
      { status: 400 },
    );
  }
  if (!Number.isInteger(parsedAge) || parsedAge < 18 || parsedAge > 120) {
    return NextResponse.json(
      { error: "Enter a valid age between 18 and 120." },
      { status: 400 },
    );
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
  }>(
    `update clients
     set first_name = $2,
         middle_name = $3,
         last_name = $4,
         phone = $5,
         country = $6,
         age = $7,
         profile_completed = true,
         updated_at = now()
     where id = $1
     returning id, email, first_name, middle_name, last_name, phone, country, age,
               profile_completed, verification_status, signup_intent, case_details_completed,
               case_amount_lost, case_approximate_dates, case_company_names,
               case_person_names, case_bank_names, case_crypto_exchanges`,
    [client.id, firstName, middleName, lastName, phone, country, parsedAge],
  );

  return NextResponse.json({
    ok: true,
    client: mapClientRow(updated[0]),
  });
}

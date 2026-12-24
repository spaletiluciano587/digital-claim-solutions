import ExcelJS from "exceljs";
import { NextRequest, NextResponse } from "next/server";
import {
  mapDetailsRow,
  type AccountDetailsRow,
} from "@/lib/account-balances";
import {
  getStaffRole,
  isAdminAuthenticated,
  isStaffAuthenticated,
} from "@/lib/admin-auth";
import {
  mapCaseDetailsRow,
  normalizeSignupIntent,
} from "@/lib/case-details";
import { sql } from "@/lib/db";

interface ClientExportRow extends AccountDetailsRow {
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

function formatRegisteredAt(value: string | Date): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "UTC",
  }).format(date);
}

function verificationLabel(status: string | null | undefined): string {
  if (status === "verified") return "Verified";
  if (status === "pending") return "Pending";
  return "Unverified";
}

export async function GET(req: NextRequest) {
  if (!isStaffAuthenticated(req)) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }
  if (!isAdminAuthenticated(req)) {
    return NextResponse.json(
      {
        error:
          getStaffRole(req) === "manager"
            ? "Managers cannot download client Excel exports."
            : "Admin access required.",
      },
      { status: 403 },
    );
  }

  const rows = await sql<ClientExportRow>(
    `select c.id, c.email, c.first_name, c.middle_name, c.last_name,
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
  );

  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Digital Claim Solutions";
  workbook.created = new Date();

  const sheet = workbook.addWorksheet("Registered clients", {
    views: [{ state: "frozen", ySplit: 1 }],
  });

  sheet.columns = [
    { header: "Full name", key: "fullName", width: 28 },
    { header: "First name", key: "firstName", width: 16 },
    { header: "Middle name", key: "middleName", width: 16 },
    { header: "Last name", key: "lastName", width: 16 },
    { header: "Email", key: "email", width: 32 },
    { header: "Phone", key: "phone", width: 18 },
    { header: "Country", key: "country", width: 18 },
    { header: "Age", key: "age", width: 8 },
    { header: "Profile completed", key: "profileCompleted", width: 18 },
    { header: "Verification status", key: "verificationStatus", width: 18 },
    { header: "Signup intent", key: "signupIntent", width: 14 },
    { header: "Case details completed", key: "caseDetailsCompleted", width: 20 },
    { header: "Amount lost", key: "amountLost", width: 18 },
    { header: "Approximate dates", key: "approximateDates", width: 20 },
    { header: "Company names", key: "companyNames", width: 28 },
    { header: "Person names", key: "personNames", width: 28 },
    { header: "Bank names", key: "bankNames", width: 28 },
    { header: "Crypto exchanges", key: "cryptoExchanges", width: 28 },
    { header: "Registered at", key: "registeredAt", width: 22 },
    { header: "EUR", key: "amountEur", width: 12 },
    { header: "USD", key: "amountUsd", width: 12 },
    { header: "CAD", key: "amountCad", width: 12 },
    { header: "GBP", key: "amountGbp", width: 12 },
    { header: "AUD", key: "amountAud", width: 12 },
    { header: "BTC", key: "amountBtc", width: 14 },
    { header: "ETH", key: "amountEth", width: 14 },
    { header: "USDT", key: "amountUsdt", width: 14 },
    { header: "SOL", key: "amountSol", width: 14 },
    { header: "Wallet address", key: "walletAddress", width: 42 },
    { header: "Active balance", key: "activeBalance", width: 22 },
    { header: "Client note", key: "clientNote", width: 40 },
    { header: "Client ID", key: "id", width: 38 },
  ];

  const headerRow = sheet.getRow(1);
  headerRow.font = { bold: true, color: { argb: "FFFFFFFF" } };
  headerRow.fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF0B1F3A" },
  };
  headerRow.alignment = { vertical: "middle", wrapText: true };
  headerRow.height = 22;

  for (const row of rows) {
    const firstName = row.first_name ?? "";
    const middleName = row.middle_name ?? "";
    const lastName = row.last_name ?? "";
    const balances = mapDetailsRow(row);
    const caseDetails = mapCaseDetailsRow(row);
    const signupIntent = normalizeSignupIntent(row.signup_intent);

    sheet.addRow({
      fullName: formatFullName({ firstName, middleName, lastName }),
      firstName,
      middleName,
      lastName,
      email: row.email ?? "",
      phone: row.phone ?? "",
      country: row.country ?? "",
      age: row.age === null || row.age === undefined ? "" : Number(row.age),
      profileCompleted: row.profile_completed ? "Yes" : "No",
      verificationStatus: verificationLabel(row.verification_status),
      signupIntent: signupIntent === "case" ? "Open case" : "Create account",
      caseDetailsCompleted: row.case_details_completed ? "Yes" : "No",
      amountLost: caseDetails.amountLost,
      approximateDates: caseDetails.approximateDates,
      companyNames: caseDetails.companyNames,
      personNames: caseDetails.personNames,
      bankNames: caseDetails.bankNames,
      cryptoExchanges: caseDetails.cryptoExchanges,
      registeredAt: formatRegisteredAt(row.created_at),
      amountEur: balances.amountEur || "",
      amountUsd: balances.amountUsd || "",
      amountCad: balances.amountCad || "",
      amountGbp: balances.amountGbp || "",
      amountAud: balances.amountAud || "",
      amountBtc: balances.amountBtc || "",
      amountEth: balances.amountEth || "",
      amountUsdt: balances.amountUsdt || "",
      amountSol: balances.amountSol || "",
      walletAddress: balances.walletAddress,
      activeBalance: balances.activeBalance,
      clientNote: balances.clientNote,
      id: row.id,
    });
  }

  sheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: 1, column: sheet.columnCount },
  };

  const buffer = await workbook.xlsx.writeBuffer();
  const stamp = new Date()
    .toISOString()
    .slice(0, 19)
    .replace(/[:T]/g, "-");
  const filename = `registered-clients-${stamp}.xlsx`;

  return new NextResponse(Buffer.from(buffer), {
    status: 200,
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}

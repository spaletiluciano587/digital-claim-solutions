"use client";

import { useEffect, useState } from "react";
import {
  BadgeCheck,
  FileUp,
  IdCard,
  KeyRound,
  ShieldAlert,
  UserRound,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { COUNTRIES } from "@/lib/countries";

export type VerificationStatus = "unverified" | "pending" | "verified";

interface ClientProfile {
  email: string;
  firstName: string;
  middleName: string;
  lastName: string;
  phone: string;
  country: string;
  age: number | null;
  verificationStatus: VerificationStatus;
}

interface DocumentItem {
  id: string;
  docType: "government_id" | "additional";
  fileName: string;
  mimeType: string;
  fileSize: number;
  createdAt: string;
}

function formatBytes(size: number) {
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

function statusLabel(status: VerificationStatus) {
  if (status === "verified") return "Account verified";
  if (status === "pending") return "Verification pending";
  return "Not verified";
}

export function AccountSettingsPanel({
  client,
  onClientUpdated,
}: {
  client: ClientProfile;
  onClientUpdated: (next: Partial<ClientProfile>) => void;
}) {
  const [firstName, setFirstName] = useState(client.firstName);
  const [middleName, setMiddleName] = useState(client.middleName);
  const [lastName, setLastName] = useState(client.lastName);
  const [phone, setPhone] = useState(client.phone);
  const [country, setCountry] = useState(client.country);
  const [age, setAge] = useState(client.age !== null ? String(client.age) : "");
  const [profileNotice, setProfileNotice] = useState("");
  const [profileError, setProfileError] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordNotice, setPasswordNotice] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);

  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [verificationStatus, setVerificationStatus] =
    useState<VerificationStatus>(client.verificationStatus);
  const [docsError, setDocsError] = useState("");
  const [docsNotice, setDocsNotice] = useState("");
  const [uploadingId, setUploadingId] = useState(false);
  const [uploadingExtra, setUploadingExtra] = useState(false);

  async function loadDocuments() {
    setDocsError("");
    try {
      const res = await fetch("/api/account/documents", { cache: "no-store" });
      const data = (await res.json()) as {
        documents?: DocumentItem[];
        verificationStatus?: VerificationStatus;
        error?: string;
      };
      if (!res.ok) {
        setDocsError(data.error || "Could not load documents.");
        return;
      }
      setDocuments(Array.isArray(data.documents) ? data.documents : []);
      if (data.verificationStatus) {
        setVerificationStatus(data.verificationStatus);
        onClientUpdated({ verificationStatus: data.verificationStatus });
      }
    } catch {
      setDocsError("Network error while loading documents.");
    }
  }

  useEffect(() => {
    void loadDocuments();
  }, []);

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setProfileError("");
    setProfileNotice("");
    const parsedAge = Number(age);
    if (!Number.isInteger(parsedAge) || parsedAge < 18 || parsedAge > 120) {
      setProfileError("Please enter a valid age between 18 and 120.");
      return;
    }
    setSavingProfile(true);
    try {
      const res = await fetch("/api/account/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          firstName: firstName.trim(),
          middleName: middleName.trim(),
          lastName: lastName.trim(),
          phone: phone.trim(),
          country: country.trim(),
          age: parsedAge,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        client?: {
          firstName: string;
          middleName: string;
          lastName: string;
          phone: string;
          country: string;
          age: number | null;
          verificationStatus?: VerificationStatus;
        };
      };
      if (!res.ok) {
        setProfileError(data.error || "Could not save your details.");
        return;
      }
      if (data.client) {
        onClientUpdated({
          firstName: data.client.firstName,
          middleName: data.client.middleName,
          lastName: data.client.lastName,
          phone: data.client.phone,
          country: data.client.country,
          age: data.client.age,
          verificationStatus:
            data.client.verificationStatus ?? verificationStatus,
        });
      }
      setProfileNotice("Personal information updated.");
    } catch {
      setProfileError("Network error while saving profile.");
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    setPasswordError("");
    setPasswordNotice("");
    if (newPassword.length < 8) {
      setPasswordError("New password must be at least 8 characters long.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError("New passwords do not match.");
      return;
    }
    setSavingPassword(true);
    try {
      const res = await fetch("/api/account/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setPasswordError(data.error || "Could not change password.");
        return;
      }
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPasswordNotice("Password changed successfully.");
    } catch {
      setPasswordError("Network error while changing password.");
    } finally {
      setSavingPassword(false);
    }
  }

  async function handleUpload(
    docType: "government_id" | "additional",
    file: File | null,
  ) {
    if (!file) return;
    setDocsError("");
    setDocsNotice("");
    if (docType === "government_id") setUploadingId(true);
    else setUploadingExtra(true);
    try {
      const body = new FormData();
      body.set("docType", docType);
      body.set("file", file);
      const res = await fetch("/api/account/documents", {
        method: "POST",
        body,
      });
      const data = (await res.json()) as {
        error?: string;
        verificationStatus?: VerificationStatus;
      };
      if (!res.ok) {
        setDocsError(data.error || "Upload failed.");
        return;
      }
      if (data.verificationStatus) {
        setVerificationStatus(data.verificationStatus);
        onClientUpdated({ verificationStatus: data.verificationStatus });
      }
      setDocsNotice(
        docType === "government_id"
          ? "ID uploaded. Verification is pending admin review."
          : "Additional document uploaded.",
      );
      await loadDocuments();
    } catch {
      setDocsError("Network error while uploading.");
    } finally {
      setUploadingId(false);
      setUploadingExtra(false);
    }
  }

  const idDocs = documents.filter((d) => d.docType === "government_id");
  const extraDocs = documents.filter((d) => d.docType === "additional");

  return (
    <section className="space-y-5 rounded-2xl border border-border bg-white p-6 shadow-2xs">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
            Account settings
          </p>
          <h2 className="mt-1 font-display text-2xl font-semibold text-[#0b1f3a]">
            Security, profile & verification
          </h2>
        </div>
        <span
          className={
            verificationStatus === "verified"
              ? "inline-flex items-center gap-1.5 rounded-full bg-emerald-500/12 px-3 py-1 text-xs font-semibold text-emerald-700"
              : verificationStatus === "pending"
                ? "inline-flex items-center gap-1.5 rounded-full bg-amber-500/12 px-3 py-1 text-xs font-semibold text-amber-800"
                : "inline-flex items-center gap-1.5 rounded-full bg-slate-500/10 px-3 py-1 text-xs font-semibold text-slate-700"
          }
        >
          {verificationStatus === "verified" ? (
            <BadgeCheck className="h-3.5 w-3.5" />
          ) : (
            <ShieldAlert className="h-3.5 w-3.5" />
          )}
          {statusLabel(verificationStatus)}
        </span>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <form
          onSubmit={handleSaveProfile}
          className="rounded-xl border border-border bg-background/40 p-4"
        >
          <div className="mb-3 flex items-center gap-2">
            <UserRound className="h-4 w-4 text-[#f59a1a]" />
            <h3 className="font-display text-base font-semibold text-[#0b1f3a]">
              Edit personal information
            </h3>
          </div>
          <div className="grid gap-3">
            <label className="grid gap-1 text-sm font-medium">
              First name
              <Input
                required
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                className="h-10"
              />
            </label>
            <label className="grid gap-1 text-sm font-medium">
              Middle name (optional)
              <Input
                value={middleName}
                onChange={(e) => setMiddleName(e.target.value)}
                className="h-10"
              />
            </label>
            <label className="grid gap-1 text-sm font-medium">
              Last name
              <Input
                required
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                className="h-10"
              />
            </label>
            <label className="grid gap-1 text-sm font-medium">
              Phone (optional)
              <Input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="h-10"
              />
            </label>
            <label className="grid gap-1 text-sm font-medium">
              Country
              <select
                required
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                className="h-10 rounded-lg border border-input bg-white px-3 text-sm"
              >
                <option value="">Select country</option>
                {COUNTRIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-1 text-sm font-medium">
              Age
              <Input
                required
                type="number"
                min={18}
                max={120}
                value={age}
                onChange={(e) => setAge(e.target.value)}
                className="h-10"
              />
            </label>
          </div>
          {profileError ? (
            <p className="mt-3 text-sm text-red-700">{profileError}</p>
          ) : null}
          {profileNotice ? (
            <p className="mt-3 text-sm text-emerald-700">{profileNotice}</p>
          ) : null}
          <Button
            type="submit"
            disabled={savingProfile}
            className="mt-4 h-10 bg-[#0b1f3a] text-white hover:bg-[#13325c]"
          >
            {savingProfile ? "Saving…" : "Save personal information"}
          </Button>
        </form>

        <form
          onSubmit={handleChangePassword}
          className="rounded-xl border border-border bg-background/40 p-4"
        >
          <div className="mb-3 flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-[#f59a1a]" />
            <h3 className="font-display text-base font-semibold text-[#0b1f3a]">
              Change password
            </h3>
          </div>
          <div className="grid gap-3">
            <label className="grid gap-1 text-sm font-medium">
              Current password
              <Input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="h-10"
              />
            </label>
            <label className="grid gap-1 text-sm font-medium">
              New password
              <Input
                type="password"
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="h-10"
              />
            </label>
            <label className="grid gap-1 text-sm font-medium">
              Confirm new password
              <Input
                type="password"
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="h-10"
              />
            </label>
          </div>
          {passwordError ? (
            <p className="mt-3 text-sm text-red-700">{passwordError}</p>
          ) : null}
          {passwordNotice ? (
            <p className="mt-3 text-sm text-emerald-700">{passwordNotice}</p>
          ) : null}
          <Button
            type="submit"
            disabled={savingPassword}
            className="mt-4 h-10 bg-[#0b1f3a] text-white hover:bg-[#13325c]"
          >
            {savingPassword ? "Updating…" : "Update password"}
          </Button>
        </form>
      </div>

      <div className="rounded-xl border border-border bg-background/40 p-4">
        <div className="mb-3 flex items-center gap-2">
          <IdCard className="h-4 w-4 text-[#f59a1a]" />
          <h3 className="font-display text-base font-semibold text-[#0b1f3a]">
            Verification
          </h3>
        </div>
        <p className="text-sm text-muted-foreground">
          Upload a government-issued ID (driver license or national ID). After
          upload, status becomes <strong>pending</strong> until admin marks it
          verified.
        </p>

        <label className="mt-4 flex cursor-pointer flex-col gap-2 rounded-xl border border-dashed border-[#0b1f3a]/25 bg-white px-4 py-5 text-sm">
          <span className="inline-flex items-center gap-2 font-medium text-[#0b1f3a]">
            <FileUp className="h-4 w-4" />
            Upload government ID (PDF or image)
          </span>
          <input
            type="file"
            accept=".pdf,image/*"
            className="text-sm"
            disabled={uploadingId}
            onChange={(e) => {
              const file = e.target.files?.[0] ?? null;
              void handleUpload("government_id", file);
              e.currentTarget.value = "";
            }}
          />
        </label>

        <label className="mt-3 flex cursor-pointer flex-col gap-2 rounded-xl border border-dashed border-[#0b1f3a]/25 bg-white px-4 py-5 text-sm">
          <span className="inline-flex items-center gap-2 font-medium text-[#0b1f3a]">
            <FileUp className="h-4 w-4" />
            Upload additional documentation (PDF, image, Excel, Word)
          </span>
          <input
            type="file"
            accept=".pdf,.png,.jpg,.jpeg,.webp,.gif,.txt,.csv,.xls,.xlsx,.doc,.docx,image/*,application/pdf"
            className="text-sm"
            disabled={uploadingExtra}
            onChange={(e) => {
              const file = e.target.files?.[0] ?? null;
              void handleUpload("additional", file);
              e.currentTarget.value = "";
            }}
          />
        </label>

        {docsError ? (
          <p className="mt-3 text-sm text-red-700">{docsError}</p>
        ) : null}
        {docsNotice ? (
          <p className="mt-3 text-sm text-emerald-700">{docsNotice}</p>
        ) : null}

        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
              Government ID uploads
            </p>
            <ul className="mt-2 space-y-2">
              {idDocs.length === 0 ? (
                <li className="text-sm text-muted-foreground">No ID uploaded yet.</li>
              ) : (
                idDocs.map((doc) => (
                  <li
                    key={doc.id}
                    className="rounded-lg border bg-white px-3 py-2 text-sm"
                  >
                    <a
                      href={`/api/account/documents/${doc.id}`}
                      className="font-medium text-[#0b1f3a] underline-offset-2 hover:underline"
                    >
                      {doc.fileName}
                    </a>
                    <p className="text-xs text-muted-foreground">
                      {formatBytes(doc.fileSize)}
                    </p>
                  </li>
                ))
              )}
            </ul>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
              Additional documentation
            </p>
            <ul className="mt-2 space-y-2">
              {extraDocs.length === 0 ? (
                <li className="text-sm text-muted-foreground">
                  No additional files uploaded.
                </li>
              ) : (
                extraDocs.map((doc) => (
                  <li
                    key={doc.id}
                    className="rounded-lg border bg-white px-3 py-2 text-sm"
                  >
                    <a
                      href={`/api/account/documents/${doc.id}`}
                      className="font-medium text-[#0b1f3a] underline-offset-2 hover:underline"
                    >
                      {doc.fileName}
                    </a>
                    <p className="text-xs text-muted-foreground">
                      {formatBytes(doc.fileSize)}
                    </p>
                  </li>
                ))
              )}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}

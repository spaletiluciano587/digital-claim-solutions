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

export type AccountSettingsSection =
  | "settings"
  | "profile"
  | "password"
  | "verification";

export function AccountSettingsPanel({
  client,
  onClientUpdated,
  preview,
  section = "settings",
}: {
  client: ClientProfile;
  onClientUpdated: (next: Partial<ClientProfile>) => void;
  preview?: {
    clientId: string;
    canDownloadDocuments: boolean;
  };
  section?: AccountSettingsSection;
}) {
  const isPreview = Boolean(preview);
  const showProfile = section === "settings" || section === "profile";
  const showPassword = section === "settings" || section === "password";
  const showVerification = section === "settings" || section === "verification";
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
      const url = preview
        ? `/api/admin/clients/${preview.clientId}/documents`
        : "/api/account/documents";
      const res = await fetch(url, { cache: "no-store" });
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
    if (!showVerification) return;
    void loadDocuments();
  }, [preview?.clientId, showVerification]);

  function documentHref(docId: string) {
    if (!preview) return `/api/account/documents/${docId}`;
    if (preview.canDownloadDocuments) return `/api/admin/documents/${docId}`;
    return "";
  }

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
          ? "ID uploaded successfully."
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

  const fieldClass =
    "h-10 border-white/15 bg-white/8 text-white placeholder:text-white/35 focus-visible:border-[#f59a1a]/60 focus-visible:ring-[#f59a1a]/30";

  return (
    <section className="space-y-4 rounded-2xl border border-white/10 bg-[#081628]/85 p-6 text-white shadow-[0_18px_40px_rgba(0,0,0,0.28)] backdrop-blur-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-white/50">
            Account settings
          </p>
          <h2 className="mt-1 font-display text-2xl font-semibold text-white">
            {section === "profile"
              ? "Edit personal information"
              : section === "password"
                ? "Change password"
                : section === "verification"
                  ? "Verification"
                  : "Security, profile & verification"}
          </h2>
        </div>
        <span
          className={
            verificationStatus === "verified"
              ? "inline-flex items-center gap-1.5 rounded-full bg-emerald-400/15 px-3 py-1 text-xs font-semibold text-emerald-300"
              : verificationStatus === "pending"
                ? "inline-flex items-center gap-1.5 rounded-full bg-[#f59a1a]/18 px-3 py-1 text-xs font-semibold text-[#f59a1a]"
                : "inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-white/70"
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

      {showProfile || showPassword ? (
      <div
        className={
          showProfile && showPassword ? "grid gap-4 lg:grid-cols-2" : "grid gap-4"
        }
      >
        {showProfile ? (
        <form
          onSubmit={isPreview ? (e) => e.preventDefault() : handleSaveProfile}
          className="rounded-xl border border-white/10 bg-white/5 p-4"
        >
          <div className="mb-3 flex items-center gap-2">
            <UserRound className="h-4 w-4 text-[#f59a1a]" />
            <h3 className="font-display text-base font-semibold text-white">
              Edit personal information
            </h3>
          </div>
          <div className="grid gap-3">
            <label className="grid gap-1 text-sm font-medium text-white/80">
              First name
              <Input
                required
                value={firstName}
                onChange={(e) => setFirstName(e.target.value)}
                disabled={isPreview}
                className={fieldClass}
              />
            </label>
            <label className="grid gap-1 text-sm font-medium text-white/80">
              Middle name (optional)
              <Input
                value={middleName}
                onChange={(e) => setMiddleName(e.target.value)}
                disabled={isPreview}
                className={fieldClass}
              />
            </label>
            <label className="grid gap-1 text-sm font-medium text-white/80">
              Last name
              <Input
                required
                value={lastName}
                onChange={(e) => setLastName(e.target.value)}
                disabled={isPreview}
                className={fieldClass}
              />
            </label>
            <label className="grid gap-1 text-sm font-medium text-white/80">
              Phone (optional)
              <Input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                disabled={isPreview}
                className={fieldClass}
              />
            </label>
            <label className="grid gap-1 text-sm font-medium text-white/80">
              Country
              <select
                required
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                disabled={isPreview}
                className="h-10 rounded-lg border border-white/15 bg-[#0b1f3a] px-3 text-sm text-white disabled:opacity-60"
              >
                <option value="">Select country</option>
                {COUNTRIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-1 text-sm font-medium text-white/80">
              Age
              <Input
                required
                type="number"
                min={18}
                max={120}
                value={age}
                onChange={(e) => setAge(e.target.value)}
                disabled={isPreview}
                className={fieldClass}
              />
            </label>
          </div>
          {profileError ? (
            <p className="mt-3 text-sm text-red-300">{profileError}</p>
          ) : null}
          {profileNotice ? (
            <p className="mt-3 text-sm text-emerald-300">{profileNotice}</p>
          ) : null}
          <Button
            type="submit"
            disabled={savingProfile || isPreview}
            className="mt-4 h-10 bg-[#f59a1a] text-[#1a1205] hover:bg-[#e58e12]"
          >
            {savingProfile ? "Saving…" : "Save personal information"}
          </Button>
        </form>
        ) : null}

        {showPassword ? (
        <form
          onSubmit={isPreview ? (e) => e.preventDefault() : handleChangePassword}
          className="rounded-xl border border-white/10 bg-white/5 p-4"
        >
          <div className="mb-3 flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-[#f59a1a]" />
            <h3 className="font-display text-base font-semibold text-white">
              Change password
            </h3>
          </div>
          <div className="grid gap-3">
            <label className="grid gap-1 text-sm font-medium text-white/80">
              Current password
              <Input
                type="password"
                required={!isPreview}
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                disabled={isPreview}
                className={fieldClass}
              />
            </label>
            <label className="grid gap-1 text-sm font-medium text-white/80">
              New password
              <Input
                type="password"
                required={!isPreview}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                disabled={isPreview}
                className={fieldClass}
              />
            </label>
            <label className="grid gap-1 text-sm font-medium text-white/80">
              Confirm new password
              <Input
                type="password"
                required={!isPreview}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                disabled={isPreview}
                className={fieldClass}
              />
            </label>
          </div>
          {passwordError ? (
            <p className="mt-3 text-sm text-red-300">{passwordError}</p>
          ) : null}
          {passwordNotice ? (
            <p className="mt-3 text-sm text-emerald-300">{passwordNotice}</p>
          ) : null}
          <Button
            type="submit"
            disabled={savingPassword || isPreview}
            className="mt-4 h-10 bg-[#f59a1a] text-[#1a1205] hover:bg-[#e58e12]"
          >
            {savingPassword ? "Updating…" : "Update password"}
          </Button>
        </form>
        ) : null}
      </div>
      ) : null}

      {showVerification ? (
      <div className="rounded-xl border border-white/10 bg-white/5 p-4">
        <div className="mb-3 flex items-center gap-2">
          <IdCard className="h-4 w-4 text-[#f59a1a]" />
          <h3 className="font-display text-base font-semibold text-white">
            Verification
          </h3>
        </div>
        <p className="text-sm text-white/60">
          Upload a government-issued ID (driver license or national ID).
        </p>

        <label className="mt-4 flex cursor-pointer flex-col gap-2 rounded-xl border border-dashed border-white/20 bg-black/20 px-4 py-5 text-sm">
          <span className="inline-flex items-center gap-2 font-medium text-white">
            <FileUp className="h-4 w-4 text-[#f59a1a]" />
            Upload government ID (PDF or image)
          </span>
          <input
            type="file"
            accept=".pdf,image/*"
            className="text-sm text-white/70 file:mr-3 file:rounded-md file:border-0 file:bg-white/10 file:px-3 file:py-1.5 file:text-white"
            disabled={uploadingId || isPreview}
            onChange={(e) => {
              if (isPreview) return;
              const file = e.target.files?.[0] ?? null;
              void handleUpload("government_id", file);
              e.currentTarget.value = "";
            }}
          />
        </label>

        <label className="mt-3 flex cursor-pointer flex-col gap-2 rounded-xl border border-dashed border-white/20 bg-black/20 px-4 py-5 text-sm">
          <span className="inline-flex items-center gap-2 font-medium text-white">
            <FileUp className="h-4 w-4 text-[#f59a1a]" />
            Upload additional documentation (PDF, image, Excel, Word)
          </span>
          <input
            type="file"
            accept=".pdf,.png,.jpg,.jpeg,.webp,.gif,.txt,.csv,.xls,.xlsx,.doc,.docx,image/*,application/pdf"
            className="text-sm text-white/70 file:mr-3 file:rounded-md file:border-0 file:bg-white/10 file:px-3 file:py-1.5 file:text-white"
            disabled={uploadingExtra || isPreview}
            onChange={(e) => {
              if (isPreview) return;
              const file = e.target.files?.[0] ?? null;
              void handleUpload("additional", file);
              e.currentTarget.value = "";
            }}
          />
        </label>

        {docsError ? (
          <p className="mt-3 text-sm text-red-300">{docsError}</p>
        ) : null}
        {docsNotice ? (
          <p className="mt-3 text-sm text-emerald-300">{docsNotice}</p>
        ) : null}

        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-white/50">
              Government ID uploads
            </p>
            <ul className="mt-2 space-y-2">
              {idDocs.length === 0 ? (
                <li className="text-sm text-white/45">No ID uploaded yet.</li>
              ) : (
                idDocs.map((doc) => {
                  const href = documentHref(doc.id);
                  return (
                    <li
                      key={doc.id}
                      className="rounded-lg border border-white/10 bg-black/25 px-3 py-2 text-sm"
                    >
                      {href ? (
                        <a
                          href={href}
                          className="font-medium text-[#f59a1a] underline-offset-2 hover:underline"
                        >
                          {doc.fileName}
                        </a>
                      ) : (
                        <p className="font-medium text-white">{doc.fileName}</p>
                      )}
                      <p className="text-xs text-white/45">
                        {formatBytes(doc.fileSize)}
                      </p>
                    </li>
                  );
                })
              )}
            </ul>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.12em] text-white/50">
              Additional documentation
            </p>
            <ul className="mt-2 space-y-2">
              {extraDocs.length === 0 ? (
                <li className="text-sm text-white/45">
                  No additional files uploaded.
                </li>
              ) : (
                extraDocs.map((doc) => {
                  const href = documentHref(doc.id);
                  return (
                    <li
                      key={doc.id}
                      className="rounded-lg border border-white/10 bg-black/25 px-3 py-2 text-sm"
                    >
                      {href ? (
                        <a
                          href={href}
                          className="font-medium text-[#f59a1a] underline-offset-2 hover:underline"
                        >
                          {doc.fileName}
                        </a>
                      ) : (
                        <p className="font-medium text-white">{doc.fileName}</p>
                      )}
                      <p className="text-xs text-white/45">
                        {formatBytes(doc.fileSize)}
                      </p>
                    </li>
                  );
                })
              )}
            </ul>
          </div>
        </div>
      </div>
      ) : null}
    </section>
  );
}

import { useQuery } from "@tanstack/react-query";
import { AlertTriangle } from "lucide-react";
import { useState, type FormEvent, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { api, apiList } from "@/lib/api";
import { useWorkspace } from "@/contexts/workspace";
import { useTeamMembers } from "@/lib/team-api";
import {
  companyFieldsSchema,
  contactFieldsSchema,
  findDuplicates,
  toContactBody,
  allCompanyOptions,
  type Company,
  type CompanyFields,
  type Contact,
  type ContactFields,
} from "@/lib/crm";

type Errors = Record<string, string | undefined>;

function Field({ id, label, required, error, children }: { id: string; label: string; required?: boolean; error?: string | undefined; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>
        {label}
        {required ? <span className="text-destructive"> *</span> : <span className="font-normal text-muted-foreground"> (optional)</span>}
      </Label>
      {children}
      {error ? <p id={`${id}-error`} role="alert" className="text-sm text-destructive">{error}</p> : null}
    </div>
  );
}

function validate<T>(schema: { safeParse: (v: unknown) => { success: boolean; error?: { issues: { path: PropertyKey[]; message: string }[] } } }, values: T): Errors {
  const r = schema.safeParse(values);
  const next: Errors = {};
  if (!r.success && r.error) for (const i of r.error.issues) { const k = String(i.path[0]); if (!next[k]) next[k] = i.message; }
  return next;
}

function useFormState<T extends Record<string, string | undefined>>(initial: T) {
  const [values, setValues] = useState<T>(initial);
  const [errors, setErrors] = useState<Errors>({});
  const set = (key: keyof T, value: string) => {
    setValues((v) => ({ ...v, [key]: value }));
    setErrors((e) => ({ ...e, [key as string]: undefined }));
  };
  return { values, errors, setErrors, set };
}

function Actions({ submitting, submitLabel, onCancel }: { submitting: boolean; submitLabel: string; onCancel?: (() => void) | undefined }) {
  return (
    <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
      {onCancel ? <Button type="button" variant="secondary" onClick={onCancel} disabled={submitting}>Cancel</Button> : null}
      <Button type="submit" disabled={submitting}>{submitting ? "Saving…" : submitLabel}</Button>
    </div>
  );
}

/** Companies in the current workspace, for selectors. Shares the cache with the list so new companies show up immediately. */
export function useCompanyOptions(enabled = true) {
  return useQuery({
    queryKey: ["companies", "options"],
    queryFn: allCompanyOptions,
    enabled,
    staleTime: 30_000,
  });
}

export const EMPTY_CONTACT: ContactFields = { name: "", email: "", phone: "", title: "", companyId: "", notes: "" };

type ContactFormProps = {
  initial: ContactFields;
  selfId?: string;
  submitting: boolean;
  submitLabel: string;
  serverErrors?: Record<string, string>;
  onSubmit: (values: ContactFields) => void;
  onCancel?: (() => void) | undefined;
};

export function ContactForm({ initial, selfId, submitting, submitLabel, serverErrors = {}, onSubmit, onCancel }: ContactFormProps) {
  const { values, errors, setErrors, set } = useFormState(initial);
  const [duplicates, setDuplicates] = useState<Contact[] | null>(null);
  const [checking, setChecking] = useState(false);
  const companies = useCompanyOptions();
  const selectedCompany = useCompany(values.companyId);
  const options = companies.data ?? [];
  const knownOptions = selectedCompany.data && !options.some((c) => c.id === selectedCompany.data?.id) ? [...options, selectedCompany.data] : options;
  const shown = { ...serverErrors, ...errors } as Errors;
  const NONE = "none";

  async function submit(e: FormEvent) {
    e.preventDefault();
    const next = validate(contactFieldsSchema, values);
    setErrors(next);
    if (Object.keys(next).length) return;
    if (duplicates) return onSubmit(values); // user saw the warning and chose to continue
    const body = toContactBody(values);
    const probe = body.email ?? body.phone;
    if (probe) {
      setChecking(true);
      try {
        const found = await apiList<Contact>("/contacts", { q: probe, limit: 10 });
        const dups = findDuplicates(body, found.data, selfId);
        if (dups.length) return setDuplicates(dups);
      } catch {
        /* duplicate check is advisory; the save still goes through */
      } finally {
        setChecking(false);
      }
    }
    onSubmit(values);
  }

  const aria = (k: string) => (shown[k] ? { "aria-invalid": true as const, "aria-describedby": `contact-${k}-error` } : {});
  const change = (k: keyof ContactFields, v: string) => {
    set(k, v);
    if (k === "email" || k === "phone" || k === "name") setDuplicates(null);
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      <Field id="contact-name" label="Full name" required error={shown["name"]}>
        <Input id="contact-name" value={values.name} onChange={(e) => change("name", e.target.value)} autoComplete="off" {...aria("name")} />
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field id="contact-email" label="Email" error={shown["email"]}>
          <Input id="contact-email" type="email" value={values.email} onChange={(e) => change("email", e.target.value)} {...aria("email")} />
        </Field>
        <Field id="contact-phone" label="Phone" error={shown["phone"]}>
          <Input id="contact-phone" type="tel" value={values.phone} onChange={(e) => change("phone", e.target.value)} {...aria("phone")} />
        </Field>
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field id="contact-companyId" label="Company" error={shown["companyId"]}>
          <Select value={values.companyId || NONE} onValueChange={(v) => set("companyId", v === NONE ? "" : v)}>
            <SelectTrigger id="contact-companyId"><SelectValue placeholder={companies.isLoading ? "Loading…" : "No company"} /></SelectTrigger>
            <SelectContent>
              <SelectItem value={NONE}>No company</SelectItem>
              {knownOptions.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
            </SelectContent>
          </Select>
          {companies.isError ? <p className="text-sm text-muted-foreground">Companies couldn't load. You can link one later.</p> : null}
        </Field>
        <Field id="contact-title" label="Job title" error={shown["title"]}>
          <Input id="contact-title" value={values.title} onChange={(e) => set("title", e.target.value)} {...aria("title")} />
        </Field>
      </div>
      <Field id="contact-notes" label="Notes" error={shown["notes"]}>
        <Textarea id="contact-notes" rows={4} value={values.notes} onChange={(e) => set("notes", e.target.value)} {...aria("notes")} />
      </Field>

      {duplicates ? (
        <div role="alert" className="flex gap-3 rounded-xl border border-warning/40 bg-warning/10 p-4 text-sm text-foreground">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" />
          <div>
            <p className="font-medium">This may be a duplicate</p>
            <p className="text-muted-foreground">
              Already in your workspace: {duplicates.map((d) => d.name + (d.email ? ` (${d.email})` : "")).join(", ")}. Save again to keep both.
            </p>
          </div>
        </div>
      ) : null}

      <OwnerField value={values.assignedTo} onChange={(v) => set("assignedTo", v)} />
      <Actions submitting={submitting || checking} submitLabel={duplicates ? "Save anyway" : submitLabel} onCancel={onCancel} />
    </form>
  );
}

export const EMPTY_COMPANY: CompanyFields = { name: "", website: "", industry: "", phone: "", notes: "" };

type CompanyFormProps = {
  initial: CompanyFields;
  submitting: boolean;
  submitLabel: string;
  serverErrors?: Record<string, string>;
  onSubmit: (values: CompanyFields) => void;
  onCancel?: (() => void) | undefined;
};

export function CompanyForm({ initial, submitting, submitLabel, serverErrors = {}, onSubmit, onCancel }: CompanyFormProps) {
  const { values, errors, setErrors, set } = useFormState(initial);
  const shown = { ...serverErrors, ...errors } as Errors;

  function submit(e: FormEvent) {
    e.preventDefault();
    const next = validate(companyFieldsSchema, values);
    setErrors(next);
    if (!Object.keys(next).length) onSubmit(values);
  }
  const aria = (k: string) => (shown[k] ? { "aria-invalid": true as const, "aria-describedby": `company-${k}-error` } : {});

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      <Field id="company-name" label="Company name" required error={shown["name"]}>
        <Input id="company-name" value={values.name} onChange={(e) => set("name", e.target.value)} autoComplete="off" {...aria("name")} />
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field id="company-website" label="Website" error={shown["website"]}>
          <Input id="company-website" inputMode="url" placeholder="acme.com" value={values.website} onChange={(e) => set("website", e.target.value)} {...aria("website")} />
        </Field>
        <Field id="company-phone" label="Business phone" error={shown["phone"]}>
          <Input id="company-phone" type="tel" value={values.phone} onChange={(e) => set("phone", e.target.value)} {...aria("phone")} />
        </Field>
      </div>
      <Field id="company-industry" label="Industry" error={shown["industry"]}>
        <Input id="company-industry" placeholder="e.g. Logistics" value={values.industry} onChange={(e) => set("industry", e.target.value)} {...aria("industry")} />
      </Field>
      <Field id="company-notes" label="Notes" error={shown["notes"]}>
        <Textarea id="company-notes" rows={4} value={values.notes} onChange={(e) => set("notes", e.target.value)} {...aria("notes")} />
      </Field>
      <OwnerField value={values.assignedTo} onChange={(v) => set("assignedTo", v)} />
      <Actions submitting={submitting} submitLabel={submitLabel} onCancel={onCancel} />
    </form>
  );
}

/** Fetch a single company by id (used for name lookups beyond the first 100). */
export function useCompany(id: string | null | undefined) {
  return useQuery({
    queryKey: ["company", id],
    queryFn: () => api<Company>(`/companies/${id}`),
    enabled: Boolean(id),
  });
}

function OwnerField({ value, onChange }: { value: string | undefined; onChange: (id: string) => void }) {
  const { user, can } = useWorkspace();
  const team = useTeamMembers(can("team.view"));
  if (!can("team.view")) return null;
  const members = team.data?.filter((m) => m.status === "active") ?? [];
  return (
    <Field id="record-owner" label="Owner">
      <Select value={value === undefined ? user.id : value || "unassigned"} onValueChange={(id) => onChange(id === "unassigned" ? "" : id)}>
        <SelectTrigger id="record-owner"><SelectValue placeholder="Choose owner" /></SelectTrigger>
        <SelectContent>
          <SelectItem value="unassigned">Unassigned</SelectItem>
          {members.some((m) => m.id === user.id) ? null : <SelectItem value={user.id}>You</SelectItem>}
          {members.map((m) => <SelectItem key={m.id} value={m.id}>{m.name}</SelectItem>)}
        </SelectContent>
      </Select>
      {team.isError ? <p className="text-sm text-muted-foreground">Team couldn't load. The current owner will be kept.</p> : null}
    </Field>
  );
}

import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { StatusIndicator } from "@/components/app/status-indicator";
import {
  LEAD_SOURCE_LABEL,
  LEAD_SOURCES,
  LEAD_STATUS_INFO,
  LEAD_STATUSES,
  leadFieldsSchema,
  type LeadAssignee,
  type LeadSource,
  type LeadStatus,
} from "@/lib/leads";

export type LeadFormValues = {
  name: string;
  email: string;
  phone: string;
  company_name: string;
  inquiry: string;
  notes: string;
  status: LeadStatus;
  source: LeadSource;
  source_detail: string;
  next_follow_up_at: string; // datetime-local value
  assigned_to: string; // "" = unassigned
  follow_up_note: string;
};

export const EMPTY_LEAD_FORM: LeadFormValues = {
  name: "",
  email: "",
  phone: "",
  company_name: "",
  inquiry: "",
  notes: "",
  status: "new",
  source: "manual",
  source_detail: "",
  next_follow_up_at: "",
  assigned_to: "",
  follow_up_note: "",
};

export function toLocalInput(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function fromLocalInput(v: string): string | null {
  if (!v) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

type Errors = Partial<Record<keyof LeadFormValues, string>>;

export function validateLeadForm(v: LeadFormValues): Errors {
  const result = leadFieldsSchema.safeParse({ ...v, next_follow_up_at: fromLocalInput(v.next_follow_up_at) });
  const errors: Errors = {};
  if (v.next_follow_up_at && !fromLocalInput(v.next_follow_up_at)) errors.next_follow_up_at = "Enter a valid date and time.";
  if (v.follow_up_note.length > 1000) errors.follow_up_note = "Notes must be 1000 characters or fewer.";
  if (!result.success) {
    for (const issue of result.error.issues) {
      const key = issue.path[0] as keyof LeadFormValues;
      if (key && !errors[key]) errors[key] = issue.message;
    }
  }
  return errors;
}

type Props = {
  initial: LeadFormValues;
  mode: "create" | "edit";
  canAssign: boolean;
  assignees: LeadAssignee[];
  submitting: boolean;
  submitLabel: string;
  onSubmit: (values: LeadFormValues) => void;
  onCancel?: () => void;
};

function Field({
  id,
  label,
  required,
  error,
  hint,
  children,
}: {
  id: string;
  label: string;
  required?: boolean;
  error?: string | undefined;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>
        {label}
        {required ? <span className="text-destructive"> *</span> : <span className="font-normal text-muted-foreground"> (optional)</span>}
      </Label>
      {children}
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : hint ? (
        <p className="text-sm text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
}

export function LeadForm({ initial, mode, canAssign, assignees, submitting, submitLabel, onSubmit, onCancel }: Props) {
  const [values, setValues] = useState<LeadFormValues>(initial);
  const [errors, setErrors] = useState<Errors>({});

  function set<K extends keyof LeadFormValues>(key: K, value: LeadFormValues[K]) {
    setValues((v) => ({ ...v, [key]: value }));
    if (errors[key]) setErrors((e) => ({ ...e, [key]: undefined }));
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    const next = validateLeadForm(values);
    setErrors(next);
    if (Object.values(next).some(Boolean)) {
      const first = Object.keys(next).find((k) => next[k as keyof Errors]);
      if (first) document.getElementById(`lead-${first}`)?.focus();
      return;
    }
    onSubmit(values);
  }

  const aria = (key: keyof LeadFormValues) =>
    errors[key] ? { "aria-invalid": true as const, "aria-describedby": `lead-${key}-error` } : {};

  const activeAssignees = assignees.filter((a) => a.status === "active");

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      <Field id="lead-name" label="Name" required error={errors.name}>
        <Input id="lead-name" value={values.name} onChange={(e) => set("name", e.target.value)} autoComplete="off" {...aria("name")} />
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field id="lead-email" label="Email" error={errors.email}>
          <Input id="lead-email" type="email" value={values.email} onChange={(e) => set("email", e.target.value)} {...aria("email")} />
        </Field>
        <Field id="lead-phone" label="Phone" error={errors.phone}>
          <Input id="lead-phone" type="tel" value={values.phone} onChange={(e) => set("phone", e.target.value)} {...aria("phone")} />
        </Field>
      </div>
      <Field id="lead-company_name" label="Company name" error={errors.company_name}>
        <Input id="lead-company_name" value={values.company_name} onChange={(e) => set("company_name", e.target.value)} {...aria("company_name")} />
      </Field>
      <Field
        id="lead-inquiry"
        label="Inquiry"
        error={errors.inquiry}
        hint="What they asked about. Add an email, phone or inquiry so the team can follow up."
      >
        <Textarea id="lead-inquiry" rows={3} value={values.inquiry} onChange={(e) => set("inquiry", e.target.value)} {...aria("inquiry")} />
      </Field>

      <div className="grid gap-5 sm:grid-cols-2">
        <Field id="lead-status" label="Status" required>
          <Select value={values.status} onValueChange={(v) => set("status", v as LeadStatus)}>
            <SelectTrigger id="lead-status">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {LEAD_STATUSES.map((s) => (
                <SelectItem key={s} value={s}>
                  <StatusIndicator tone={LEAD_STATUS_INFO[s].tone} label={LEAD_STATUS_INFO[s].label} />
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field id="lead-source" label="Source" required>
          <Select value={values.source} onValueChange={(v) => set("source", v as LeadSource)}>
            <SelectTrigger id="lead-source">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {LEAD_SOURCES.map((s) => (
                <SelectItem key={s} value={s}>
                  {LEAD_SOURCE_LABEL[s]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      </div>
      <Field id="lead-source_detail" label="Source detail" error={errors.source_detail} hint="Campaign, referrer or page, if known.">
        <Input id="lead-source_detail" value={values.source_detail} onChange={(e) => set("source_detail", e.target.value)} {...aria("source_detail")} />
      </Field>

      {mode === "create" && canAssign ? (
        <Field id="lead-assigned_to" label="Assign to">
          <Select value={values.assigned_to || "none"} onValueChange={(v) => set("assigned_to", v === "none" ? "" : v)}>
            <SelectTrigger id="lead-assigned_to">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">Unassigned</SelectItem>
              {activeAssignees.map((a) => (
                <SelectItem key={a.user_id} value={a.user_id}>
                  {a.full_name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      ) : null}

      <Field id="lead-notes" label="Notes" error={errors.notes}>
        <Textarea id="lead-notes" rows={3} value={values.notes} onChange={(e) => set("notes", e.target.value)} {...aria("notes")} />
      </Field>

      <Field id="lead-next_follow_up_at" label="Next follow-up" error={errors.next_follow_up_at}>
        <Input
          id="lead-next_follow_up_at"
          type="datetime-local"
          value={values.next_follow_up_at}
          onChange={(e) => set("next_follow_up_at", e.target.value)}
          {...aria("next_follow_up_at")}
        />
      </Field>
      {mode === "create" ? (
        <Field id="lead-follow_up_note" label="Follow-up note" error={errors.follow_up_note}>
          <Textarea
            id="lead-follow_up_note"
            rows={2}
            value={values.follow_up_note}
            onChange={(e) => set("follow_up_note", e.target.value)}
            {...aria("follow_up_note")}
          />
        </Field>
      ) : null}

      <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
        {onCancel ? (
          <Button type="button" variant="secondary" onClick={onCancel} disabled={submitting}>
            Cancel
          </Button>
        ) : null}
        <Button type="submit" disabled={submitting}>
          {submitting ? "Saving…" : submitLabel}
        </Button>
      </div>
    </form>
  );
}

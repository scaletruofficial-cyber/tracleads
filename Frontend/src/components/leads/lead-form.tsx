import { useState, type FormEvent } from "react";

import { StatusIndicator } from "@/components/app/status-indicator";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { LEAD_SOURCES, LEAD_STATUS_INFO, LEAD_STATUSES, leadFieldsSchema, sourceLabel, type LeadStatus, type TeamMember } from "@/lib/leads";

export type LeadFormValues = {
  name: string;
  email: string;
  phone: string;
  company: string;
  source: string;
  status: LeadStatus;
  value: string;
  notes: string;
  assignedTo: string; // "" = me (default)
};

export const EMPTY_LEAD_FORM: LeadFormValues = {
  name: "",
  email: "",
  phone: "",
  company: "",
  source: "manual",
  status: "new",
  value: "",
  notes: "",
  assignedTo: "",
};

type Errors = Partial<Record<keyof LeadFormValues, string>>;

type Props = {
  initial: LeadFormValues;
  mode: "create" | "edit";
  assignees: TeamMember[];
  submitting: boolean;
  submitLabel: string;
  /** Field errors returned by the API (400 VALIDATION_ERROR). */
  serverErrors?: Record<string, string>;
  onSubmit: (values: LeadFormValues) => void;
  onCancel?: () => void;
};

function Field({ id, label, required, error, children }: { id: string; label: string; required?: boolean; error?: string | undefined; children: React.ReactNode }) {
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

export function LeadForm({ initial, mode, assignees, submitting, submitLabel, serverErrors = {}, onSubmit, onCancel }: Props) {
  const [values, setValues] = useState<LeadFormValues>(initial);
  const [errors, setErrors] = useState<Errors>({});
  const shown: Errors = { ...(serverErrors as Errors), ...errors };

  function set<K extends keyof LeadFormValues>(key: K, value: LeadFormValues[K]) {
    setValues((v) => ({ ...v, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    const result = leadFieldsSchema.safeParse(values);
    const next: Errors = {};
    if (!result.success) {
      for (const issue of result.error.issues) {
        const key = issue.path[0] as keyof LeadFormValues;
        if (key && !next[key]) next[key] = issue.message;
      }
    }
    setErrors(next);
    if (Object.keys(next).length) return;
    onSubmit(values);
  }

  const aria = (key: keyof LeadFormValues) => (shown[key] ? { "aria-invalid": true as const, "aria-describedby": `lead-${key}-error` } : {});

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      <Field id="lead-name" label="Name" required error={shown.name}>
        <Input id="lead-name" value={values.name} onChange={(e) => set("name", e.target.value)} autoComplete="off" {...aria("name")} />
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field id="lead-email" label="Email" error={shown.email}>
          <Input id="lead-email" type="email" value={values.email} onChange={(e) => set("email", e.target.value)} {...aria("email")} />
        </Field>
        <Field id="lead-phone" label="Phone" error={shown.phone}>
          <Input id="lead-phone" type="tel" value={values.phone} onChange={(e) => set("phone", e.target.value)} {...aria("phone")} />
        </Field>
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field id="lead-company" label="Company" error={shown.company}>
          <Input id="lead-company" value={values.company} onChange={(e) => set("company", e.target.value)} {...aria("company")} />
        </Field>
        <Field id="lead-value" label="Value (₦)" error={shown.value}>
          <Input id="lead-value" inputMode="decimal" value={values.value} onChange={(e) => set("value", e.target.value)} {...aria("value")} />
        </Field>
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field id="lead-status" label="Status" required error={shown.status}>
          <Select value={values.status} onValueChange={(v) => set("status", v as LeadStatus)}>
            <SelectTrigger id="lead-status"><SelectValue /></SelectTrigger>
            <SelectContent>
              {LEAD_STATUSES.map((s) => (
                <SelectItem key={s} value={s}>
                  <StatusIndicator tone={LEAD_STATUS_INFO[s].tone} label={LEAD_STATUS_INFO[s].label} />
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field id="lead-source" label="Source" error={shown.source}>
          <Select value={values.source || "manual"} onValueChange={(v) => set("source", v)}>
            <SelectTrigger id="lead-source"><SelectValue /></SelectTrigger>
            <SelectContent>
              {(LEAD_SOURCES as readonly string[]).concat(LEAD_SOURCES.includes(values.source as never) || !values.source ? [] : [values.source]).map((s) => (
                <SelectItem key={s} value={s}>{sourceLabel(s)}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      </div>

      {mode === "create" && assignees.length ? (
        <Field id="lead-assignedTo" label="Assign to" error={shown.assignedTo}>
          <Select value={values.assignedTo || "me"} onValueChange={(v) => set("assignedTo", v === "me" ? "" : v)}>
            <SelectTrigger id="lead-assignedTo"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="me">Me</SelectItem>
              {assignees.filter((a) => a.status === "active").map((a) => (
                <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      ) : null}

      <Field id="lead-notes" label="Notes" error={shown.notes}>
        <Textarea id="lead-notes" rows={4} value={values.notes} onChange={(e) => set("notes", e.target.value)} {...aria("notes")} />
      </Field>

      <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
        {onCancel ? <Button type="button" variant="secondary" onClick={onCancel} disabled={submitting}>Cancel</Button> : null}
        <Button type="submit" disabled={submitting}>{submitting ? "Saving…" : submitLabel}</Button>
      </div>
    </form>
  );
}

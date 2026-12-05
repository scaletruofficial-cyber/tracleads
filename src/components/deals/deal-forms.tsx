import { useQuery } from "@tanstack/react-query";
import { useState, type FormEvent, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useCompanyOptions } from "@/components/crm/crm-forms";
import { useWorkspace } from "@/contexts/workspace";
import { apiList } from "@/lib/api";
import { type Contact } from "@/lib/crm";
import { DEAL_STAGE_LABELS, DEAL_STAGES, dealFieldsSchema, type DealFields, type DealStage } from "@/lib/deals";
import { useTeamMembers } from "@/lib/team-api";

type Errors = Record<string, string | undefined>;
type DealFormProps = {
  initial: DealFields;
  submitting: boolean;
  submitLabel: string;
  serverErrors?: Record<string, string>;
  canAssign: boolean;
  onSubmit: (values: DealFields) => void;
  onCancel?: (() => void) | undefined;
};

const NONE = "none";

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

async function loadContactOptions(): Promise<Contact[]> {
  const contacts: Contact[] = [];
  let page = 1;
  while (true) {
    const result = await apiList<Contact>("/contacts", { page, limit: 100, sort: "name" });
    contacts.push(...result.data);
    if (contacts.length >= result.meta.total || result.data.length === 0) return contacts;
    page += 1;
  }
}

export function useDealContactOptions(enabled = true) {
  return useQuery({
    queryKey: ["contacts", "deal-options"],
    queryFn: loadContactOptions,
    enabled,
    staleTime: 30_000,
  });
}

export function DealForm({ initial, submitting, submitLabel, serverErrors = {}, canAssign, onSubmit, onCancel }: DealFormProps) {
  const { user } = useWorkspace();
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<Errors>({});
  const contacts = useDealContactOptions();
  const companies = useCompanyOptions();
  const team = useTeamMembers(canAssign);
  const shown = { ...serverErrors, ...errors } as Errors;
  const selectedContact = contacts.data?.find((contact) => contact.id === values.contactId);
  const linkedCompany = selectedContact?.companyId
    ? companies.data?.find((company) => company.id === selectedContact.companyId)
    : undefined;
  const chosenCompany = companies.data?.find((company) => company.id === values.companyId);

  const set = (key: keyof DealFields, value: string) => {
    setValues((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
  };
  const aria = (key: keyof DealFields) => shown[key] ? { "aria-invalid": true as const, "aria-describedby": `deal-${key}-error` } : {};

  function submit(event: FormEvent) {
    event.preventDefault();
    const result = dealFieldsSchema.safeParse(values);
    if (!result.success) {
      const next: Errors = {};
      for (const issue of result.error.issues) {
        const key = String(issue.path[0]);
        if (!next[key]) next[key] = issue.message;
      }
      setErrors(next);
      return;
    }
    onSubmit(result.data);
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      <Field id="deal-title" label="Deal name" required error={shown["title"]}>
        <Input id="deal-title" value={values.title} onChange={(event) => set("title", event.target.value)} autoComplete="off" {...aria("title")} />
      </Field>

      <div className="grid gap-5 sm:grid-cols-2">
        <Field id="deal-value" label="Value" required error={shown["value"]}>
          <Input id="deal-value" type="number" min="0" step="any" inputMode="decimal" value={values.value} onChange={(event) => set("value", event.target.value)} {...aria("value")} />
        </Field>
        <Field id="deal-currency" label="Currency" required error={shown["currency"]}>
          <Input id="deal-currency" maxLength={3} autoCapitalize="characters" value={values.currency} onChange={(event) => set("currency", event.target.value.toUpperCase())} {...aria("currency")} />
        </Field>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <Field id="deal-stage" label="Stage" required error={shown["stage"]}>
          <Select value={values.stage} onValueChange={(value) => set("stage", value as DealStage)}>
            <SelectTrigger id="deal-stage" aria-label="Deal stage"><SelectValue /></SelectTrigger>
            <SelectContent>{DEAL_STAGES.map((stage) => <SelectItem key={stage} value={stage}>{DEAL_STAGE_LABELS[stage]}</SelectItem>)}</SelectContent>
          </Select>
        </Field>
        <Field id="deal-close-date" label="Expected close date" error={shown["expectedCloseDate"]}>
          <Input id="deal-close-date" type="date" value={values.expectedCloseDate} onChange={(event) => set("expectedCloseDate", event.target.value)} {...aria("expectedCloseDate")} />
        </Field>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <Field id="deal-contact" label="Primary contact" error={shown["contactId"]}>
          <Select value={values.contactId || NONE} onValueChange={(value) => set("contactId", value === NONE ? "" : value)}>
            <SelectTrigger id="deal-contact"><SelectValue placeholder={contacts.isLoading ? "Loading contacts…" : "No contact"} /></SelectTrigger>
            <SelectContent>
              <SelectItem value={NONE}>No contact</SelectItem>
              {(contacts.data ?? []).map((contact) => <SelectItem key={contact.id} value={contact.id}>{contact.name}</SelectItem>)}
            </SelectContent>
          </Select>
          {contacts.isError ? <p className="text-sm text-muted-foreground">Contacts couldn't load. Try again before selecting a contact.</p> : null}
        </Field>
        <Field id="deal-company" label="Company" error={shown["companyId"]}>
          <Select value={values.companyId || NONE} onValueChange={(value) => set("companyId", value === NONE ? "" : value)}>
            <SelectTrigger id="deal-company"><SelectValue placeholder={companies.isLoading ? "Loading companies…" : "No company"} /></SelectTrigger>
            <SelectContent>
              <SelectItem value={NONE}>No company</SelectItem>
              {(companies.data ?? []).map((company) => <SelectItem key={company.id} value={company.id}>{company.name}</SelectItem>)}
            </SelectContent>
          </Select>
          {companies.isError ? <p className="text-sm text-muted-foreground">Companies couldn't load. Try again before selecting a company.</p> : null}
        </Field>
      </div>

      {linkedCompany ? (
        <p className="rounded-lg border border-border bg-muted/30 px-3 py-2 text-sm text-muted-foreground">
          {values.companyId && values.companyId !== linkedCompany.id
            ? `${selectedContact?.name} is linked to ${linkedCompany.name}; this deal remains linked to ${chosenCompany?.name ?? "the selected company"}.`
            : `${selectedContact?.name} is linked to ${linkedCompany.name}.`}
        </p>
      ) : null}

      {canAssign ? (
        <Field id="deal-owner" label="Owner" error={shown["assignedTo"]}>
          <Select value={values.assignedTo || NONE} onValueChange={(value) => set("assignedTo", value === NONE ? "" : value)}>
            <SelectTrigger id="deal-owner"><SelectValue placeholder="Choose owner" /></SelectTrigger>
            <SelectContent>
              <SelectItem value={NONE}>Unassigned</SelectItem>
              {values.assignedTo && !team.data?.some((member) => member.id === values.assignedTo) ? <SelectItem value={values.assignedTo}>Current owner</SelectItem> : null}
              {team.data?.some((member) => member.id === user.id) ? null : <SelectItem value={user.id}>You</SelectItem>}
              {(team.data ?? []).filter((member) => member.status === "active").map((member) => <SelectItem key={member.id} value={member.id}>{member.name}</SelectItem>)}
            </SelectContent>
          </Select>
          {team.isError ? <p className="text-sm text-muted-foreground">Team members couldn't load; your current selection is preserved.</p> : null}
        </Field>
      ) : null}

      <Field id="deal-notes" label="Notes" error={shown["notes"]}>
        <Textarea id="deal-notes" rows={4} value={values.notes} onChange={(event) => set("notes", event.target.value)} {...aria("notes")} />
      </Field>

      <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
        {onCancel ? <Button type="button" variant="secondary" onClick={onCancel} disabled={submitting}>Cancel</Button> : null}
        <Button type="submit" disabled={submitting}>{submitting ? "Saving…" : submitLabel}</Button>
      </div>
    </form>
  );
}
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";

import { ContactForm, EMPTY_CONTACT } from "@/components/crm/crm-forms";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { api, errorMessage, fieldErrors } from "@/lib/api";
import { toContactBody, type Contact, type ContactFields } from "@/lib/crm";

export function AddContactSheet({ open, onOpenChange, companyId }: { open: boolean; onOpenChange: (o: boolean) => void; companyId?: string }) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({});
  const mutation = useMutation({
    mutationFn: (v: ContactFields) => api<Contact>("/contacts", { method: "POST", body: toContactBody(v) }),
    onSuccess: async (contact) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["contacts"] }),
        queryClient.invalidateQueries({ queryKey: ["companies"] }),
        queryClient.invalidateQueries({ queryKey: ["company"] }),
        queryClient.invalidateQueries({ queryKey: ["company-contacts"] }),
      ]);
      toast.success("Contact added");
      onOpenChange(false);
      if (!companyId) void navigate({ to: "/contacts/$contactId", params: { contactId: contact.id } });
    },
    onError: (err) => {
      setServerErrors(fieldErrors(err));
      toast.error(errorMessage(err));
    },
  });
  return (
    <Sheet open={open} onOpenChange={(o) => !mutation.isPending && onOpenChange(o)}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
        <SheetHeader className="mb-6">
          <SheetTitle>Add contact</SheetTitle>
          <SheetDescription>Only the name is required. Add an email or phone so your team can reach them.</SheetDescription>
        </SheetHeader>
        {open ? (
          <ContactForm
            initial={{ ...EMPTY_CONTACT, companyId: companyId ?? "" }}
            submitting={mutation.isPending}
            submitLabel="Add contact"
            serverErrors={serverErrors}
            onSubmit={(v) => mutation.mutate(v)}
            onCancel={() => onOpenChange(false)}
          />
        ) : null}
      </SheetContent>
    </Sheet>
  );
}

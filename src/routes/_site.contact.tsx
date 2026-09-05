import { createFileRoute } from "@tanstack/react-router";
import { Mail, MessageSquare, Phone } from "lucide-react";

import { Section, SectionIntro } from "@/components/site/section";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

const title = "Contact Tracleads — Book a demo";
const description =
  "Talk to the Tracleads team about your business, book a demo or ask how the workspace could fit your sales process.";

export const Route = createFileRoute("/_site/contact")({
  head: () => ({
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ContactPage,
});

function ContactPage() {
  return (
    <Section>
      <div className="grid gap-12 lg:grid-cols-[0.8fr_1.2fr] lg:gap-20">
        <div>
          <SectionIntro
            align="left"
            eyebrow="Contact"
            title="Let's talk about how your team works"
            description="Book a demo, ask a question or tell us where your current process feels harder than it should."
          />
          <div className="mt-8 space-y-4">
            <div className="flex gap-3">
              <Mail className="mt-1 size-5 text-primary" />
              <div><p className="text-label text-foreground">Get in touch</p><p className="text-sm text-muted-foreground">Send the form and the Tracleads team will follow up.</p></div>
            </div>
            <div className="flex gap-3">
              <Phone className="mt-1 size-5 text-primary" />
              <div><p className="text-label text-foreground">Demo conversations</p><p className="text-sm text-muted-foreground">Tell us a time that works for you.</p></div>
            </div>
            <div className="flex gap-3">
              <MessageSquare className="mt-1 size-5 text-primary" />
              <div><p className="text-label text-foreground">Built by Scaletru</p><p className="text-sm text-muted-foreground">Tracleads is made for growing businesses.</p></div>
            </div>
          </div>
        </div>

        <form className="rounded-2xl border border-border bg-card p-6 shadow-soft sm:p-8" onSubmit={(event) => event.preventDefault()}>
          <div className="grid gap-5 sm:grid-cols-2">
            <div className="space-y-2"><Label htmlFor="contact-name">Name</Label><Input id="contact-name" placeholder="Your name" autoComplete="name" /></div>
            <div className="space-y-2"><Label htmlFor="contact-business">Business</Label><Input id="contact-business" placeholder="Business name" autoComplete="organization" /></div>
            <div className="space-y-2"><Label htmlFor="contact-email">Email</Label><Input id="contact-email" type="email" placeholder="you@company.com" autoComplete="email" /></div>
            <div className="space-y-2"><Label htmlFor="contact-phone">Phone</Label><Input id="contact-phone" type="tel" placeholder="Optional" autoComplete="tel" /></div>
          </div>
          <div className="mt-5 space-y-2"><Label htmlFor="contact-message">Message</Label><Textarea id="contact-message" placeholder="What would you like to talk about?" rows={5} /></div>
          <Button type="submit" size="lg" className="mt-6 w-full sm:w-auto">Send message</Button>
          <p className="mt-3 text-xs text-muted-foreground">This form is for contacting the team and is not connected to CRM lead ingestion yet.</p>
        </form>
      </div>
    </Section>
  );
}

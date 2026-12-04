import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/app-shell";
import { ClientManager } from "@/components/clients/client-manager";
import { requireAccess } from "@/lib/auth/session";
import { listClients } from "@/lib/data/clients";

export const metadata: Metadata = { title: "Clients" };

export default async function ClientsPage() {
  const { user } = await requireAccess("/clients");
  const clients = (await listClients(user.id)).map((c) => ({ id: c.id, name: c.name, phone: c.phone, neighborhood: c.neighborhood }));
  return (
    <div className="container max-w-5xl space-y-5 py-6 lg:py-10">
      <PageHeader title="Clients" description="Votre carnet de clients." />
      <ClientManager clients={clients} />
    </div>
  );
}

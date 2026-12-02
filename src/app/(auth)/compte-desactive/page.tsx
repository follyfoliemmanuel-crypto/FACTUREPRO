import { signOut } from "../actions";
import { Button } from "@/components/ui/button";

export const metadata = { title: "Compte désactivé" };

export default function DisabledPage() {
  return (
    <div className="space-y-4 text-center">
      <h1 className="font-display text-xl font-extrabold">Compte désactivé</h1>
      <p className="text-sm text-muted-foreground">
        Votre compte a été désactivé par l&apos;administration de FACTURE PRO. Contactez le support pour plus
        d&apos;informations.
      </p>
      <form action={signOut}>
        <Button type="submit" variant="outline" className="w-full">
          Se déconnecter
        </Button>
      </form>
    </div>
  );
}

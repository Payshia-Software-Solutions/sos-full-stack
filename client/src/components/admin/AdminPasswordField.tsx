import { FormField } from "@/components/admin/ui";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/contexts/AuthContext";

/** The password of the signed-in staff user. The API has no sessions, so important requests ask for it. */
export function AdminPasswordField({ value, onChange, hint = "Your own password, to confirm this change." }: { value: string; onChange: (password: string) => void; hint?: string }) {
  const { user } = useAuth();
  return (
    <FormField id="admin-password" label="Your password" required hint={hint}>
      {/* Without this, the browser fills your saved username into another field of the form */}
      <input type="text" name="username" autoComplete="username" value={user?.username ?? ""} readOnly tabIndex={-1} aria-hidden className="sr-only" />
      <Input id="admin-password" type="password" required autoComplete="current-password" className="sm:max-w-sm" value={value} onChange={(event) => onChange(event.target.value)} />
    </FormField>
  );
}

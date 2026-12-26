"use client";

import { useState } from "react";
import { PageAccessFields, usePageAccess } from "@/components/admin/PageAccessFields";
import { FormDialog, FormField } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuth } from "@/contexts/AuthContext";
import { findStudent, type NewStaff, type StaffAccess } from "@/lib/actions/admin-access";

const STUDENT = "Student";
const LEVELS: { value: string; label: string; hint: string }[] = [
  { value: "Admin", label: "Admin", hint: "With full access, an Admin can also manage the staff users." },
  { value: "Instructor", label: "Instructor", hint: "Opens the pages that you choose below." },
  { value: "sp-winpharma", label: "WinPharma grader (sp-winpharma)", hint: "Opens the pages that you choose below." },
];
const STUDENT_LEVEL = { value: STUDENT, label: "Student (no staff access)", hint: "The user leaves this list and goes back to the student side. To undo this, add the student as a staff user again." };

function LevelField({ value, onChange, canBeStudent = false }: { value: string; onChange: (level: string) => void; canBeStudent?: boolean }) {
  const levels = canBeStudent ? [...LEVELS, STUDENT_LEVEL] : LEVELS;
  return (
    <FormField id="user-level" label="User level" required hint={levels.find((level) => level.value === value)?.hint}>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger id="user-level"><SelectValue placeholder="Choose a level" /></SelectTrigger>
        <SelectContent>
          {levels.map(({ value, label }) => <SelectItem key={value} value={value}>{label}</SelectItem>)}
        </SelectContent>
      </Select>
    </FormField>
  );
}

function PasswordField({ value, onChange }: { value: string; onChange: (password: string) => void }) {
  const { user } = useAuth();
  return (
    <FormField id="admin-password" label="Your password" required hint="Your own password, to confirm this change.">
      {/* Without this, the browser fills your saved username into another field of the form */}
      <input type="text" name="username" autoComplete="username" value={user?.username ?? ""} readOnly tabIndex={-1} aria-hidden className="sr-only" />
      <Input id="admin-password" type="password" required autoComplete="current-password" className="sm:max-w-sm" value={value} onChange={(event) => onChange(event.target.value)} />
    </FormField>
  );
}

/** Changes the user level of one staff user, and the admin pages that they can open. */
export function UserAccessDialog({ staff, name, onClose, onSave }: {
  staff: StaffAccess;
  name: string;
  onClose: () => void;
  onSave: (level: string, pages: string[] | null, password: string) => Promise<unknown>;
}) {
  const access = usePageAccess(staff.pages);
  const [level, setLevel] = useState(staff.userlevel);
  const [password, setPassword] = useState("");

  return (
    <FormDialog open onOpenChange={(open) => !open && onClose()} size="lg"
      title={`Access of ${name}`} description={staff.username}
      submitLabel={level === STUDENT ? "Remove staff access" : "Save access"}
      onSubmit={() => onSave(level, access.value, password)}
    >
      <div className="space-y-6">
        <div className="sm:max-w-sm"><LevelField value={level} onChange={setLevel} canBeStudent /></div>
        {level !== STUDENT && <PageAccessFields access={access} />}
        <PasswordField value={password} onChange={setPassword} />
      </div>
    </FormDialog>
  );
}

const EMPTY = { username: "", fname: "", lname: "", phone: "", email: "", password: "" };

/** Adds a staff user: a new account, or a student who already has one. */
export function NewStaffDialog({ onClose, onSave }: {
  onClose: () => void;
  onSave: (user: NewStaff, name: string, pages: string[] | null, password: string) => Promise<unknown>;
}) {
  const access = usePageAccess([]);
  const [kind, setKind] = useState<"new" | "student">("new");
  const [account, setAccount] = useState(EMPTY);
  const [studentNumber, setStudentNumber] = useState("");
  const [student, setStudent] = useState<{ username: string; name: string } | null>(null);
  const [findError, setFindError] = useState("");
  const [finding, setFinding] = useState(false);
  const [level, setLevel] = useState("");
  const [password, setPassword] = useState("");

  const field = (key: keyof typeof EMPTY) => ({
    id: `staff-${key}`, value: account[key],
    onChange: (event: { target: { value: string } }) => setAccount((current) => ({ ...current, [key]: event.target.value })),
  });

  const find = async () => {
    setFinding(true);
    setFindError("");
    setStudent(null);
    try {
      const found = await findStudent(studentNumber.trim());
      setStudent({ username: found.username, name: `${found.fname} ${found.lname}`.trim() });
    } catch (error) {
      setFindError((error as Error).message);
    } finally {
      setFinding(false);
    }
  };

  const submit = async () => {
    if (kind === "student" && !student) throw new Error("Find the student first, and check the name.");
    if (!level) throw new Error("Choose a user level.");
    if (!access.fullAccess && access.selected.size === 0) throw new Error("Choose at least one page, or turn on full access.");
    const user = kind === "student" ? { student_username: student!.username } : account;
    const name = kind === "student" ? student!.name || student!.username : `${account.fname} ${account.lname}`.trim();
    await onSave({ ...user, userlevel: level }, name, access.value, password);
  };

  return (
    <FormDialog open onOpenChange={(open) => !open && onClose()} size="lg"
      title="New staff user" description="Give a person access to the admin side." submitLabel="Add staff user" onSubmit={submit}
    >
      <div className="space-y-6">
        <Tabs value={kind} onValueChange={(value) => setKind(value as typeof kind)}>
          <TabsList>
            <TabsTrigger value="new">New account</TabsTrigger>
            <TabsTrigger value="student">Student account</TabsTrigger>
          </TabsList>
        </Tabs>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {kind === "new" ? (
            <>
              <FormField id="staff-fname" label="First name" required><Input {...field("fname")} required maxLength={50} autoComplete="off" /></FormField>
              <FormField id="staff-lname" label="Last name" required><Input {...field("lname")} required maxLength={50} autoComplete="off" /></FormField>
              <FormField id="staff-username" label="Username" required hint="For the login, such as nimal.perera. It cannot be a student number.">
                <Input {...field("username")} required minLength={3} maxLength={50} autoComplete="off" autoCapitalize="none" spellCheck={false} />
              </FormField>
              <FormField id="staff-password" label="First password" required hint="8 characters or more. Give it to the user.">
                <Input {...field("password")} required minLength={8} maxLength={72} autoComplete="off" autoCapitalize="none" spellCheck={false} />
              </FormField>
              <FormField id="staff-phone" label="Phone"><Input {...field("phone")} type="tel" maxLength={10} placeholder="0712345678" autoComplete="off" /></FormField>
              <FormField id="staff-email" label="Email"><Input {...field("email")} type="email" autoComplete="off" /></FormField>
            </>
          ) : (
            <FormField id="staff-student" label="Student number" required error={findError}
              hint={student ? <span className="font-medium text-foreground">{student.name} ({student.username})</span> : "The student keeps the same username and password."}>
              <div className="flex gap-2">
                <Input id="staff-student" value={studentNumber} placeholder="PA12345" autoComplete="off"
                  onChange={(event) => { setStudentNumber(event.target.value); setStudent(null); setFindError(""); }}
                  onKeyDown={(event) => {
                    // Enter here finds the student and must not save the form
                    if (event.key !== "Enter") return;
                    event.preventDefault();
                    if (studentNumber.trim() && !finding) find();
                  }} />
                <Button type="button" variant="outline" disabled={finding || !studentNumber.trim()} onClick={find}>{finding ? "Finding" : "Find"}</Button>
              </div>
            </FormField>
          )}
          <LevelField value={level} onChange={setLevel} />
        </div>

        <PageAccessFields access={access} />
        <PasswordField value={password} onChange={setPassword} />
      </div>
    </FormDialog>
  );
}

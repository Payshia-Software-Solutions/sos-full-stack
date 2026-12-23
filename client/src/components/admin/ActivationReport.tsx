"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2, Download, RefreshCw } from "lucide-react";
import { LMS_API_URL } from "@/lib/config";

type ReportRow = {
  activated_by: string;
  total: number | string;
  first_activation: string | null;
  last_activation: string | null;
};

const pad = (n: number) => String(n).padStart(2, "0");
const toLocal = (d: Date) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
const dayStart = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0);
const dayEnd = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59);

const PRESETS: { label: string; range: () => [Date, Date] }[] = [
  { label: "Today", range: () => [dayStart(new Date()), dayEnd(new Date())] },
  { label: "Yesterday", range: () => { const y = new Date(); y.setDate(y.getDate() - 1); return [dayStart(y), dayEnd(y)]; } },
  { label: "Last 7 days", range: () => { const s = new Date(); s.setDate(s.getDate() - 6); return [dayStart(s), dayEnd(new Date())]; } },
  { label: "This month", range: () => { const n = new Date(); return [new Date(n.getFullYear(), n.getMonth(), 1), dayEnd(n)]; } },
  { label: "Last month", range: () => { const n = new Date(); return [new Date(n.getFullYear(), n.getMonth() - 1, 1), dayEnd(new Date(n.getFullYear(), n.getMonth(), 0))]; } },
];

const fmt = (d: string | null) => (d ? new Date(d.replace(" ", "T")).toLocaleString() : "—");

export function ActivationReport() {
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [rows, setRows] = useState<ReportRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = async (start = startDate, end = endDate) => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (start) qs.set("start_date", start);
      if (end) qs.set("end_date", end);
      const res = await fetch(`${LMS_API_URL}/temp-users-report/activations?${qs.toString()}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setRows(data.rows || []);
      setTotal(data.total || 0);
    } catch (e: any) {
      setError(e?.message || "Failed to load report");
      setRows([]);
      setTotal(0);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const dated = !!(startDate || endDate);

  const exportCSV = () => {
    const header = ["Activated By", "Accounts Activated", "Share %", "First Activation", "Last Activation"];
    const lines = rows.map((r) => [
      r.activated_by,
      Number(r.total),
      total ? ((Number(r.total) / total) * 100).toFixed(1) : "0",
      r.first_activation || "",
      r.last_activation || "",
    ]);
    lines.push(["Total", total, "100", "", ""]);
    const csv = [header, ...lines]
      .map((l) => l.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `activations_by_admin_${(startDate || "all").replace(/[T:]/g, "-")}_${(endDate || "all").replace(/[T:]/g, "-")}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Activations by Admin</CardTitle>
        <CardDescription>
          How many student accounts each admin user activated in a time frame. Pick a preset or set an exact From/To date and time.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap gap-2">
          {PRESETS.map((p) => (
            <Button
              key={p.label}
              size="sm"
              variant="secondary"
              disabled={loading}
              onClick={() => {
                const [s, e] = p.range();
                const a = toLocal(s), b = toLocal(e);
                setStartDate(a);
                setEndDate(b);
                load(a, b);
              }}
            >
              {p.label}
            </Button>
          ))}
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <div className="space-y-1">
            <Label htmlFor="rep-start">From</Label>
            <Input id="rep-start" type="datetime-local" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="w-[210px]" />
          </div>
          <div className="space-y-1">
            <Label htmlFor="rep-end">To</Label>
            <Input id="rep-end" type="datetime-local" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="w-[210px]" />
          </div>
          <Button onClick={() => load()} disabled={loading}>
            {loading ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <RefreshCw className="h-4 w-4 mr-2" />}
            Apply
          </Button>
          {dated && (
            <Button variant="ghost" onClick={() => { setStartDate(""); setEndDate(""); load("", ""); }} disabled={loading}>
              Clear
            </Button>
          )}
          <Button variant="outline" className="ml-auto" onClick={exportCSV} disabled={loading || rows.length === 0}>
            <Download className="h-4 w-4 mr-2" /> Export CSV
          </Button>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-lg border p-4">
            <p className="text-xs text-muted-foreground">Total activations{dated ? ` (${startDate ? new Date(startDate).toLocaleString() : "start"} – ${endDate ? new Date(endDate).toLocaleString() : "now"})` : " (all time)"}</p>
            <p className="text-2xl font-bold">{total.toLocaleString()}</p>
          </div>
          <div className="rounded-lg border p-4">
            <p className="text-xs text-muted-foreground">Admins</p>
            <p className="text-2xl font-bold">{rows.filter((r) => r.activated_by !== "Not recorded").length}</p>
          </div>
          <div className="rounded-lg border p-4">
            <p className="text-xs text-muted-foreground">Top activator</p>
            <p className="text-lg font-semibold truncate">
              {rows.find((r) => r.activated_by !== "Not recorded")?.activated_by || "—"}
            </p>
          </div>
        </div>

        {error && <p className="text-sm text-destructive">{error}</p>}

        <div className="rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Activated By</TableHead>
                <TableHead className="text-right">Accounts</TableHead>
                <TableHead className="text-right">Share</TableHead>
                <TableHead>First Activation</TableHead>
                <TableHead>Last Activation</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={5} className="text-center py-8">
                    <Loader2 className="h-5 w-5 animate-spin inline" />
                  </TableCell>
                </TableRow>
              ) : rows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="text-center py-8 text-muted-foreground">
                    No activations in this period.
                  </TableCell>
                </TableRow>
              ) : (
                rows.map((r) => {
                  const n = Number(r.total);
                  const pct = total ? (n / total) * 100 : 0;
                  return (
                    <TableRow key={r.activated_by}>
                      <TableCell className={r.activated_by === "Not recorded" ? "text-muted-foreground italic" : "font-medium"}>
                        {r.activated_by}
                      </TableCell>
                      <TableCell className="text-right font-semibold">{n.toLocaleString()}</TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-2">
                          <div className="h-1.5 w-16 rounded bg-muted overflow-hidden">
                            <div className="h-full bg-primary" style={{ width: `${pct}%` }} />
                          </div>
                          <span className="text-xs w-12 text-right">{pct.toFixed(1)}%</span>
                        </div>
                      </TableCell>
                      <TableCell className="text-xs">{fmt(r.first_activation)}</TableCell>
                      <TableCell className="text-xs">{fmt(r.last_activation)}</TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>
        {!dated && rows.some((r) => r.activated_by === "Not recorded") && (
          <p className="text-xs text-muted-foreground">
            "Not recorded" means older activations from before the admin name was saved. A date filter leaves them out.
          </p>
        )}
      </CardContent>
    </Card>
  );
}

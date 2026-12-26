"use client";

import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, Loader2 } from "lucide-react";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { LMS_API_URL } from "@/lib/config";

/** The payment slips sent with one registration, with a warning when a slip was used before. */
export function RegistrationSlipsDialog({ registrationId, open, onOpenChange }: {
  registrationId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { data: slips = [], isPending, isError } = useQuery<any[]>({
    queryKey: ["registration-slips", registrationId],
    queryFn: async () => {
      const res = await fetch(`${LMS_API_URL}/payment-portal-requests/by-reference/${registrationId}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      return Array.isArray(data) ? data : [];
    },
    enabled: open && !!registrationId,
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl">
        <DialogHeader>
          <DialogTitle>Payment Slip Details</DialogTitle>
        </DialogHeader>
        <div className="mt-4 flex flex-col items-center gap-6 max-h-[75vh] w-full overflow-auto pr-2">
          {isPending ? (
            <div className="flex flex-col items-center justify-center p-8">
              <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
              <p className="mt-2 text-sm text-muted-foreground">Loading payment details...</p>
            </div>
          ) : isError ? (
            <p className="text-sm text-destructive dark:text-red-400" role="alert">The payment details did not load. Close this and try again.</p>
          ) : slips.length === 0 ? (
            <p className="text-sm text-muted-foreground">No payment details found.</p>
          ) : (
            slips.map((slip: any, idx: number) => {
              const fullUrl = `https://content-provider.pharmacollege.lk${slip.slip_path}`;
              const isPdf = slip.slip_path?.toLowerCase().endsWith('.pdf');
              const isDuplicate = parseInt(slip.duplicate_count, 10) > 1;
              const duplicateRefs = slip.duplicate_refs ? `(Ref: #${slip.duplicate_refs})` : '';

              return (
                <Card key={idx} className="w-full">
                  <CardHeader className="pb-3 border-b bg-muted/30">
                    <div className="flex justify-between items-center">
                      <CardTitle className="text-base font-semibold">Payment Request {idx + 1}</CardTitle>
                      {isDuplicate && (
                        <Badge variant="destructive" className="flex items-center gap-1">
                          <AlertTriangle className="h-3 w-3" /> Duplicate Warning {duplicateRefs}
                        </Badge>
                      )}
                    </div>
                  </CardHeader>
                  <CardContent className="p-4">
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-4 text-sm">
                      <div>
                        <p className="text-muted-foreground text-xs font-semibold uppercase">Date</p>
                        <p className="font-medium">{slip.paid_date}</p>
                      </div>
                      <div>
                        <p className="text-muted-foreground text-xs font-semibold uppercase">Amount</p>
                        <p className="font-medium">Rs. {slip.paid_amount}</p>
                      </div>
                      <div>
                        <p className="text-muted-foreground text-xs font-semibold uppercase">Reason</p>
                        <p className="font-medium capitalize">{slip.payment_reson?.replace('_', ' ')}</p>
                      </div>
                      <div>
                        <p className="text-muted-foreground text-xs font-semibold uppercase">Bank</p>
                        <p className="font-medium">{slip.bank} {slip.branch ? `(${slip.branch})` : ''}</p>
                      </div>
                    </div>

                    <Accordion type="single" collapsible className="w-full border rounded-md px-4">
                      <AccordionItem value="slip" className="border-b-0">
                        <AccordionTrigger className="hover:no-underline py-3">
                          <span className="text-sm font-medium">View Uploaded Slip</span>
                        </AccordionTrigger>
                        <AccordionContent>
                          <div className="pt-2 flex flex-col items-center">
                            {isPdf ? (
                              <iframe 
                                src={fullUrl} 
                                className="w-full min-h-[60vh] border rounded-md bg-white mb-2"
                                title={`Payment Slip PDF ${idx + 1}`}
                              />
                            ) : (
                              <img 
                                src={fullUrl} 
                                alt={`Payment Slip ${idx + 1}`} 
                                className="max-w-full h-auto object-contain border rounded-md bg-white mb-2"
                              />
                            )}
                            <div className="w-full flex justify-end">
                              <Button variant="outline" size="sm" asChild>
                                <a href={fullUrl} target="_blank" rel="noreferrer">
                                  Open in New Tab
                                </a>
                              </Button>
                            </div>
                          </div>
                        </AccordionContent>
                      </AccordionItem>
                    </Accordion>
                  </CardContent>
                </Card>
              );
            })
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Close</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

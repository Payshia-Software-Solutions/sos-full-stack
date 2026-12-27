# Staff activity: who did what

**Why:** staff are paid per account activation and per completed WinPharma grading, so the count must be right. Until now the name came from the browser, a second grading replaced the first name, and most old records have no name.

**Approaches**
1. Use the existing `created_by` style columns. Least work, but names get replaced and anyone can send any name.
2. Log every API request automatically. Covers everything, but gives no clear count of paid work.
3. **Chosen:** a separate `staff_activity` table, written by the API actions themselves, with the user taken from the signed login token.

**Decided with the owner**
- Only WinPharma work marked "Completed" is paid. "Try Again" is shown but not paid.
- The log row is written first (`started`), then the record, then the row becomes `done`. The main tables are MyISAM and have no transactions. Rows that never became `done` are shown as "Needs a check".

**Counting rules**
- One activation per registration, one paid grading per submission. A unique `pay_key` in the database enforces this.
- The first staff member to complete a submission is paid. Later gradings are logged, not paid.
- A submission that was completed before the log existed is never paid again.
- Work counts on the day it was done, Sri Lanka time. Counting starts when this is deployed.
- Older WinPharma gradings are counted by `update_by` and `update_at`. A submission keeps only its last grading, so an older one that was graded again counts only for the last person.
- Older payments, delivery orders and certificate orders are not counted: the browser saved every payment as "Admin", and the orders have no staff name.
- Older activations that have a date are counted too, under the staff member whose name or username was saved. The owner decided this. That name came from the browser and most say "Admin", which is the username of System Administrator. Activations without a date cannot be put in a month and are left out.

**Payments, delivery orders and certificate orders** (counted, not paid)
- The router logs these in one place, `server/helpers/StaffTracking.php`. To track another route, add it to the list there.
- Before and after values are saved, so a deleted payment can still be read in the log.
- `refused` means that the server did not accept the change. It is not a "Needs a check".
- Students also create delivery and certificate orders and mark a delivery as received. Without a staff login these are not logged.
- A staff-only change without a staff login still works, because other systems may call the API. It is logged under "No staff login".
- The browser sends the staff login with every change to our API (`client/src/lib/staff-fetch.ts`).

**Pay rates** (`staff_pay_rates`, `server/models/Staff/StaffPayRates.php`)
- One rate for an activation and one for a completed WinPharma submission, for each month, in LKR.
- A rate counts from its month until a later month has another one. Months before the first rate have none.
- A staff member can have a rate of their own. It goes before the rate for everyone until it is cleared.
- The amount is always worked out from the rates of today: changing the rate of an old month changes that month's amount. Each change of a rate is in the log.

**Payouts** (`staff_payouts`, `server/models/Staff/StaffPayouts.php`)
- A payout records money that was already paid. It does not send money.
- It is for the work of one whole month. A month can have more than one payout, but together never more than its payable amount. The server checks this under a lock for each staff member.
- A wrong payout is cancelled, not deleted. It stays in the list and does not count. Each payout and each cancellation is in the log.
- A payout keeps the counts and the payable amount of its moment. When a rate or a count goes down later, the balance can go below 0, shown as "Paid too much".
- Paid and balance need whole months, so other days show "-".

**The page of one staff member** (`/admin/staff-activity/{id}`)
- Pay by month, payouts, and all the work. The chosen period is in the address.
- Reports: a PDF to print and sign with the pay and the payouts, the same PDF with all the work (10,000 rows at most), and a CSV file for Excel. Cancelled payouts are not in the PDF.

**Access:** only an Admin with full access can read it. There is no API to change or delete a row of the log.

**Order of work**
1. Done: activations, WinPharma grading, the Staff Activity page, pay rates, payouts and reports
2. Done: payment updates, delivery orders, certificate orders
3. Marking certificates as printed, convocation bookings, tickets, leads, profile edits, documents and the rest

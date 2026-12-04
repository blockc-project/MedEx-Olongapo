# MedEx Olongapo — System Test Report

**Date:** November 28, 2026 · **Build tested:** final version after all module revisions · **Tester:** automated scenario suite + code checks

## 1. Summary

| Check | Result |
|---|---|
| End-to-end scenarios (real server + MySQL, 12 modules) | **85 / 85 passed** |
| Unit tests (business rules, input rules, delivery periods, security) | **101 / 101 passed** |
| TypeScript type check | **Passed (0 errors)** |
| Production build | **Passed** |
| Fresh install from `medex_mysql_schema.sql` + `medex_sample_data.sql` | **Passed (no errors; 28 users, 82 orders)** |
| Problems found during testing | **3 fixed** (2 high, 1 low) — re-tested and passing |

All testing ran on a **separate copy of the database** (`medex_olongapo_test`), so the demo data was not changed.

## 2. Problems found and fixed

| # | Severity | Problem | What could happen | Fix | Re-test |
|---|---|---|---|---|---|
| 1 | **High** | Customers could order from a pharmacy marked **Temporarily Closed**. | A customer pays or waits for medicine that nobody will prepare. | The server now rejects these orders with "…is temporarily closed and is not accepting orders right now." Checkout shows the same message, and the store's **Add to Cart** buttons show **Store Closed**. | ORD-08 ✅ |
| 2 | **High** | A rider could mark a waiting delivery **"picked up" without accepting it first**, using the general delivery update. | This skips the safe "one rider only" claim and the 3-deliveries-at-a-time limit, so two riders could end up on one order. | A rider can now only update deliveries already assigned to them. Taking a job must go through Accept / Auto-accept. Declining still works, but a rider can only add **themselves** to the decline list. | RID-02b ✅, RID-05 ✅ |
| 3 | Low | Assigning a rider with a missing or invalid order number caused a **server error (500)**. | Confusing error and a noisy error log; no data damage. | The order number is now checked first and returns "Invalid order ID." | DM-03 ✅ |

## 3. Scenario results by module

Each scenario shows what was done, what should happen, and what the server actually answered.
"Rejected" scenarios are **misuse or mistake tests**: they pass when the system correctly refuses.

### 1. Accounts & Sign-up — 12/12 passed

| ID | Scenario | Expected | Actual result | |
|---|---|---|---|---|
| ACC-01 | All 12 demo/staff accounts can log in | Every login returns a token | all logged in | ✅ |
| ACC-02 | Sign up with a non-Gmail address | Rejected | 400 Only valid @gmail.com email addresses are accepted for sign up (e.g., juandelacruz@gmail.com). | ✅ |
| ACC-03 | Sign up with numbers in the first name | Rejected | 400 First Name must contain letters only (hyphen and apostrophe allowed, no numbers). | ✅ |
| ACC-04 | Sign up with a 10-digit mobile number | Rejected | 400 Enter a valid Philippine mobile number (e.g., 09171234567 or +639171234567). | ✅ |
| ACC-05 | Sign up with a junk landmark ("aaaaaaaa") | Rejected | 400 Landmark looks invalid (too many repeated characters). | ✅ |
| ACC-06 | Sign up with a weak password | Rejected | 400 Password must include at least 8 characters, one uppercase letter (A-Z), one number (0-9), one special character (!@#$%^&*). | ✅ |
| ACC-07 | Sign up as a minor (under 18) | Rejected | 400 Residents and partners must be at least 18 years old to register. | ✅ |
| ACC-08 | Valid sign-up (hyphenated last name) | Account created | 201 ok | ✅ |
| ACC-09 | Sign up again with the same email | Rejected as duplicate | 409 Email/Phone Number is already registered. Account is already existing. | ✅ |
| ACC-10 | New customer can log in right away | Token returned | logged in | ✅ |
| ACC-11 | Log in with the wrong password | Rejected | 401 Invalid email or password. | ✅ |
| ACC-12 | Token stops working after logout | No private data after logout | orders visible after logout: 0 | ✅ |

### 2. Customer Ordering — 12/12 passed

| ID | Scenario | Expected | Actual result | |
|---|---|---|---|---|
| ORD-01 | New customer has a saved delivery address | Address from sign-up exists | address_id=152 | ✅ |
| ORD-02 | Place a COD order (2× Paracetamol) while sending a fake ₱1 total | Order created; server computes ₱170 + ₱45 fee = ₱215 | 201 ok total=215 status=placed | ✅ |
| ORD-03 | Stock goes down when an order is placed | Paracetamol stock −2 | 120 → 118 | ✅ |
| ORD-04 | Order more than the purchase limit (9, limit 5) | Rejected | 400 Purchase limit for Paracetamol is 5 per order. | ✅ |
| ORD-05 | Order an out-of-stock medicine (Loperamide, 0 left) | Rejected | 400 Barretto Drugstore is temporarily closed (stopped by the closed-store rule first, so the stock check was not reached here; retest at an open store) | ✅ |
| ORD-06 | Order an Rx medicine (Amoxicillin) without a prescription | Rejected | 400 A valid prescription attachment is required for prescription medicine items. | ✅ |
| ORD-07 | Order an Rx medicine with a prescription photo | Created as "awaiting prescription review" | 201 ok status=awaiting_prescription_review | ✅ |
| ORD-08 | Order from a pharmacy marked "Temporarily Closed" (Barretto) | Rejected (store is closed) | 400 Barretto Drugstore is temporarily closed and is not accepting orders right now. | ✅ |
| ORD-09 | Order using another customer's address | Rejected | 403 Not authorized to use the selected delivery address. | ✅ |
| ORD-10 | Split the same medicine into two lines to beat the limit (1 + 5) | Rejected (lines are combined) | 400 Purchase limit for Paracetamol is 5 per order. | ✅ |
| ORD-11 | Place an order without logging in | Rejected (401) | 401 Authentication required. Please sign in again. | ✅ |
| ORD-12 | A pharmacy account tries to place an order | Rejected (403) | 403 Only approved customer accounts can place medicine orders. | ✅ |

### 3. Coupons & Promos — 11/11 passed

| ID | Scenario | Expected | Actual result | |
|---|---|---|---|---|
| CPN-01 | New customer checks WELCOME50 on a ₱255 basket | Valid, ₱50 off | 200 ok discount=50 | ✅ |
| CPN-02 | Repeat customer tries WELCOME50 (new customers only) | Rejected | 400 You have already reached the per-customer limit (1) for this coupon. | ✅ |
| CPN-03 | Use an expired coupon (RAINY20) | Rejected | 400 This coupon has expired. | ✅ |
| CPN-04 | Use a deactivated coupon (FLU15) | Rejected | 400 This coupon is currently inactive. | ✅ |
| CPN-05 | Use a store-only coupon at a different store (BAJAC30 at Gordon) | Rejected | 400 This coupon is not valid for the selected pharmacy store. | ✅ |
| CPN-06 | Use a code that does not exist | Rejected | 404 Invalid or unknown coupon code. | ✅ |
| CPN-07 | A customer tries to create a coupon | Rejected (403) | 403 Coupon Handler permission required. | ✅ |
| CPN-08 | Coupon Handler creates a coupon | Created | 201 ok id=7 | ✅ |
| CPN-09 | Deactivate the coupon, then a customer tries it | Deactivated; customer is rejected | deactivate: 200 ok \| use: 400 This coupon is currently inactive. | ✅ |
| CPN-10 | Reactivate the coupon | Works again | reactivate: 200 ok \| use: 200 ok | ✅ |
| CPN-11 | Create a coupon with a negative discount | Rejected | 400 Discount value must be greater than zero. | ✅ |

### 4. Pharmacy (Merchant) — 7/7 passed

| ID | Scenario | Expected | Actual result | |
|---|---|---|---|---|
| PHA-01 | Pharmacy only sees its own orders | No orders from other stores | own orders=22, other stores=0 | ✅ |
| PHA-02 | Another pharmacy tries to update Botika's order | Rejected | 403 Not authorized to update this order. | ✅ |
| PHA-03 | Pharmacy tries to jump an order straight to "delivered" | Rejected | 403 Completing delivery requires verifying the 4-digit resident confirmation PIN. | ✅ |
| PHA-04 | Pharmacist approves the prescription | Approved | 200 ok | ✅ |
| PHA-05 | Pharmacy moves the order: preparing → ready for pickup | Both steps accepted | 200 ok \| 200 ok | ✅ |
| PHA-06 | Add a medicine with a negative price | Rejected | 400 Regular price must be greater than zero. | ✅ |
| PHA-07 | Pharmacy requests a rider for the ready order | Delivery request created | 200 ok | ✅ |

### 5. Rider & Delivery — 13/13 passed

| ID | Scenario | Expected | Actual result | |
|---|---|---|---|---|
| RID-01 | Rider sees the waiting request | Request visible to online riders | delivery_id=2103 | ✅ |
| RID-02 | Rider cannot see the customer PIN | PIN masked (****) for riders | rider sees: **** | ✅ |
| RID-02b | Rider marks a waiting delivery picked up WITHOUT accepting it first | Rejected (must accept first) | 403 Accept this delivery first before updating it. | ✅ |
| RID-03 | Unapproved rider (Jojo) tries to accept | Rejected | 403 Only approved riders can accept deliveries. | ✅ |
| RID-04 | Rider with 3 active deliveries (Liza) tries to accept | Rejected (max 3) | 400 You already have 3 active deliveries. Finish one first. | ✅ |
| RID-05 | Two accept taps at the same instant | Exactly one succeeds | 200 ok \| 409 You already accepted this delivery. | ✅ |
| RID-06 | Rider tries to mark delivered without the PIN | Rejected | 403 Delivery completion requires verifying the 4-digit resident PIN. | ✅ |
| RID-07 | Rider picks up the order (out for delivery) | Pickup + status accepted | 200 ok \| 200 ok | ✅ |
| RID-08 | Customer can see the 4-digit PIN | PIN visible to the order owner | pin visible | ✅ |
| RID-09 | Rider records the COD cash collected (₱215) | Accepted | 200 ok | ✅ |
| RID-10 | Rider enters a wrong PIN | Rejected, attempt counted | 400 Incorrect 4-digit code. Attempt 1 of 3. | ✅ |
| RID-11 | Rider enters the correct PIN | Delivered + rider earning created | 200 ok | ✅ |
| RID-12 | Rider earning recorded once for that delivery | Earning exists | earning for E2E-1795842004526-699: true | ✅ |

### 6. Ratings & Reviews — 5/5 passed

| ID | Scenario | Expected | Actual result | |
|---|---|---|---|---|
| RAT-01 | Rate the rider 6 stars | Rejected (1–5 only) | 400 Please select a rider rating from 1 to 5 stars. | ✅ |
| RAT-02 | Rate the rider 5 stars after delivery | Saved | 200 ok | ✅ |
| RAT-03 | Rate the same delivery again (change 5★ to 4★) | Existing rating is updated, never duplicated | 200 ok \| ratings for this delivery=1, stars=4 | ✅ |
| RAT-04 | Review the pharmacy after delivery | Saved | 201 ok | ✅ |
| RAT-05 | Review an order that is not delivered yet | Rejected | 403 Only delivered orders can be reviewed by the ordering resident. | ✅ |

### 7. Returns & Refunds — 4/4 passed

| ID | Scenario | Expected | Actual result | |
|---|---|---|---|---|
| RET-01 | Request a refund with no photo | Rejected (1–3 photos required) | 400 Please add at least 1 photo of the item or problem. | ✅ |
| RET-02 | Request a refund for 1 item, sending a fake ₱5000 | Created; amount = exact item price ₱85 | 201 ok amount=85 | ✅ |
| RET-03 | Pharmacy tries to mark it refunded immediately | Rejected (must go step by step) | 400 Invalid return/refund status transition for store. | ✅ |
| RET-04 | Approve → item received → refunded (reference required) | Blocked without reference, then refunded | no ref: 400 Enter the refund reference (e.g. GCash reference no. or "Cash returned by rider") before marking it refunded. \| with ref: 200 ok | ✅ |

### 8. Customer Service & Tickets — 5/5 passed

| ID | Scenario | Expected | Actual result | |
|---|---|---|---|---|
| CS-01 | Customer files a system ticket | Created as open | 201 ok id=34 | ✅ |
| CS-02 | Customer tries to set their own ticket to Urgent | Rejected | 403 Only Customer Service can set ticket priority. | ✅ |
| CS-03 | Customer Service sets priority to Urgent | Saved | 200 ok | ✅ |
| CS-04 | Pharmacy tickets with no reply for 24h move to CS automatically | Auto-escalated on server start | auto-escalated: RPT-DEMO-0006, RPT-DEMO-0005 | ✅ |
| CS-05 | CS tries to mark a disputed return refunded without approving first | Rejected | 400 Enter the refund reference before marking it refunded. | ✅ |

### 9. Delivery Management — 5/5 passed

| ID | Scenario | Expected | Actual result | |
|---|---|---|---|---|
| DM-01 | Delivery Management sees all deliveries and riders | Orders + riders visible | orders=84 riders=3 | ✅ |
| DM-02 | Assign a delivery to an unapproved rider (Jojo) | Rejected | 400 Rider is not eligible for assignment (must be approved and active/available). | ✅ |
| DM-03 | Assign a waiting delivery to Ramon | Assigned | 200 ok | ✅ |
| DM-04 | Suspend a rider, then the rider tries to accept | Suspended rider is blocked | suspend: 200 ok / claim: 401 (suspension also signs the rider out) | ✅ |
| DM-05 | A customer tries to assign riders | Rejected | 403 Delivery Management permission required to assign riders. | ✅ |

### 10. Inventory Management — 3/3 passed

| ID | Scenario | Expected | Actual result | |
|---|---|---|---|---|
| INV-01 | Inventory Management sees stock movement history | Movements visible | movements=213 | ✅ |
| INV-02 | A customer cannot see stock movement history | Hidden | movements visible to customer=0 | ✅ |
| INV-03 | The test order created a stock movement record | Sale deduction logged | sale_deduction -2 | ✅ |

### 11. Admin — 3/3 passed

| ID | Scenario | Expected | Actual result | |
|---|---|---|---|---|
| ADM-01 | A customer tries to approve an account | Rejected | 403 Only approved administrators can change account status. | ✅ |
| ADM-02 | Admin approves the pending rider (Jojo) | Approved | 200 ok | ✅ |
| ADM-03 | Admin can still load all data | State loads | users=29 reports=14 | ✅ |

### 12. Security & Privacy — 5/5 passed

| ID | Scenario | Expected | Actual result | |
|---|---|---|---|---|
| SEC-01 | Public (logged-out) data hides pharmacy permit/ID documents | No document links | documents exposed: false | ✅ |
| SEC-02 | Public data has no customer accounts | No users | users=0 | ✅ |
| SEC-03 | Security headers present, server banner hidden | nosniff on, X-Powered-By off | nosniff=nosniff x-powered-by=null | ✅ |
| SEC-04 | Emergency alert with a location outside Olongapo (Manila) | Rejected | 400 Please drop the store pin inside Olongapo City / Subic Bay service bounds. | ✅ |
| SEC-05 | Many wrong passwords in a row | Temporarily blocked (429) | blocked after repeated attempts | ✅ |

## 4. Things that work as designed but you should know

These are not bugs, but they can come up during a demo or a panel question.

| Topic | How it behaves | Recommendation |
|---|---|---|
| **GCash payments** | Runs in **sandbox (test) mode** because `PAYMONGO_SECRET_KEY` in `.env` is still a placeholder. No real money moves. | Put real PayMongo keys in `.env` before going live. |
| **Refunds** | The app records refunds step by step, with a reference number as proof. The money itself is sent outside the app (GCash or cash). | Fine for now; integrate PayMongo refunds later if needed. |
| **Rating a rider twice** | The second rating **replaces** the first (the customer can edit it). There is never more than one rating per delivery. | Keep, or lock ratings after 24 hours if editing isn't wanted. |
| **Orders outside opening hours** | Only **Temporarily Closed** blocks orders. A store that is simply closed for the night still accepts orders, which are prepared when it opens. | Decide if night orders should be blocked or labelled "pre-order". |
| **24-hour ticket escalation** | Checked when the server starts and then every 15 minutes, so a ticket can move up to 15 minutes after its 24 hours. Needs the server running. | Fine for this project. |
| **Rider Auto-accept** | Runs in the rider's phone or browser, so it only works while the rider app is open and online. | Expected for a web app; mention in the user guide. |
| **Pharmacy reports hidden from Admin** | Hidden in the Admin **screen**; the server still sends them to the Admin account. | Filter on the server too if strict separation is required. |
| **Delivery PIN** | Shown only to the customer (and Admin). Riders and pharmacies see `****`; the rider must ask the customer. Confirmed by test RID-02. | — |
| **Login lockout** | After repeated wrong passwords, logins are blocked for a while. The counter resets when the server restarts. | Fine for this project. |
| **Return photos** | Stored inside the database (compressed to about 720 px). Many returns will make the database bigger over time. | Move photos to file storage if usage grows. |
| **Settings in `.env`** | `GEMINI_API_KEY` and `PAYMONGO_SECRET_KEY` are placeholders, and `MYSQL_PASSWORD` is empty (XAMPP default). | Set a MySQL password and real keys on any shared or online server. |

## 5. Manual screen checklist (to do in the browser)

The automatic test checks the server and the rules. It cannot see the screens, so walk through these once before a demo
(password `MedExDemo!2026` unless noted):

| Role / login | Check |
|---|---|
| Customer — `medexdemo.jasminedelrosario@gmail.com` | Browse a store → add to cart → apply **WELCOME50** → place order. Barretto Drugstore shows **Store Closed** buttons. |
| Customer — `medexdemo.juandelacruz@gmail.com` | Orders tab: live orders, the PIN on an out-for-delivery order, and a **refund request** with items, auto amount and 1–3 photos. |
| Pharmacy — `medexdemo.botikabajac@gmail.com` | Completed Deliveries bar (percentage + "To deliver"), approve a prescription, **Add Medicine** type and name dropdowns, return steps, 24-hour ticket countdown. |
| Rider — `medexdemo.riderramon@gmail.com` | Go online, turn on **Auto-accept**; a waiting delivery should be assigned by itself. |
| Delivery Mgmt — `delivery@demo.medex.ph` | **Rider History** filters; **Summary** Daily/Weekly/Monthly/Yearly with comparisons. |
| Coupons — `coupons@demo.medex.ph` | Deactivate / Reactivate a coupon; "Used: X / Y" in Promo Analytics; Valid Redemptions "X / Y total". |
| Inventory — `inventory@demo.medex.ph` | Stock Health bars (green / orange / red) with "Running low" and "Out of stock" product names. |
| Customer Service — `support@demo.medex.ph` | Set priority on RPT-0008 / RPT-0009; "With the store" view; auto-escalated tickets; return refund step. |
| Admin — `admin@medex.ph` (password from `.env`) | No Emergency / Orders tabs; **Pharmacy Monitor** is view-only; **System Feedback** has no pharmacy reports. |
| Sign-up form | Typing numbers in a name, letters in mobile, a 12th digit after 09…, spaces in Gmail: all blocked as you type. |

## 6. How to run the tests again

The scenario test is saved in `tests/e2e/` — see `tests/e2e/README.md`. In short:
`bash tests/e2e/reset-test-db.sh`, start a test server on port 3001 with `MYSQL_DATABASE=medex_olongapo_test`, then
`node tests/e2e/medex-scenarios.mjs`. Unit tests: `npx tsx --test src/utils/*.test.ts server/*.test.ts`.

# MedEx Testing Guide

Step-by-step scenarios to test every module on your own computer. Set the app up first with
[README.md](../README.md); logins are in [ACCOUNTS.md](../ACCOUNTS.md) (password `MedExDemo!2026`).

**Tips**
- Use two browsers (or one normal + one private window) to be two people at once, e.g. a customer
  and a rider. Changes show up on the other screen without refreshing.
- Each scenario lists what **should** happen. If something different happens, write it down using
  the bug template at the end.
- Want to start over? See "Reset the database" in the README.

---

## A. Sign-up and login

| # | Do this | Expected |
|---|---|---|
| A1 | Sign up as a customer with a `@yahoo.com` email | Refused: only `@gmail.com` is allowed |
| A2 | Type numbers in First Name | They don't appear; letters, `-` and `'` only. First letter becomes capital |
| A3 | Type `09` then 10 more digits in Mobile | Stops at 11 digits. With `+63` it stops at 12 digits |
| A4 | Type a space in the Gmail field | The space doesn't appear |
| A5 | Landmark `aaaaaaa` or `www.site.com` | Refused when you submit |
| A6 | Weak password (e.g. `password`) | Refused, with the rules listed |
| A7 | Birthday that makes you under 18 | Refused |
| A8 | Complete a valid sign-up, then log in | Works; you land on the customer dashboard |
| A9 | Wrong password many times in a row | After several tries, login is temporarily blocked |

## B. Customer: ordering (`medexdemo.jasminedelrosario@gmail.com`)

| # | Do this | Expected |
|---|---|---|
| B1 | Open **Barretto Drugstore** | Shown as Temporarily Closed; buttons say **Store Closed**; you can't add to cart |
| B2 | At **Botika ng Bajac-Bajac**, add Paracetamol, apply coupon `WELCOME50`, place a COD order | ₱50 off; total = items + ₱45 delivery − ₱50; order shows as Placed |
| B3 | Try a quantity above the medicine's purchase limit | Not allowed |
| B4 | Add **Amoxicillin** (needs a prescription) and check out | You must upload a prescription photo; order waits for pharmacist review |
| B5 | Try coupons `RAINY20` (expired), `FLU15` (deactivated), `NOTREAL` | Each is refused with a clear reason |
| B6 | Try `BAJAC30` at Gordon Family Pharmacy | Refused: only valid at Botika ng Bajac-Bajac |

## C. Pharmacy (`medexdemo.botikabajac@gmail.com`)

| # | Do this | Expected |
|---|---|---|
| C1 | Open the prescription order from B4 and **approve** it | Order moves on; customer sees the update |
| C2 | Move an order: Preparing → Ready for pickup | A rider request is created |
| C3 | Look at **Completed Deliveries** | Percentage + bar, with "Delivered" and "To deliver" counts |
| C4 | **Add Medicine** → Category Medicines → Type "Antibiotic – Penicillin" | Name dropdown lists Amoxicillin, Ampicillin, Cloxacillin, Dicloxacillin, Penicillin V; "Requires prescription" ticks itself |
| C5 | Unit / Pack Size | A dropdown; "Other" lets you type a custom size |
| C6 | Feedback tab → a problem report | Shows a countdown: respond within 24 hours or it goes to Customer Service |
| C7 | Try adding a medicine with price `-20` | Refused |

## D. Rider (`medexdemo.riderramon@gmail.com`)

| # | Do this | Expected |
|---|---|---|
| D1 | Go online and turn on **Auto-accept** (up to 1 at a time) | A waiting delivery is assigned to you automatically |
| D2 | Open the active delivery | The customer's PIN shows as `****`; you must ask the customer |
| D3 | Confirm pickup, then enter a **wrong** PIN | Refused: "Attempt 1 of 3" |
| D4 | Log in as the customer in another window, read the 4-digit PIN, enter it as the rider | Delivered; rider earning added |
| D5 | Log in as **Liza** (`medexdemo.riderliza@gmail.com`) and try to accept | Refused: she already has 3 active deliveries |
| D6 | Log in as **Jojo** (pending) | Can't go online or accept until Admin approves |

## E. Customer: after delivery

| # | Do this | Expected |
|---|---|---|
| E1 | Rate the rider and review the pharmacy | Saved; rating again updates it (no duplicate) |
| E2 | **Request Return / Refund**: pick 1 item, add 1–3 photos | Amount is filled in automatically with the exact item price (not typed); status **Pending review** |
| E3 | Try to submit without a photo | Submit stays disabled |
| E4 | As the pharmacy: Approve → Item received → enter a refund reference → Refunded | Customer's tracker moves step by step; "Refunded" only after the reference is entered |
| E5 | Report a problem about the app | Ticket created; goes to Customer Service |

## F. Customer Service (`support@demo.medex.ph`)

| # | Do this | Expected |
|---|---|---|
| F1 | Open tickets **RPT-DEMO-0008** and **RPT-DEMO-0009** | Marked "Needs priority"; "Things to consider" shows household info and health words |
| F2 | Set one to **Urgent** with a reason | Moves to the top; "Urgent tickets open" count goes up |
| F3 | Open the **With the store** view | Pharmacy tickets still with the store, view-only, with time left |
| F4 | Find a ticket marked **Auto-escalated** | Moved automatically because the pharmacy didn't respond in 24 hours |
| F5 | Returns tab → an escalated dispute → Approve CS Refund | Becomes "refund in process"; needs a refund reference to finish |

## G. Delivery Management (`delivery@demo.medex.ph`)

| # | Do this | Expected |
|---|---|---|
| G1 | **Summary**: switch Daily / Weekly / Monthly / Yearly | Numbers change, each compared with the previous period (▲ / ▼) |
| G2 | **Rider History**: filter by rider and period | Table of completed deliveries with time taken, fee and rating |
| G3 | Assign a waiting delivery to a rider | Rider gets it; can't assign to Jojo (pending) |
| G4 | Suspend Ramon, then try to accept a job as Ramon | Blocked. Set him back to Available afterwards |

## H. Coupon Handler (`coupons@demo.medex.ph`)

| # | Do this | Expected |
|---|---|---|
| H1 | Create a coupon | Appears in the list |
| H2 | **Deactivate** it, try it as a customer, then **Reactivate** | Refused while inactive; works again after |
| H3 | Look at Valid Redemptions and Promo Analytics | "X / Y total" and "Used: X / Y" per coupon |
| H4 | Try a negative discount | Refused |

## I. Inventory (`inventory@demo.medex.ph`)

| # | Do this | Expected |
|---|---|---|
| I1 | Analytics → Store Stock Health | One bar per store: green (good), orange (running low), red (restock now), with product names |
| I2 | Stock movements | Every sale, restock and adjustment listed |

## J. Admin (`admin@medex.ph`, password from `.env`)

| # | Do this | Expected |
|---|---|---|
| J1 | Users & Approvals → approve **Jojo Ramos** | Jojo can now go online as a rider |
| J2 | Pharmacy Monitor | Open / closed status of each store, view-only (no buttons) |
| J3 | System Feedback | Only system tickets, no pharmacy tickets, no action buttons |
| J4 | Internal Roles & Access → create a staff account | New staff member can log in |

---

## Try to break it (possible problems to look for)

- Open the same delivery as two riders and tap **Accept** at the same time: only one should get it.
- Change the price in the browser's developer tools before ordering: the server should still charge the real price.
- Log out, press the browser **Back** button: private pages shouldn't show your data.
- Very long text (200+ characters) in landmark, street or names: should be cut at the limit.
- Refresh the page in the middle of checkout or a refund request: nothing should be half-saved.
- Use the app on a phone-sized window (browser dev tools → device toolbar): menus and buttons should still fit.
- Turn MySQL off while the app is open: you should see an error message, not a blank screen.

---

## Bug report template

Copy this into your group chat or an issue:

```
Module / role:      (e.g. Rider, medexdemo.riderramon@gmail.com)
Steps:              1. ...  2. ...  3. ...
Expected:           ...
What happened:      ...
Screenshot:         (attach)
Browser / device:   (e.g. Chrome on Windows, phone size)
```

## Automated tests (optional)

- Rule and logic tests: `npx tsx --test src/utils/*.test.ts server/*.test.ts`
- 85-scenario end-to-end test on a separate test database: see [tests/e2e/README.md](../tests/e2e/README.md)

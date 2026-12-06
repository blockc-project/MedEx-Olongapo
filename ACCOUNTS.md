# MedEx Demo Accounts

These accounts exist **after you import `database/medex_sample_data.sql`** (see [README.md](README.md)).
They are for local testing only.

> **Password for every demo account:** `MedExDemo!2026`
> **Password for admin demo account:** `MedExOfBlockClolz?!`
>
> **Admin** (`admin@medex.ph`) is the exception. Its password is whatever you put in
> `ADMIN_INITIAL_PASSWORD` in your `.env` before the first start. If you left it blank, the
> sign-in screen asks you to set one the first time.

Customer, pharmacy and rider accounts must use `@gmail.com` addresses. These are made-up
addresses that only exist in your local database; no email is ever sent to them.

---

## 1. Admin

| Email | Name | Use it to test |
|---|---|---|
| `admin@medex.ph` | Nadia Villanueva | Approving accounts (approve rider Jojo), Internal Roles & Access, read-only Pharmacy Monitor, System Feedback, Audit Logs |

## 2. Internal staff

| Department | Email | Name | Use it to test |
|---|---|---|---|
| Customer Service | `support@demo.medex.ph` | Joy Pascual | Ticket priority (Urgent / High / Normal / Low), "With the store" view, auto-escalated tickets, return and refund disputes |
| Delivery Management | `delivery@demo.medex.ph` | Leo Fernandez | Assigning riders, Rider Delivery History, Daily / Weekly / Monthly / Yearly summary, suspending a rider |
| Coupon Handler | `coupons@demo.medex.ph` | Grace Lim | Creating coupons, Deactivate / Reactivate, "Used X / Y", Promo Analytics |
| Inventory Management | `inventory@demo.medex.ph` | Noel Cruz | Stock Health bars (green / orange / red), stock movement history |

## 3. Pharmacies

| Pharmacy | Email | Owner / pharmacist | Status for demos |
|---|---|---|---|
| Botika ng Bajac-Bajac | `medexdemo.botikabajac@gmail.com` | Rosa Mendoza | **Open 24 hours.** Has a prescription waiting for review and a low-stock item (Surgical Face Mask) |
| Gordon Family Pharmacy | `medexdemo.gordonpharmacy@gmail.com` | Carlo Bautista | Normal hours; the busiest store (most orders and reviews) |
| Kalaklan Botica | `medexdemo.kalaklanbotica@gmail.com` | Miguel Torres | Normal hours; has the most sales |
| Barretto Drugstore | `medexdemo.barrettodrug@gmail.com` | Teresa Aquino | **Temporarily Closed.** Customers cannot order (shows "Store Closed"); has an out-of-stock item (Loperamide) |

## 4. Riders

| Email | Name | Vehicle | Status for demos |
|---|---|---|---|
| `medexdemo.riderramon@gmail.com` | Ramon Castillo | Motorcycle | Approved, online, has room for jobs. **Best for testing Auto-accept** |
| `medexdemo.riderliza@gmail.com` | Liza Navarro | Motorcycle | Approved, already carrying 3 deliveries (the maximum), so she can't accept more |
| `medexdemo.riderjojo@gmail.com` | Jojo Ramos | Bicycle | **Pending approval.** Log in as Admin to approve him |

## 5. Customers (residents)

**Start with these:**

| Email | Name | Barangay | Household | Why it's useful |
|---|---|---|---|---|
| `medexdemo.juandelacruz@gmail.com` | Juan Dela Cruz | East Bajac-Bajac | Young child | 15 orders, several of them live right now (placed, preparing, out for delivery) |
| `medexdemo.mariasantos@gmail.com` | Maria Santos | East Tapinac | — | Has an order waiting for prescription review |
| `medexdemo.jasminedelrosario@gmail.com` | Jasmine Del Rosario | Barretto | Pregnant | **No orders yet.** Good for a first order with the `WELCOME50` coupon |
| `medexdemo.paolofernandez@gmail.com` | Paolo Fernandez | West Bajac-Bajac | PWD | **No orders yet** |
| `medexdemo.robertoaquino@gmail.com` | Roberto Aquino | West Bajac-Bajac | Senior | Has orders out for delivery |
| `medexdemo.lourdesmendoza@gmail.com` | Lourdes Mendoza | Pag-asa | Senior + PWD | 6 past orders |

**More customers:**

| Email | Name | Barangay | Household | Orders |
|---|---|---|---|---|
| `medexdemo.pedroreyes@gmail.com` | Pedro Reyes | Barretto | Senior | 6 |
| `medexdemo.anagarcia@gmail.com` | Ana Garcia | Kalaklan | Pregnant | 7 |
| `medexdemo.carmelavillanueva@gmail.com` | Carmela Villanueva | East Bajac-Bajac | Young child | 2 |
| `medexdemo.markanthonysantos@gmail.com` | Mark Anthony Santos | East Tapinac | — | 6 |
| `medexdemo.ernestobautista@gmail.com` | Ernesto Bautista | Kalaklan | Senior | 4 |
| `medexdemo.kristineramos@gmail.com` | Kristine Ramos | East Bajac-Bajac | Young child | 5 |
| `medexdemo.angelicacruz@gmail.com` | Angelica Cruz | East Tapinac | — | 5 |
| `medexdemo.danilooneal@gmail.com` | Danilo O'Neal | Barretto | Young child | 3 |
| `medexdemo.maricelnavarro@gmail.com` | Maricel Navarro | Pag-asa | Pregnant | 6 |
| `medexdemo.josedelapaz@gmail.com` | Jose Dela Paz | Kalaklan | Senior | 4 |

## 6. Coupons in the sample data

| Code | What it does | State |
|---|---|---|
| `WELCOME50` | ₱50 off a first order (min ₱200) | Active, new customers only |
| `SENIOR10` | 10% off (max ₱100, min ₱150) | Active |
| `BAJAC30` | ₱30 off at Botika ng Bajac-Bajac only (min ₱150) | Active |
| `FREESHIP` | ₱45 off (min ₱300), unlimited uses | Active, repeat customers |
| `FLU15` | 15% off | **Deactivated** (should be refused) |
| `RAINY20` | ₱20 off | **Expired** (should be refused) |

---

Want a fresh start? Follow **"Reset the database"** in [README.md](README.md) (drop the database,
then import the two SQL files again). Your test changes are wiped and every account above comes back
as described.

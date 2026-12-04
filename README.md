# MedEx Olongapo

Online pharmacy locator, medicine ordering and delivery platform for Olongapo City, with separate
dashboards for customers, pharmacies, riders, Admin, and four internal departments (Customer Service,
Delivery Management, Coupons, Inventory).

Built with React + Vite (frontend), Express + TypeScript (server) and MySQL / MariaDB (XAMPP).

---

## Quick start (Windows + XAMPP)

About 10 minutes the first time.

### 1. Install the tools

| Tool | Version | Download |
|---|---|---|
| **Node.js** | 22 LTS recommended (20.19 or newer works) | https://nodejs.org |
| **XAMPP** | Any recent version (includes MySQL/MariaDB + phpMyAdmin) | https://www.apachefriends.org |
| **Git** | Any | https://git-scm.com |

Check Node after installing: open a new terminal and run `node -v`.

### 2. Get the project

```powershell
git clone https://github.com/JOHN-TOPHER/medex-olongapo.git medex
cd medex
npm install
```

`npm install` downloads the libraries into `node_modules` and takes a few minutes.

### 3. Start MySQL

Open the **XAMPP Control Panel** and click **Start** next to **MySQL**. Also start **Apache** if you
want to use phpMyAdmin in the next step.

### 4. Create the database (import 2 files, in this order)

**Option A: phpMyAdmin (easiest)**

1. Go to http://localhost/phpmyadmin
2. Click the **Import** tab (top menu, with no database selected), choose
   **`database/medex_mysql_schema.sql`**, click **Import**. This creates the `medex_olongapo` database.
3. Click **`medex_olongapo`** in the left list, open **Import** again, choose
   **`database/medex_sample_data.sql`**, click **Import**. This loads the demo accounts and data.

**Option B: command line (PowerShell, from the project folder)**

```powershell
cmd /c "C:\xampp\mysql\bin\mysql.exe -u root < database\medex_mysql_schema.sql"
cmd /c "C:\xampp\mysql\bin\mysql.exe -u root medex_olongapo < database\medex_sample_data.sql"
```

### 5. Create your settings file

```powershell
Copy-Item .env.example .env
```

The defaults already match XAMPP (user `root`, empty password). Only edit `.env` if your MySQL has
a password (`MYSQL_PASSWORD`) or you want a different admin password (`ADMIN_INITIAL_PASSWORD`).

### 6. Run it

```powershell
npm run dev
```

When it's ready, the terminal shows:

```
[MedEx Server] Running on http://0.0.0.0:3000 (Database: MySQL CONNECTED | PayMongo: sandbox)
```

Open **http://localhost:3000** in your browser. Press `Ctrl + C` in the terminal to stop.

### 7. Log in

All demo logins are in **[ACCOUNTS.md](ACCOUNTS.md)**. Most use the password **`MedExDemo!2026`**;
Admin (`admin@medex.ph`) uses `ADMIN_INITIAL_PASSWORD` from your `.env` (default `MedExAdmin!2026`).

Then follow **[docs/TESTING_GUIDE.md](docs/TESTING_GUIDE.md)** to test each module.

---

## Every time after the first setup

1. Start **MySQL** in XAMPP.
2. In the project folder: `npm run dev`
3. Open http://localhost:3000

After pulling new changes from GitHub, run `npm install` again before `npm run dev`.

## Reset the database (fresh demo data)

Importing again on top of an existing database does **not** reset it. Drop it first:

- **phpMyAdmin:** click `medex_olongapo` → **Operations** → **Drop the database**, then repeat step 4.
- **PowerShell:**
  ```powershell
  cmd /c "C:\xampp\mysql\bin\mysql.exe -u root -e ""DROP DATABASE IF EXISTS medex_olongapo"""
  ```
  then run the two import commands from step 4 again.

Restart `npm run dev` afterwards.

---

## Troubleshooting

| Problem | Fix |
|---|---|
| Terminal says **`Database: MySQL PREVIEW FALLBACK`** | MySQL isn't running or `.env` is wrong. Start MySQL in XAMPP, check `MYSQL_PASSWORD` in `.env`, then restart `npm run dev`. |
| **`Access denied for user 'root'`** | Your MySQL root has a password. Put it in `MYSQL_PASSWORD` in `.env`. |
| **`Unknown database 'medex_olongapo'`** | Step 4 wasn't done (or only the second file was imported). Import `medex_mysql_schema.sql` first. |
| **`EADDRINUSE: address already in use :::3000`** | The app is already running in another terminal. Close it, or run `$env:PORT=3002; npm run dev` and open http://localhost:3002 |
| MySQL won't start in XAMPP (port 3306 busy) | Another MySQL is installed. Stop it in Windows Services, or change XAMPP's MySQL port and `MYSQL_PORT` in `.env`. |
| **`'tsx' is not recognized`** / missing modules | Run `npm install` in the project folder. |
| Can't log in as Admin | The admin password is only applied when the server starts and the admin has no password yet. Check `ADMIN_INITIAL_PASSWORD` in `.env`, reset the database, then restart. |
| Customer sign-up says only Gmail is allowed | That's a rule: customers, pharmacies and riders must use `@gmail.com`. Staff use `@demo.medex.ph`. |
| phpMyAdmin import fails with a size limit | Use Option B (command line) in step 4. |
| A yellow `(!) Your Vite config uses features…` warning | Harmless; ignore it. |

---

## Project structure

```
medex/
├── server.ts                  Starts the Express server + Vite (npm run dev)
├── server/                    API routes, MySQL access, login/sessions, auto-escalation job
├── src/
│   ├── components/            Screens for each role (resident, merchant, rider, admin, departments)
│   ├── context/               App state and actions
│   └── utils/                 Business rules (orders, coupons, returns, input rules, delivery summary)
├── database/
│   ├── medex_mysql_schema.sql Tables (import first)
│   └── medex_sample_data.sql  Demo accounts and data (import second)
├── public/                    Icons, banners, policies PDF
├── tests/e2e/                 85-scenario end-to-end test (see tests/e2e/README.md)
├── docs/                      Testing guide, test report, security notes
├── ACCOUNTS.md                Demo logins
└── .env.example               Settings template (copy to .env)
```

## Automated tests

```powershell
npx tsx --test src/utils/*.test.ts server/*.test.ts   # rule and logic tests
npx tsc --noEmit                                      # type check
```

The end-to-end scenario test (85 scenarios, run on a separate test database) is described in
[tests/e2e/README.md](tests/e2e/README.md). The latest results are in
[docs/MedEx_Test_Report.md](docs/MedEx_Test_Report.md).

## Notes

- Payments run in **GCash sandbox (test) mode**; no real money moves.
- The demo Gmail addresses are made up and exist only in your local database.
- Uploaded files (prescriptions, documents) are saved in `uploads/`, which is not committed to Git.

# Creating the first Super Administrator and enrolling an authenticator app

This guide is for the site owner. It uses the local development site (`worthacent_dev`, http://localhost:3001). The same steps apply on the production server in Phase 12, with a real email provider instead of the local outbox.

**Ground rules**
- Nobody, including the developer, ever needs your password, authenticator setup key, one-time codes or recovery codes. Never send them in chat, email, tickets or screenshots.
- The Super Administrator role can only be granted from a terminal on the machine that holds the database settings. No web page, API or default account can grant it, and no default password exists.
- Use a long, unique password (a password manager is the easiest way), and an authenticator app you control (for example the one built into your password manager, or a dedicated authenticator app on your phone).

## 1. Create your account

1. Start the site if it is not running: `npm.cmd run dev` (it listens on this computer only). If the review server is already running on port 3001, use it.
2. Open http://localhost:3001/register/ and register with **your own** email address and a new, unique password.
3. Confirm the address. On this local site emails are not sent; they appear in the development outbox at http://localhost:3001/dev/outbox/ (reachable only from this computer). Open the newest "Confirm your email for WorthACent" message and follow its link.
4. Do not sign in yet (if you did, that's fine: the next step signs you out).

## 2. Grant the Super Administrator role (terminal)

In a PowerShell window in the project folder:

```powershell
# Dry run: shows what would change and changes nothing
npm.cmd run admin:role -- --email <your address> --role super_admin

# Apply
npm.cmd run admin:role -- --email <your address> --role super_admin --confirm
```

- It refuses accounts whose email is not confirmed.
- It prints only the database name and the account id: no password, no connection string.
- The change is recorded in the audit log (actor "Command line"), and every session of the account is ended.
- It reminds you that the role requires two-factor authentication.

## 3. Enrol your authenticator app

1. Sign in at http://localhost:3001/login/. You are taken to **Admin → Security**; the rest of the admin area stays closed until 2FA is on.
2. Enter your password and choose **Start setup**.
3. In your authenticator app, add an account and choose to **enter a setup key** (time-based, 6 digits). Type the key shown on the page. On a device that has the app, you can instead use **open the setup link**.
   - Do this privately. Do not photograph or screenshot the page, and do not paste the key anywhere else.
4. **Save the 10 recovery codes** shown on the same page: in your password manager, or printed and stored somewhere safe. Each works once if you lose your authenticator. They are not shown again after you leave the page.
5. Enter the 6-digit code from the app and choose **Turn on two-factor authentication**. Your other devices are signed out, and the page confirms that 2FA is on.

## 4. Signing in from now on

1. Email and password, then
2. the current 6-digit code from your app (or one unused recovery code via **Use a recovery code instead**).

Protections that apply automatically:
- A code can be used once. If a code was just used, wait for the next one.
- A sign-in step expires after 10 minutes and allows 5 codes; 10 wrong codes in a row pause two-factor sign-in for the account for 15 minutes.
- "Remember this device" is never offered.

## 5. Recovery codes and lost devices

- **New recovery codes:** Admin → Security → *Create new recovery codes* (password required). Old codes stop working.
- **Lost phone, but you have recovery codes:** sign in with a recovery code, then create new recovery codes.
- **Lost phone and all recovery codes, or moving to a new phone:** administrators cannot turn 2FA off in the browser. From a terminal on the server:

  ```powershell
  npm.cmd run admin:reset-2fa -- --email <address>            # dry run
  npm.cmd run admin:reset-2fa -- --email <address> --confirm
  ```

  This removes the old authenticator and recovery codes, signs the account out everywhere, and is audited. At the next sign-in the account must enrol again (step 3). For anyone other than yourself, confirm their identity outside the website first.

## 6. Other staff

After you are enrolled, other staff register normally and confirm their email; you then assign their role with `admin:role` (and, in milestone 8C, from the admin users screen). Administrators can grant Moderator and Editor; only a Super Administrator can grant Administrator or Super Administrator. Keep at least two people with administrator rights once the team grows, so a lost device never locks the site out; the last Super Administrator cannot be demoted.

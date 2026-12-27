# Deployment and operations

How SOMclass runs for real schools: one Linux server, nightly backups kept
outside it, and alerts when something breaks. Everything here is free except
the server, the domain and the backup storage (a few cents a month).

Replace `somclass.com` with the real domain everywhere, also in
`deploy/nginx/*.conf`.

## What you need

| What | Suggestion | Why |
|------|------------|-----|
| A server | Ubuntu 24.04, 2 vCPU, 4 GB RAM, always on (no sleeping tier) | API, database and web app (NFR-08) |
| A domain | `somclass.com`, with A records for `@`, `www`, `app` and `api` pointing at the server | HTTPS |
| Backup storage | A **private** bucket on Cloudflare R2 or any S3 service, not the public bucket of the photos | Backups outside the server (NFR-09) |
| Alerts | An e-mail account that sends them (a separate Gmail with an app password), or a Telegram or Slack webhook | Errors, crashes and failed backups |
| Uptime monitor | UptimeRobot (free), checking `https://api.somclass.com/api/health` every 5 minutes | Tells you when the site is down |
| Backup monitor | healthchecks.io (free), one check, daily, 2 hours grace | Tells you when a backup did *not* happen |

## Server setup (once)

As root:

```bash
apt update && apt install -y nginx mysql-server git curl certbot python3-certbot-nginx
curl -fsSL https://deb.nodesource.com/setup_22.x | bash - && apt install -y nodejs
timedatectl set-timezone Africa/Addis_Ababa

adduser --disabled-password --gecos "" somclass
mkdir -p /srv/somclass/{releases,shared/files/uploads,shared/files/backups}
git clone <repository-url> /srv/somclass/repo
chown -R somclass: /srv/somclass
echo 'somclass ALL=(root) NOPASSWD: /usr/bin/systemctl restart somclass' > /etc/sudoers.d/somclass
```

Database: put two new passwords in `deploy/database-users.sql`, then
`mysql < /srv/somclass/repo/deploy/database-users.sql`. The server works as
`somclass_app`, which can only read and write rows; migrations and backups use
`somclass_admin` (SEC-20). Give the database enough memory, or many schools at
once are slow:

```bash
cp /srv/somclass/repo/deploy/mysql/somclass.cnf /etc/mysql/mysql.conf.d/ && systemctl restart mysql
```

Settings, as the user `somclass`:

```bash
cp /srv/somclass/repo/backend/.env.example /srv/somclass/shared/backend.env
echo "VITE_API_URL=https://api.somclass.com" > /srv/somclass/shared/frontend.env
chmod 600 /srv/somclass/shared/backend.env
```

In `backend.env`: `NODE_ENV=production`, `DB_NAME=somclass_prod`, the two
database users, a new `ACCESS_TOKEN_SECRET`, `DEFAULT_ADMIN_PASSWORD`,
`CORS_ORIGIN=https://somclass.com`, `RATE_LIMITING=true`, `TWO_FACTOR_REQUIRED=true`,
`BACKUP_KEY`, the `BACKUP_S3_*` values, `BACKUP_PING_URL`, and `ALERT_EMAIL_TO` with `SMTP_*`
(or `ALERT_WEBHOOK_URL`, or both). The file explains each one. The server
refuses to start with unsafe values and says which.

**Keep a copy of `BACKUP_KEY` outside the server** (a password manager).
Without it no backup can be read.

Services, as root:

```bash
cp /srv/somclass/repo/deploy/systemd/* /etc/systemd/system/
systemctl daemon-reload
systemctl enable somclass somclass-backup.timer somclass-backup-check.timer
cp /srv/somclass/repo/deploy/release.sh /srv/somclass/release.sh
sudo -u somclass /srv/somclass/release.sh        # first version
systemctl start somclass-backup.timer somclass-backup-check.timer
install -D -m 644 /srv/somclass/repo/deploy/journald/somclass.conf /etc/systemd/journald.conf.d/somclass.conf
systemctl restart systemd-journald                # logs kept 30 days at most

ln -s /srv/somclass/current/deploy/nginx/somclass.conf /etc/nginx/sites-enabled/somclass
rm /etc/nginx/sites-enabled/default
nginx -t && systemctl reload nginx
certbot --nginx -d somclass.com -d www.somclass.com -d app.somclass.com -d api.somclass.com
```

Then, in this order:

1. Sign in at `https://somclass.com/platform/login` as `admin` and change the password.
2. `cd /srv/somclass/current/backend && npm run alert:test`: it prints `sent` for each
   way, and the message must arrive (look in spam the first time).
3. `npm run backup` then `npm run backup:check`: both must end without an error.
4. Add the uptime and backup monitors.
5. `npm run db:demo` makes the school `DEMO` with invented people, and prints
   one password for all its accounts. Put it in `shared/backend.env` as
   `SMOKE_PASSWORD`: after each release the check signs in to it. It sees only its
   own data, like every school. Do not give this password to visitors: for
   showing SOMclass to schools, make a `DEMO` on a staging server as well.
6. The speed test below, before the first school starts.

## Speed test

The specification asks for 100 schools of 1,000 students on one server, lists
under 500 ms and dashboards under 1 s (NFR-01, NFR-06). On the new server, as
the `somclass` user:

```bash
cd /srv/somclass/current/backend && npm run perf
```

It makes the database `somclass_prod_perf` with the admin user, fills it with
invented schools (an hour or more the first time; stopped, it goes on where it
was), then prints the time of each page for an office user, a teacher and a
parent, and for ten schools at once. It ends with `All fast enough` or names
the pages that are not. It never touches `somclass_prod`. Afterwards:
`DROP DATABASE somclass_prod_perf;`

It also prints the database memory. If the data is larger, many schools at once
are slow: see `deploy/mysql/somclass.cnf`. On a development PC with XAMPP
(16 MB) one school is fast but ten at once are not; that says nothing about the
server.

## A new version

```bash
sudo -u somclass /srv/somclass/release.sh          # newest main
sudo -u somclass /srv/somclass/release.sh v1.3     # a tag
```

Before it, run the browser tests on your computer: `cd e2e && npm test`
([testing](testing.md#browser-tests)).

It builds the version next to the live one, takes a backup, runs the
migrations, switches over and waits until `/api/health` answers with the new
release. Then `npm run smoke` signs in to the demo school, opens its dashboard,
records a payment of 1 ETB and cancels it (spec 14.2, step 4). If either fails,
it goes back to the previous version by itself.

### Rollback

`/srv/somclass/release.sh --back` starts the previous version again. The
database keeps the newer tables; this is fine as long as migrations only add
things, which is the rule here. When a migration changed data, restore the
backup that the release took (it is the newest before the release time).

## Backups

| When | What | Kept |
|------|------|------|
| Every night 02:00 | Database (`mysqldump`), and the photos when they are on this server | 30 days in the bucket, 7 on the server |
| Every release | The same, before the migrations | as above |
| 1st of every month | `backup:check` restores the newest backup into a scratch database and counts its rows | — |

Files are gzip-compressed and encrypted with AES-256-GCM (`utils/backup.js`).
The nightly run opens `BACKUP_PING_URL` when it succeeded and sends an alert
when it failed. `journalctl -u somclass-backup` shows the details.

### Restore after losing the server (RTO 4 hours)

1. Set up a new server as above, with the same `backend.env` (and `BACKUP_KEY`).
   With a new `ACCESS_TOKEN_SECRET` the Super Admin signs in with a recovery
   code, or after `npm run 2fa:reset -- <username>`.
2. Download the newest `somclass-database-*.enc` from the bucket into
   `/srv/somclass/shared/files/backups/`.
3. `npm run backup:restore -- /srv/somclass/shared/files/backups/<file> somclass_prod`
   (it refuses a database that is not empty).
4. Photos: `node scripts/backup.js photos <uploads file> /srv/somclass/shared/files/uploads`.
5. `systemctl restart somclass`, sign in and check a school.

At most one day of work is lost (RPO 24 hours). Tell the schools which day to
enter again.

## Monitoring

- `GET /api/health`: 200 `{"status":"ok","release":"…"}` when the API and the
  database answer, 503 otherwise. No login needed; it shows nothing else.
- Alerts (`utils/alert.js`) for: errors 500, a crash of the server, a crash of
  the web app in someone's browser, a failed backup or restore check. The same
  message goes out at most once in 10 minutes and never carries names, phone
  numbers or request bodies. They go by e-mail, to a webhook, or both (below).
- Logs: `journalctl -u somclass` (one JSON line per request, with `requestId`).
  A user who sees an error can read its request id in the browser's network tab.

### Alerts by e-mail

`ALERT_EMAIL_TO` takes one or more addresses, separated by commas. The server
sends through an ordinary mail account, set in `SMTP_*`:

| Mail account | `SMTP_HOST` | `SMTP_PORT` | `SMTP_USER` and `SMTP_PASSWORD` |
|--------------|-------------|-------------|-------------------------------|
| Gmail | `smtp.gmail.com` | 587 | the address, and an app password (Google account → Security → 2-Step Verification → App passwords) |
| Mail of your own domain | from the mail provider | 587 or 465 | from the mail provider |

- Make a separate account for sending alerts, not someone's own mail: its
  password is in `backend.env`.
- In production port 587 must offer STARTTLS, or nothing is sent and the log
  says `alert not delivered`. Port 465 is TLS from the start.
- Some hosting companies block mail ports going out. Ask the provider to allow
  587 (or 465) before the server is bought.
- `ALERT_EMAIL_FROM` is needed only when `SMTP_USER` is a login name and not an
  address.

UptimeRobot and healthchecks.io send their own e-mails: give them the same
address.

## What the privacy page promises

`/privacy` and `/terms` (`frontend/src/features/landing/content/so.js` and
`en.js`) tell schools how their data is kept. When one of these changes,
change both pages in the same release:

| Promise | What keeps it |
|---------|---------------|
| Data and photos on a server in Ethiopia | The server; `R2_*` left empty, so photos stay on it |
| Backups encrypted (AES-256), in Cloudflare R2, 30 days | `BACKUP_KEY`, `BACKUP_S3_*`, `BACKUP_KEEP_DAYS=30` |
| The team signs in with a password and a code | `TWO_FACTOR_REQUIRED=true` |
| A photo link stops within an hour | `backend/utils/mediaLinks.js` |
| Server logs 30 days at most | `deploy/journald/somclass.conf`; nginx's own logs are kept 14 days by Ubuntu |
| A school that leaves gets its data in Excel, then it is deleted | By hand: export from **Settings → Export data**, then remove the school's rows |

Ethiopia's Personal Data Protection Proclamation (No. 1321/2024) limits sending
personal data out of the country. Before the first school, ask a lawyer
whether encrypted backups in R2 are allowed, and what the school must tell
parents. If they are not, keep the backups in Ethiopia: `BACKUP_S3_*` works
with any S3-compatible storage, such as a second server running MinIO.

## Checklist before the first school (spec 14.3)

| Item | How it is met | Check |
|------|---------------|-------|
| Dev endpoints not mounted | Removed in Phase 0; tested | `npm test` (api.test.js) |
| Default admin password changed | `must_change_password` on the first admin | Sign in once |
| Super Admin needs a code from the phone | `TWO_FACTOR_REQUIRED=true` required in production | Sign in once; print the recovery codes and keep them outside the server |
| Strong unique JWT secret | Server refuses < 64 characters and the example | Starts |
| CORS origin and cookie | `CORS_ORIGIN` must be `https://` in production; cookie `Secure`, `SameSite=Strict` | Starts |
| HTTPS + HSTS | certbot; HSTS from helmet (API) and `security-headers.conf` (web) | `curl -I https://somclass.com` |
| DB user without DROP/GRANT | `somclass_app`; server refuses `root` in production | `deploy/database-users.sql` |
| Backups running, restore tested | Timers above | `npm run backup:check` |
| Error tracking and uptime | Alerts, UptimeRobot, healthchecks.io | `npm run alert:test` |
| Rate limits | `RATE_LIMITING=true` required in production; failed logins limited always | Starts |
| Database named somclass | `somclass_prod` | `.env` |

If Cloudflare's proxy is put in front of the server, `X-Forwarded-For` holds
Cloudflare's address: change `trust proxy` in `app.js` and the nginx
`proxy_set_header` line, or the limits per address will hit everyone at once.

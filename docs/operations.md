# Running Memory in production

For the people who install the app and look after it.

## What runs

| Part        | Details                                                                                   |
| ----------- | ----------------------------------------------------------------------------------------- |
| Process     | One Node.js process (`npm start`) listening on port **3000**.                             |
| Database    | None to install. Accounts, settings and metadata are small JSON files in the data folder. |
| Files       | Every upload, its resized copies and the converted videos, in the data folder.            |
| Video tools | ffmpeg and ffprobe, installed by `npm install` as static binaries.                        |
| Runtime     | Node.js 20.9 or newer. The Docker image has it.                                           |

There is nothing else to run: no database server, no queue, no cache. Run a single instance; the files are the
database.

**Resources.** Photos are light. Converting a video uses every CPU core for roughly the video's length, and
the app converts one video at a time. Plan disk space for about twice the size of the uploaded videos: the
original is kept next to the converted copy.

## The data folder

Everything worth keeping lives in **one folder**: `/app/data` in the container, `./data` otherwise (change it
with `DATA_DIR`). `docker-compose.yml` mounts a named volume there. If you write your own compose file or run
the image directly, mount a volume too, or every photo and account is gone when the container is replaced:

```yaml
services:
  memory:
    image: memory
    volumes:
      - /srv/memory/data:/app/data
```

The container runs as the unprivileged `node` user (uid 1000). A folder mounted from the host must be writable
by it: `chown -R 1000:1000 /srv/memory/data`.

At every start the app logs where the data is and warns when it is not on a mounted volume.

```
data/
  users.json       staff accounts (passwords hashed)
  settings.json    the secret that signs sessions, the friends passcode (hashed), the branding
  events.json      events
  branding/        the uploaded logo
  photos/<id>/     one folder per photo or video: the original, resized copies, video.mp4, meta.json
  backups/         the archives the backup schedule writes (BACKUP_DIR moves them elsewhere)
  tmp/             uploads in progress
```

`users.json` and `settings.json` are readable by the app's user only. Treat the whole folder as confidential:
it holds the private photos.

## First start

1. Start the app with an empty data folder.
2. Open the site. Until the first account exists, every page leads to `/setup`.
3. Read the setup code from the log: `docker compose logs memory | grep '\[setup\]'`
4. Enter the code, name the archive, and choose the super admin's username and password and, when the friends
   area is on, the friends passcode. The form says what is missing under each field.

The code proves that whoever does the setup can read the server log. A new code is printed at every start
until the setup is done; after that `/setup` is closed and sign-in happens at `/admin/login`.

## Settings

Every setting is an optional environment variable. Nothing secret has to be configured: the app creates its
own signing secret, and accounts are created on `/setup` and in the dashboard.

| Variable                    | Default                   | Meaning                                                                                           |
| --------------------------- | ------------------------- | ------------------------------------------------------------------------------------------------- |
| `DATA_DIR`                  | `./data`                  | Data folder. Relative paths start from the app folder.                                            |
| `FRIENDS_ENABLED`           | `true`                    | `false` removes the friends area: no passcode, no unlock page, private items for admins only.     |
| `SITE_NAME`                 | `Memory`                  | Starting name. The super admin changes it in Dashboard › Branding.                                |
| `SITE_ORGANIZATION`         | `Your organisation`       | Starting organisation name (footer, home page).                                                   |
| `SITE_TAGLINE`              | `Photo and video archive` | Starting small line above the home page heading.                                                  |
| `SITE_DESCRIPTION`          | a sentence                | Starting text under the home page heading.                                                        |
| `BRAND_PRIMARY_COLOR`       | `#2f5bd0`                 | Starting primary colour as `#rrggbb`.                                                             |
| `BRAND_SECONDARY_COLOR`     | `#0e8a83`                 | Starting secondary colour as `#rrggbb`.                                                           |
| `MAX_UPLOAD_MB`             | `100`                     | Largest photo accepted, in MB.                                                                    |
| `MAX_VIDEO_UPLOAD_MB`       | `2048`                    | Largest video accepted, in MB.                                                                    |
| `MAX_ARCHIVE_ITEMS`         | `2000`                    | Most items one bulk download may hold. A larger album is downloaded an event or a year at a time. |
| `MAX_CONTRIBUTION_MB`       | `200`                     | Largest file a visitor may send in for review.                                                    |
| `MAX_PENDING_CONTRIBUTIONS` | `500`                     | How much may wait for staff at once. Nothing more is taken in until the queue is shorter.         |
| `CONTRIBUTIONS_PER_HOUR`    | `60`                      | How many files one address may send in per hour.                                                  |
| `BACKUP_DIR`                | `<data>/backups`          | Where backups are written. Point it at another disk so losing one disk does not lose both.        |
| `SESSION_SECRET`            | generated                 | Fixed signing secret (32+ characters). Changing it signs everyone out.                            |
| `COOKIE_SECURE`             | automatic                 | `true` or `false` to force the `Secure` cookie flag. Automatic follows HTTPS.                     |
| `TRUST_PROXY`               | `true`                    | Trust `X-Real-IP` / `X-Forwarded-For` from the reverse proxy. Set `false` when there is no proxy. |
| `FFMPEG_PATH`               | bundled                   | Use this ffmpeg binary instead of the one installed by npm.                                       |
| `FFPROBE_PATH`              | bundled                   | Use this ffprobe binary instead of the one installed by npm.                                      |

What is set in the dashboard wins over the `SITE_*` and `BRAND_*` variables, which win over the defaults.
Examples: [.env.example](../.env.example).

## What visitors may do

Three things are off or narrow until the super admin widens them, in **Dashboard › Settings** and **Dashboard
› Backups**. The server checks each one on every request, so narrowing one takes effect at once.

| Setting                   | Starts as   | What it decides                                                       |
| ------------------------- | ----------- | --------------------------------------------------------------------- |
| Who may download an album | Admins only | Admins, admins and friends, or anyone who can see the album.          |
| Who may send photos in    | Nobody      | Friends with the passcode, or anyone who finds `/contribute`.         |
| Backups on a schedule     | Off         | How often, how many to keep, and whether the photos themselves go in. |

**Bulk downloads.** One ZIP file, written while it is sent, so nothing is built on disk first. Admins get the
originals; everyone else gets the web-sized copies, the same as the download button in the viewer. What ends
up inside is filtered item by item, so a visitor's archive never holds a private photo even when everyone may
download. Two archives are built at a time at most; a third request waits. Each file is read twice (once for
its checksum), which is what keeps the archive readable by every unpacking tool, Windows Explorer included.

**Photos sent in by visitors.** Nothing that arrives this way is in any list or on any page until a member of
staff accepts it in **Dashboard › Review**; it is stored private, it is never served to the sender, and the
sender is told only that the file arrived. On top of the setting there are three limits: the size of one file,
how many files one address may send per hour, and how much may wait for staff at once. Turning something down
is an ordinary delete, so an admin's refusal still waits for the super admin and can be undone.

Behind a proxy that does not set `X-Real-IP`, every visitor looks like one address and they share the hourly
limit. The same caveat already applies to password guessing.

## Backups

There are two halves to this, and both are needed:

1. **The catalogue** — accounts, settings, events and one small record per photo. This is what the backup
   schedule writes, and it is tiny.
2. **The files** — the originals and their copies. Enormous, and best handled by `rsync` to another machine,
   or by including them in the archive if the archive is small enough.

### The schedule

**Dashboard › Backups** (super admin only) switches it on, chooses how often, how many to keep and whether the
photos go in. The server writes each archive under a temporary name and renames it only when it is complete,
so a half-written file is never mistaken for a backup. Older ones are removed once the limit is reached. When
the machine was off over a due time, the next archive is written shortly after it comes back.

Archives are named `memory-backup-<date>-<time>.zip`, or `…-full.zip` when the photos are inside, and they are
readable by the app's own user alone.

> **An archive holds secrets**: the password hashes, the friends passcode and the cookie signing secret. Keep
> it where you would keep a password, and set `BACKUP_DIR` to a folder outside the data folder — a backup on
> the disk it is protecting is not a backup.

From the command line, for operators who would rather use cron:

```bash
npm run backup                   # the catalogue
npm run backup -- --with-media   # the photos and videos as well
npm run backup -- --keep 14
```

It only reads the data folder, so it is safe to run while the server is up.

### Copying the files off the machine

```bash
rsync -a --delete /srv/memory/data/ /backup/memory/
```

Every file is written in one step (a temporary file renamed into place), so copying while the app runs is
safe; an upload that happens during the copy may just be missing from that copy.

### Restoring

An archive is a plain ZIP laid out like the data folder, so restoring one needs no special tool.

```bash
# 1. Check the archive before you trust it.
unzip -t memory-backup-2026-12-02-0300.zip
unzip -p memory-backup-2026-12-02-0300.zip manifest.json

# 2. Stop the app. It keeps the catalogue in memory and would write over the restored files.
docker compose down

# 3. Unpack it and put its data folder back.
unzip -q memory-backup-2026-12-02-0300.zip -d /tmp/restore
rsync -a /tmp/restore/data/ /srv/memory/data/
chown -R 1000:1000 /srv/memory/data

# 4. Start the app again.
docker compose up -d
```

`manifest.json` says which version wrote the archive, when, whether the photos are inside, how many items,
events and accounts it holds, and every file in it with its size — so a short or truncated archive is obvious
before you restore it.

**A catalogue backup restores an archive whose photo files you still have.** Restoring it onto an empty disk
gives you the accounts, the events and every item's record, but the images themselves are missing and the
gallery shows nothing for them. Keep the two halves from the same evening together, and restore them together.

## Behind a reverse proxy

Allow large uploads, stream them straight to the app, and pass the visitor's address on (it is used to slow
down password guessing):

```nginx
server {
    listen 443 ssl;
    server_name photos.example.com;

    location / {
        proxy_pass http://127.0.0.1:3000;
        client_max_body_size 2100m;      # a bit more than MAX_VIDEO_UPLOAD_MB
        proxy_request_buffering off;     # stream uploads instead of buffering them
        proxy_read_timeout 600s;
        proxy_send_timeout 600s;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}

server {
    listen 80;
    server_name photos.example.com;
    return 301 https://$host$request_uri;
}
```

With `X-Forwarded-Proto https` the app marks its cookies `Secure` and sends `Strict-Transport-Security`.
`GET /api/health` answers `200` once the server accepts requests.

## Updating

```bash
git pull
docker compose up -d --build
```

The data folder is not part of the image, so an update never changes or removes data. Video conversions that
were interrupted continue after the restart.

## Logs worth knowing

| Log line starts with | Meaning                                                                                |
| -------------------- | -------------------------------------------------------------------------------------- |
| `[storage]`          | Where the data is; a warning if it is not on a mounted volume.                         |
| `[setup]`            | The setup code (until the first super admin exists), and when it was used.             |
| `[video]`            | ffmpeg or ffprobe missing, conversions resumed after a restart, a failed conversion.   |
| `[backup]`           | Each archive that was written, when the next one is due, and anything left out of one. |
| `[archive]`          | A file that was left out of a bulk download because it could not be read.              |
| `[session]`, `[api]` | Unexpected server errors. The visitor saw a generic message.                           |

## When the super admin password is lost

1. Stop the app. It keeps the accounts in memory and would overwrite your edit.
2. Open `data/users.json` and delete the one entry whose `"role"` is `"superadmin"`.
3. Start the app, read the new setup code from the log and open `/setup` again.

Photos, videos, events and the other admins are kept.

## Troubleshooting

| What you see                                           | What to do                                                                                      |
| ------------------------------------------------------ | ----------------------------------------------------------------------------------------------- |
| Photos are gone after a deploy                         | The data folder was not a volume. Mount it; the lost uploads cannot come back.                  |
| The app cannot write to the data folder                | The mounted folder is not writable by uid 1000. `chown` it (see above).                         |
| "This file is too large"                               | Raise `MAX_UPLOAD_MB` / `MAX_VIDEO_UPLOAD_MB` and the proxy's `client_max_body_size`.           |
| Upload stops at 100 % and fails after a while          | Proxy timeout. Raise `proxy_read_timeout` and turn off request buffering.                       |
| "Video support is not available: ffmpeg was not found" | Install ffmpeg in the image, or set `FFMPEG_PATH` and `FFPROBE_PATH`.                           |
| A video stays "Waiting"                                | Videos are converted one after another. It starts when the one before it ends.                  |
| A video shows "Failed"                                 | The file is damaged or in a format ffmpeg cannot read. Admins see the reason when they open it. |
| "Too many attempts. Try again in a few minutes."       | Several wrong passwords or passcodes from one address or for one account. Wait 10 minutes.      |
| Everyone gets "Too many attempts" at once              | The proxy does not set `X-Real-IP`, so all visitors look like one address.                      |
| The home page shows the minimal style                  | Too few public photos for the chosen style yet. It appears once there are more.                 |
| The photos on the home page do not move                | "Reduce motion" is on in the visitor's system settings. They stay still on purpose.             |
| Everyone was signed out                                | Normal after `SESSION_SECRET` changes. Friends are signed out when the passcode changes.        |
| `/admin/login` keeps sending you to `/setup`           | No super admin exists yet. Complete the setup.                                                  |
| "Downloading a whole album is not switched on for you" | The setting in Dashboard › Settings is narrower than this visitor. Widen it, or sign in.        |
| "That is more than 2000 items"                         | Download one event, or one year, at a time, or raise `MAX_ARCHIVE_ITEMS`.                       |
| A bulk download is slow to start                       | Two archives are built at a time; a third waits. Each file is also read once for its checksum.  |
| "This archive is not taking photos from visitors"      | The contributions setting is off, or narrower than this visitor.                                |
| "There is a lot waiting to be looked at"               | `MAX_PENDING_CONTRIBUTIONS` is reached. Work through Dashboard › Review, or raise it.           |
| A visitor's upload is refused as too large             | `MAX_CONTRIBUTION_MB` is smaller than `MAX_UPLOAD_MB` on purpose. Raise it if you mean to.      |
| The last backup says it did not work                   | The reason is on the line starting `[backup]`. Usually no room on disk, or no write permission. |
| A restored archive shows no photos                     | It was a catalogue backup. The image files come from `rsync` or from a `…-full.zip`.            |

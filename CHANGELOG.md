# Changelog

Notable changes to Memory. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and
the project follows [semantic versioning](https://semver.org/).

## 1.1.0 — 2026-12-02

Four things an archive turns out to need once a team really uses one: taking a whole event away, letting
people send their own photos in, fixing the dates of files that carried none, and knowing there is a backup.

Nothing in this release changes the data folder's format, and nothing new is switched on by an upgrade: bulk
downloads stay with the admins, visitors cannot send anything in, and no backup is written until the owner
asks for one.

### Added

- **Bulk download.** A whole event, a filtered gallery or a selection comes down as one ZIP file, written
  while it is sent so nothing is built on disk first. **Dashboard › Settings** decides who may: admins only
  (the default), admins and friends with the passcode, or anyone who can see the album. What ends up inside is
  filtered item by item, so a visitor's archive never holds a private photo. Admins receive the originals;
  everyone else the web-sized copies.
- **Photos sent in by visitors.** `/contribute` takes photos and videos from friends or from anyone, as the
  setting says, with an optional name, a note and the event the sender has in mind. Nothing that arrives this
  way is in any list or on any page until a member of staff accepts it in **Dashboard › Review** and chooses
  its audience and its event. Turning something down is an ordinary delete, so an admin's refusal still waits
  for the super admin and can be undone. Size, how many files one address may send per hour and how much may
  wait at once are all limited.
- **Backups.** **Dashboard › Backups** switches on a schedule that writes one ZIP per run — the catalogue
  (accounts, settings, events and one small record per item) and, if asked for, the photos and videos too. It
  keeps as many as you choose, says when the next one is due, and lets the owner write one now, download one
  or remove one. An archive is laid out exactly like the data folder and carries a `manifest.json`, so
  restoring it is unpacking it over that folder. `npm run backup` does the same from the command line, for
  operators who would rather use cron.
- **Dates for many items at once.** The date editor now does three things: give a whole selection the same
  moment, move every item by the same amount (which keeps their order and the gaps between them — the fix for
  a camera whose clock was wrong), or spread them out from one moment, one gap apart, for files that carried
  no date at all. A line under the fields says what the result will be before anything is saved.
- **"Needs a date."** Every item now records where its date came from: the camera, the file name, the file's
  own time, an admin, or nothing at all. A filter in the library finds the ones that arrived without a date of
  their own, and the dashboard says how many there are, so a hundred of them can be selected and fixed in one
  step. The viewer's details panel shows the source to staff.
- `MAX_ARCHIVE_ITEMS`, `MAX_CONTRIBUTION_MB`, `MAX_PENDING_CONTRIBUTIONS`, `CONTRIBUTIONS_PER_HOUR` and
  `BACKUP_DIR`.

### Fixed

- The date editor in the library started from an empty day and time when it was opened on a selection whose
  first item was not the one on screen. It now starts from the oldest item it is about to change.

### Changed

- An event's own page and the gallery say how much there is to download before the button is pressed.
- `EventDto` carries the size of its items (for staff), so a download button can say what it will fetch.
- The `PATCH /api/media` body takes a `date` operation (`set`, `shift` or `spread`) in place of the single
  `takenAt` field added during 1.1.0's development. Released API shapes are unchanged.

## 1.0.0 — 2026-11-11

First release: the home page in four styles, the gallery with a month-by-month timeline, the full-screen
viewer, events, public and private items with a shared passcode for friends, staff accounts with a reversible
delete, branding (name, logo, texts, two brand colours derived into a full theme for both light and dark), and
photo and video uploads with server-side conversion to MP4.

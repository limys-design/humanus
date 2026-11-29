# Humanus

A home for research, organized by the field it advances.

Researchers create an account (ID + password), upload their work, and file it
under one of five fields and nineteen disciplines. Anyone can browse, search
and download what has been filed.

| Field | Disciplines |
|---|---|
| Humanities | Philosophy, History, Languages, Literature, Art |
| Natural Sciences | Physics, Chemistry, Biology, Earth Sciences |
| Formal Sciences | Mathematics, Computer Science |
| Social Sciences | Economics, Psychology, Sociology, Political Science |
| Applied & Professional Sciences | Engineering, Medicine, Law, Business |

## Run it

The only requirement is **Python 3.8+**, which comes with macOS and most Linux
systems. You don't need to install anything else.

```bash
cd ~/Downloads        # or wherever the zip was saved
unzip humanus.zip
cd humanus
./start.sh            # opens http://localhost:8000
```

Other ways to start it:

```bash
python3 server.py                 # same thing without auto-opening the browser
python3 server.py --port 9000     # use another port
start.bat                         # Windows
```

Press `Ctrl+C` to stop the server.

If `./start.sh` says "permission denied", run `chmod +x start.sh` once, or use
`bash start.sh`.

## What's inside

```
humanus/
├── server.py        # Python web server + JSON API (standard library only)
├── start.sh         # macOS / Linux launcher
├── start.bat        # Windows launcher
├── static/
│   ├── index.html   # app shell
│   ├── styles.css   # design system
│   ├── app.js       # single-page front end
│   └── favicon.svg
└── data/            # created on first run
    ├── humanus.db   # SQLite database (users, research, projects, members, goals)
    └── uploads/     # uploaded files and member photos
```

## Features

- **Accounts:** sign up and log in with an ID and password. Passwords are
  salted and hashed with PBKDF2-SHA256. Sessions use HttpOnly cookies that
  last 14 days.
- **Upload:** pick a field and discipline, then add a title, authors, year,
  abstract, keywords, a file (PDF, Word, LaTeX, slides, spreadsheets, ZIP;
  25 MB max) and an optional external link (DOI, arXiv, …).
- **Browse:** open a field page to filter by discipline, search titles,
  authors, abstracts and keywords, and sort by upload date, year or title.
- **Team & goals:** the Team page introduces your members (photo, role,
  discipline, a short introduction and a website or email) and lists the
  group's goals with a status (Planned / In progress / Achieved) and an
  optional target date. Logged-in users can add members and goals. Each
  entry can be edited or deleted by whoever created it. Goals and a preview
  of the team also appear on the home page.
- **Home-page photo/video:** the top of the home page can show a full-screen
  photo or a looping video (JPG, PNG, WEBP, GIF, MP4, WEBM or MOV, up to
  200 MB). Log in as the site owner and use **Add a photo or video** on the
  home page, or **Change photo/video** / **Remove** in the hero's corner.
  Videos play muted on a loop, and visitors can pause them. The media starts
  as a rounded frame under the headline and expands to fill the screen as
  you scroll.
- **Motion:** sections rise into view as you scroll, the stats count up,
  the mission statement lights up word by word, and the featured-study
  banner and gray sections widen from rounded cards to full width. All of it switches off automatically for visitors
  who set "Reduce motion" on their device.
- **Projects:** long-form project pages in the style of a research write-up.
  Each has a bold project name and headline, date, field, authors, a cover
  image or video, a "Read in PDF" button, a numbered table of contents,
  numbered sections with figures and captions, footnotes, references,
  acknowledgements, a BibTeX citation with a copy button, topics and related
  projects. Logged-in users write them with **Projects → New project**. Section
  text supports **bold**, *italic*, [links](https://…), "- " bullet lines,
  "> " quotes and [^1] footnote markers. Only the author can edit or delete a
  project.
- **Manage:** "My research" lists everything you've filed. You can delete
  your own uploads from their detail page.

## Site owner

The site owner is the only account that can change the home-page photo or
video. By default the owner is the **first account created**. To hand that
role to a different account, stop the server and run:

```bash
python3 server.py --set-owner THEIR_ID
```

For the best video playback, use an MP4 (H.264) under about 30 MB.

## Resetting

To start over with an empty library, stop the server and delete the `data/`
folder.

**Upgrading from an earlier version:** copy your old `humanus/data/` folder
into the new `humanus/` folder to keep your accounts and research. The new
tables are added automatically on start.

## Sharing on your network

By default Humanus listens only on your own machine. To let others on your
network reach it, run:

```bash
python3 server.py --host 0.0.0.0 --port 8000
```

They can then open `http://<your-ip>:8000`. This is a lightweight
self-hosted app. Before exposing it to the public internet, put it behind
HTTPS (a reverse proxy such as Caddy or nginx).

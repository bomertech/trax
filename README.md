# Trax

A shared playlist gateway that writes every added song simultaneously to **Spotify** and **Apple Music**.

Users search for tracks and click Add. Trax:
1. Adds the track to the configured Spotify playlist.
2. Looks up the track on Apple Music by ISRC.
3. Adds it to the configured Apple Music playlist (if found).

No database. No accounts. No sessions.

---

## Environment Variables

Copy `.env.example` to `.env` and fill in all values before running.

```
SPOTIFY_CLIENT_ID
SPOTIFY_CLIENT_SECRET
SPOTIFY_REFRESH_TOKEN

APPLE_TEAM_ID
APPLE_KEY_ID
APPLE_PRIVATE_KEY
APPLE_MUSIC_USER_TOKEN
```

Playlist IDs are not configured here — they are resolved dynamically at runtime by searching the owner's Spotify and Apple Music libraries by the name the user enters.

---

## Spotify Setup (one-time)

### 1. Create a Spotify app

1. Go to https://developer.spotify.com/dashboard and log in with the **owner account**.
2. Click **Create app** → fill in any name/description.
3. Set **Redirect URI** to `http://localhost:8888/callback`.
4. Enable **Web API** under APIs used. Save.
5. Copy **Client ID** and **Client Secret** → `SPOTIFY_CLIENT_ID`, `SPOTIFY_CLIENT_SECRET`.

### 2. Get the refresh token

Run in your terminal (replace `CLIENT_ID` and `CLIENT_SECRET`):

```bash
CLIENT_ID="your_client_id"
CLIENT_SECRET="your_client_secret"
REDIRECT_URI="http://localhost:8888/callback"
SCOPE="playlist-read-private playlist-modify-public playlist-modify-private"

# Open this URL in your browser and authorise
python3 -c "
import urllib.parse
scope = urllib.parse.quote('$SCOPE')
redirect = urllib.parse.quote('$REDIRECT_URI')
print(f'https://accounts.spotify.com/authorize?response_type=code&client_id=$CLIENT_ID&scope={scope}&redirect_uri={redirect}')
"
```

After authorising, copy the `code` from the redirect URL, then:

```bash
CODE="paste_code_here"

curl -s -X POST https://accounts.spotify.com/api/token \
  -H "Content-Type: application/x-www-form-urlencoded" \
  -u "$CLIENT_ID:$CLIENT_SECRET" \
  -d "grant_type=authorization_code&code=$CODE&redirect_uri=$REDIRECT_URI" \
  | python3 -m json.tool
```

Copy `refresh_token` → `SPOTIFY_REFRESH_TOKEN`.

### 3. Get the Spotify playlist ID

Open the playlist in Spotify → Share → Copy link. The ID is the segment after `/playlist/`:

```
https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M
                                   ^^^^^^^^^^^^^^^^^^^^^^ this is the ID
```

The playlist is opened by name at runtime — no ID configuration needed.

---

## Apple Music Setup (one-time)

### 1. Create a MusicKit key

1. Go to https://developer.apple.com → **Certificates, IDs & Profiles** → **Keys**.
2. Click **+** → check **Media Services (MusicKit)** → Continue → Register.
3. Download the `.p8` key file (only available once).
4. Note your **Key ID** (`APPLE_KEY_ID`) and **Team ID** (shown top-right in the dev portal, `APPLE_TEAM_ID`).

### 2. Format the private key for the `.env` file

The `.p8` file looks like:
```
-----BEGIN PRIVATE KEY-----
MIGHAgEAMBMGByqGSM49AgEGCCqGSM49AwEHBG0wawIBAQQg...
-----END PRIVATE KEY-----
```

In your `.env` file, replace newlines with `\n`:
```
APPLE_PRIVATE_KEY=-----BEGIN PRIVATE KEY-----\nMIGH...\n-----END PRIVATE KEY-----
```

Or keep it multiline with surrounding quotes:
```
APPLE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----
MIGHAgEAMBM...
-----END PRIVATE KEY-----"
```

### 3. Get a Music User Token

The Music User Token authenticates as the **playlist owner's Apple ID**. It expires after ~6 months.

Save the following as `get-token.html`, open it in a browser, and follow the prompt:

```html
<!DOCTYPE html>
<html>
<head><title>Get Apple Music User Token</title></head>
<body>
<script src="https://js-cdn.music.apple.com/musickit/v3/musickit.js"></script>
<script>
  // Replace with your developer token (generate one manually with your key, or
  // paste a short-lived one from jwt.io using your APPLE_TEAM_ID / APPLE_KEY_ID / private key)
  const developerToken = 'PASTE_DEVELOPER_TOKEN_HERE';

  document.addEventListener('musickitloaded', async () => {
    await MusicKit.configure({ developerToken, app: { name: 'Trax', build: '1.0' } });
    const music = MusicKit.getInstance();
    await music.authorize();
    const userToken = music.musicUserToken;
    document.body.innerHTML = '<pre>' + userToken + '</pre>';
    console.log('APPLE_MUSIC_USER_TOKEN=' + userToken);
  });
</script>
</body>
</html>
```

Copy the displayed token → `APPLE_MUSIC_USER_TOKEN`.

### 4. Get the Apple Music playlist ID

Library playlist IDs look like `p.XKHkL1GGpkNHZH6`. To find yours:

```bash
# Replace DEVELOPER_TOKEN and USER_TOKEN with your values
curl -s "https://api.music.apple.com/v1/me/library/playlists?limit=25" \
  -H "Authorization: Bearer DEVELOPER_TOKEN" \
  -H "Music-User-Token: USER_TOKEN" \
  | python3 -m json.tool | grep -E '"id"|"name"'
```

The Apple Music playlist is matched by name at runtime — no ID configuration needed. Just ensure a playlist with the same name exists in the owner's Apple Music library.

---

## Running locally

```bash
cp .env.example .env
# fill in .env

npm install
npm run dev
```

Open http://localhost:3010

---

## Running with Docker

```bash
cp .env.example .env
# fill in .env

docker compose up --build
```

Open http://localhost:3010

Background mode:

```bash
docker compose up --build -d
docker compose logs -f     # stream logs
docker compose down        # stop
```

---

## How Add works

```
User clicks Add
      │
      ▼
POST /api/add { trackUri, trackId, isrc }
      │
      ├─► Add to Spotify playlist ──────────────── fail → ❌ error
      │
      ├─► Resolve ISRC (from request or Spotify API)
      │
      ├─► Search Apple Music catalog by ISRC ───── not found → ⚠ Spotify only
      │
      └─► Add to Apple Music playlist ──────────── fail → ⚠ Spotify only
                                                   ok   → ✅ Added to both
```

---

## Project structure

```
app/
  api/
    tracks/route.ts       GET  — current Spotify playlist tracks
    search/route.ts       GET  — Spotify track search (includes ISRC)
    add/route.ts          POST — dual-write to Spotify + Apple Music
  globals.css
  layout.tsx
  page.tsx
lib/
  spotify.ts              Spotify API client (server-side only)
  apple-music.ts          Apple Music API client + JWT generation (server-side only)
Dockerfile
docker-compose.yml
.env.example
```

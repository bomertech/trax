'use client';

import { useCallback, useMemo, useState } from 'react';

interface Track {
  id: string;
  name: string;
  artists: string[];
  uri: string;
  isrc?: string;
}

interface PlaylistSession {
  shareId: string;
  name: string;
  spotifyId: string;
  appleId: string | null;
}

type AddState =
  | { status: 'adding' }
  | { status: 'both' }
  | { status: 'spotify_only'; reason: 'not_found' | 'error' }
  | { status: 'error' };

type TabKey = 'playlist' | 'spotify' | 'apple';

const SHARE_ID_RE = /^[A-Z]+-\d{4}$/;

function normalizeShareId(input: string): string {
  return input.trim().toUpperCase();
}

function PlatformBadge({ platform }: { platform: 'spotify' | 'apple' | 'playlist' }) {
  if (platform === 'spotify') {
    return (
      <span className="inline-flex items-center rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-300">
        Spotify
      </span>
    );
  }
  if (platform === 'apple') {
    return (
      <span className="inline-flex items-center rounded-full bg-rose-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-rose-300">
        Apple Music
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full bg-violet-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-violet-300">
      Source of truth
    </span>
  );
}

function RowStatus({ icon, label, tone }: { icon: string; label: string; tone: 'ok' | 'warn' | 'idle' }) {
  const toneClass =
    tone === 'ok' ? 'text-emerald-300' : tone === 'warn' ? 'text-amber-300' : 'text-gray-500';
  return (
    <span className={`shrink-0 text-[11px] font-medium ${toneClass}`}>
      {icon} {label}
    </span>
  );
}

function TrackList({
  tracks,
  emptyText,
  platform,
  addStates,
}: {
  tracks: Track[];
  emptyText: string;
  platform: 'playlist' | 'spotify' | 'apple';
  addStates: Record<string, AddState>;
}) {
  if (tracks.length === 0) {
    return <p className="rounded-xl border border-dashed border-gray-800 p-4 text-sm text-gray-500">{emptyText}</p>;
  }

  return (
    <div className="overflow-hidden rounded-xl border border-gray-800">
      {tracks.map((track, i) => {
        const state = addStates[track.uri];
        const status =
          platform === 'spotify'
            ? { icon: '✓', label: 'Synced', tone: 'ok' as const }
            : platform === 'apple'
              ? state?.status === 'both'
                ? { icon: '✓', label: 'Available', tone: 'ok' as const }
                : state?.status === 'spotify_only' || state?.status === 'error'
                  ? { icon: '!', label: 'Unavailable', tone: 'warn' as const }
                  : state?.status === 'adding'
                    ? { icon: '…', label: 'Syncing', tone: 'idle' as const }
                    : { icon: '-', label: 'Pending', tone: 'idle' as const }
              : null;

        return (
          <div
            key={`${track.uri}-${i}`}
            className="flex items-center gap-3 border-b border-gray-800 bg-gray-900/80 px-3 py-2.5 last:border-0"
          >
            <span className="w-6 shrink-0 text-right text-xs text-gray-600">{i + 1}</span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-gray-100">{track.name}</p>
              <p className="truncate text-xs text-gray-400">{track.artists.join(', ')}</p>
            </div>
            {status && <RowStatus icon={status.icon} label={status.label} tone={status.tone} />}
          </div>
        );
      })}
    </div>
  );
}

export default function Home() {
  const [shareInput, setShareInput] = useState('');
  const [showCreateFlow, setShowCreateFlow] = useState(false);
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [landingError, setLandingError] = useState('');
  const [opening, setOpening] = useState(false);

  const [session, setSession] = useState<PlaylistSession | null>(null);
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const [activeTab, setActiveTab] = useState<TabKey>('playlist');
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);

  const [tracks, setTracks] = useState<Track[]>([]);
  const [tracksError, setTracksError] = useState('');
  const [loadingTracks, setLoadingTracks] = useState(false);

  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Track[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');

  const [addStates, setAddStates] = useState<Record<string, AddState>>({});

  const isUnlocked = Boolean(session);

  const loadTracks = useCallback(async (sid: string) => {
    setLoadingTracks(true);
    try {
      const res = await fetch(`/api/tracks?spotifyId=${encodeURIComponent(sid)}`);
      const data = await res.json();
      if (!res.ok) {
        setTracksError(data.error ?? 'Failed to load playlist.');
      } else {
        setTracks(data);
        setTracksError('');
      }
    } catch {
      setTracksError('Failed to connect to server.');
    } finally {
      setLoadingTracks(false);
    }
  }, []);

  const openSession = useCallback(
    (nextSession: PlaylistSession) => {
      setSession(nextSession);
      setLandingError('');
      setActiveTab('playlist');
      setMobileSearchOpen(false);
      setResults([]);
      setSearchError('');
      setAddStates({});
      loadTracks(nextSession.spotifyId);
    },
    [loadTracks]
  );

  const handleCreate = async () => {
    const name = newPlaylistName.trim();
    if (!name) return;

    setOpening(true);
    setLandingError('');
    try {
      const res = await fetch('/api/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name }),
      });
      const data = await res.json();
      if (!res.ok) {
        setLandingError(data.error ?? 'Unable to create playlist.');
        return;
      }

      openSession(data as PlaylistSession);
    } catch {
      setLandingError('Failed to connect to server.');
    } finally {
      setOpening(false);
    }
  };

  const handleJoinById = async () => {
    const id = normalizeShareId(shareInput);
    if (!id) return;
    if (!SHARE_ID_RE.test(id)) {
      setLandingError('Use format WORD-1234 (for example, MIX-0421).');
      return;
    }

    setOpening(true);
    setLandingError('');
    try {
      const res = await fetch(`/api/session?id=${encodeURIComponent(id)}`);
      const data = await res.json();
      if (!res.ok) {
        setLandingError(data.error ?? 'Playlist ID not found.');
        return;
      }
      openSession(data as PlaylistSession);
    } catch {
      setLandingError('Failed to connect to server.');
    } finally {
      setOpening(false);
    }
  };

  const handleSearch = async () => {
    const q = query.trim();
    if (!q) return;

    setSearching(true);
    setSearchError('');
    setResults([]);
    try {
      const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`);
      const data = await res.json();
      if (!res.ok) {
        setSearchError(data.error ?? 'Search failed.');
      } else if (data.length === 0) {
        setSearchError('No results found.');
      } else {
        setResults(data);
      }
    } catch {
      setSearchError('Search failed.');
    } finally {
      setSearching(false);
    }
  };

  const handleAdd = async (track: Track) => {
    if (!session) return;

    setAddStates((prev) => ({ ...prev, [track.uri]: { status: 'adding' } }));
    try {
      const res = await fetch('/api/add', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          spotifyId: session.spotifyId,
          appleId: session.appleId,
          trackUri: track.uri,
          trackId: track.id,
          isrc: track.isrc,
        }),
      });
      const data = await res.json();

      if (!res.ok || data.spotify === 'error') {
        setAddStates((prev) => ({ ...prev, [track.uri]: { status: 'error' } }));
        return;
      }

      if (data.apple === 'ok') {
        setAddStates((prev) => ({ ...prev, [track.uri]: { status: 'both' } }));
      } else {
        setAddStates((prev) => ({
          ...prev,
          [track.uri]: {
            status: 'spotify_only',
            reason: data.apple === 'not_found' ? 'not_found' : 'error',
          },
        }));
      }

      await loadTracks(session.spotifyId);
    } catch {
      setAddStates((prev) => ({ ...prev, [track.uri]: { status: 'error' } }));
    }
  };

  const isAdded = useCallback(
    (uri: string) => addStates[uri]?.status === 'both' || addStates[uri]?.status === 'spotify_only',
    [addStates]
  );

  const searchPanel = useMemo(
    () => (
      <div className="space-y-3">
        <div className="flex gap-2">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
            placeholder="Search songs across Spotify and Apple Music"
            className="w-full rounded-xl border border-gray-700 bg-gray-900 px-4 py-2.5 text-sm text-gray-100 placeholder-gray-500 outline-none transition focus:border-violet-500"
          />
          <button
            onClick={handleSearch}
            disabled={searching || !query.trim()}
            className="rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-violet-500 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {searching ? 'Searching' : 'Search'}
          </button>
        </div>

        {searchError && <p className="text-sm text-rose-300">{searchError}</p>}

        {results.length > 0 && (
          <div className="max-h-72 overflow-y-auto rounded-xl border border-gray-800">
            {results.map((track) => {
              const state = addStates[track.uri];
              const busy = state?.status === 'adding';
              const done = isAdded(track.uri);
              const note =
                state?.status === 'both'
                  ? 'Added to both mirrors'
                  : state?.status === 'spotify_only'
                    ? state.reason === 'not_found'
                      ? 'Spotify added, unavailable on Apple Music'
                      : 'Spotify added, Apple Music error'
                    : state?.status === 'error'
                      ? 'Failed to add'
                      : null;

              return (
                <div
                  key={track.uri}
                  className="flex items-center justify-between gap-3 border-b border-gray-800 bg-gray-900/80 px-3 py-2.5 last:border-0"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{track.name}</p>
                    <p className="truncate text-xs text-gray-400">{track.artists.join(', ')}</p>
                    {note && <p className="mt-1 text-[11px] text-gray-500">{note}</p>}
                  </div>
                  <button
                    onClick={() => handleAdd(track)}
                    disabled={busy || done}
                    className="shrink-0 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {busy ? 'Adding' : done ? 'Added' : 'Add'}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    ),
    [query, searching, searchError, results, addStates, isAdded]
  );

  const copyShareId = async () => {
    if (!session) return;
    try {
      await navigator.clipboard.writeText(session.shareId);
      setCopyState('copied');
      window.setTimeout(() => setCopyState('idle'), 1200);
    } catch {
      setCopyState('failed');
      window.setTimeout(() => setCopyState('idle'), 1400);
    }
  };

  if (!isUnlocked) {
    return (
      <main className="flex min-h-screen items-center justify-center px-4 py-10">
        <div className="w-full max-w-2xl rounded-3xl border border-gray-800 bg-gray-950/90 p-6 shadow-2xl shadow-black/30 md:p-10">
          <div className="mb-8 text-center">
            <p className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-violet-300">Trax</p>
            <h1 className="text-3xl font-semibold tracking-tight text-gray-100 md:text-4xl">
              One playlist. Two platforms.
            </h1>
            <p className="mt-3 text-sm text-gray-400">
              Enter a share ID or create a playlist with one name and sync it outward to Spotify and Apple Music.
            </p>
          </div>

          <div className="space-y-4">
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                type="text"
                value={shareInput}
                onChange={(e) => setShareInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleJoinById()}
                placeholder="Enter playlist ID (WORD-1234)"
                className="w-full rounded-2xl border border-gray-700 bg-gray-900 px-5 py-4 text-base text-gray-100 placeholder-gray-500 outline-none transition focus:border-violet-500"
              />
              <button
                onClick={handleJoinById}
                disabled={opening || !shareInput.trim()}
                className="rounded-2xl bg-violet-600 px-5 py-4 text-sm font-semibold text-white transition hover:bg-violet-500 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {opening ? 'Opening' : 'Open'}
              </button>
            </div>

            <button
              onClick={() => {
                setShowCreateFlow((prev) => !prev);
                setLandingError('');
              }}
              disabled={opening}
              className="w-full rounded-2xl border border-gray-700 bg-gray-900/70 px-4 py-3 text-sm font-medium text-gray-200 transition hover:border-gray-600 hover:bg-gray-900 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {showCreateFlow ? 'Cancel' : 'Create New Playlist'}
            </button>

            {showCreateFlow && (
              <div className="rounded-2xl border border-gray-800 bg-gray-900/50 p-4">
                <p className="mb-2 text-xs uppercase tracking-wider text-gray-400">Create flow</p>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    type="text"
                    value={newPlaylistName}
                    onChange={(e) => setNewPlaylistName(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleCreate()}
                    placeholder="Playlist name"
                    className="w-full rounded-xl border border-gray-700 bg-gray-900 px-4 py-2.5 text-sm text-gray-100 placeholder-gray-500 outline-none transition focus:border-violet-500"
                  />
                  <button
                    onClick={handleCreate}
                    disabled={opening || !newPlaylistName.trim()}
                    className="rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {opening ? 'Creating' : 'Create'}
                  </button>
                </div>
              </div>
            )}

            {landingError && <p className="text-sm text-rose-300">{landingError}</p>}
          </div>
        </div>
      </main>
    );
  }

  const dashboardError = tracksError ? (
    <p className="rounded-xl border border-rose-700/40 bg-rose-900/20 px-3 py-2 text-sm text-rose-300">{tracksError}</p>
  ) : null;

  return (
    <main className="min-h-screen px-3 py-4 md:px-5 md:py-6">
      <div className="mx-auto max-w-7xl space-y-4">
        <header className="sticky top-3 z-30 flex items-center justify-between rounded-2xl border border-gray-800 bg-gray-950/90 px-4 py-3 backdrop-blur">
          <div className="min-w-0">
            <p className="text-xs uppercase tracking-[0.16em] text-gray-500">Share ID</p>
            <div className="flex items-center gap-2">
              <p className="truncate text-lg font-semibold tracking-wide text-violet-300">{session?.shareId}</p>
              <button
                onClick={copyShareId}
                className="rounded-lg border border-gray-700 px-2.5 py-1 text-xs font-medium text-gray-200 transition hover:border-gray-600 hover:bg-gray-900"
              >
                {copyState === 'copied' ? 'Copied' : copyState === 'failed' ? 'Failed' : 'Copy'}
              </button>
            </div>
          </div>
          <button
            onClick={() => {
              setSession(null);
              setShareInput('');
              setNewPlaylistName('');
              setShowCreateFlow(false);
              setLandingError('');
            }}
            className="rounded-lg border border-gray-700 px-3 py-1.5 text-xs font-medium text-gray-300 transition hover:border-gray-600 hover:bg-gray-900"
          >
            Exit
          </button>
        </header>

        <section className="hidden grid-cols-3 gap-4 lg:grid">
          <article className="space-y-4 rounded-2xl border border-violet-700/30 bg-gradient-to-b from-violet-900/15 to-gray-950 p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <PlatformBadge platform="playlist" />
                <h2 className="mt-2 truncate text-lg font-semibold text-gray-100">{session?.name}</h2>
                <p className="text-sm text-gray-400">Edit tracks here. Mirrors update from this list.</p>
              </div>
            </div>
            {searchPanel}
            {dashboardError}
            {loadingTracks ? (
              <p className="text-sm text-gray-500">Loading tracks...</p>
            ) : (
              <TrackList
                tracks={tracks}
                emptyText="No tracks yet. Search and add your first song."
                platform="playlist"
                addStates={addStates}
              />
            )}
          </article>

          <article className="space-y-4 rounded-2xl border border-gray-800 bg-gray-900/45 p-4">
            <div>
              <PlatformBadge platform="spotify" />
              <h2 className="mt-2 text-lg font-semibold text-gray-100">Spotify Mirror</h2>
              <p className="text-sm text-gray-500">Read-only mirrored playlist state.</p>
            </div>
            {dashboardError}
            {loadingTracks ? (
              <p className="text-sm text-gray-500">Loading tracks...</p>
            ) : (
              <TrackList
                tracks={tracks}
                emptyText="Spotify mirror is empty."
                platform="spotify"
                addStates={addStates}
              />
            )}
          </article>

          <article className="space-y-4 rounded-2xl border border-gray-800 bg-gray-900/45 p-4">
            <div>
              <PlatformBadge platform="apple" />
              <h2 className="mt-2 text-lg font-semibold text-gray-100">Apple Music Mirror</h2>
              <p className="text-sm text-gray-500">Read-only status per synced track.</p>
            </div>
            {dashboardError}
            {loadingTracks ? (
              <p className="text-sm text-gray-500">Loading tracks...</p>
            ) : (
              <TrackList
                tracks={tracks}
                emptyText="Apple Music mirror has no known synced tracks yet."
                platform="apple"
                addStates={addStates}
              />
            )}
          </article>
        </section>

        <section className="lg:hidden">
          <nav className="mb-3 grid grid-cols-3 gap-2 rounded-2xl border border-gray-800 bg-gray-950 p-1">
            <button
              onClick={() => setActiveTab('playlist')}
              className={`rounded-xl px-3 py-2 text-sm font-medium transition ${
                activeTab === 'playlist' ? 'bg-violet-600 text-white' : 'text-gray-300 hover:bg-gray-900'
              }`}
            >
              Playlist
            </button>
            <button
              onClick={() => setActiveTab('spotify')}
              className={`rounded-xl px-3 py-2 text-sm font-medium transition ${
                activeTab === 'spotify' ? 'bg-violet-600 text-white' : 'text-gray-300 hover:bg-gray-900'
              }`}
            >
              Spotify
            </button>
            <button
              onClick={() => setActiveTab('apple')}
              className={`rounded-xl px-3 py-2 text-sm font-medium transition ${
                activeTab === 'apple' ? 'bg-violet-600 text-white' : 'text-gray-300 hover:bg-gray-900'
              }`}
            >
              Apple Music
            </button>
          </nav>

          {activeTab === 'playlist' && (
            <article className="space-y-3 rounded-2xl border border-violet-700/30 bg-gradient-to-b from-violet-900/15 to-gray-950 p-3">
              <div>
                <PlatformBadge platform="playlist" />
                <h2 className="mt-2 truncate text-lg font-semibold">{session?.name}</h2>
              </div>

              <div className="sticky top-[76px] z-20 -mx-1 rounded-xl bg-gray-950/95 px-1 py-2 backdrop-blur">
                {mobileSearchOpen ? (
                  <div className="space-y-2">
                    {searchPanel}
                    <button
                      onClick={() => setMobileSearchOpen(false)}
                      className="text-xs font-medium text-gray-400 transition hover:text-gray-200"
                    >
                      Collapse search
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => setMobileSearchOpen(true)}
                    className="w-full rounded-xl border border-gray-700 bg-gray-900 px-3 py-2 text-sm text-gray-300 transition hover:border-gray-600"
                  >
                    Search and add songs
                  </button>
                )}
              </div>

              {dashboardError}
              {loadingTracks ? (
                <p className="text-sm text-gray-500">Loading tracks...</p>
              ) : (
                <TrackList
                  tracks={tracks}
                  emptyText="No tracks yet. Search and add your first song."
                  platform="playlist"
                  addStates={addStates}
                />
              )}
            </article>
          )}

          {activeTab === 'spotify' && (
            <article className="space-y-3 rounded-2xl border border-gray-800 bg-gray-900/45 p-3">
              <div>
                <PlatformBadge platform="spotify" />
                <h2 className="mt-2 text-lg font-semibold">Spotify Mirror</h2>
              </div>
              {dashboardError}
              {loadingTracks ? (
                <p className="text-sm text-gray-500">Loading tracks...</p>
              ) : (
                <TrackList tracks={tracks} emptyText="Spotify mirror is empty." platform="spotify" addStates={addStates} />
              )}
            </article>
          )}

          {activeTab === 'apple' && (
            <article className="space-y-3 rounded-2xl border border-gray-800 bg-gray-900/45 p-3">
              <div>
                <PlatformBadge platform="apple" />
                <h2 className="mt-2 text-lg font-semibold">Apple Music Mirror</h2>
              </div>
              {dashboardError}
              {loadingTracks ? (
                <p className="text-sm text-gray-500">Loading tracks...</p>
              ) : (
                <TrackList
                  tracks={tracks}
                  emptyText="Apple Music mirror has no known synced tracks yet."
                  platform="apple"
                  addStates={addStates}
                />
              )}
            </article>
          )}
        </section>
      </div>
    </main>
  );
}

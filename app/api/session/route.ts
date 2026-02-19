import { NextRequest, NextResponse } from 'next/server';
import { createSessionByPlaylistName, getSessionByShareId } from '@/lib/session-store';

export async function GET(req: NextRequest) {
  const shareId = req.nextUrl.searchParams.get('id')?.trim();
  if (!shareId) {
    return NextResponse.json({ error: 'Playlist ID is required.' }, { status: 400 });
  }

  const session = getSessionByShareId(shareId);
  if (!session) {
    return NextResponse.json({ error: 'Playlist ID not found.' }, { status: 404 });
  }

  return NextResponse.json(session);
}

export async function POST(req: NextRequest) {
  let body: { name?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 });
  }

  const name = body.name?.trim();
  if (!name) {
    return NextResponse.json({ error: 'Playlist name is required.' }, { status: 400 });
  }

  try {
    const session = await createSessionByPlaylistName(name);
    return NextResponse.json(session);
  } catch (error) {
    if (error instanceof Error && error.message === 'Playlist not found.') {
      return NextResponse.json({ error: error.message }, { status: 404 });
    }
    if (error instanceof Error && error.message === 'Spotify API error.') {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    return NextResponse.json({ error: 'Unable to create playlist session.' }, { status: 500 });
  }
}

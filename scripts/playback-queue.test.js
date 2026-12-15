const assert = require('node:assert/strict');
const test = require('node:test');
const { PlaybackQueue, normalizeTrack } = require('../js/playback-queue');

const song = (id, position) => ({ id, uri: `spotify:track:${id}`, name: id, artists: [{ id: 'artist', name: 'Artist' }], duration_ms: 180000, cozy_context_position: position });

for (const status of [403, 404]) {
  test(`cold standalone player starts when preferences return ${status} before Play`, async () => {
    let active = false;
    const calls = [];
    const queue = new PlaybackQueue({
      device: () => 'cozy-only',
      request: async (endpoint, method, body) => {
        calls.push({ endpoint, body });
        if (/\/(shuffle|repeat)\?/.test(endpoint) && !active) {
          throw Object.assign(new Error('Player command failed: Restriction violated'), { status });
        }
        if (endpoint.includes('/play?')) active = true;
      }
    });
    await queue.start([song('a'), song('b')]);
    assert.equal(active, true);
    assert.equal(queue.snapshot().currentlyPlaying.id, 'a');
    assert.deepEqual(queue.snapshot().queue.map(track => track.id), ['b']);
    const playIndex = calls.findIndex(call => call.endpoint.includes('/play?'));
    assert.equal(calls.filter(call => call.endpoint.includes('/play?')).length, 1);
    assert.ok(calls.slice(playIndex + 1).some(call => call.endpoint.includes('/shuffle?')));
    assert.ok(calls.slice(playIndex + 1).some(call => call.endpoint.includes('/repeat?')));
  });
}

test('unsupported preferences do not discard successful playback or its queue', async () => {
  const warnings = [];
  const queue = new PlaybackQueue({
    device: () => 'cozy-only', warn: message => warnings.push(message),
    request: async endpoint => {
      if (/\/(shuffle|repeat)\?/.test(endpoint)) {
        throw Object.assign(new Error('Restriction violated'), { status: 403 });
      }
    }
  });
  await queue.start([song('a'), song('b')]);
  assert.equal(queue.snapshot().currentlyPlaying.id, 'a');
  assert.equal(queue.snapshot().queue[0].id, 'b');
  assert.equal(warnings.length, 2);
});

test('a rejected Play command remains an error and leaves the previous queue intact', async () => {
  const queue = new PlaybackQueue({
    device: () => 'cozy-only',
    request: async endpoint => {
      if (endpoint.includes('/play?')) throw Object.assign(new Error('Play rejected'), { status: 403 });
    }
  });
  queue.adopt(song('old'), [song('next')]);
  const before = queue.snapshot();
  await assert.rejects(queue.start([song('a')]), /Play rejected/);
  assert.deepEqual(queue.snapshot(), before);
});

function fixture({ local = false, restrictLists = false } = {}) {
  const calls = [];
  const events = [];
  let state = { device: { id: 'device' }, item: null, progress_ms: 0, is_playing: false };
  let failure = null;
  const queue = new PlaybackQueue({
    isLocal: () => local, device: () => 'device', random: () => 0,
    publish: value => events.push(value),
    request: async (endpoint, method = 'GET', body) => {
      calls.push({ endpoint, method, body });
      if (restrictLists && body?.uris) {
        throw Object.assign(new Error('Player command failed: Restriction violated'), { status: 403 });
      }
      if (endpoint.startsWith('v1/tracks/')) return { album: { uri: 'spotify:album:lookup' } };
      if (failure?.(endpoint, method, body)) throw new Error('Network failed');
      if (method === 'GET') return structuredClone(state);
      if (endpoint.includes('/play?') && body) {
        const uri = body.uris?.[body.offset?.position || 0] || body.offset.uri;
        if (uri) state.item = song(uri.split(':')[2]);
        state.progress_ms = body.position_ms || 0;
        state.is_playing = true;
      }
      if (endpoint.includes('/pause?')) state.is_playing = false;
      return true;
    }
  });
  return { queue, calls, events, state: value => { state = { ...state, ...value }; queue.commandAt = 0; }, fail: value => { failure = value; } };
}

test('restores a managed queue on a replacement local device at its prior position', async () => {
  const f = fixture();
  await f.queue.start([song('a'), song('b'), song('c')]);
  f.calls.length = 0;
  await f.queue.restoreOnDevice(45210, true);
  const play = f.calls.find(call => call.endpoint.includes('/play?'));
  assert.deepEqual(play.body, {
    uris: ['spotify:track:a', 'spotify:track:b', 'spotify:track:c'],
    offset: { position: 0 },
    position_ms: 45210
  });
  assert.equal(f.queue.acknowledgedState.progress_ms, 45210);
  assert.equal(f.queue.acknowledgedState.is_playing, true);
});

test('playlist starts at selected occurrence and retains the playlist context', async () => {
  const f = fixture();
  const tracks = [song('a', 0), song('duplicate', 2), song('b', 4), song('duplicate', 9), song('c', 10)];
  await f.queue.start(tracks, 3, { uri: 'spotify:playlist:list', name: 'Playlist' }, { position: 9, uri: tracks[3].uri });
  const play = f.calls.find(call => call.body?.context_uri);
  assert.deepEqual(play.body, { context_uri: 'spotify:playlist:list', offset: { position: 9 } });
  assert.deepEqual(f.queue.snapshot().queue.map(track => track.id), ['c']);
  f.state({ item: tracks[3], progress_ms: 2000, is_playing: true });
  await f.queue.edit('next');
  assert.equal(f.queue.snapshot().currentlyPlaying.id, 'c');
  assert.equal(f.queue.snapshot().context.uri, 'spotify:playlist:list');
  await f.queue.edit('previous');
  assert.equal(f.queue.snapshot().currentlyPlaying.id, 'duplicate');
  assert.equal(f.queue.snapshot().currentlyPlaying.cozy_context_position, 9);
});

test('shuffle keeps current song, retains duplicates, and restores remaining list order', async () => {
  const f = fixture();
  await f.queue.start(['a', 'b', 'b', 'c', 'd'].map(id => song(id)));
  const before = f.queue.snapshot();
  const writes = f.calls.filter(call => call.method === 'PUT').length;
  await f.queue.edit('shuffle', true, before.revision);
  const shuffled = f.queue.snapshot();
  assert.equal(shuffled.currentlyPlaying.queueId, before.currentlyPlaying.queueId);
  assert.deepEqual(new Set(shuffled.queue.map(track => track.queueId)), new Set(before.queue.map(track => track.queueId)));
  assert.notDeepEqual(shuffled.queue, before.queue);
  await f.queue.edit('shuffle', false);
  assert.deepEqual(f.queue.snapshot().queue.map(track => track.queueId), before.queue.map(track => track.queueId));
  assert.equal(f.calls.filter(call => call.method === 'PUT').length, writes);
});

test('add, reorder and remove do not issue playback commands or interrupt the current song', async () => {
  const f = fixture();
  await f.queue.start(['a', 'b', 'b', 'c'].map(id => song(id)));
  f.state({ item: song('a'), progress_ms: 45000, is_playing: false });
  const commandsBefore = f.calls.filter(call => call.method === 'PUT').length;
  await f.queue.edit('add', song('extra'));
  assert.deepEqual(f.queue.snapshot().queue.map(track => track.id), ['extra', 'b', 'b', 'c']);
  const queue = f.queue.snapshot().queue;
  await f.queue.edit('remove', queue[1].queueId);
  assert.deepEqual(f.queue.snapshot().queue.map(track => track.queueId), [queue[0].queueId, queue[2].queueId, queue[3].queueId]);
  await f.queue.edit('move', { id: queue[3].queueId, beforeId: queue[0].queueId });
  assert.deepEqual(f.queue.snapshot().queue.map(track => track.id), ['c', 'extra', 'b']);
  assert.equal(f.calls.filter(call => call.method === 'PUT').length, commandsBefore);
  await f.queue.edit('play', queue[0].queueId);
  assert.equal(f.queue.snapshot().currentlyPlaying.id, 'extra');
  assert.deepEqual(f.queue.snapshot().queue.map(track => track.id), ['b']);
});

test('manual additions survive selecting a new playlist', async () => {
  const f = fixture();
  await f.queue.start([song('a'), song('b')]);
  await f.queue.edit('add', song('manual'));
  await f.queue.start([song('c'), song('d')], 0, { uri: 'spotify:playlist:new' });
  assert.deepEqual(f.queue.snapshot().queue.map(track => track.id), ['manual', 'd']);
  assert.ok(f.calls.at(-1).body.uris);
});

test('adding before playback builds an editable queue without starting audio', async () => {
  const f = fixture();
  await f.queue.stage(song('a'));
  await f.queue.stage(song('b'));
  await f.queue.stage(song('c'));
  assert.equal(f.calls.length, 0);
  const first = f.queue.snapshot().queue[0].queueId;
  await f.queue.edit('remove', first);
  await f.queue.edit('shuffle', true);
  assert.equal(f.calls.length, 0);
  assert.equal(f.queue.snapshot().currentlyPlaying, null);
  const selected = f.queue.snapshot().queue[0];
  await f.queue.edit('play', selected.queueId);
  assert.equal(f.queue.snapshot().currentlyPlaying.id, selected.id);
  assert.equal(f.queue.snapshot().queue.length, 1);
});

test('a queue started in another Spotify controller can be adopted and edited', async () => {
  const f = fixture();
  assert.equal(f.queue.adopt(song('playing'), [song('b'), song('c'), song('d')]), true);
  f.state({ item: song('playing'), progress_ms: 0, is_playing: true });
  assert.equal(f.queue.snapshot().managed, true);
  await f.queue.edit('remove', f.queue.snapshot().queue[0].queueId);
  assert.deepEqual(f.queue.snapshot().queue.map(track => track.id), ['c', 'd']);
  await f.queue.edit('move', { id: f.queue.snapshot().queue[1].queueId, beforeId: f.queue.snapshot().queue[0].queueId });
  assert.deepEqual(f.queue.snapshot().queue.map(track => track.id), ['d', 'c']);
});

test('moving a song down inserts it before the requested row', async () => {
  const f = fixture();
  await f.queue.start([song('a'), song('b'), song('c'), song('d')]);
  const queue = f.queue.snapshot().queue;
  await f.queue.edit('move', { id: queue[0].queueId, beforeId: queue[2].queueId });
  assert.deepEqual(f.queue.snapshot().queue.map(track => track.id), ['c', 'b', 'd']);
});

test('long queues roll forward without dropping tracks beyond the API window', async () => {
  const f = fixture();
  const tracks = Array.from({ length: 240 }, (_, i) => song(`t${i}`));
  await f.queue.start(tracks);
  assert.equal(f.queue.snapshot().queue.length, 239);
  assert.equal(f.calls.at(-1).body.uris.length, 100);
  f.state({ item: tracks[93], progress_ms: 25000, is_playing: true });
  await f.queue.observe();
  assert.equal(f.queue.snapshot().currentlyPlaying.id, 't93');
  assert.equal(f.queue.snapshot().queue.at(-1).id, 't239');
  const body = f.calls.at(-1).body;
  assert.equal(body.uris[body.offset.position], tracks[93].uri);
  assert.equal(body.position_ms, 25000);
  assert.equal(body.uris.length, 100);
  await f.queue.observe();
  assert.equal(f.queue.snapshot().currentlyPlaying.id, 't93', 'an immediate poll must not resurrect the previous playback window');
});

test('stale edits leave the queue intact and deferred edits do not perform a write', async () => {
  const f = fixture();
  await f.queue.start([song('a'), song('b'), song('c')]);
  const before = f.queue.snapshot();
  await assert.rejects(f.queue.edit('remove', before.queue[0].queueId, before.revision - 1), /queue changed/);
  const writes = f.calls.filter(call => call.method === 'PUT').length;
  f.fail(endpoint => endpoint.includes('/play?'));
  await f.queue.edit('remove', before.queue[0].queueId);
  assert.equal(f.queue.snapshot().queue[0].id, 'c');
  assert.equal(f.calls.filter(call => call.method === 'PUT').length, writes);
  await assert.rejects(f.queue.edit('play', f.queue.snapshot().queue[0].queueId), /Network failed/);
});

test('a deferred queue edit takes effect at the next song boundary', async () => {
  const f = fixture();
  await f.queue.start([song('a'), song('b'), song('c')]);
  f.state({ item: song('a'), progress_ms: 90000, is_playing: true });
  await f.queue.edit('add', song('extra'));
  const writes = f.calls.filter(call => call.method === 'PUT').length;
  f.state({ item: song('b'), progress_ms: 500, is_playing: true });
  const state = await f.queue.observe();
  assert.equal(f.queue.snapshot().currentlyPlaying.id, 'extra');
  assert.equal(state.item.id, 'extra');
  assert.ok(f.calls.filter(call => call.method === 'PUT').length > writes);
});

test('a natural transition matching the edited queue stays gapless', async () => {
  const f = fixture();
  await f.queue.start([song('a'), song('b'), song('c')]);
  f.state({ item: song('a'), progress_ms: 90000, is_playing: true });
  await f.queue.edit('remove', f.queue.snapshot().queue.at(-1).queueId);
  const writes = f.calls.filter(call => call.method === 'PUT').length;
  f.state({ item: song('b'), progress_ms: 500, is_playing: true });
  await f.queue.observe();
  f.state({ item: song('b'), progress_ms: 3000, is_playing: true });
  await f.queue.observe();
  assert.equal(f.queue.snapshot().currentlyPlaying.id, 'b');
  assert.equal(f.calls.filter(call => call.method === 'PUT').length, writes);
});

test('manual next immediately follows the edited queue order', async () => {
  const f = fixture();
  await f.queue.start([song('a'), song('b'), song('c'), song('d')]);
  f.state({ item: song('a'), progress_ms: 45000, is_playing: true });
  const queue = f.queue.snapshot().queue;
  await f.queue.edit('move', { id: queue[2].queueId, beforeId: queue[0].queueId });
  assert.equal(f.queue.snapshot().queue[0].id, 'd');
  await f.queue.edit('next');
  assert.equal(f.queue.snapshot().currentlyPlaying.id, 'd');
  assert.deepEqual(f.queue.snapshot().queue.map(track => track.id), ['b', 'c']);
});

test('rapid next commands are serialized despite a stale Connect response', async () => {
  const f = fixture();
  await f.queue.start([song('a'), song('b'), song('c'), song('d')]);
  await Promise.all([f.queue.edit('next'), f.queue.edit('next')]);
  assert.equal(f.queue.snapshot().currentlyPlaying.id, 'c');
});

test('consecutive copies advance by occurrence on a natural track boundary', async () => {
  const f = fixture();
  await f.queue.start([song('a'), song('a'), song('b')]);
  const nextId = f.queue.snapshot().queue[0].queueId;
  f.state({ item: song('a'), progress_ms: 178000, is_playing: true });
  await f.queue.observe();
  f.state({ item: song('a'), progress_ms: 1000, is_playing: true });
  await f.queue.observe();
  assert.equal(f.queue.snapshot().currentlyPlaying.queueId, nextId);
});

test('external takeovers and logout do not revive stale queue state', async () => {
  const f = fixture();
  await f.queue.start([song('a'), song('b')]);
  f.state({ item: song('outside'), progress_ms: 0, is_playing: true });
  const writes = f.calls.filter(call => call.method === 'PUT').length;
  await f.queue.observe();
  assert.equal(f.queue.snapshot().managed, false);
  assert.equal(f.calls.filter(call => call.method === 'PUT').length, writes);
  const pending = f.queue.start([song('a')]);
  f.queue.reset();
  await assert.rejects(pending, /session changed/);
  assert.equal(f.queue.snapshot().managed, false);
});

test('local, unavailable and non-track URIs are rejected', () => {
  assert.equal(normalizeTrack({ ...song('a'), is_playable: false }), null);
  assert.equal(normalizeTrack({ ...song('a'), is_local: true }), null);
  assert.equal(normalizeTrack('spotify:episode:a'), null);
  assert.equal(normalizeTrack('https://example.com'), null);
});

const albumSong = id => ({ ...song(id), album: { uri: 'spotify:album:' + id } });

test('restricted local lists use the selected album track and preserve the edited queue across albums', async () => {
  const f = fixture({ local: true, restrictLists: true });
  const plays = () => f.calls.filter(call => call.endpoint.includes('/play?')).map(call => call.body);
  await f.queue.start(['a', 'b', 'c'].map(albumSong), 1);
  assert.deepEqual(plays()[1], { context_uri: 'spotify:album:b', offset: { uri: 'spotify:track:b' } });
  assert.equal(f.queue.snapshot().currentlyPlaying.id, 'b');
  f.state({ item: albumSong('b'), progress_ms: 170000 });
  await f.queue.edit('add', albumSong('extra'));
  assert.equal(plays().length, 2);
  f.state({ item: song('unwanted'), progress_ms: 300 });
  const state = await f.queue.observe();
  assert.equal(state.item.id, 'extra');
  assert.deepEqual(f.queue.snapshot().queue.map(track => track.id), ['c']);
  assert.deepEqual(plays()[2], { context_uri: 'spotify:album:extra', offset: { uri: 'spotify:track:extra' } });
  await f.queue.edit('next');
  assert.equal(f.queue.snapshot().currentlyPlaying.id, 'c');
  assert.equal(plays().filter(body => body.uris).length, 1);
});

test('single-track recovery looks up a missing album URI and restores the seek position', async () => {
  const f = fixture({ local: true, restrictLists: true });
  await f.queue.start([song('a')]);
  await f.queue.restoreOnDevice(45210, false);
  const play = f.calls.filter(call => call.endpoint.includes('/play?')).at(-1);
  assert.deepEqual(play.body, {
    context_uri: 'spotify:album:lookup', offset: { uri: 'spotify:track:a' }, position_ms: 45210
  });
  assert.ok(f.calls.at(-1).endpoint.includes('/pause?'));
});

test('an exhausted local queue pauses the album once and releases it', async () => {
  const f = fixture({ local: true, restrictLists: true });
  await f.queue.start([albumSong('a')]);
  f.state({ item: song('other'), progress_ms: 100 });
  await f.queue.observe();
  f.state({ item: song('other'), is_playing: false });
  await f.queue.observe();
  assert.equal(f.calls.filter(call => call.endpoint.includes('/pause?')).length, 1);
  assert.equal(f.queue.snapshot().managed, false);
});

test('a remote device restriction never triggers local album recovery', async () => {
  const f = fixture({ restrictLists: true });
  await assert.rejects(f.queue.start([albumSong('a')]), /Restriction violated/);
  assert.equal(f.calls.some(call => call.body?.context_uri), false);
});

test('failed album playback preserves the previous queue and does not cache the fallback', async () => {
  const f = fixture({ local: true, restrictLists: true });
  f.queue.adopt(song('old'), [song('next')]);
  const before = f.queue.snapshot();
  f.fail((_endpoint, _method, body) => Boolean(body?.context_uri));
  await assert.rejects(f.queue.start([albumSong('a')]), /Network failed/);
  assert.deepEqual(f.queue.snapshot(), before);
  f.fail(null);
  await f.queue.start([albumSong('a')]);
  assert.equal(f.calls.filter(call => call.body?.uris).length, 2);
});

const test = require('node:test');
const assert = require('node:assert/strict');
const { Discovery, playableSongs } = require('../js/discovery');
const SpotifyClient = require('../js/spotify');

const song = (id, artist = id) => ({
  uri: 'spotify:track:' + id, artists: [{ id: artist, name: artist }]
});

test('blend alternates sources and rejects unavailable tracks, relinks and duplicate recordings', () => {
  const first = { ...song('a'), external_ids: { isrc: 'abc' } };
  assert.deepEqual(playableSongs([
    [first, song('b'), { ...song('x'), is_local: true }, { ...song('d'), linked_from: first }],
    [song('c'), { ...song('e'), external_ids: first.external_ids }, null, { ...song('f'), is_playable: false }]
  ]), [first, song('c'), song('b')]);
});

test('artist discoveries exclude familiar tracks and wrong artists and survive a failed search', async () => {
  const discovery = new Discovery({
    getRecommendations: async () => ({ favorites: [song('a')], history: [song('b'), song('b')] }),
    search: async q => {
      if (q === 'artist:"a"') throw Error('unavailable');
      return { items: [song('b'), song('x'), song('new', 'b')] };
    }
  });
  assert.deepEqual(await discovery.load('discover'), [song('new', 'b')]);
  assert.deepEqual(await discovery.load('recent'), [song('b')]);
});

function client(api) {
  const instance = Object.create(SpotifyClient.prototype);
  return Object.assign(instance, {
    isAuthenticated: true, sessionGeneration: 1, bridge: { spotify: api },
    playbackCapability: { mode: 'starting' }, playbackCapabilityCallbacks: new Set(),
    playbackCommandChain: Promise.resolve(), emitError() {}
  });
}

test('listening requests are shared, retryable, refreshable and scoped to login', async () => {
  let requests = 0;
  const player = client({ getPersonalizedTracks: async () => {
    if (++requests === 1) throw Error('offline');
    return requests;
  } });
  await assert.rejects(player.getRecommendations());
  assert.deepEqual(await Promise.all([player.getRecommendations(), player.getRecommendations()]), [2, 2]);
  assert.equal(await player.getRecommendations(true), 3);
  player.setAuthenticated(false);
  player.setAuthenticated(true);
  assert.equal(await player.getRecommendations(), 4);
});

test('cold play waits for local readiness and never hands a pending request to external playback', async () => {
  global.window = {};
  try {
    for (const mode of ['standalone', 'external']) {
      const calls = [];
      const player = client({ playTracks: tracks => calls.push(tracks) });
      const result = player.playTracks([song('a')]);
      await new Promise(resolve => setImmediate(resolve));
      assert.equal(calls.length, 0);
      player.setPlaybackCapability({ mode });
      if (mode === 'standalone') {
        await result;
        assert.deepEqual(calls, [[song('a')]]);
      } else await assert.rejects(result, /unavailable/);
      assert.equal(player.playbackCapabilityCallbacks.size, 0);
    }
  } finally { delete global.window; }
});

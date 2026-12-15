// Keep raw Spotify tracks so queue entries retain artwork, duration and credits.
function playableSongs(groups, excluded = []) {
  const seen = new Set();
  const songs = [];
  function accept(track) {
    if (!/^spotify:track:[A-Za-z0-9]+$/.test(track?.uri || '') ||
        track.is_local || track.is_playable === false || track.restrictions?.reason) return false;
    const ids = [track.uri, track.linked_from?.uri, track.external_ids?.isrc].filter(Boolean);
    const duplicate = ids.some(id => seen.has(id));
    ids.forEach(id => seen.add(id));
    return !duplicate;
  }
  excluded.forEach(accept);
  // Round-robin avoids filling the list with the first source or artist.
  const length = Math.max(0, ...groups.map(group => group.length));
  for (let i = 0; i < length; i++) {
    for (const group of groups) {
      if (accept(group[i])) songs.push(group[i]);
    }
  }
  return songs;
}

class Discovery {
  constructor(spotify) {
    this.spotify = spotify;
    this.offset = 0;
  }

  async load(mode, refresh = false) {
    const session = this.spotify.sessionGeneration;
    const { favorites, history } = await this.spotify.getRecommendations(refresh);
    const blend = playableSongs([favorites, history]);
    if (mode === 'recent') return playableSongs([history]);
    if (mode !== 'discover' || session !== this.spotify.sessionGeneration) return blend;
    const artists = new Map();
    for (const track of blend) {
      const artist = track.artists?.[0];
      if (artist?.id && artist.name) artists.set(artist.id, artist);
    }
    const seeds = [...artists.values()];
    if (!seeds.length) return [];
    if (refresh) this.offset = (this.offset + (seeds.length > 3 ? 2 : 1)) % seeds.length;
    const selected = seeds.slice(this.offset).concat(seeds.slice(0, this.offset)).slice(0, 2);
    const results = await Promise.allSettled(selected.map(async artist => {
      const response = await this.spotify.search('artist:"' + artist.name.replace(/"/g, '') + '"');
      return response.items.filter(song => song?.artists?.some(item => item.id === artist.id));
    }));
    if (results.every(result => result.status === 'rejected')) throw results[0].reason;
    return playableSongs(results.map(result => result.value || []), blend);
  }
}

if (typeof module !== 'undefined') module.exports = { Discovery, playableSongs };
else window.CozyDiscovery = { Discovery, playableSongs };

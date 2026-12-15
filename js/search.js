// Cozy-Fi Search and Mood Module
class SearchManager {
  constructor(audioEngine, spotifyClient, elements, onTrackSelectCallback, onMoodChangeCallback) {
    this.audio = audioEngine;
    this.spotify = spotifyClient;
    this.searchInput = elements.searchInput;
    this.resultsContainer = elements.resultsContainer;
    this.placeholderContainer = elements.placeholderContainer;
    this.recommendationsGrid = elements.recommendationsGrid;
    this.paginationEl = elements.paginationEl || document.getElementById('search-pagination');
    this.onTrackSelectCallback = onTrackSelectCallback;
    this.onMoodChangeCallback = onMoodChangeCallback;
    this.searchGeneration = 0;
    this.suggestionsGeneration = 0;
    this.searchPageSize = 10;
    this.searchPage = 1;
    this.currentQuery = '';

    this.discovery = new window.CozyDiscovery.Discovery(this.spotify);
    this.init();
  }

  init() {
    this.searchInput.addEventListener('input', (e) => {
      clearTimeout(this.debounceTimeout);
      // Invalidate any slower request immediately, before the debounce fires.
      this.searchGeneration += 1;
      const query = e.target.value.trim();
      this.debounceTimeout = setTimeout(() => {
        this.triggerSearch(query);
      }, 300);
    });
  }

  async refresh() {
    document.querySelector('.search-suggestions-container')?.remove();
    await Promise.all([this.renderSuggestions(), this.triggerSearch(this.searchInput.value.trim())]);
  }

  reset() {
    clearTimeout(this.debounceTimeout);
    this.searchGeneration++;
    this.suggestionsGeneration++;
    this.searchInput.value = '';
    this.resultsContainer.replaceChildren();
    this.recommendationsGrid.replaceChildren();
    document.querySelector('.search-suggestions-container')?.remove();
    this.hidePagination();
    this.discovery.offset = 0;
  }

  async refreshMix(refresh = false) {
    const generation = this.mixGeneration = (this.mixGeneration || 0) + 1;
    const section = document.getElementById('home-mix');
    const list = document.getElementById('mix-tracks');
    const note = document.getElementById('mix-note');
    const button = document.getElementById('mix-refresh');
    const mode = document.getElementById('mix-mode').value;
    section.hidden = !this.spotify.isAuthenticated;
    // Keep the current list usable during refresh, including transient failures.
    if (!refresh || section.hidden) {
      this.mixTracks = [];
      list.replaceChildren();
    }
    list.removeAttribute('aria-busy');
    button.disabled = false;
    if (section.hidden) return;
    button.disabled = true;
    list.setAttribute('aria-busy', 'true');
    note.textContent = 'Finding songs…';
    try {
      const songs = await this.discovery.load(mode, refresh);
      if (generation !== this.mixGeneration) return;
      this.mixTracks = songs.slice(0, 10);
      const descriptions = {
        blend: 'Your favorites and recent plays. Pick a song to play from there.',
        recent: 'Your latest listens, most recent first.',
        discover: 'More from artists you play, skipping songs in your current blend.'
      };
      note.textContent = songs.length ? descriptions[mode]
        : 'No songs here yet. Try another mix or find a song in Search.';
      this.renderMix();
    } catch {
      if (generation === this.mixGeneration) note.textContent = 'Couldn’t load this mix. Check your connection and refresh.';
    } finally {
      if (generation === this.mixGeneration) {
        button.disabled = false;
        list.removeAttribute('aria-busy');
      }
    }
  }

  renderMix() {
    const list = document.getElementById('mix-tracks');
    list.replaceChildren();
    this.appendTrackRows(this.mixTracks || [], list);
  }

  async renderSuggestions() {
    const renderGeneration = ++this.suggestionsGeneration;
    document.querySelector('.search-suggestions-container')?.remove();
    const suggestionsWrapper = document.createElement('div');
    suggestionsWrapper.className = 'search-suggestions-container';
    suggestionsWrapper.style.margin = '-24px 0 32px 0';
    suggestionsWrapper.style.display = 'flex';
    suggestionsWrapper.style.gap = '10px';
    suggestionsWrapper.style.flexWrap = 'wrap';
    suggestionsWrapper.style.justifyContent = 'center';

    let suggestions = ['Study Beats', 'Sleep Rain', 'Morning Coffee', 'Ghibli Mix', 'Jazz Cafe'];

    if (this.spotify.isAuthenticated) {
      try {
        const topTracks = await this.spotify.getTopTracks();
        if (renderGeneration !== this.suggestionsGeneration) return;
        if (topTracks && topTracks.length > 0) {
          const artists = topTracks.map(track => track?.artists?.[0]?.name).filter(Boolean);
          suggestions = Array.from(new Set(artists)).slice(0, 5);
        }
      } catch (err) {
        console.error('Failed to load personalized suggestions:', err);
      }
    }

    if (renderGeneration !== this.suggestionsGeneration) return;

    suggestions.forEach(text => {
      const chip = document.createElement('button');
      chip.className = 'retro-button';
      chip.style.padding = '4px 10px';
      chip.style.fontSize = '0.8rem';
      chip.textContent = text;
      chip.addEventListener('click', () => {
        this.searchInput.value = text;
        this.triggerSearch(text);
      });
      suggestionsWrapper.appendChild(chip);
    });

    // Insert suggestions container before popular moods label
    const subTitle = document.querySelector('.search-sub-title');
    if (subTitle && subTitle.parentNode) {
      subTitle.parentNode.insertBefore(suggestionsWrapper, subTitle);
    }
  }

  async triggerSearch(query, requestedPage = 1) {
    clearTimeout(this.debounceTimeout);
    const feedback = document.getElementById('search-feedback');
    feedback.textContent = query ? 'Searching…' : '';
    document.getElementById('search-sub-title').hidden = Boolean(query);
    const searchGeneration = ++this.searchGeneration;
    if (!query) {
      this.currentQuery = '';
      this.searchPage = 1;
      this.hidePagination();
      // Show recommendations grid under the "Recommended" section header
      this.placeholderContainer.style.display = 'none';
      this.resultsContainer.style.display = 'none';
      this.recommendationsGrid.style.display = 'grid';

      if (this.spotify.isAuthenticated) {
        this.renderRecommendationsSkeletons();
        try {
          const songs = await this.discovery.load('blend');
          if (searchGeneration !== this.searchGeneration) return;
          if (songs.length) this.renderRecommendations(songs);
          else this.showEmptyRecommendations('Play or like some songs to personalize this space.');
        } catch (e) {
          if (searchGeneration !== this.searchGeneration) return;
          console.error(e);
          this.showEmptyRecommendations("Couldn’t load recommendations. You can still search.");
        }
      } else {
        this.renderRecommendationsPlaceholders();
      }
      return;
    }

    // Hide recommended grid during active queries
    this.recommendationsGrid.style.display = 'none';
    this.placeholderContainer.style.display = 'none';
    this.resultsContainer.style.display = 'flex';
    this.currentQuery = query;
    this.searchPage = Math.max(1, Math.floor(Number(requestedPage) || 1));
    this.renderSearchSkeletons();
    this.hidePagination();

    let searchResults = [];
    let searchTotal = 0;
    let searchError = null;

    // Query Spotify Web API if authenticated
    if (this.spotify.isAuthenticated) {
      try {
        const response = await this.spotify.search(query, (this.searchPage - 1) * this.searchPageSize);
        if (searchGeneration !== this.searchGeneration) return;
        if (Array.isArray(response)) {
          searchResults = response;
          searchTotal = response.length;
        } else {
          searchResults = Array.isArray(response?.items) ? response.items : [];
          searchTotal = Math.max(searchResults.length, Number(response?.total) || 0);
        }
      } catch (e) {
        if (searchGeneration !== this.searchGeneration) return;
        console.error('Spotify search error:', e);
        searchError = e;
      }
    }

    if (searchGeneration !== this.searchGeneration) return;

    if (searchError) {
      feedback.textContent = 'Search unavailable.';
      this.resultsContainer.textContent = 'Spotify search could not load. Check your connection and try again.';
      this.resultsContainer.removeAttribute('aria-busy');
      return;
    }

    if (searchResults.length === 0) {
      const msg = this.spotify.isAuthenticated ? 'No matching tracks found.' : 'No tracks found. Please connect Spotify in Settings to search tracks.';
      feedback.textContent = msg;
      this.resultsContainer.innerHTML = `<div style="text-align:center; padding: 20px; font-family: monospace; width:100%;">${msg}</div>`;
      this.resultsContainer.removeAttribute('aria-busy');
      return;
    }

    feedback.textContent = searchResults.length + ' results on page ' + this.searchPage;
    this.renderTracksList(searchResults, `SEARCH RESULTS FOR "${query.toUpperCase()}"`);
    this.renderSearchPagination(searchTotal, this.searchPage, query);
  }

  showEmptyRecommendations(message) {
    this.recommendationsGrid.removeAttribute('aria-busy');
    this.recommendationsGrid.textContent = message;
  }

  renderRecommendations(tracks) {
    this.recommendationsGrid.innerHTML = '';
    this.recommendationsGrid.removeAttribute('aria-busy');

    const songs = tracks.slice(0, 4);
    songs.forEach((track, index) => {
      const canControl = this.spotify.canControlPlayback;
      const linkOnly = this.spotify.isExternalPlayback && !canControl;
      const card = document.createElement('div');
      card.className = 'playlist-grid-card';
      const coverUrl = this.safeImageUrl(track.album?.images?.[1]?.url || track.album?.images?.[0]?.url);
      const trackName = this.escapeHtml(track.name || 'Unknown Track');
      const artistName = this.escapeHtml(track.artists?.[0]?.name || 'Unknown Artist');

      const coverMarkup = coverUrl
        ? `<img src="${coverUrl}" alt="" class="playlist-grid-img">`
        : `<div class="playlist-grid-img placeholder-gradient-cover"><span>${trackName.charAt(0)}</span></div>`;

      card.innerHTML = `
        <div style="width:100%; aspect-ratio:1; margin-bottom:8px;">
          ${coverMarkup}
        </div>
        <div class="playlist-grid-title" style="white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-size:0.85rem; font-weight:700;">${trackName}</div>
        <div class="playlist-grid-desc" style="white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-size:0.75rem; color:var(--text-secondary);">${artistName}</div>
        <button class="play-card-btn" data-play-action>${linkOnly ? 'OPEN' : 'PLAY'}</button>
        ${canControl ? '<button class="add-queue-row-btn">+ QUEUE</button>' : ''}
        ${track.external_urls?.spotify ? '<button class="open-spotify-card-btn">OPEN IN SPOTIFY</button>' : ''}
      `;

      card.querySelector('.open-spotify-card-btn')?.addEventListener('click', event => {
        event.stopPropagation();
        this.spotify.openExternal(track.external_urls.spotify).catch(error => console.error(error));
      });
      const playButton = card.querySelector('.play-card-btn');
      this.bindQueueButton(card, track);
      playButton.setAttribute('aria-label', `${linkOnly ? 'Open' : 'Play'} ${track.name || 'track'}`);
      card.querySelector('.open-spotify-card-btn')?.setAttribute('aria-label', `Open ${track.name || 'track'} in Spotify`);

      const playCard = async () => {
        try {
          const result = await this.spotify.playTracks(songs.slice(index));
          this.onTrackSelectCallback(this.toDisplayTrack(track), true, Boolean(result?.external));
        } catch (error) {
          console.error('Could not start Spotify playback:', error);
        }
      };
      playButton.addEventListener('click', playCard);
      card.addEventListener('click', event => {
        if (!event.target.closest('button')) playCard();
      });

      this.recommendationsGrid.appendChild(card);
    });
  }

  renderRecommendationsPlaceholders() {
    this.recommendationsGrid.innerHTML = '';
    this.recommendationsGrid.removeAttribute('aria-busy');
    for (let i = 0; i < 4; i++) {
      const card = document.createElement('div');
      card.className = 'playlist-grid-card';
      card.style.opacity = '0.6';

      card.innerHTML = `
        <div style="width:100%; aspect-ratio:1; margin-bottom:8px; border: 2px dashed var(--border-color); display:flex; align-items:center; justify-content:center; border-radius: 8px; background-color: var(--bg-card);">
          <span style="font-family: monospace; font-size: 0.8rem; color: var(--text-secondary);">COZY</span>
        </div>
        <div class="playlist-grid-title" style="height: 12px; width: 80%; background-color: var(--border-color); border-radius: 2px; margin-bottom: 6px;"></div>
        <div class="playlist-grid-desc" style="height: 8px; width: 50%; background-color: var(--border-color); border-radius: 2px;"></div>
      `;
      this.makeInteractive(card, () => {
        document.querySelector('[data-view="settings"]').click();
      });
      this.recommendationsGrid.appendChild(card);
    }
  }

  renderTracksList(tracks, headerTitle) {
    this.resultsContainer.innerHTML = '';
    this.resultsContainer.removeAttribute('aria-busy');

    const header = document.createElement('div');
    header.style.width = '100%';
    header.style.fontFamily = "'Space Mono', monospace";
    header.style.fontWeight = '700';
    header.style.fontSize = '0.9rem';
    header.style.marginBottom = '16px';
    header.style.borderBottom = '2px solid var(--border-color)';
    header.style.paddingBottom = '6px';
    header.textContent = headerTitle;
    this.resultsContainer.appendChild(header);

    this.appendTrackRows(tracks);
  }

  bindQueueButton(container, track) {
    const button = container.querySelector('.add-queue-row-btn');
    button?.setAttribute('aria-label', `Add ${track.name} to queue`);
    button?.addEventListener('click', async event => {
      event.stopPropagation();
      button.disabled = true;
      try {
        await this.spotify.addToQueue(track.uri);
        window.showCozyStatus?.(`Added “${track.name}” to your queue.`);
      } catch (error) { console.error(error); }
      finally { button.disabled = false; }
    });
  }

  appendTrackRows(tracks, container = this.resultsContainer) {
    const songs = window.CozyDiscovery.playableSongs([tracks]);
    if (tracks.length && !songs.length) container.append('No playable songs on this page.');
    songs.forEach((track, index) => {
      const canControl = this.spotify.canControlPlayback;
      const linkOnly = this.spotify.isExternalPlayback && !canControl;
      const coverUrl = this.safeImageUrl(track.album?.images?.at(-1)?.url);
      const trackName = this.escapeHtml(track.name || 'Unknown Track');
      const artistNames = this.escapeHtml(Array.isArray(track.artists) ? track.artists.map(a => a.name).join(', ') : 'Unknown Artist');

      const row = document.createElement('div');
      row.className = 'liked-track-row retro-border';
      row.style.marginBottom = '8px';
      row.style.width = '100%';
      row.style.display = 'flex';
      row.style.justifyContent = 'space-between';
      row.style.alignItems = 'center';

      const coverMarkup = coverUrl
        ? `<img src="${coverUrl}" alt="" style="width:40px; height:40px; border-radius: 4px; object-fit:cover;">`
        : `<div class="placeholder-gradient-cover" style="width:40px; height:40px; border-radius: 4px; font-size: 1rem; position: absolute; top: 0; left: 0;"><span>${trackName.charAt(0)}</span></div>`;

      row.innerHTML = `
        <div style="display:flex; align-items:center; gap: 12px; min-width: 0; flex: 1;">
          <div style="width: 40px; height: 40px; flex-shrink: 0; position: relative;">
            ${coverMarkup}
          </div>
          <div style="min-width: 0; flex: 1;">
            <div class="liked-track-name" style="white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${trackName}</div>
            <div style="font-size: 0.8rem; color: var(--text-secondary); white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${artistNames}</div>
          </div>
        </div>
        <div class="track-row-actions">
          <button class="play-row-btn" data-play-action>${linkOnly ? 'OPEN' : 'PLAY'}</button>
          ${canControl ? '<button class="add-queue-row-btn">+ QUEUE</button>' : ''}
          ${track.external_urls?.spotify ? '<button class="open-spotify-row-btn">SPOTIFY</button>' : ''}
          <div class="liked-track-duration">${track.duration_ms ? this.formatMs(track.duration_ms) : '0:00'}</div>
        </div>
      `;

      this.bindQueueButton(row, track);
      row.querySelector('.open-spotify-row-btn')?.addEventListener('click', event => {
        event.stopPropagation();
        this.spotify.openExternal(track.external_urls.spotify).catch(error => console.error(error));
      });
      const playButton = row.querySelector('.play-row-btn');
      playButton.setAttribute('aria-label', `${linkOnly ? 'Open' : 'Play'} ${track.name || 'track'}`);
      row.querySelector('.open-spotify-row-btn')?.setAttribute('aria-label', `Open ${track.name || 'track'} in Spotify`);

      const playRow = async () => {
        try {
          const result = await this.spotify.playTracks(songs.slice(index));
          this.onTrackSelectCallback(this.toDisplayTrack(track), true, Boolean(result?.external));
        } catch (error) {
          console.error('Could not start Spotify playback:', error);
        }
      };
      playButton.addEventListener('click', playRow);
      row.addEventListener('click', event => {
        if (!event.target.closest('button')) playRow();
      });

      container.appendChild(row);
    });
  }

  renderRecommendationsSkeletons(count = 4) {
    this.recommendationsGrid.innerHTML = '';
    this.recommendationsGrid.setAttribute('aria-busy', 'true');
    for (let index = 0; index < count; index += 1) {
      const card = document.createElement('div');
      card.className = 'playlist-grid-card';
      card.setAttribute('aria-hidden', 'true');
      card.innerHTML = `
        <div class="skeleton skeleton-card-art"></div>
        <div class="skeleton skeleton-line"></div>
        <div class="skeleton skeleton-line short"></div>
      `;
      this.recommendationsGrid.appendChild(card);
    }
  }

  renderSearchSkeletons(count = 6) {
    this.resultsContainer.innerHTML = '';
    this.resultsContainer.setAttribute('aria-busy', 'true');
    for (let index = 0; index < count; index += 1) {
      const row = document.createElement('div');
      row.className = 'skeleton skeleton-track-row';
      row.setAttribute('aria-hidden', 'true');
      this.resultsContainer.appendChild(row);
    }
  }

  renderSearchPagination(totalItems, page, query) {
    if (!this.paginationEl) return;
    const totalPages = Math.max(1, Math.ceil(Math.min(totalItems, 1000) / this.searchPageSize));
    if (totalPages <= 1) {
      this.hidePagination();
      return;
    }
    this.paginationEl.hidden = false;
    this.paginationEl.innerHTML = '';
    const previous = document.createElement('button');
    previous.className = 'pagination-button';
    previous.type = 'button';
    previous.textContent = 'PREV';
    previous.disabled = page <= 1;
    previous.setAttribute('aria-label', 'Previous search results page');

    const status = document.createElement('span');
    status.className = 'pagination-status';
    status.textContent = `PAGE ${page} / ${totalPages}`;
    status.setAttribute('aria-live', 'polite');

    const next = document.createElement('button');
    next.className = 'pagination-button';
    next.type = 'button';
    next.textContent = 'NEXT';
    next.disabled = page >= totalPages;
    next.setAttribute('aria-label', 'Next search results page');

    const changePage = nextPage => {
      this.triggerSearch(query, nextPage);
      this.searchInput.scrollIntoView({ block: 'start' });
    };
    previous.addEventListener('click', () => changePage(page - 1));
    next.addEventListener('click', () => changePage(page + 1));
    this.paginationEl.append(previous, status, next);
  }

  hidePagination() {
    if (!this.paginationEl) return;
    this.paginationEl.hidden = true;
    this.paginationEl.innerHTML = '';
  }

  formatMs(ms) {
    const totalSeconds = Math.max(0, Math.floor(Number(ms) / 1000));
    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    return `${mins}:${String(secs).padStart(2, '0')}`;
  }

  toDisplayTrack(track) {
    return {
      id: track.id,
      title: track.name || 'Unknown Track',
      artist: Array.isArray(track.artists) ? track.artists.map(a => a.name).join(', ') : 'Unknown Artist',
      album: track.album?.name || 'Single',
      cover: this.safeImageUrl(track.album?.images?.[0]?.url),
      duration: this.formatMs(track.duration_ms || 0),
      durationMs: track.duration_ms || 0,
      isSpotify: true,
      spotifyUri: track.uri,
      spotifyUrl: track.external_urls?.spotify || null,
      spotifyType: track.type || 'track'
    };
  }

  makeInteractive(element, handler) {
    element.tabIndex = 0;
    element.setAttribute('role', 'button');
    element.addEventListener('click', handler);
    element.addEventListener('keydown', event => {
      if (event.target !== element) return;
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        handler();
      }
    });
  }

  escapeHtml(value) {
    return String(value ?? '').replace(/[&<>'"]/g, character => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;'
    })[character]);
  }

  safeImageUrl(value) {
    try {
      const url = new URL(value);
      return url.protocol === 'https:' ? this.escapeHtml(url.toString()) : null;
    } catch {
      return null;
    }
  }

  capitalizeFirst(str) {
    return str.charAt(0).toUpperCase() + str.slice(1);
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = SearchManager;
} else {
  window.SearchManager = SearchManager;
}

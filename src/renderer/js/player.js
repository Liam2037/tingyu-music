(function () {
  'use strict';

  const { clamp, extensionOf } = window.AriaUtils;
  const STORAGE_KEY = 'aria.player.v1';

  class Emitter {
    constructor() { this._listeners = new Map(); }
    on(type, callback) {
      if (!this._listeners.has(type)) this._listeners.set(type, new Set());
      this._listeners.get(type).add(callback);
      return () => this._listeners.get(type)?.delete(callback);
    }
    emit(type, detail) {
      for (const callback of [...(this._listeners.get(type) || [])]) {
        try { callback(detail); } catch (error) { console.error('[aria player] listener failed', error); }
      }
    }
  }

  /**
   * Chromium decodes FLAC, WAV, MP3, AAC, Ogg Vorbis and Opus natively. Anything
   * else (APE, WavPack, DSD, AIFF, ALAC, TAK, TTA, DTS...) is decoded by the
   * bundled FFmpeg into a seekable 16/24-bit FLAC stream on the fly. The raw
   * source remains untouched on the NAS.
   */
  function needsTranscode(track) {
    const ext = extensionOf(track.filename || track.path || '') || String(track.format || '').toLowerCase();
    const codec = String(track.codec || '').toLowerCase();
    if (track.dsd || codec.includes('dsd') || codec.includes('dsf')) return true;
    if (codec.includes('alac') || track.format === 'ALAC') return true;
    if (['flac', 'wav', 'wave', 'mp3', 'ogg', 'oga', 'opus', 'aac'].includes(ext)) return false;
    if (['m4a', 'm4b', 'mp4'].includes(ext)) return Boolean(track.lossless) || codec.includes('alac');
    return true;
  }

  function messageForMediaError(error) {
    const code = error?.code || 0;
    if (code === 1) return '播放被中止了，请重试。';
    if (code === 2) return '读取音频流失败，请检查 NAS 连接后重试。';
    if (code === 3) return '解码失败，这个音频文件可能已损坏。';
    if (code === 4) return '无法播放这首音乐：格式不受支持，或文件已损坏。';
    return '无法播放这首音乐，请重试。';
  }

  class DesktopEngine extends Emitter {
    constructor(host) {
      super();
      this.host = host;
      this.audio = new Audio();
      this.audio.preload = 'auto';
      this.currentTrack = null;
      this._loadToken = 0;
      this._switching = false;
      this._mode = 'direct';
      this._baseOffset = 0;
      this._pendingStart = 0;
      this._directDuration = 0;
      this._autoplayCancelled = false;
      this.state = { status: 'idle', trackId: null, position: 0, duration: 0, volume: 1, error: null };
      this._bindAudioEvents();
    }

    _setState(patch) {
      this.state = { ...this.state, ...patch };
      this.emit('state', { ...this.state });
    }

    _bindAudioEvents() {
      const audio = this.audio;
      audio.addEventListener('loadedmetadata', () => {
        if (!this.currentTrack || this._switching) return;
        const duration = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : (this.currentTrack.durationMs || 0) / 1000;
        this._directDuration = duration;
        const start = clamp(this._pendingStart || 0, 0, Math.max(0, duration - 0.05));
        if (start > 0.05 && Number.isFinite(audio.duration)) {
          try { audio.currentTime = start; } catch { /* ignore */ }
        }
        this._pendingStart = 0;
        this._setState({ duration, position: start, error: null });
      });
      audio.addEventListener('durationchange', () => {
        if (!this.currentTrack || this._switching) return;
        if (Number.isFinite(audio.duration) && audio.duration > 0 && Math.abs(audio.duration - this.state.duration) > 0.05) {
          this._directDuration = audio.duration;
          this._setState({ duration: audio.duration });
        }
      });
      audio.addEventListener('playing', () => {
        if (!this.currentTrack || this._switching) return;
        this._setState({ status: 'playing', error: null });
      });
      audio.addEventListener('play', () => {
        if (!this.currentTrack || this._switching) return;
        if (this.state.status === 'paused' || this.state.status === 'ended') this._setState({ status: 'playing' });
      });
      audio.addEventListener('pause', () => {
        if (!this.currentTrack || this._switching) return;
        if (!audio.ended && this.state.status !== 'idle' && this.state.status !== 'error') {
          this._setState({ status: 'paused' });
        }
      });
      audio.addEventListener('timeupdate', () => {
        if (!this.currentTrack || this._switching) return;
        const duration = this.state.duration || this._directDuration || (this.currentTrack.durationMs || 0) / 1000 || 0;
        const position = clamp(audio.currentTime || 0, 0, duration || Infinity);
        this._setState({ position });
      });
      audio.addEventListener('ended', () => {
        if (!this.currentTrack || this._switching) return;
        const duration = this.state.duration || (this.currentTrack.durationMs || 0) / 1000 || 0;
        this._setState({ status: 'ended', position: duration });
      });
      audio.addEventListener('error', () => {
        if (!this.currentTrack || this._switching || !audio.error) return;
        this._setState({ status: 'error', error: messageForMediaError(audio.error) });
      });
    }

    async load(track, { autoplay = true, startSeconds = 0 } = {}) {
      const token = ++this._loadToken;
      this.currentTrack = track;
      this._switching = true;
      this._autoplayCancelled = false;
      try { this.audio.pause(); } catch { /* ignore */ }
      this.audio.removeAttribute('src');
      try { this.audio.load(); } catch { /* ignore */ }
      const total = (Number(track.durationMs) || 0) / 1000;
      const start = clamp(Number(startSeconds) || 0, 0, total || Number.MAX_SAFE_INTEGER);
      this._pendingStart = start;
      this._baseOffset = 0;
      this._mode = needsTranscode(track) ? 'transcode' : 'direct';
      this._setState({
        status: 'loading', trackId: track.id, position: start, duration: total, error: null,
        volume: this.audio.volume, transcoded: this._mode === 'transcode',
      });
      let info;
      try {
        info = await this.host.invoke('stream.info', { trackId: track.id });
      } catch (error) {
        if (token !== this._loadToken) return;
        this._switching = false;
        this._setState({ status: 'error', error: error.message || '无法获取音频流。' });
        return;
      }
      if (token !== this._loadToken) return;
      let url;
      if (this._mode === 'transcode') {
        if (!info.transcodeAvailable) {
          this._switching = false;
          this._setState({ status: 'error', error: '内置解码器不可用，请重新安装听屿音乐。' });
          return;
        }
        url = info.transcodeBaseUrl;
      } else {
        url = info.rawUrl;
      }
      this._switching = false;
      this.audio.src = url;
      try { this.audio.load(); } catch { /* ignore */ }
      if (!autoplay || this._autoplayCancelled) {
        this._setState({ status: 'paused' });
        return;
      }
      try {
        await this.audio.play();
        if (this._autoplayCancelled) {
          // The user pressed pause while the play() promise was still pending.
          try { this.audio.pause(); } catch { /* ignore */ }
          this._setState({ status: 'paused' });
        }
      } catch (error) {
        if (token !== this._loadToken) return;
        if (error.name === 'AbortError') return;
        if (error.name === 'NotAllowedError') {
          this._setState({ status: 'paused' });
        } else if (error.name === 'NotSupportedError') {
          this._setState({ status: 'error', error: '无法播放这首音乐：格式不受支持或文件已损坏。' });
        } else {
          this._setState({ status: 'error', error: messageForMediaError(this.audio.error) });
        }
      }
    }

    async play() {
      if (!this.currentTrack) return;
      this._autoplayCancelled = false;
      if (!this.audio.src) {
        // load() is still resolving stream info; its autoplay step will start us.
        this._setState({ status: 'loading' });
        return;
      }
      if (this.state.status === 'ended') {
        try { this.audio.currentTime = 0; } catch { /* ignore */ }
        this._setState({ position: 0, status: 'playing', error: null });
      }
      try {
        await this.audio.play();
      } catch (error) {
        if (error.name === 'NotAllowedError') this._setState({ status: 'paused' });
        else if (error.name !== 'AbortError') this._setState({ status: 'error', error: messageForMediaError(this.audio.error) });
      }
    }

    pause() {
      if (!this.currentTrack) return;
      this._autoplayCancelled = true;
      try { this.audio.pause(); } catch { /* ignore */ }
      if (this.state.status !== 'ended' && this.state.status !== 'idle') this._setState({ status: 'paused' });
    }

    async toggle() {
      if (this.state.status === 'playing') this.pause();
      else await this.play();
    }

    async seek(seconds) {
      if (!this.currentTrack) return;
      const target = clamp(Number(seconds) || 0, 0, this.state.duration || Number.MAX_SAFE_INTEGER);
      if (this.audio.readyState >= 1) {
        try { this.audio.currentTime = target; } catch { /* ignore */ }
        this._setState({ position: target, status: this.state.status === 'ended' ? 'paused' : this.state.status });
      } else {
        this._pendingStart = target;
        this._setState({ position: target });
      }
    }

    setVolume(volume) {
      const value = clamp(Number(volume) || 0, 0, 1);
      this.audio.volume = value;
      this._setState({ volume: value });
    }

    stop() {
      this._loadToken++;
      this._switching = true;
      try { this.audio.pause(); } catch { /* ignore */ }
      this.audio.removeAttribute('src');
      try { this.audio.load(); } catch { /* ignore */ }
      this._switching = false;
      this.currentTrack = null;
      this._setState({ status: 'idle', trackId: null, position: 0, duration: 0, error: null });
    }
  }

  class AndroidEngine extends Emitter {
    constructor(host) {
      super();
      this.host = host;
      this.currentTrack = null;
      this.state = { status: 'idle', trackId: null, position: 0, duration: 0, volume: 1, error: null };
      host.onEvent((event) => {
        if (event && event.type === 'player') {
          this.state = { ...this.state, ...event.state };
          this.emit('state', { ...this.state });
        }
      });
    }

    async load(track, { autoplay = true, startSeconds = 0 } = {}) {
      this.currentTrack = track;
      this.state = { ...this.state, status: 'loading', trackId: track.id, position: startSeconds, duration: (track.durationMs || 0) / 1000, error: null };
      await this.host.invoke('player.load', { trackId: track.id, autoplay, startMs: Math.round(startSeconds * 1000) });
    }

    async play() { await this.host.invoke('player.play'); }
    async pause() { await this.host.invoke('player.pause'); }
    async toggle() { await this.host.invoke('player.toggle'); }
    async seek(seconds) { await this.host.invoke('player.seek', { seconds }); }
    async setVolume(volume) { await this.host.invoke('player.volume', { volume }); }
    async stop() { await this.host.invoke('player.stop'); }
  }

  class PlayerController extends Emitter {
    constructor({ host, tracks = [] }) {
      super();
      this.host = host;
      this.tracksById = new Map(tracks.map((track) => [track.id, track]));
      this.engine = host.platform === 'android' ? new AndroidEngine(host) : new DesktopEngine(host);
      this.queue = [];
      this.baseQueue = [];
      this.currentIndex = -1;
      this.shuffle = false;
      this.repeat = 'off';
      this.volume = 1;
      this._engineLoaded = false;
      this._endHandled = false;
      this._lastPersist = 0;
      this._restored = false;
      this.state = {
        status: 'idle', currentTrackId: null, trackId: null, position: 0, duration: 0,
        volume: 1, error: null, transcoded: false, updatedAt: Date.now(),
      };
      this._loadSavedState();
      this.engine.on('state', (state) => this._onEngineState(state));
      this._unloadHandler = () => this._persist(true);
      window.addEventListener('beforeunload', this._unloadHandler);
    }

    _readSaved() {
      try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}'); } catch { return {}; }
    }

    _loadSavedState() {
      const saved = this._readSaved();
      this.volume = clamp(Number(saved.volume ?? 1), 0, 1);
      this.shuffle = Boolean(saved.shuffle);
      this.repeat = ['off', 'all', 'one'].includes(saved.repeat) ? saved.repeat : 'off';
      const valid = (id) => this.tracksById.has(id);
      this.baseQueue = Array.isArray(saved.baseQueue) ? saved.baseQueue.filter(valid) : [];
      this.queue = Array.isArray(saved.queue) ? saved.queue.filter(valid) : [];
      if (!this.queue.length && this.baseQueue.length) this.queue = this.baseQueue.slice();
      if (!this.baseQueue.length && this.queue.length) this.baseQueue = this.queue.slice();
      let idx = Number.isInteger(saved.currentIndex) ? saved.currentIndex : -1;
      const savedId = saved.currentTrackId;
      if (savedId && this.queue.includes(savedId)) idx = this.queue.indexOf(savedId);
      if (idx < 0 || idx >= this.queue.length) idx = -1;
      this.currentIndex = idx;
      this.state.volume = this.volume;
      this.engine.setVolume?.(this.volume);
      if (idx >= 0) {
        const track = this.tracksById.get(this.queue[idx]);
        const duration = (track.durationMs || 0) / 1000;
        const position = clamp(Number(saved.position) || 0, 0, duration || Number.MAX_SAFE_INTEGER);
        this.state = {
          ...this.state, status: 'paused', currentTrackId: track.id, trackId: track.id,
          position, duration, error: null, updatedAt: Date.now(),
        };
        this._restored = true;
      }
    }

    _persist(force = false) {
      const now = Date.now();
      if (!force && now - this._lastPersist < 1000) return;
      this._lastPersist = now;
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({
          queue: this.queue, baseQueue: this.baseQueue, currentIndex: this.currentIndex,
          currentTrackId: this.state.currentTrackId, shuffle: this.shuffle, repeat: this.repeat,
          volume: this.volume, position: this.state.position || 0,
        }));
      } catch { /* localStorage might be unavailable */ }
    }

    getTrack(id) { return this.tracksById.get(id) || null; }
    getCurrentTrack() { return this.tracksById.get(this.state.currentTrackId) || null; }
    _stopEngineQuietly() {
      try { Promise.resolve(this.engine.stop?.()).catch(() => {}); } catch { /* ignore */ }
    }

    syncTracks(tracks) {
      this.tracksById = new Map(tracks.map((track) => [track.id, track]));
      const valid = (id) => this.tracksById.has(id);
      this.queue = this.queue.filter(valid);
      this.baseQueue = this.baseQueue.filter(valid);
      const currentId = this.state.currentTrackId;
      if (currentId && !valid(currentId)) {
        this.queue = [];
        this.baseQueue = [];
        this.currentIndex = -1;
        this._engineLoaded = false;
        this._restored = false;
        this._stopEngineQuietly();
        this.state = {
          status: 'idle', currentTrackId: null, trackId: null, position: 0, duration: 0,
          volume: this.volume, error: null, transcoded: false, updatedAt: Date.now(),
        };
        this.emit('queue', this.getQueueInfo());
        this.emit('state', this.state);
      } else if (currentId) {
        this.currentIndex = this.queue.indexOf(currentId);
        if (this.currentIndex < 0) {
          this._stopEngineQuietly();
          this._engineLoaded = false;
          this.currentIndex = -1;
          this.state = { ...this.state, status: 'idle', currentTrackId: null, trackId: null, position: 0, duration: 0 };
          this.emit('state', this.state);
        }
      }
      this._persist(true);
    }

    getQueueInfo() {
      return {
        queue: this.queue.slice(), baseQueue: this.baseQueue.slice(), currentIndex: this.currentIndex,
        shuffle: this.shuffle, repeat: this.repeat, currentTrackId: this.state.currentTrackId,
      };
    }

    async playContext(ids, startId, { autoplay = true } = {}) {
      const valid = [];
      const seen = new Set();
      for (const id of ids || []) {
        if (seen.has(id) || !this.tracksById.has(id)) continue;
        seen.add(id); valid.push(id);
      }
      if (!valid.includes(startId)) return;
      this.baseQueue = valid.slice();
      if (this.shuffle) this.queue = [startId, ...this._shuffle(valid.filter((id) => id !== startId))];
      else this.queue = valid.slice();
      this.currentIndex = this.queue.indexOf(startId);
      this.emit('queue', this.getQueueInfo());
      await this._loadCurrent({ autoplay, startSeconds: 0 });
    }

    async playTrack(id, contextIds = null) {
      if (!this.tracksById.has(id)) return;
      if (Array.isArray(contextIds)) {
        await this.playContext(contextIds, id, { autoplay: true });
        return;
      }
      if (this.queue.includes(id)) {
        this.currentIndex = this.queue.indexOf(id);
        this.emit('queue', this.getQueueInfo());
        await this._loadCurrent({ autoplay: true, startSeconds: 0 });
        return;
      }
      this.queue.push(id);
      this.baseQueue.push(id);
      this.currentIndex = this.queue.length - 1;
      this.emit('queue', this.getQueueInfo());
      await this._loadCurrent({ autoplay: true, startSeconds: 0 });
    }

    async _loadCurrent({ autoplay = true, startSeconds = 0 } = {}) {
      const track = this.tracksById.get(this.queue[this.currentIndex]);
      if (!track) return;
      this._endHandled = false;
      this._engineLoaded = true;
      this._restored = false;
      this.state = {
        ...this.state, status: 'loading', currentTrackId: track.id, trackId: track.id,
        position: startSeconds, duration: (track.durationMs || 0) / 1000, error: null,
        volume: this.volume, updatedAt: Date.now(),
      };
      this.emit('trackchange', track);
      this.emit('state', this.state);
      this._persist(true);
      try {
        await this.engine.load(track, { autoplay, startSeconds });
      } catch (error) {
        if (this.state.currentTrackId !== track.id) return;
        this.state = { ...this.state, status: 'error', error: error.message || '无法播放这首音乐。' };
        this.emit('state', this.state);
      }
    }

    _onEngineState(engineState) {
      if (!engineState) return;
      const currentId = this.state.currentTrackId;
      const belongs = engineState.trackId && engineState.trackId === currentId;
      if (engineState.status === 'idle' && currentId) return;
      const merged = {
        ...this.state,
        ...engineState,
        currentTrackId: belongs || !engineState.trackId ? currentId : currentId,
        updatedAt: Date.now(),
      };
      if (belongs || !engineState.trackId) {
        if (!merged.duration || merged.duration <= 0) merged.duration = (this.getCurrentTrack()?.durationMs || 0) / 1000;
        if (!merged.transcoded && engineState.transcoded !== undefined) merged.transcoded = engineState.transcoded;
        if (engineState.volume !== undefined) this.volume = clamp(engineState.volume, 0, 1);
        this.state = merged;
        this.emit('state', this.state);
        if (merged.status === 'ended' && this._endHandled === false) {
          this._endHandled = true;
          this._advanceAfterEnd();
        } else if (merged.status === 'playing') {
          this._endHandled = false;
        }
        this._persist(false);
      }
    }

    async _advanceAfterEnd() {
      if (!this.queue.length) return;
      if (this.repeat === 'one') {
        await this._loadCurrent({ autoplay: true, startSeconds: 0 });
        return;
      }
      if (this.currentIndex + 1 < this.queue.length) {
        this.currentIndex++;
        this.emit('queue', this.getQueueInfo());
        await this._loadCurrent({ autoplay: true, startSeconds: 0 });
        return;
      }
      if (this.repeat === 'all') {
        if (this.shuffle && this.baseQueue.length > 1) {
          // A fresh random order each cycle keeps “漫游 / 随机播放” feeling endless.
          const endedId = this.state.currentTrackId;
          this.queue = [...this._shuffle(this.baseQueue.filter((id) => id !== endedId)), endedId];
          this.currentIndex = 0;
        } else {
          this.currentIndex = 0;
        }
        this.emit('queue', this.getQueueInfo());
        await this._loadCurrent({ autoplay: true, startSeconds: 0 });
        return;
      }
      this.emit('queue', this.getQueueInfo());
    }

    async toggle() {
      if (!this.state.currentTrackId) {
        if (this.queue.length) {
          this.currentIndex = this.currentIndex >= 0 ? this.currentIndex : 0;
          await this._loadCurrent({ autoplay: true, startSeconds: this.state.position || 0 });
        }
        return;
      }
      if (!this._engineLoaded || this.state.status === 'idle') {
        await this._loadCurrent({ autoplay: true, startSeconds: this.state.position || 0 });
        return;
      }
      if (this.state.status === 'error') {
        await this._loadCurrent({ autoplay: true, startSeconds: 0 });
        return;
      }
      if (this.state.status === 'ended') {
        if (this.repeat === 'one' || this.repeat === 'all' || this.currentIndex >= 0) {
          await this._loadCurrent({ autoplay: true, startSeconds: 0 });
        }
        return;
      }
      if (this.state.status === 'loading') {
        // A single click on pause during buffering cancels the pending autoplay.
        await this.engine.pause();
        this.state = { ...this.state, status: 'paused', updatedAt: Date.now() };
        this.emit('state', this.state);
        this._persist(true);
        return;
      }
      if (this.state.status === 'playing') {
        await this.engine.pause();
        this.state = { ...this.state, status: 'paused', updatedAt: Date.now() };
        this.emit('state', this.state);
      } else {
        await this.engine.play();
        this.state = { ...this.state, status: 'playing', updatedAt: Date.now() };
        this.emit('state', this.state);
      }
      this._persist(true);
    }

    async seek(seconds) {
      if (!this.state.currentTrackId) return;
      const duration = this.state.duration || (this.getCurrentTrack()?.durationMs || 0) / 1000 || 0;
      const target = clamp(Number(seconds) || 0, 0, duration || Number.MAX_SAFE_INTEGER);
      if (!this._engineLoaded || this.state.status === 'idle') {
        this.state = { ...this.state, position: target, updatedAt: Date.now() };
        this.emit('state', this.state);
        this._persist(true);
        return;
      }
      await this.engine.seek(target);
    }

    estimatePosition() {
      const state = this.state;
      if (!state || state.status !== 'playing') return Number(state?.position) || 0;
      const elapsed = Math.max(0, (Date.now() - (state.updatedAt || Date.now())) / 1000);
      return clamp((Number(state.position) || 0) + elapsed, 0, state.duration || Number.MAX_SAFE_INTEGER);
    }

    async setVolume(volume) {
      const value = clamp(Number(volume) || 0, 0, 1);
      this.volume = value;
      this.state = { ...this.state, volume: value, updatedAt: Date.now() };
      this.emit('state', this.state);
      this._persist(true);
      try { await this.engine.setVolume(value); } catch { /* ignore */ }
    }

    async next() {
      if (!this.queue.length) return;
      const autoplay = this.state.status !== 'paused' && this.state.status !== 'idle';
      let next = this.currentIndex + 1;
      if (next >= this.queue.length) next = 0;
      this.currentIndex = next;
      this.emit('queue', this.getQueueInfo());
      await this._loadCurrent({ autoplay, startSeconds: 0 });
    }

    async previous() {
      if (!this.queue.length) return;
      if (this.currentIndex >= 0 && (this.state.position || 0) > 3 && this._engineLoaded) {
        await this.seek(0);
        return;
      }
      const autoplay = this.state.status !== 'paused' && this.state.status !== 'idle';
      let prev = this.currentIndex - 1;
      if (prev < 0) prev = this.queue.length - 1;
      this.currentIndex = prev;
      this.emit('queue', this.getQueueInfo());
      await this._loadCurrent({ autoplay, startSeconds: 0 });
    }

    _shuffle(list) {
      const output = list.slice();
      for (let i = output.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [output[i], output[j]] = [output[j], output[i]];
      }
      return output;
    }

    toggleShuffle() {
      this.shuffle = !this.shuffle;
      const currentId = this.state.currentTrackId;
      if (this.shuffle) {
        if (this.currentIndex >= 0) {
          const upcoming = this.queue.slice(this.currentIndex + 1);
          this.queue = [...this.queue.slice(0, this.currentIndex + 1), ...this._shuffle(upcoming)];
        } else {
          this.queue = [...this.queue.slice(0, Math.max(0, this.currentIndex)), ...this._shuffle(this.queue.slice(Math.max(0, this.currentIndex)))];
        }
      } else if (this.baseQueue.length) {
        this.queue = this.baseQueue.slice();
        const idx = currentId ? this.queue.indexOf(currentId) : -1;
        this.currentIndex = idx;
        if (idx < 0 && currentId) {
          this.queue.unshift(currentId);
          this.currentIndex = 0;
        }
      }
      this.emit('queue', this.getQueueInfo());
      this._persist(true);
    }

    cycleRepeat() {
      this.repeat = this.repeat === 'off' ? 'all' : this.repeat === 'all' ? 'one' : 'off';
      this.emit('queue', this.getQueueInfo());
      this._persist(true);
    }

    jumpTo(id) {
      const idx = this.queue.indexOf(id);
      if (idx < 0) return;
      this.currentIndex = idx;
      this.emit('queue', this.getQueueInfo());
      return this._loadCurrent({ autoplay: true, startSeconds: 0 });
    }

    queueNext(id) {
      if (!this.tracksById.has(id)) return false;
      const existing = this.queue.indexOf(id);
      if (existing === this.currentIndex) return false;
      if (existing >= 0) {
        this.queue.splice(existing, 1);
        if (existing < this.currentIndex) this.currentIndex--;
      }
      const insertAt = this.currentIndex < 0 ? 0 : this.currentIndex + 1;
      this.queue.splice(insertAt, 0, id);
      this.baseQueue = this.baseQueue.filter((x) => x !== id);
      const currentId = this.state.currentTrackId;
      const baseIdx = currentId ? this.baseQueue.indexOf(currentId) : -1;
      if (baseIdx >= 0) this.baseQueue.splice(baseIdx + 1, 0, id);
      else this.baseQueue.push(id);
      this.emit('queue', this.getQueueInfo());
      this._persist(true);
      return true;
    }

    removeFromQueue(id) {
      const idx = this.queue.indexOf(id);
      if (idx < 0 || idx === this.currentIndex) return false;
      this.queue.splice(idx, 1);
      this.baseQueue = this.baseQueue.filter((x) => x !== id);
      if (idx < this.currentIndex) this.currentIndex--;
      this.emit('queue', this.getQueueInfo());
      this._persist(true);
      return true;
    }

    clearUpcoming() {
      if (this.currentIndex >= 0) {
        this.queue = this.queue.slice(0, this.currentIndex + 1);
        const keep = new Set(this.queue);
        this.baseQueue = this.baseQueue.filter((id) => keep.has(id));
      } else {
        this.queue = [];
        this.baseQueue = [];
      }
      this.emit('queue', this.getQueueInfo());
      this._persist(true);
    }
  }

  window.AriaPlayer = { DesktopEngine, AndroidEngine, PlayerController, needsTranscode };
})();

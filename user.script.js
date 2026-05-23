// ==UserScript==
// @name         Piped Music Player Ultimate
// @namespace    piped.music.player
// @version      1.0
// @description  Search + Play MP3 using Piped API
// @match        *://*/*
// @grant        GM_xmlhttpRequest
// @grant        GM_addStyle
// @connect      *
// ==/UserScript==

(function () {
    'use strict';

    // =========================
    // CONFIG
    // =========================

    const APIS = [
        'https://pipedapi.kavin.rocks',
        'https://piped.video',
        'https://piped.adminforge.de',
        'https://api.piped.yt'
    ];

    let currentAPI = 0;
    let currentAudio = null;
    let currentSong = null;
    let playlist = [];
    let cache = {};

    // =========================
    // STYLE
    // =========================

    GM_addStyle(`
        #piped-player {
            position: fixed;
            top: 20px;
            right: 20px;
            width: 360px;
            background: #111;
            color: white;
            z-index: 999999;
            border-radius: 16px;
            overflow: hidden;
            font-family: Arial;
            box-shadow: 0 0 20px rgba(0,0,0,0.5);
        }

        #piped-header {
            padding: 15px;
            background: #1f1f1f;
            font-size: 18px;
            font-weight: bold;
        }

        #piped-search {
            width: calc(100% - 20px);
            margin: 10px;
            padding: 10px;
            border-radius: 10px;
            border: none;
            outline: none;
            background: #222;
            color: white;
        }

        #piped-results {
            max-height: 350px;
            overflow-y: auto;
        }

        .song-item {
            display: flex;
            gap: 10px;
            padding: 10px;
            border-bottom: 1px solid #222;
            cursor: pointer;
            transition: 0.2s;
        }

        .song-item:hover {
            background: #222;
        }

        .song-thumb {
            width: 80px;
            height: 60px;
            object-fit: cover;
            border-radius: 8px;
        }

        .song-title {
            font-size: 14px;
            font-weight: bold;
        }

        .song-author {
            font-size: 12px;
            color: #aaa;
            margin-top: 5px;
        }

        #player-controls {
            padding: 10px;
            background: #181818;
        }

        #player-title {
            font-size: 14px;
            margin-bottom: 8px;
        }

        #player-buttons {
            display: flex;
            gap: 8px;
        }

        .piped-btn {
            flex: 1;
            padding: 8px;
            border: none;
            border-radius: 8px;
            background: #333;
            color: white;
            cursor: pointer;
        }

        .piped-btn:hover {
            background: #444;
        }

        #lyrics-box {
            max-height: 120px;
            overflow-y: auto;
            padding: 10px;
            font-size: 12px;
            color: #ccc;
            border-top: 1px solid #222;
        }
    `);

    // =========================
    // UI
    // =========================

    const ui = document.createElement('div');
    ui.id = 'piped-player';

    ui.innerHTML = `
        <div id="piped-header">🎵 Piped Music Player</div>

        <input id="piped-search" placeholder="Search music...">

        <div id="piped-results"></div>

        <div id="player-controls">
            <div id="player-title">No music</div>

            <audio id="audio-player" controls style="width:100%"></audio>

            <div id="player-buttons">
                <button class="piped-btn" id="prev-btn">⏮</button>
                <button class="piped-btn" id="next-btn">⏭</button>
                <button class="piped-btn" id="playlist-btn">📃</button>
            </div>
        </div>

        <div id="lyrics-box">Lyrics loading...</div>
    `;

    document.body.appendChild(ui);

    const searchInput = document.getElementById('piped-search');
    const resultsBox = document.getElementById('piped-results');
    const audioPlayer = document.getElementById('audio-player');
    const playerTitle = document.getElementById('player-title');
    const lyricsBox = document.getElementById('lyrics-box');

    // =========================
    // REQUEST
    // =========================

    function request(url) {
        return new Promise((resolve, reject) => {
            GM_xmlhttpRequest({
                method: 'GET',
                url,
                headers: {
                    'Accept': 'application/json'
                },
                onload(res) {
                    try {
                        resolve(JSON.parse(res.responseText));
                    } catch (e) {
                        reject(e);
                    }
                },
                onerror(err) {
                    reject(err);
                }
            });
        });
    }

    // =========================
    // FALLBACK API
    // =========================

    async function apiFetch(path) {
        for (let i = 0; i < APIS.length; i++) {
            try {
                const api = APIS[currentAPI];
                const data = await request(api + path);
                return data;
            } catch (e) {
                console.log('API Failed:', APIS[currentAPI]);
                currentAPI++;
                if (currentAPI >= APIS.length) currentAPI = 0;
            }
        }

        throw new Error('All APIs failed');
    }

    // =========================
    // SEARCH MUSIC
    // =========================

    async function searchMusic(query) {
        resultsBox.innerHTML = 'Searching...';

        try {
            const data = await apiFetch(`/api/v1/search?q=${encodeURIComponent(query)}&filter=music_songs`);

            resultsBox.innerHTML = '';

            data.items.forEach(item => {
                const div = document.createElement('div');
                div.className = 'song-item';

                div.innerHTML = `
                    <img class="song-thumb" src="${item.thumbnail}">

                    <div>
                        <div class="song-title">${item.title}</div>
                        <div class="song-author">${item.uploaderName}</div>
                    </div>
                `;

                div.onclick = () => playSong(item);

                resultsBox.appendChild(div);
            });

        } catch (e) {
            resultsBox.innerHTML = 'Search failed';
            console.error(e);
        }
    }

    // =========================
    // PLAY SONG
    // =========================

    async function playSong(song) {
        currentSong = song;

        playerTitle.innerText = song.title;

        try {
            let streamData;

            // CACHE STREAM
            if (cache[song.url]) {
                streamData = cache[song.url];
            } else {
                streamData = await apiFetch(`/api/v1/streams/${song.url.split('v=')[1] || song.url}`);
                cache[song.url] = streamData;
            }

            const audioStream = streamData.audioStreams?.[0]?.url;

            if (!audioStream) {
                alert('Audio stream not found');
                return;
            }

            audioPlayer.src = audioStream;
            audioPlayer.play();

            if (!playlist.find(x => x.url === song.url)) {
                playlist.push(song);
            }

            loadLyrics(song.title);

            loadRelated(streamData.relatedStreams || []);

        } catch (e) {
            console.error(e);
            alert('Play failed');
        }
    }

    // =========================
    // RELATED SONGS
    // =========================

    function loadRelated(list) {
        const old = document.getElementById('related-box');
        if (old) old.remove();

        const box = document.createElement('div');
        box.id = 'related-box';
        box.style.maxHeight = '200px';
        box.style.overflowY = 'auto';
        box.style.borderTop = '1px solid #222';

        list.slice(0, 10).forEach(song => {
            const div = document.createElement('div');
            div.className = 'song-item';

            div.innerHTML = `
                <img class="song-thumb" src="${song.thumbnail}">

                <div>
                    <div class="song-title">${song.title}</div>
                    <div class="song-author">${song.uploaderName}</div>
                </div>
            `;

            div.onclick = () => playSong(song);

            box.appendChild(div);
        });

        ui.appendChild(box);
    }

    // =========================
    // LYRICS
    // =========================

    async function loadLyrics(title) {
        try {
            lyricsBox.innerHTML = 'Loading lyrics...';

            const api = `https://api.lyrics.ovh/v1/${encodeURIComponent(title)}/`;

            GM_xmlhttpRequest({
                method: 'GET',
                url: api,
                onload(res) {
                    try {
                        const data = JSON.parse(res.responseText);
                        lyricsBox.innerText = data.lyrics || 'No lyrics';
                    } catch {
                        lyricsBox.innerText = 'Lyrics failed';
                    }
                },
                onerror() {
                    lyricsBox.innerText = 'Lyrics failed';
                }
            });

        } catch {
            lyricsBox.innerText = 'Lyrics failed';
        }
    }

    // =========================
    // PLAYLIST
    // =========================

    document.getElementById('playlist-btn').onclick = () => {
        resultsBox.innerHTML = '';

        playlist.forEach(song => {
            const div = document.createElement('div');
            div.className = 'song-item';

            div.innerHTML = `
                <img class="song-thumb" src="${song.thumbnail}">

                <div>
                    <div class="song-title">${song.title}</div>
                    <div class="song-author">${song.uploaderName}</div>
                </div>
            `;

            div.onclick = () => playSong(song);

            resultsBox.appendChild(div);
        });
    };

    // =========================
    // NEXT / PREV
    // =========================

    function playNext() {
        if (!currentSong) return;

        const index = playlist.findIndex(x => x.url === currentSong.url);

        if (index !== -1 && playlist[index + 1]) {
            playSong(playlist[index + 1]);
        }
    }

    function playPrev() {
        if (!currentSong) return;

        const index = playlist.findIndex(x => x.url === currentSong.url);

        if (index > 0) {
            playSong(playlist[index - 1]);
        }
    }

    document.getElementById('next-btn').onclick = playNext;
    document.getElementById('prev-btn').onclick = playPrev;

    audioPlayer.onended = playNext;

    // =========================
    // SEARCH EVENT
    // =========================

    searchInput.addEventListener('keydown', e => {
        if (e.key === 'Enter') {
            searchMusic(searchInput.value.trim());
        }
    });

    // =========================
    // DRAG UI
    // =========================

    let isDragging = false;
    let offsetX = 0;
    let offsetY = 0;

    const header = document.getElementById('piped-header');

    header.addEventListener('mousedown', e => {
        isDragging = true;
        offsetX = e.clientX - ui.offsetLeft;
        offsetY = e.clientY - ui.offsetTop;
    });

    document.addEventListener('mousemove', e => {
        if (!isDragging) return;

        ui.style.left = `${e.clientX - offsetX}px`;
        ui.style.top = `${e.clientY - offsetY}px`;
        ui.style.right = 'auto';
    });

    document.addEventListener('mouseup', () => {
        isDragging = false;
    });

})();

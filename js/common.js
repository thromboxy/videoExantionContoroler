"use strict";

let VIDEO_SPEED;
let TEMP_VIDEO_SPEED;
let TIME_WIDTH;
let TIME_WHEEL_WIDTH;
let SPEED_WIDTH;
let VOLUME_WIDTH;
let INITIALIZE_TIMER;

let NUM_KEY_FLAG;

VIDEO_SPEED = 1.00;
TEMP_VIDEO_SPEED = 1.00;
TIME_WIDTH = 5;
TIME_WHEEL_WIDTH = 1;
SPEED_WIDTH = 0.05;
VOLUME_WIDTH = 0.022;
INITIALIZE_TIMER = 300;

let CACHE_NAME, RESUME_CACHE_NAME, RESUME_CACHE, SPEED_CACHE_NAME;
let SITE_CONFIG;
let COMMON_CONFIG;

const RESUME_CACHE_NAME_PRE = "ResumeTime_"
const SPEED_CACHE_NAME_PRE = "VideoSpeed_"

const NOW = Date.now();

const SCRIPT_NAME = 'VideoController';
const FOOTER_VIDEO_EXPANSION_CONTROLLER = 'vec_';
const SPEED_UP_ID = FOOTER_VIDEO_EXPANSION_CONTROLLER + 'speed_up';
const SPEED_SPAN_ID = FOOTER_VIDEO_EXPANSION_CONTROLLER + 'speed_span';
const SPEED_DOWN_ID = FOOTER_VIDEO_EXPANSION_CONTROLLER + 'speed_down';
const TIME_ADVANCE_ID = FOOTER_VIDEO_EXPANSION_CONTROLLER + 'time_advance';
const TIME_BACK_ID = FOOTER_VIDEO_EXPANSION_CONTROLLER + 'time_back';

// AMAZON用
const SKIP_CHECKBOX_ID = 'skip_checkbox';
const SKIP_CHECKBOX_LABEL = 'skip_checkbox_label';

let site, core, footer, video, videoSrc, videoSrcOld, interval, seekBar, liveFlag, resumeTime;
let url = location.href;
let urlOld;
let resumeCacheTimer;
let resumeCacheRequestId = 0;
let eventCleanup;
let holdCanvasCleanup;
let holdCanvasTarget;
const holdButtonCleanups = new Map();

/* CSS定義 */
let insertStyle = '#' + SPEED_UP_ID + ', #' + SPEED_SPAN_ID + ', #' + SPEED_DOWN_ID + ', #' + TIME_ADVANCE_ID + ', #' + TIME_BACK_ID + ' { color:#fff;cursor: pointer;border:none;outline:none;background:transparent;}';
var style = document.createElement('style');
document.head.appendChild(style);
var sheet = style.sheet;
sheet.insertRule(insertStyle, 0);

/* ボタンを削除 */
function removeBottun() {
    if (eventCleanup) {
        eventCleanup();
    }
    if (holdCanvasCleanup) {
        holdCanvasCleanup();
    }
    Array.from(holdButtonCleanups.values()).forEach(function (cleanup) {
        cleanup();
    });

    /* 動画シークボタン */
    let timeBackButton = document.querySelector('#' + TIME_BACK_ID);
    let timeAdvanceButton = document.querySelector('#' + TIME_ADVANCE_ID)
    /* 速度変更ボタン */
    let speedDownButton = document.querySelector('#' + SPEED_DOWN_ID);
    let speedSpanButton = document.querySelector('#' + SPEED_SPAN_ID);
    let speedUpButton = document.querySelector('#' + SPEED_UP_ID);

    /* 広告ｽｷｯﾌﾟラベル*/
    let adSkipLabel = document.querySelector('#' + SKIP_CHECKBOX_LABEL);

    if (timeBackButton) { timeBackButton.remove(); }
    if (timeAdvanceButton) { timeAdvanceButton.remove(); }
    if (speedDownButton) { speedDownButton.remove(); }
    if (speedSpanButton) { speedSpanButton.remove(); }
    if (speedUpButton) { speedUpButton.remove(); }
    if (adSkipLabel) { adSkipLabel.remove(); }


}

/* キャッシュ読み込み */
async function readCache() {
    // if (localStorage.getItem(CACHE_NAME)) {
    //     VIDEO_SPEED = Number(localStorage.getItem(CACHE_NAME));
    // }
    return new Promise((resolve) => {
        chrome.storage.local.get(SPEED_CACHE_NAME, (data) => {
            VIDEO_SPEED = data[SPEED_CACHE_NAME] || 1;
            resolve(VIDEO_SPEED);
        });
    });
}

/* レジュームキャッシュ読み込み */
async function readResumeCache() {
    if (!SITE_CONFIG.resume) return;
    const requestId = ++resumeCacheRequestId;
    const cacheName = RESUME_CACHE_NAME;
    const targetVideo = video;
    const resumeCache = await getVideoData(cacheName);
    if (requestId !== resumeCacheRequestId || cacheName !== RESUME_CACHE_NAME || targetVideo !== video || !targetVideo) return;
    RESUME_CACHE = resumeCache;

    if (!site.getLiveFlag()) {
        window.clearTimeout(resumeCacheTimer);
        resumeCacheTimer = window.setTimeout(function () {
            resumeCacheTimer = null;
            if (requestId !== resumeCacheRequestId || cacheName !== RESUME_CACHE_NAME ||
                targetVideo !== video || targetVideo.isConnected === false) return;

            const time = Number(resumeCache.playback_time);
            if (Number.isFinite(time) && time >= 0) {
                targetVideo.currentTime = time;
            }
        }, 800);
    }
}

function clearResumeCacheTimer() {
    resumeCacheRequestId++;
    window.clearTimeout(resumeCacheTimer);
    resumeCacheTimer = null;
}

/* キャッシュセーブ */
async function saveCache() {
    // if (!site.getLiveFlag()) {
    //     localStorage.setItem(CACHE_NAME, VIDEO_SPEED);
    // }
    if (!site.getLiveFlag()) {
        VIDEO_SPEED = Number(VIDEO_SPEED.toFixed(2));
        chrome.storage.local.set({ [SPEED_CACHE_NAME]: VIDEO_SPEED }, () => {
            if (chrome.runtime.lastError) {
                console.error('Failed to save playback speed cache:', chrome.runtime.lastError.message);
            }
        });
    }
}

/* レジュームキャッシュセーブ */
function saveResumeCache() {
    // console.log("saveResumeCache")
    if (!SITE_CONFIG.resume) return;
    if (resumeTime) {
        let timeDiff = Math.abs(video.currentTime - resumeTime);
        if (!timeDiff || timeDiff < 5) return;
        resumeTime = video.currentTime;
    } else {
        resumeTime = video.currentTime;
        return;
    }
    if (!RESUME_CACHE_NAME || video.paused) return;
    if (!site.getLiveFlag()) {
        if (video.currentTime < 120 || video.currentTime > video.duration - 120) {
            (async () => {
                const deleted = await deleteVideoData();
            })();
        } else {
            resumeTime = video.currentTime - 2;
            (async () => {
                await saveVideoData();
            })();
        }
    }
}

/* onClick設定*/
function setOnClick() {
    /* 動画シークボタン */
    let timeBackButton = document.querySelector('#' + TIME_BACK_ID);
    let timeAdvanceButton = document.querySelector('#' + TIME_ADVANCE_ID)
    /* 速度変更ボタン */
    let speedDownButton = document.querySelector('#' + SPEED_DOWN_ID);
    let speedSpanButton = document.querySelector('#' + SPEED_SPAN_ID);
    let speedUpButton = document.querySelector('#' + SPEED_UP_ID);

    if (SITE_CONFIG && SITE_CONFIG.seek_button) {
        timeBackButton.onclick = function () {
            setCurrentTime(-TIME_WIDTH);
            this.blur();
        };
        timeAdvanceButton.onclick = function () {
            setCurrentTime(TIME_WIDTH);
            this.blur();
        };
        setHold(timeBackButton);
        setHold(timeAdvanceButton);
    }

    if (SITE_CONFIG && SITE_CONFIG.speed_button) {
        speedDownButton.onclick = function () {
            VIDEO_SPEED = setPlaybackRate(-SPEED_WIDTH);
            this.blur();
        };
        speedUpButton.onclick = function () {
            VIDEO_SPEED = setPlaybackRate(SPEED_WIDTH);
            this.blur();
        };

        setHold(speedDownButton);
        setHold(speedUpButton);
    }
    speedSpanButton.onclick = function () {
        video.playbackRate = 1.00;
        VIDEO_SPEED = video.playbackRate;
        showVideoSpeed();
        saveCache();
        this.blur();
    };

    setHoldCanvas(site.getCanvas());

    /* マウスホールドイベントを登録する */
    function setHold(target) {
        if (holdButtonCleanups.has(target)) return;

        let pushing_flag = 0;
        let timerId;

        const onMouseDown = e => {
            e.stopPropagation();
            pushing_flag = 1;
            timerId = window.setTimeout(mouseHold, 500, e.currentTarget);
        };
        const onMouseUp = e => {
            e.stopPropagation();
            pushing_flag = 0;
            window.clearTimeout(timerId);
        };
        const onMouseOut = e => {
            e.stopPropagation();
            pushing_flag = 0;
            window.clearTimeout(timerId);
        };

        target.addEventListener('mousedown', onMouseDown);
        target.addEventListener('mouseup', onMouseUp);
        target.addEventListener('mouseout', onMouseOut);

        holdButtonCleanups.set(target, function () {
            target.removeEventListener('mousedown', onMouseDown);
            target.removeEventListener('mouseup', onMouseUp);
            target.removeEventListener('mouseout', onMouseOut);
            window.clearTimeout(timerId);
            pushing_flag = 0;
            holdButtonCleanups.delete(target);
        });

        function mouseHold(button) {
            if (pushing_flag) {
                button.onclick();
                timerId = window.setTimeout(mouseHold, 100, button);
            }
        }
    }
}

/* マウスホールドキャンバスイベントを登録する */
function setHoldCanvas(target) {
    if (!target || target === holdCanvasTarget) return;
    if (holdCanvasCleanup) holdCanvasCleanup();
    holdCanvasTarget = target;

    let pushing_flag = 0;
    let holding_flag = 0;
    let singleClickFlag = false;
    let holdTimerId;
    let clickTimerId;
    let videoPausedFlag;

    const onMouseDown = e => {
        const currentVideo = site.getVideo();
        videoPausedFlag = currentVideo ? currentVideo.paused : undefined;
        TEMP_VIDEO_SPEED = VIDEO_SPEED;
        pushing_flag = 1;
        holdTimerId = window.setTimeout(mouseHold, 200, e.currentTarget);
    };
    const onMouseUp = e => {
        const wasHolding = holding_flag;
        singleClickFlag = !singleClickFlag;
        if (singleClickFlag && !holding_flag) {
            singleClickFlag = true;
            clickTimerId = window.setTimeout(singleClick, 200, e);
        } else if (!singleClickFlag && !holding_flag) {
            window.clearTimeout(clickTimerId);
            singleClickFlag = false;
            site.doubleClick(e);
        } else if (holding_flag) {
            singleClickFlag = false;
        }
        pushing_flag = 0;
        holding_flag = 0;
        VIDEO_SPEED = TEMP_VIDEO_SPEED;
        video.playbackRate = VIDEO_SPEED;
        if (wasHolding) {
            window.setTimeout(ChangeVideoPaused, 5, site.getVideo());
        }
        window.clearTimeout(holdTimerId);
    };
    const onMouseOut = e => {
        const wasHolding = holding_flag;
        if (pushing_flag) {
            VIDEO_SPEED = TEMP_VIDEO_SPEED;
            video.playbackRate = VIDEO_SPEED;
        }
        if (wasHolding) {
            window.setTimeout(ChangeVideoPaused, 5, site.getVideo());
        }
        pushing_flag = 0;
        holding_flag = 0;
        singleClickFlag = false;
        window.clearTimeout(holdTimerId);
    };

    target.addEventListener('mousedown', onMouseDown);
    target.addEventListener('mouseup', onMouseUp);
    target.addEventListener('mouseout', onMouseOut);

    holdCanvasCleanup = function () {
        target.removeEventListener('mousedown', onMouseDown);
        target.removeEventListener('mouseup', onMouseUp);
        target.removeEventListener('mouseout', onMouseOut);
        window.clearTimeout(holdTimerId);
        window.clearTimeout(clickTimerId);
        if (holdCanvasTarget === target) {
            holdCanvasTarget = null;
            holdCanvasCleanup = null;
        }
    };

    function singleClick(e) {
        singleClickFlag = false;
        site.singleClick(e);
    }
    function mouseHold(video) {
        if (pushing_flag) {
            holding_flag = 1;
            singleClickFlag = false;
            VIDEO_SPEED = TEMP_VIDEO_SPEED * 2;
            if(Math.abs(video.playbackRate - VIDEO_SPEED) > 0.01) {
                video.playbackRate = VIDEO_SPEED;
            }
            window.clearTimeout(clickTimerId);
            holdTimerId = window.setTimeout(mouseHold, 100, video);
        }
    }
    function ChangeVideoPaused(video) {
        if (videoPausedFlag === undefined || !video || video.paused === videoPausedFlag) return;
        videoPausedFlag ? video.pause() : video.play();
    }
}

/* イベント設定 */
function setEvent() {
    if (eventCleanup) eventCleanup();
    const cleanups = [];
    const addListener = function (target, type, listener, options) {
        target.addEventListener(type, listener, options);
        cleanups.push(function () {
            target.removeEventListener(type, listener, options);
        });
    };
    const removeListener = function (target, type, listener, options) {
        target.removeEventListener(type, listener, options);
    };

    let speedButtons = document.querySelectorAll('[id^="' + FOOTER_VIDEO_EXPANSION_CONTROLLER + 'speed_"]');
    let seekButtons = document.querySelectorAll('[id^="' + FOOTER_VIDEO_EXPANSION_CONTROLLER + 'time_"]');

    addListener(document.body, 'keydown', keyEvent);

    /* マウスオーバシークボタン */
    seekButtons.forEach(function (element) {

        addListener(element, 'mouseover', function () {
            addListener(document, 'wheel', mouseOverFooter, {
                passive: false,
                capture: true
            });
        });
        addListener(element, 'mouseout', function () {
            removeListener(document, 'wheel', mouseOverFooter, {
                passive: false,
                capture: true
            });
        });
    });

    /* マウスオーバスピードボタン */
    speedButtons.forEach(function (element) {

        addListener(element, 'mouseover', function () {
            addListener(document, 'wheel', mouseOverSpeedButton, {
                passive: false,
                capture: true
            });
        });
        addListener(element, 'mouseout', function () {
            removeListener(document, 'wheel', mouseOverSpeedButton, {
                passive: false,
                capture: true
            });
        });
    });

    /* マウスオーバシークバー */
    if (seekBar) {
        addListener(seekBar, 'mouseover', function () {
            addListener(document, 'wheel', mouseOverSeeekBar, {
                passive: false,
                capture: true
            });
        });
        addListener(seekBar, 'mouseout', function () {
            removeListener(document, 'wheel', mouseOverSeeekBar, {
                passive: false,
                capture: true
            });
        });
    }

    eventCleanup = function () {
        cleanups.reverse().forEach(function (cleanup) {
            cleanup();
        });
        eventCleanup = null;
    };

    /* マウスオーバシークバー */
    function mouseOverSeeekBar(event) {
        event.preventDefault();
        event.stopPropagation();
        if (event.deltaY === 0) return;
        const isReverse = COMMON_CONFIG.wheel_seek_reverse;
        let width = TIME_WHEEL_WIDTH;
        if (isReverse) width = -width;
        if (event.deltaY < 0) {
            setCurrentTime(width);
        } else {
            setCurrentTime(-width);
        }
    }

    /* マウスオーバフッター */
    function mouseOverFooter(event) {
        event.preventDefault();
        event.stopPropagation();
        if (event.deltaY === 0) return;
        const isReverse = COMMON_CONFIG.wheel_seek_reverse;
        let width = TIME_WIDTH;
        if (isReverse) width = -width;
        if (event.deltaY < 0) {
            setCurrentTime(width);
        } else {
            setCurrentTime(-width);
        }
    }

    /* マウスオーバスピードボタン */
    function mouseOverSpeedButton(event) {
        event.preventDefault();
        event.stopPropagation();
        if (event.deltaY === 0) return;
        if (event.deltaY < 0) {
            setPlaybackRate(SPEED_WIDTH);
        } else {
            setPlaybackRate(-SPEED_WIDTH);
        }

    }
}

/* イベントリスナー等の管理（TODO:ほかのサイトにも適用） */
function createVideoLifecycle(options) {
    const isActive = options.isActive;
    const initialize = options.initialize;
    const monitor = options.monitor;
    const onRouteChange = options.onRouteChange || function () {};
    const onDeactivate = options.onDeactivate || function () {};
    const shouldRestartOnRouteChange = options.shouldRestartOnRouteChange || function () {
        return false;
    };

    let started = false;
    let currentUrl = location.href;
    let routePollTimer;
    let retryTimer;
    let monitorTimer;

    function clearMonitorTimers() {
        window.clearTimeout(retryTimer);
        window.clearInterval(monitorTimer);
        retryTimer = null;
        monitorTimer = null;
    }

    function initializeWhenReady() {
        if (!started || !isActive(location.href)) return;

        const isReady = initialize();
        if (!isReady) {
            retryTimer = window.setTimeout(function () {
                retryTimer = null;
                initializeWhenReady();
            }, INITIALIZE_TIMER);
            return;
        }

        monitorTimer = window.setInterval(function () {
            if (!started) return;
            if (!isActive(location.href)) {
                deactivate();
                return;
            }
            if (monitor()) restart();
        }, 500);
    }

    function restart() {
        clearMonitorTimers();
        initializeWhenReady();
    }

    function deactivate() {
        clearMonitorTimers();
        onDeactivate();
    }

    function handleRouteChange() {
        const nextUrl = location.href;
        if (nextUrl === currentUrl) return;

        const previousUrl = currentUrl;
        currentUrl = nextUrl;
        const wasActive = isActive(previousUrl);
        const isNowActive = isActive(nextUrl);

        onRouteChange(previousUrl, nextUrl, wasActive, isNowActive);

        if (wasActive && !isNowActive) {
            deactivate();
        } else if (!wasActive && isNowActive) {
            restart();
        } else if (isNowActive && shouldRestartOnRouteChange(previousUrl, nextUrl)) {
            restart();
        }
    }

    function start() {
        if (started) return;
        started = true;
        currentUrl = location.href;
        window.addEventListener('popstate', handleRouteChange);
        window.addEventListener('hashchange', handleRouteChange);
        routePollTimer = window.setInterval(handleRouteChange, 500);
        initializeWhenReady();
    }

    function dispose() {
        if (!started) return;
        started = false;
        clearMonitorTimers();
        window.clearInterval(routePollTimer);
        routePollTimer = null;
        window.removeEventListener('popstate', handleRouteChange);
        window.removeEventListener('hashchange', handleRouteChange);
        onDeactivate();
    }

    window.addEventListener('pagehide', dispose);
    window.addEventListener('pageshow', start);

    return { start, restart, dispose };
}

let keyEvent = (event) => {
    const activeEl = document.activeElement;

    // フォーカス中の要素のタイプ判定
    const isInput = activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA';
    const isContentEditable = activeEl.isContentEditable;

    if (isInput || isContentEditable) {
        // 入力中なのでキー処理は無効にする
        return;
    }
    if (event.key === 'a') {
        document.querySelector('#' + SPEED_DOWN_ID).onclick();
    } else if (event.key === 's') {
        document.querySelector('#' + SPEED_SPAN_ID).onclick();
    } else if (event.key === 'd') {
        document.querySelector('#' + SPEED_UP_ID).onclick();
    } else if (event.key === 'z') {
        document.querySelector('#' + TIME_BACK_ID).onclick();
    } else if (event.key === 'x') {
        document.querySelector('#' + TIME_ADVANCE_ID).onclick();
    } else if (event.key === '0' && NUM_KEY_FLAG && !site.getLiveFlag()) {
        setCurrentTime(0.1 - video.currentTime);
    } else if (event.key === '1' && NUM_KEY_FLAG && !site.getLiveFlag()) {
        let videoTimeDiv = video.duration / 10;
        setCurrentTime((videoTimeDiv * 1) - video.currentTime);
    } else if (event.key === '2' && NUM_KEY_FLAG && !site.getLiveFlag()) {
        let videoTimeDiv = video.duration / 10;
        setCurrentTime((videoTimeDiv * 2) - video.currentTime);
    } else if (event.key === '3' && NUM_KEY_FLAG && !site.getLiveFlag()) {
        let videoTimeDiv = video.duration / 10;
        setCurrentTime((videoTimeDiv * 3) - video.currentTime);
    } else if (event.key === '4' && NUM_KEY_FLAG && !site.getLiveFlag()) {
        let videoTimeDiv = video.duration / 10;
        setCurrentTime((videoTimeDiv * 4) - video.currentTime);
    } else if (event.key === '5' && NUM_KEY_FLAG && !site.getLiveFlag()) {
        let videoTimeDiv = video.duration / 10;
        setCurrentTime((videoTimeDiv * 5) - video.currentTime);
    } else if (event.key === '6' && NUM_KEY_FLAG && !site.getLiveFlag()) {
        let videoTimeDiv = video.duration / 10;
        setCurrentTime((videoTimeDiv * 6) - video.currentTime);
    } else if (event.key === '7' && NUM_KEY_FLAG && !site.getLiveFlag()) {
        let videoTimeDiv = video.duration / 10;
        setCurrentTime((videoTimeDiv * 7) - video.currentTime);
    } else if (event.key === '8' && NUM_KEY_FLAG && !site.getLiveFlag()) {
        let videoTimeDiv = video.duration / 10;
        setCurrentTime((videoTimeDiv * 8) - video.currentTime);
    } else if (event.key === '9' && NUM_KEY_FLAG && !site.getLiveFlag()) {
        let videoTimeDiv = video.duration / 10;
        setCurrentTime((videoTimeDiv * 9) - video.currentTime);
    }
}

/* ビデオスピードを表示する */
function showVideoSpeed() {
    const doc = document.querySelector('#' + SPEED_SPAN_ID);
    if (doc) doc.innerText = VIDEO_SPEED.toFixed(2);
}

/* 再生位置を設定 */
function setCurrentTime(width) {
    let time = video.currentTime + width;
    if (video.currentTime >= video.duration - 1 && time > video.currentTime) {
        return;
    } else if (time >= video.duration) {
        time = video.duration;
    } else if (time < 0) {
        time = 0;
    }
    video.currentTime = time;
    return time;
}

/* 再生速度を設定 */
function setPlaybackRate(width) {
    let rate = VIDEO_SPEED + width;
    if (rate > 10) {
        rate = 10;
    } else if (rate < 0.1) {
        rate = 0.1;
    }
    video.playbackRate = rate;
    video.defaultPlaybackRate = rate;
    VIDEO_SPEED = rate;
    saveCache();
    showVideoSpeed();
    return rate;
}

/* 音量を設定 */
function setVolume(width) {
    let volume = video.volume + width;
    if (volume > 1) {
        volume = 1;
    } else if (volume < 0) {
        volume = 0;
    }
    video.volume = volume;
    return volume;
}

async function loadDefaultConfig() {
    try {
        const url = chrome.runtime.getURL('js/default_config.json');
        const res = await fetch(url);
        if (!res.ok) throw new Error('failed to load default config');
        return await res.json();
    } catch (e) {
        // フェッチ失敗時は空オブジェクトを返し、ストレージ側の設定のみ利用する
        return {};
    }
}

/**
 * getConfig(): デフォルトJSON と chrome.storage.local の設定をマージして返す
 * 戻り値: Promise<configObject>
 */
async function getConfig() {
    const defaults = await loadDefaultConfig();
    // console.log("Default config:", JSON.stringify(defaults, null, 2));
    return new Promise((resolve) => {
        chrome.storage.local.get('config', (data) => {
            const stored = data?.config || {};
            const merged = {};
            // defaults と stored のキーの和集合を使ってマージする
            const keys = new Set([...Object.keys(defaults || {}), ...Object.keys(stored || {})]);
            keys.forEach((key) => {
                const defVal = defaults[key];
                const storeVal = stored[key];
                if (defVal && typeof defVal === 'object' && !Array.isArray(defVal)) {
                    merged[key] = Object.assign({}, defVal, storeVal || {});
                } else {
                    merged[key] = storeVal !== undefined ? storeVal : defVal;
                }
            });
            SITE_CONFIG = merged[CACHE_NAME] || {};
            COMMON_CONFIG = merged.common || {};
            // Apply common numeric settings to globals if provided
            if (COMMON_CONFIG.seek_amount !== undefined) {
                TIME_WIDTH = Number(COMMON_CONFIG.seek_amount) || TIME_WIDTH;
            }
            if (COMMON_CONFIG.wheel_seek_amount !== undefined) {
                TIME_WHEEL_WIDTH = Number(COMMON_CONFIG.wheel_seek_amount) || TIME_WHEEL_WIDTH;
            }
            if (COMMON_CONFIG.speed_change_amount !== undefined) {
                SPEED_WIDTH = Number(COMMON_CONFIG.speed_change_amount) || SPEED_WIDTH;
            }
            // console.log("Loaded config:", JSON.stringify(merged, null, 2));
            resolve(merged);
        });
    });
}

async function getVideoData(cacheName = RESUME_CACHE_NAME) {
    // console.log("キャッシュアクセス", RESUME_CACHE_NAME);
    return new Promise((resolve) => {
        chrome.storage.local.get(cacheName, (data) => {
            const cache = data[cacheName] || {};
            resolve(cache);
        });
    });
}

const ONE_MONTH_MS = 1000 * 60 * 60 * 24 * 30; // 約30日
async function cleanOldData() {
    const now = Date.now();
    const prefix = RESUME_CACHE_NAME_PRE + CACHE_NAME;

    // すべてのデータを取得
    const allData = await chrome.storage.local.get(null);

    // 対象データをフィルタ（キーが prefix に一致するもの）
    const targetEntries = Object.entries(allData).filter(([key]) =>
        key.startsWith(prefix)
    );

    const keysToDelete = [];

    for (const [key, value] of targetEntries) {
        // データが正しい形式か確認
        if (!value || typeof value.saved_at !== "number") continue;

        // 1か月以上経過したものを削除対象に
        if (now - value.saved_at > ONE_MONTH_MS) {
            keysToDelete.push(key);
        }
    }

    // 古いデータを削除
    if (keysToDelete.length > 0) {
        await chrome.storage.local.remove(keysToDelete);
        console.log(`削除完了: ${keysToDelete.length} 件`);
    } else {
        console.log("削除対象データなし");
    }

    console.log("クリーンアップ完了");
}


/**
 * サイト名を指定して、再生時間などのデータを保存する
 * @param {string} siteName - 例: 'youtube'
 * @param {object} data - 保存するデータ（id, playback_time など）
 *                        例: { id: 'XXXX', playback_time: 12345 }
 * @returns {Promise<void>}
 */
async function saveVideoData() {
    // console.log("キャッシュ保存", RESUME_CACHE_NAME);
    RESUME_CACHE = {
        playback_time: video.currentTime,
        saved_at: NOW
    };
    return new Promise((resolve) => {
        chrome.storage.local.set({ [RESUME_CACHE_NAME]: RESUME_CACHE }, () => {
            resolve();
        });
    });
}

async function deleteVideoData() {
    chrome.storage.local.remove(RESUME_CACHE_NAME);
    // console.log("キャッシュデータ削除", RESUME_CACHE_NAME);
}

function initializeVideoData() {
    clearResumeCacheTimer();
    resumeTime = null;
    // console.log("initializeVideoData");
    site.setResumeCacheName();
    cleanOldData();
}
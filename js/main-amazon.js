"use strict";

(async function () {

    let initializeRetryTimer;
    let controlsHideTimer;
    CACHE_NAME = 'amazon';
    SPEED_CACHE_NAME = SPEED_CACHE_NAME_PRE + CACHE_NAME;
    let AD_SKIP_CACHE_NAME = 'SkipCacheFlag';

    NUM_KEY_FLAG = true;
    await getConfig();

    function getPlayerRoots() {
        return Array.from(document.querySelectorAll('#dv-web-player-2, #dv-web-player'));
    }

    function getPlayerSurface() {
        const players = getPlayerRoots();
        return players.map((player) =>
            player.querySelector('.atvwebplayersdk-player-container')
        ).find(Boolean) || players[0] || null;
    }



    /* サイト定義 */
    site = {
        getCanvas: function () {
            return getPlayerSurface();
        },
        getFooter: function () {
            return getPlayerSurface();
        },
        getVideo: function () {
            const videos = getPlayerRoots().flatMap((player) =>
                Array.from(player.querySelectorAll('video'))
            );
            return videos.find((candidate) =>
                candidate.currentSrc || candidate.getAttribute('src') || candidate.readyState > 0
            ) || null;
        },
        getSeekBar: function () {
            const selector = '.ffc8rcx, [role="slider"][aria-label*="再生"], [role="slider"][aria-label*="シーク"], [role="slider"][aria-label*="seek" i], [role="slider"][aria-label*="progress" i]';
            return getPlayerRoots().map((player) => player.querySelector(selector)).find(Boolean) || null;
        },
        getVideoSrc: function () {
            if (video) {
                return video.currentSrc || video.getAttribute('src');
            } else {
                return null;
            }
        },
        singleClick: function () {
            return null;
        },
        doubleClick: function (e) {
            if (e.target.tagName == 'IMG') return;
            const selector = '.atvwebplayersdk-fullscreen-button, button[aria-label*="全画面"], button[aria-label*="フルスクリーン"]';
            const button = getPlayerRoots().map((player) => player.querySelector(selector)).find(Boolean);
            if (button) button.click();
        },
        getLiveFlag: function () {
            return false;
        },
        getSkipButton: function () {
            var button = document.querySelector('.fu4rd6c.f1cw2swo');
            if (button && 'スキップ' == button.innerText) {
                return button;
            }
            return null;
        },
        /* ボタンを設置する */
        setButton: function () {
            if (!footer || footer.querySelector('#vec_amazon_controls')) return;

            const controls = document.createElement('div');
            controls.id = 'vec_amazon_controls';
            controls.setAttribute('role', 'group');
            controls.setAttribute('aria-label', '動画操作');
            controls.style.cssText = 'position:absolute;left:20px;bottom:30px;z-index:9999;display:flex;align-items:center;gap:6px;padding:6px 8px;border-radius:8px;background:rgba(0,0,0,.6);color:#fff;pointer-events:auto;opacity:1;visibility:visible;transition:opacity .25s ease;';
            footer.appendChild(controls);

            const hideControls = function () {
                controls.style.opacity = '0';
                controls.style.visibility = 'hidden';
                controls.style.pointerEvents = 'none';
            };
            const showControls = function () {
                window.clearTimeout(controlsHideTimer);
                controls.style.opacity = '1';
                controls.style.visibility = 'visible';
                controls.style.pointerEvents = 'auto';

                if (video) {
                    controlsHideTimer = window.setTimeout(hideControls, 1600);
                }
            };

            footer.addEventListener('pointermove', showControls);
            footer.addEventListener('keydown', showControls);
            footer.addEventListener('play', showControls, true);
            footer.addEventListener('pause', showControls, true);
            showControls();

            const addButton = function (id, value, label) {
                const button = document.createElement('button');
                button.type = 'button';
                button.id = id;
                button.value = value;
                button.textContent = value;
                button.setAttribute('aria-label', label);
                button.style.cssText = 'padding:4px 8px;border:0;border-radius:4px;background:rgba(255,255,255,.18);color:#fff;font-size:16px;cursor:pointer;';
                controls.appendChild(button);
            };

            if (SITE_CONFIG.seek_button) {
                addButton(TIME_BACK_ID, '<<', '5秒戻る');
                addButton(TIME_ADVANCE_ID, '>>', '5秒進む');
            }
            if (SITE_CONFIG.speed_button) addButton(SPEED_DOWN_ID, '<', '再生速度を下げる');

            const speed = document.createElement('button');
            speed.type = 'button';
            speed.id = SPEED_SPAN_ID;
            speed.setAttribute('aria-label', '再生速度を標準に戻す');
            speed.style.cssText = 'min-width:48px;padding:4px 8px;border:0;border-radius:4px;background:rgba(255,255,255,.18);color:#fff;text-align:center;font-size:14px;cursor:pointer;';
            controls.appendChild(speed);

            if (SITE_CONFIG.speed_button) addButton(SPEED_UP_ID, '>', '再生速度を上げる');
        },

        /* 広告ｽｷｯﾌﾟ用ボタン設定*/
        setSkipButton: function () {
            // 広告ｽｷｯﾌﾟ設定
            let AdSkipButton = document.querySelector('#' + SKIP_CHECKBOX_ID);
            let skipFlag = 'false';
            if (localStorage.getItem(AD_SKIP_CACHE_NAME)) {
                skipFlag = localStorage.getItem(AD_SKIP_CACHE_NAME);
            } else {
                localStorage.setItem(AD_SKIP_CACHE_NAME, false)
            }
            AdSkipButton.checked = JSON.parse(skipFlag.toLowerCase());

            // ｽｷｯﾌﾟフラグが更新された時の動作
            AdSkipButton.addEventListener('change', function () {
                let skipFlag = document.querySelector('#' + SKIP_CHECKBOX_ID).checked;
                localStorage.setItem(AD_SKIP_CACHE_NAME, skipFlag);
            }, false);


        },

        /* 広告ｽｷｯﾌﾟ */
        skipAd: function () {
            let skipButton = site.getSkipButton();
            const skipControl = document.querySelector('#' + SKIP_CHECKBOX_ID);
            if (skipButton && skipControl && skipControl.checked) {
                skipButton.click();
            }
        },

        /* 音量バーを設定する */
        setVolumeBar: function (volume) {
            // amazonは自動で設定してくれる
        },
        /* レジュームキャッシュ名設定 */
        setResumeCacheName: function () {
            // amazonはIDとれない
        }
    };

    /* 処理本体 */
    core = {
        /* 初期化 */
        initialize: async function () {
            const canvas = site.getCanvas();
            video = site.getVideo();
            footer = site.getFooter();
            seekBar = site.getSeekBar();

            if (!canvas || !footer || !video) {
                if (!initializeRetryTimer) {
                    initializeRetryTimer = window.setTimeout(function () {
                        initializeRetryTimer = null;
                        core.initialize();
                    }, INITIALIZE_TIMER);
                }
                return;
            }

            if (initializeRetryTimer) {
                window.clearTimeout(initializeRetryTimer);
                initializeRetryTimer = null;
            }

            await readCache();
            videoSrc = site.getVideoSrc();

            if (!document.querySelector('#' + SPEED_SPAN_ID)) {
                site.setButton();
                setOnClick();
                setEvent();
            }

            video.playbackRate = VIDEO_SPEED;
            showVideoSpeed();
            videoSrcOld = videoSrc;
            core.setInterval();
        },

        /* FPSタイマー駆動 */
        setInterval: function () {
            interval = window.setInterval(function () {
                video = site.getVideo();
                footer = site.getFooter();

                if (!video || !footer || !document.querySelector('#' + SPEED_SPAN_ID)) {
                    clearInterval(interval);
                    initializeVideoData();
                    core.initialize();
                    return;
                }

                videoSrc = site.getVideoSrc();
                video.playbackRate = VIDEO_SPEED;
                showVideoSpeed();
                site.skipAd();

                if (videoSrc != videoSrcOld) {
                    videoSrcOld = videoSrc;
                    clearInterval(interval);
                    initializeVideoData();
                    core.initialize();
                }
            }, 500);
        },
    };
    initializeVideoData();
    core.initialize();
})();
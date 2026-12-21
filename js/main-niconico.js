"use strict";

(async function () {

    let RESET_CANVAS_FLAG;
    RESET_CANVAS_FLAG = false;
    let NEED_RESUME;
    NEED_RESUME = true;

    CACHE_NAME = 'niconico';
    SPEED_CACHE_NAME = SPEED_CACHE_NAME_PRE + CACHE_NAME;
    await getConfig();

    NUM_KEY_FLAG = true;

    let internalRateChange = false;
    let observer;
    let initializeRetryTimer;
    let currentUrl = location.href;
    let resumeAppliedFor = null;
    // 広告非表示等
    sheet.insertRule('.ActionButton.PlaybackRateButton, .SideFollowAdContainer, #RectangleAd, .NicoSpotAdContainer, .PreVideoStartPremiumLinkOnEconomyTimeContainer, .MainContainer-marquee, .PlayerOverlayBottomMessage.PreVideoStartPremiumLinkContainer { display:none; style:"";}', 1);

    // let marquee, posX, posY, singleClickFlag, clickTimerId;
    /* サイト定義 */
    site = {
        getCanvas: function () {
            let playerVideo = site.getVideo();
            if (playerVideo) {
                let playerCanvas = playerVideo.closest('div[data-part="context-trigger"], div[id$=":ctx-trigger"]');
                if (playerCanvas) {
                    return playerCanvas;
                }
            }
            return document.querySelector('div[data-part="context-trigger"], div[id$=":ctx-trigger"]');
        },
        getFooter: function () {
            const controlSelector = '[id^="tooltip:"][id$=":trigger"]';
            const findVolumeControl = function (root, preferLast) {
                const volumeControls = Array.from(root.querySelectorAll(controlSelector)).filter(function (group) {
                    const hasVolumeSlider = group.querySelector('[role="slider"], input[type="range"], [aria-valuenow]');
                    const style = window.getComputedStyle(group);
                    return hasVolumeSlider &&
                        style.display !== 'none' &&
                        style.visibility !== 'hidden' &&
                        group.getClientRects().length > 0;
                });
                if (!volumeControls.length) return null;
                return volumeControls[preferLast ? volumeControls.length - 1 : 0];
            };
            const fullscreenVolumeControl = document.fullscreenElement
                ? findVolumeControl(document.fullscreenElement, true)
                : null;
            if (fullscreenVolumeControl) return fullscreenVolumeControl;

            const controlGroups = document.querySelectorAll(controlSelector);
            const volumeControl = findVolumeControl(document);
            if (volumeControl) return volumeControl;

            return controlGroups[0] || null;
        },
        getVideo: function () {
            return document.querySelector('div[data-part="context-trigger"] video[src]') ||
                document.querySelector('div[id$=":ctx-trigger"] video[src]') ||
                document.querySelector('video[src]');
        },
        getSeekBar: function () {
            var parent = document.querySelector('div[data-styling-area="floating"]');
            if (parent) {
                return parent.childNodes[0].childNodes[0].childNodes[0];
            }
            parent = document.querySelector('div[data-styling-name="fullscreen-target"]');
            if(parent){
                return parent.childNodes[0].childNodes[0].childNodes[1].childNodes[0].childNodes[0];
            }
            return null;
        },
        getVideoSrc: function () {
            if (video) {
                return video.getAttribute('src');
            } else {
                return null;
            }
        },
        getSupporterViewVisibility: function () {
            let style = document.querySelector('div[class="SupporterView"]').getAttribute('style');
            if (style == 'visibility: visible;') {
                return true;
            }
            return false;
        },
        singleClick: function () {
            // posX = window.scrollX;
            // posY = window.scrollY;
            // if (document.querySelector('.ActionButton.ControllerButton.PlayerPlayButton')) {
            //     document.querySelector('.ActionButton.ControllerButton.PlayerPlayButton').click();
            // } else {
            //     document.querySelector('.ActionButton.ControllerButton.PlayerPauseButton').click();
            // }
            // window.scroll(posX, posY);
        },
        doubleClick: function () {
            let fullscreenButton = document.querySelector('[aria-label*="全画面表示"]');
            if (fullscreenButton) fullscreenButton.click();
        },
        getLiveFlag: function () {
            return false;
        },
        /* ボタンを設置する */
        setButton: function () {
            if (SITE_CONFIG.speed_button) footer.insertAdjacentHTML('afterend', '<input type="button" id="' + SPEED_UP_ID + '" value=">" class="cursor_pointer" style="font-size:120%;color: white;">');
            footer.insertAdjacentHTML('afterend', '<span class="ControllerButton-inner" id="' + SPEED_SPAN_ID + '" style="font-size:110%;"></span>');
            if (SITE_CONFIG.speed_button) footer.insertAdjacentHTML('afterend', '<input type="button" id="' + SPEED_DOWN_ID + '" value="<"  class="cursor_pointer" style="font-size:120%;margin-left: 6px;color: white;">');
            if (SITE_CONFIG.seek_button) {
                footer.insertAdjacentHTML('afterend', '<input type="button" id="' + TIME_ADVANCE_ID + '" value=">>" class="cursor_pointer" style="font-size:120%;color: white;">');
                footer.insertAdjacentHTML('afterend', '<input type="button" id="' + TIME_BACK_ID + '" value="<<" class="cursor_pointer" style="font-size:120%;margin-left: 6px;color: white;">');
            }

        },
        /* 音量バーを設定する */
        setVolumeBar: function (volume) {
            // document.querySelector('div[aria-label="volume"]').style.cssText = 'transform: scaleX(' + volume.toFixed(4) + ');';
        },
        /* レジュームキャッシュ名設定 */
        setResumeCacheName: function () {
            //console.log("setResumeCacheName");
            let sm = location.href.match(/watch\/([^\/?#]+)/);
            if (sm) {
                RESUME_CACHE_NAME = RESUME_CACHE_NAME_PRE + CACHE_NAME + "_" + sm[1];
            } else {
                RESUME_CACHE_NAME = null;
            }
        },
        /* 提供画面ｽｷｯﾌﾟ */
        clickNextButton: function () {
            let nextButton = document.querySelector('.ActionButton.ControllerButton.PlayerSkipNextButton');
            let continuousLabel = document.querySelector('.Toggle.is-checked.is-append')?.querySelector('.Toggle-checkbox')?.checked;
            if (continuousLabel) {
                nextButton.click();
                clearInterval(interval);
                core.initialize();
            }
        },
        setObserver: function () {

            function hookVideo(video) {
                if (video.__rateHooked) return;
                video.__rateHooked = true;

                video.addEventListener('ratechange', () => {
                    if (internalRateChange) return;

                    if (Math.abs(video.playbackRate - VIDEO_SPEED) > 0.01) {
                        console.log('ratechange hooked:', video.playbackRate, '->', VIDEO_SPEED);
                        internalRateChange = true;
                        video.playbackRate = VIDEO_SPEED;
                        internalRateChange = false;
                    }
                });
            }

            if (!observer) {
                observer = new MutationObserver(() => {
                    const v = site.getVideo();
                    if (v) {
                        hookVideo(v);
                    }
                });

                observer.observe(document.body, {
                    childList: true,
                    subtree: true
                });
            }
        }
    };

    /* 処理本体 */
    core = {
        /* 初期化 */
        initialize: function () {
            // console.log(SCRIPT_NAME, 'initialize...');
            if (!isWatchPage(location.href)) return;
            if (initializeRetryTimer) {
                window.clearTimeout(initializeRetryTimer);
                initializeRetryTimer = null;
            }

            /* 主要要素が取得できるまで読み込み待ち */
            video = null;
            footer = null;
            seekBar = null;
            video = site.getVideo();
            let canvas = site.getCanvas();
            footer = site.getFooter();
            seekBar = site.getSeekBar();

            if (!footer || !video || !seekBar || !canvas) {
                initializeRetryTimer = window.setTimeout(function () {
                    initializeRetryTimer = null;
                    if (!isWatchPage(location.href)) return;
                    console.log(SCRIPT_NAME, 'initialize timeout...', footer, video, seekBar, canvas);
                    core.initialize();
                }, INITIALIZE_TIMER);
                return;
            }

            initializeVideoData();

            readCache();
            if (RESUME_CACHE_NAME !== resumeAppliedFor) {
                resumeAppliedFor = RESUME_CACHE_NAME;
                readResumeCache();
            }

            videoSrc = site.getVideoSrc();

            if (!document.querySelector('#' + SPEED_SPAN_ID)) {
                site.setButton();
                setEvent();
            }

            setOnClick();
            setHoldCanvas(canvas);
            moveButtonsToFooter();
            
            video.playbackRate = VIDEO_SPEED;
            showVideoSpeed();
            videoSrcOld = videoSrc;
            // speedMoniter = setInterval(() => {
            //     if (!video) return;
            //     if (Math.abs(video.playbackRate - VIDEO_SPEED) > 0.01) {
            //         video.playbackRate = VIDEO_SPEED;
            //         video.defaultPlaybackRate = VIDEO_SPEED;
            //         showVideoSpeed();
            //         // console.log("再設定:", video.playbackRate);

            //     }
            // }, 10); // 0.01秒ごとにチェック
            site.setObserver();
            core.setInterval();
        },

        /* FPSタイマー駆動 */
        setInterval: function () {
            // console.log(SCRIPT_NAME, 'setInterval...');
            interval = window.setInterval(function () {
                // console.log(SCRIPT_NAME, 'interval...');
                if (!isWatchPage(location.href)) {
                    clearInterval(interval);
                    return;
                }
                video = site.getVideo();

                if (!video) {
                    NEED_RESUME = true;
                    clearInterval(interval);
                    // clearInterval(speedMoniter);
                    initializeVideoData();
                    core.initialize();
                    return;
                } else if (!document.querySelector('#' + SPEED_SPAN_ID)) {
                    NEED_RESUME = false;
                    clearInterval(interval);
                    // clearInterval(speedMoniter);
                    initializeVideoData();
                    core.initialize();
                    return;
                }
                videoSrc = site.getVideoSrc();
                video.playbackRate = VIDEO_SPEED;
                showVideoSpeed();
                moveButtonsToFooter();

                if (videoSrc != videoSrcOld) {
                    NEED_RESUME = true;
                    videoSrcOld = videoSrc;
                    clearInterval(interval);
                    // clearInterval(speedMoniter);
                    initializeVideoData();
                    core.initialize();
                }
                saveResumeCache();

            }, 500);
        },
    };

    function moveButtonsToFooter() {
        const targetFooter = site.getFooter();
        if (!targetFooter) return;

        const buttons = [
            TIME_BACK_ID,
            TIME_ADVANCE_ID,
            SPEED_DOWN_ID,
            SPEED_SPAN_ID,
            SPEED_UP_ID,
        ].map(function (id) {
            return document.getElementById(id);
        }).filter(Boolean);

        if (!buttons.length || buttons[0].previousElementSibling === targetFooter) return;

        for (let i = buttons.length - 1; i >= 0; i--) {
            targetFooter.insertAdjacentElement('afterend', buttons[i]);
        }
    }

    function isWatchPage(href) {
        return new URL(href).pathname.startsWith('/watch/');
    }

    function handleSeekButtonClick(event) {
        const button = event.target instanceof Element
            ? event.target.closest('#' + TIME_BACK_ID + ', #' + TIME_ADVANCE_ID)
            : null;
        if (!button) return;

        event.preventDefault();
        event.stopPropagation();
        setCurrentTime(button.id === TIME_BACK_ID ? -TIME_WIDTH : TIME_WIDTH);
        button.blur();
    }

    function handleRouteChange() {
        const nextUrl = location.href;
        if (nextUrl === currentUrl) return;

        const wasWatchPage = isWatchPage(currentUrl);
        currentUrl = nextUrl;
        const isNowWatchPage = isWatchPage(currentUrl);
        if (wasWatchPage && !isNowWatchPage) {
            resumeAppliedFor = null;
        }
        if (wasWatchPage === isNowWatchPage) return;

        clearInterval(interval);
        if (initializeRetryTimer) {
            window.clearTimeout(initializeRetryTimer);
            initializeRetryTimer = null;
        }

        if (isNowWatchPage) {
            initializeVideoData();
            core.initialize();
        }
    }

    document.addEventListener('click', handleSeekButtonClick, true);
    document.addEventListener('fullscreenchange', moveButtonsToFooter);
    window.addEventListener('popstate', handleRouteChange);
    window.addEventListener('hashchange', handleRouteChange);
    window.setInterval(handleRouteChange, 500);

    if (isWatchPage(location.href)) {
        initializeVideoData();
        core.initialize();
    }
})();
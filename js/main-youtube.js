"use strict";

(async function () {

    CACHE_NAME = 'youtube';
    SPEED_CACHE_NAME = SPEED_CACHE_NAME_PRE + CACHE_NAME;
    NUM_KEY_FLAG = true;
    let liveRateAppliedSrc = null;

    await getConfig();

    /* サイト定義 */
    site = {
        getCanvas: function () {
            return document.querySelector('#ytd-player .html5-video-container');
        },
        getFooter: function () {
            let selecter = '.ytp-left-controls';
            // シアターモードの場合のプレイヤー
            let player = document.querySelector('#ytd-player');
            if (player) {
                return player.querySelector(selecter);
            }
        },
        getVideo: function () {
            return document.querySelector('#ytd-player video[src*="blob:https://www.youtube.com/"]');
        },
        getSeekBar: function () {
            let selecter = '.ytp-progress-bar-container';
            // シアターモードの場合のプレイヤー
            let player = document.querySelector('#ytd-player');
            if (player) {
                return player.querySelector(selecter);
            }
        },
        singleClick: function () {
            return null;
        },
        doubleClick: function () {
            return null;
        },
        getLiveFlag: function () {
            return Boolean(document.querySelector('#ytd-player .ytp-time-display.ytp-live'));
        },
        getVideoSrc: function () {
            if (video) {
                return video.getAttribute('src');
            } else {
                return null;
            }
        },
        /* ボタンを設置する */
        setButton: function () {
            removeBottun();
            footer.insertAdjacentHTML('beforeend', '<div id="vec_cc" class="ytp-chapter-container ytp-autohide-fade-transition" style="max-width: 360.5px;"></div>');
            document.querySelector('#vec_cc').insertAdjacentHTML('beforeend', '<div id="vec_container" class="ytp-chapter-title ytp-button"></div>');
            var container = document.querySelector('#vec_container');
            
            if (SITE_CONFIG.seek_button) {
                container.insertAdjacentHTML('beforeend', '<input type="button" id="' + TIME_BACK_ID + '" value="<<" class="ytp-miniplayer-button ytp-button" style="vertical-align:top;font-size:180%;margin-left: 10px;padding-right:15px;">');
                container.insertAdjacentHTML('beforeend', '<input type="button" id="' + TIME_ADVANCE_ID + '" value=">>" class="ytp-miniplayer-button ytp-button" style="vertical-align:top;font-size:180%;margin-left: 10px;padding-right:15px;">');
            }

            if (SITE_CONFIG.speed_button) container.insertAdjacentHTML('beforeend', '<input type="button" id="' + SPEED_DOWN_ID + '" value="<"  class="ytp-miniplayer-button ytp-button" style="vertical-align:top;font-size:220%;margin-left: 14px;width:22px">');
            container.insertAdjacentHTML('beforeend', '<span class="ytp-time-display" id="' + SPEED_SPAN_ID + '" style="font-size:130%;margin-left: 5px;padding-right:10px;padding-left:0px;"></span>');
            if (SITE_CONFIG.speed_button) container.insertAdjacentHTML('beforeend', '<input type="button" id="' + SPEED_UP_ID + '" value=">" class="ytp-miniplayer-button ytp-button" style="vertical-align:top;font-size:220%;padding-right:10px;">');

        },
        /* 音量バーを設定する */
        setVolumeBar: function (volume) {
            let show = volume * 77;
            document.querySelector('.ytp-volume-slider-handle').style.cssText = 'left: ' + show.toFixed(0) + '%;';
            show = volume * 100;
            var panel = document.querySelector('.ytp-volume-panel');
            panel.setAttribute('aria-valuenow', show.toFixed(0));
            panel.setAttribute('aria-valuetext', show.toFixed(0) + '% 音量');
        },
        /* レジュームキャッシュ名設定 */
        setResumeCacheName: function () {
            //console.log("setResumeCacheName");
            let sm = location.href.match(/watch\?v=([^&]{11})/);
            if (sm) {
                RESUME_CACHE_NAME = RESUME_CACHE_NAME_PRE + CACHE_NAME + "_" + sm[1];
            } else {
                RESUME_CACHE_NAME = null;
            }
        },
        hideGridExpandButton: function () {
            let button = document.querySelector('button.ytp-fullscreen-grid-expand-button');
            if (button) {
                button.style.display = 'none';
            }
        }
    };

    /* 処理本体 */
    core = {
        /* 初期化 */
        initialize: async function () {
            //console.log(SCRIPT_NAME, 'initialize...');

            /* 主要要素が取得できるまで読み込み待ち */
            video = null;
            footer = null;
            seekBar = null;
            let canvas = site.getCanvas();
            video = site.getVideo();
            footer = site.getFooter();
            seekBar = site.getSeekBar();

            if (!footer || !video || !seekBar || !canvas) {
                window.setTimeout(function () {
                    //console.log(SCRIPT_NAME, video, footer, seekBar, 'initialize timeout...');
                    core.initialize();
                }, INITIALIZE_TIMER);
                return;
            }


            /* キャッシュ読み込み */
            await readCache();
            readResumeCache();

            site.hideGridExpandButton();

            videoSrc = site.getVideoSrc();
            liveFlag = site.getLiveFlag();
            if (liveFlag) {
                VIDEO_SPEED = 1.00;
                liveRateAppliedSrc = videoSrc;
            } else {
                liveRateAppliedSrc = null;
            }

            if (!document.querySelector('#' + SPEED_SPAN_ID)) {
                site.setButton();
                setOnClick();
                setEvent();
            }
            setHoldCanvas(canvas);

            video.playbackRate = VIDEO_SPEED;
            showVideoSpeed();
            videoSrcOld = videoSrc;
            core.setInterval();
        },

        /* FPSタイマー駆動 */
        setInterval: function () {
            //console.log(SCRIPT_NAME, 'setInterval...');
            interval = window.setInterval(function () {
                //console.log(SCRIPT_NAME, videoSrc, 'interval...');
                video = site.getVideo();

                if (!video) {
                    clearInterval(interval);
                    initializeVideoData();
                    core.initialize();
                    return;
                }

                // let confirmButton = document.querySelector('#confirm-button');
                // if(confirmButton){
                //     confirmButton.click();
                // }
                videoSrc = site.getVideoSrc();
                liveFlag = site.getLiveFlag();
                if (liveFlag && liveRateAppliedSrc !== videoSrc) {
                    VIDEO_SPEED = 1.00;
                    liveRateAppliedSrc = videoSrc;
                }
                video.playbackRate = VIDEO_SPEED;
                showVideoSpeed();

                if (videoSrc != videoSrcOld) {
                    videoSrcOld = videoSrc;
                    clearInterval(interval);
                    initializeVideoData();
                    core.initialize();
                }

                saveResumeCache();
            }, 500);
        },
    };
    initializeVideoData();
    core.initialize();
})();
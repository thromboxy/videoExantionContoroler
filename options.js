document.getElementById('save').addEventListener('click', () => {
  const settings = {
    niconico: {
      seek_button: document.getElementById('niconico_seek').checked,
      speed_button: document.getElementById('niconico_speed').checked,
      resume: document.getElementById('niconico_resume').checked
    },
    youtube: {
      seek_button: document.getElementById('youtube_seek').checked,
      speed_button: document.getElementById('youtube_speed').checked,
      resume: document.getElementById('youtube_resume').checked
    },
    amazon: {
      seek_button: document.getElementById('amazon_seek').checked,
      speed_button: document.getElementById('amazon_speed').checked
    },
    twitch: {
      seek_button: document.getElementById('twitch_seek').checked,
      speed_button: document.getElementById('twitch_speed').checked
    },
    tver: {
      seek_button: document.getElementById('tver_seek').checked,
      speed_button: document.getElementById('tver_speed').checked
    },
    common: {
      // ★ 0 → false, それ以外 → true
      wheel_seek_reverse: document.getElementById('wheel_seek_reverse').value !== '0',
      seek_amount: Number(document.getElementById('seek_amount').value) || 5,
      wheel_seek_amount: Number(document.getElementById('wheel_seek_amount').value) || 1,
      speed_change_amount: Number(document.getElementById('speed_change_amount').value) || 0.05
    }
  };

  chrome.storage.local.set({ config: settings }, () => {
    const status = document.getElementById('status');
    status.textContent = '保存しました';
    setTimeout(() => (status.textContent = ''), 1500);
  });
});

document.getElementById('reset').addEventListener('click', () => {
  if (confirm('すべてのデータをリセットしてもよろしいですか？\nこの操作は取り消せません。')) {
    chrome.storage.local.clear(() => {
      console.log('chrome.storage.local cleared');
    });
    chrome.storage.sync.clear(() => {
      console.log('chrome.storage.sync cleared');
    });
    
    // ページをリロード
    window.location.reload();
  }
});

document.addEventListener('DOMContentLoaded', () => {
  // バージョン表示
  const versionDiv = document.getElementById('version');
  const manifest = chrome.runtime.getManifest();
  versionDiv.textContent = 'v' + manifest.version;

  (async () => {
    // デフォルトJSONを読み込む
    let defaults = {
      niconico: { seek_button: true, speed_button: true, resume: true },
      youtube: { seek_button: true, speed_button: true, resume: false },
      amazon: { seek_button: true, speed_button: true },
      twitch: { seek_button: true, speed_button: true },
      tver: { seek_button: true, speed_button: true },
      common: { wheel_seek_reverse: false, seek_amount: 5, wheel_seek_amount: 1, speed_change_amount: 0.05 }
    };
    try {
      const url = chrome.runtime.getURL('js/default_config.json');
      const resp = await fetch(url);
      if (resp.ok) {
        const json = await resp.json();
        defaults = Object.assign({}, defaults, json);
      }
    } catch (e) {
      // 読み込み失敗時は組み込み defaults を利用
    }

    chrome.storage.local.get('config', (data) => {
      const stored = data.config || {};

      // サイト毎に深めにマージ（defaults のプロパティを保つ）
      const merged = {};
      for (const key of Object.keys(defaults)) {
        const defVal = defaults[key] || {};
        const storeVal = stored[key] || {};
        if (defVal && typeof defVal === 'object') {
          merged[key] = Object.assign({}, defVal, storeVal);
        } else {
          merged[key] = storeVal !== undefined ? storeVal : defVal;
        }
      }

      // 動画サイト別設定をUIに反映
      document.getElementById('niconico_seek').checked = !!merged.niconico?.seek_button;
      document.getElementById('niconico_speed').checked = !!merged.niconico?.speed_button;
      document.getElementById('niconico_resume').checked = !!merged.niconico?.resume;
      document.getElementById('youtube_seek').checked = !!merged.youtube?.seek_button;
      document.getElementById('youtube_speed').checked = !!merged.youtube?.speed_button;
      document.getElementById('youtube_resume').checked = !!merged.youtube?.resume;
      document.getElementById('amazon_seek').checked = !!merged.amazon?.seek_button;
      document.getElementById('amazon_speed').checked = !!merged.amazon?.speed_button;
      document.getElementById('twitch_seek').checked = !!merged.twitch?.seek_button;
      document.getElementById('twitch_speed').checked = !!merged.twitch?.speed_button;
      document.getElementById('tver_seek').checked = !!merged.tver?.seek_button;
      document.getElementById('tver_speed').checked = !!merged.tver?.speed_button;

      // 共通設定
      document.getElementById('wheel_seek_reverse').value = merged.common?.wheel_seek_reverse ? '1' : '0';
      document.getElementById('seek_amount').value = merged.common?.seek_amount ?? 5;
      document.getElementById('wheel_seek_amount').value = merged.common?.wheel_seek_amount ?? 1;
      document.getElementById('speed_change_amount').value = merged.common?.speed_change_amount ?? 0.05;
    });
  })();
});

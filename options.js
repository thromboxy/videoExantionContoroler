const controls = [...document.querySelectorAll('[data-config-path]')];
const status = document.getElementById('status');

function storageCall(area, method, ...args) {
  return new Promise((resolve, reject) => {
    area[method](...args, (result) => {
      const error = chrome.runtime.lastError;
      if (error) {
        reject(new Error(error.message));
        return;
      }
      resolve(result);
    });
  });
}

function getConfigValue(config, path) {
  return path.split('.').reduce((value, key) => value?.[key], config);
}

function setConfigValue(config, path, value) {
  const keys = path.split('.');
  const setting = keys.pop();
  const section = keys.reduce((current, key) => {
    current[key] = current[key] || {};
    return current[key];
  }, config);
  section[setting] = value;
}

function mergeConfig(defaults, stored) {
  const merged = {};
  const sections = new Set([...Object.keys(defaults), ...Object.keys(stored)]);

  for (const section of sections) {
    const defaultValue = defaults[section];
    const storedValue = stored[section];
    if (defaultValue && typeof defaultValue === 'object' && !Array.isArray(defaultValue)) {
      merged[section] = { ...defaultValue, ...(storedValue || {}) };
    } else {
      merged[section] = storedValue === undefined ? defaultValue : storedValue;
    }
  }

  return merged;
}

function showStatus(message, isError = false) {
  status.textContent = message;
  status.classList.toggle('error', isError);
}

async function loadSettings() {
  const response = await fetch(chrome.runtime.getURL('js/default_config.json'));
  if (!response.ok) {
    throw new Error(`デフォルト設定を読み込めませんでした (${response.status})`);
  }

  const defaults = await response.json();
  const data = await storageCall(chrome.storage.local, 'get', 'config');
  const config = mergeConfig(defaults, data.config || {});

  for (const control of controls) {
    const value = getConfigValue(config, control.dataset.configPath);
    if (control.type === 'checkbox') {
      control.checked = Boolean(value);
    } else {
      control.value = String(value ?? '');
    }
  }
}

function collectSettings() {
  const settings = {};

  for (const control of controls) {
    if (!control.reportValidity()) {
      control.focus();
      return null;
    }

    let value;
    if (control.type === 'checkbox') {
      value = control.checked;
    } else if (control.type === 'number') {
      value = Number(control.value);
    } else if (control.dataset.valueType === 'boolean') {
      value = control.value === 'true';
    } else {
      value = control.value;
    }

    setConfigValue(settings, control.dataset.configPath, value);
  }

  return settings;
}

document.getElementById('save').addEventListener('click', async () => {
  const settings = collectSettings();
  if (!settings) return;

  try {
    await storageCall(chrome.storage.local, 'set', { config: settings });
    showStatus('保存しました');
    window.setTimeout(() => showStatus(''), 1500);
  } catch (error) {
    showStatus(`保存に失敗しました: ${error.message}`, true);
  }
});

document.getElementById('reset').addEventListener('click', async () => {
  if (!window.confirm('すべてのデータをリセットしてもよろしいですか？\nこの操作は取り消せません。')) {
    return;
  }

  try {
    await Promise.all([
      storageCall(chrome.storage.local, 'clear'),
      storageCall(chrome.storage.sync, 'clear')
    ]);
    window.location.reload();
  } catch (error) {
    showStatus(`リセットに失敗しました: ${error.message}`, true);
  }
});

document.getElementById('version').textContent = `v${chrome.runtime.getManifest().version}`;

loadSettings().catch((error) => {
  showStatus(`設定を読み込めませんでした: ${error.message}`, true);
});

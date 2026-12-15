// Helpers shared by the main process and focused tests for local audio outputs.
// librespot prints this list when started with `--device ?`.

const MAX_AUDIO_OUTPUT_NAME_LENGTH = 240;

function normalizeAudioOutputName(value) {
  if (value === null || value === undefined || value === '') return '';
  if (typeof value !== 'string') return null;
  const normalized = value.trim();
  if (
    !normalized ||
    normalized.length > MAX_AUDIO_OUTPUT_NAME_LENGTH ||
    /[\u0000-\u001f\u007f]/.test(normalized)
  ) return null;
  return normalized;
}

function parseLibrespotAudioDevices(output) {
  const devices = [];
  const knownNames = new Map();
  let section = null;
  const lines = String(output || '').split(/\r?\n/);

  for (const line of lines) {
    if (/^\s*Default Audio Device:\s*$/i.test(line)) {
      section = 'default';
      continue;
    }
    if (/^\s*(?:Other )?Available Audio Devices:\s*$/i.test(line)) {
      section = 'available';
      continue;
    }
    if (!section || !/^\s+/.test(line)) continue;

    const name = normalizeAudioOutputName(line);
    if (!name) continue;
    const known = knownNames.get(name);
    if (known) {
      known.isDefault ||= section === 'default';
      continue;
    }
    const device = { name, isDefault: section === 'default' };
    knownNames.set(name, device);
    devices.push(device);
  }

  return devices;
}

module.exports = { MAX_AUDIO_OUTPUT_NAME_LENGTH, normalizeAudioOutputName, parseLibrespotAudioDevices };

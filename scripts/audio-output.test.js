const test = require('node:test');
const assert = require('node:assert/strict');
const { normalizeAudioOutputName, parseLibrespotAudioDevices } = require('../js/audio-output');

test('parses a Rodio local output list and retains the default marker', () => {
  assert.deepEqual(parseLibrespotAudioDevices([
    'Default Audio Device:',
    '  Headphones (Realtek(R) Audio)',
    'Other Available Audio Devices:',
    '  Speakers (Realtek(R) Audio)',
    '  USB DAC'
  ].join('\n')), [
    { name: 'Headphones (Realtek(R) Audio)', isDefault: true },
    { name: 'Speakers (Realtek(R) Audio)', isDefault: false },
    { name: 'USB DAC', isDefault: false }
  ]);
});

test('deduplicates an output reported in more than one section', () => {
  assert.deepEqual(parseLibrespotAudioDevices([
    'Default Audio Device:',
    '  Built-in Output',
    'Available Audio Devices:',
    '  Built-in Output'
  ].join('\n')), [{ name: 'Built-in Output', isDefault: true }]);
});

test('only accepts safe named output values', () => {
  assert.equal(normalizeAudioOutputName('  Studio Speakers  '), 'Studio Speakers');
  assert.equal(normalizeAudioOutputName(''), '');
  assert.equal(normalizeAudioOutputName('Line\nBreak'), null);
  assert.equal(normalizeAudioOutputName({ name: 'Speaker' }), null);
});

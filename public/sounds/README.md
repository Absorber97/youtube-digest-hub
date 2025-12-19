# Sound Files

This directory contains UI sound effects for Craftie.

## Required Files

| File                | Duration | Description                        |
| ------------------- | -------- | ---------------------------------- |
| `success.mp3`       | ~400ms   | Warm celebration tone (completion) |
| `error.mp3`         | ~150ms   | Soft alert tone                    |
| `process-start.mp3` | ~200ms   | Building anticipation              |
| `step-tick.mp3`     | ~100ms   | Subtle progress tick               |
| `click.mp3`         | ~50ms    | Button tap                         |
| `validate.mp3`      | ~150ms   | URL validation chime               |
| `modal-open.mp3`    | ~100ms   | Soft swoosh up                     |
| `modal-close.mp3`   | ~100ms   | Soft swoosh down                   |

## Sound Design Guidelines

- **Frequency**: 440-880 Hz (A4-A5 range)
- **Volume**: 15-25% of max
- **Waveform**: Sine/triangle with slight reverb
- **No harsh transients** (accessibility)

## Recommended Sources

1. **Freesound.org** - CC0 licensed sounds
2. **Mixkit.co** - Free sound effects
3. **Tone.js** - Generate programmatically

## Placeholder

Until real sounds are added, the sound system will fail silently (by design).

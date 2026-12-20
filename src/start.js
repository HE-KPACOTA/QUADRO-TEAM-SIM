import { installHelp } from './betaflight/help.js';
import { installMusic } from './quadroAudio/index.js';
import { config } from './config.js';
import { loadSettings } from './ui/Menu.js';
import { mountMainMenu } from './ui/MainMenu.js';
import { AudioEngine } from './audio/AudioEngine.js';

loadSettings(config);

mountMainMenu(config, async choice => {
  // AudioContext needs the original user gesture, including in Safari.
  const audio = new AudioEngine(config);
  try {
    audio.start();
    let session;
    if (choice.doc) {
      try {
        const { prepareSession } = await import('./flight/session.js');
        session = await prepareSession(choice, config);
      } catch (cause) {
        const reason = ['blocked','submerged','edge'].includes(cause?.code) ? cause.code : 'models';
        throw Object.assign(new Error('Map loading failed', {cause}), { mapError:reason });
      }
    }
    const { startFlight } = await import('./main.js');
    startFlight(audio, session, choice.drone, choice.assembly);
  } catch (error) {
    await audio.ctx?.close().catch(() => {});
    throw error;
  }
});

installHelp();
installMusic();

// QUADRO Pilot Social · isolated entry
import('./pilot/entry.js').catch(() => console.warn('[QUADRO] Профиль пилота временно недоступен.'));

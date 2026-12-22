// Display hints only. Access to native capabilities is enforced by Electron.
const agent = globalThis.navigator?.userAgent || '';
export const desktopApp = /\bElectron\//i.test(agent) && /\bQuadroDesktop\/1(?:\b|\.)/.test(agent);
export const windowsApp = desktopApp && (/^Win/i.test(globalThis.navigator?.platform || '') || /\bWindows NT\b/i.test(agent));

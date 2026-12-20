// Wait on the native firmware, not the creation of the JS scene or a previous session.
export async function waitForFc(page, previousOsdReset = -1) {
  await page.waitForFunction(last => {
    const q = window.__sim?.quad;
    const message = document.getElementById('bf-status')?.textContent || '';
    if (message.includes('SITL offline') || /прерван|перарваны|Disconnected/.test(message)) throw new Error(message);
    return q?.sitl && q.osdReset > last && q.time > 5 && q.fc?.running &&
      q.fc.radio?.linkUp && q.fc.motorCmd?.length === 4;
  }, previousOsdReset, {timeout:95000});
}

// Real page/DOM with deterministic, deferred camera and ZXing doubles.
// Never call physical camera; the caller has already blocked external requests.
import assert from 'node:assert/strict';

export async function verifyScannerLifecycle(page, base) {
  const errors = [];
  const results = [];
  const fresh = async () => {
    await page.goto(base + '/tools/jan/', { waitUntil: 'domcontentloaded' });
    await page.evaluate(() => {
      const sessions = [];
      Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {
        configurable: true,
        value: (constraints) => new Promise((resolve, reject) => {
          const index = sessions.length;
          const session = { index, constraints, resolve, reject, trackStops: 0, controlStops: 0, decoderStarted: false };
          session.track = { stop: () => { session.trackStops++; } };
          session.stream = { index, getTracks: () => [session.track] };
          sessions.push(session);
        }),
      });
      const decoder = (stream, video, callback) => {
        const s = sessions[stream.index];
        s.decoderStarted = true; s.video = video; s.callback = callback;
        if (!Object.hasOwn(video, 'srcObject')) {
          Object.defineProperty(video, 'srcObject', { value: null, writable: true, configurable: true });
        }
        video.srcObject = stream;
        s.controls = { stop() {
          s.controlStops++;
          s.track.stop();
          video.srcObject = null;
        } };
        return new Promise((resolve, reject) => { s.resolveDecoder = resolve; s.rejectDecoder = reject; });
      };
      window.ZXingBrowser = { BrowserMultiFormatReader: class {
        async decodeFromConstraints(constraints, video, callback) {
          return decoder(await navigator.mediaDevices.getUserMedia(constraints), video, callback);
        }
        decodeFromStream(stream, video, callback) {
          return decoder(stream, video, callback);
        }
      } };
      window.__scannerLifecycle = {
        sessions,
        grant: (i) => sessions[i].resolve(sessions[i].stream),
        deny: (i) => sessions[i].reject(new DOMException('mock denied', 'NotAllowedError')),
        finish: (i) => sessions[i].resolveDecoder?.(sessions[i].controls),
        emit: (i, code) => sessions[i].callback?.({ getText: () => code }, undefined, sessions[i].controls),
        record: () => ({
          hidden: document.querySelector('#scanner-dialog').hidden,
          input: document.querySelector('#jan-code').value,
          status: document.querySelector('#scanner-status').textContent,
          focus: document.activeElement.id,
          query: new URL(location.href).searchParams.get('q'),
          tabs: document.querySelectorAll('.jan-store-tab').length,
          currentStream: document.querySelector('#scanner-video').srcObject?.index ?? null,
          sessions: sessions.map(s => ({
            decoderStarted: s.decoderStarted, trackStops: s.trackStops, controlStops: s.controlStops,
            constraints: s.constraints,
          })),
        }),
      };
    });
    await page.locator('#jan-code').fill('手入力の検索語');
  };
  const open = () => page.locator('#scan-button').click();
  const close = () => page.locator('#scanner-close').click();
  const act = async (method, i, code) => page.evaluate(async ({ method, i, code }) => {
    window.__scannerLifecycle[method](i, code);
    // Drain the browser's microtask queue before examining the resulting state.
    await new Promise(resolve => setTimeout(resolve, 0));
  }, { method, i, code });
  const state = () => page.evaluate(() => window.__scannerLifecycle.record());
  const scenario = async (name, run) => {
    try { await fresh(); await run(); results.push({ name, outcome: 'pass' }); }
    catch (e) { results.push({ name, outcome: 'fail', message: e.message, state: await state() }); errors.push(name); }
  };
  const untouched = actual => {
    assert.equal(actual.input, '手入力の検索語', 'Canceled camera must not change the manual input');
    assert.equal(actual.query, null, 'Canceled camera must not create a search URL');
    assert.equal(actual.tabs, 0, 'Canceled camera must not create store results');
  };

  await scenario('close while camera acquisition is pending', async () => {
    await open(); await close(); await act('grant', 0); await act('finish', 0);
    const s = await state();
    assert(s.sessions[0].trackStops > 0, 'A camera granted after close must be stopped');
    assert.equal(s.sessions[0].decoderStarted, false, 'A canceled camera acquisition must never start decoding');
    assert.equal(s.currentStream, null);
    assert.equal(s.hidden, true);
    assert.equal(s.focus, 'scan-button');
    untouched(s);
  });

  await scenario('close then reopen while the old camera acquisition is pending', async () => {
    await open(); await close(); await open();
    await act('grant', 1); await act('finish', 1);
    const before = await state();
    await act('grant', 0); await act('finish', 0);
    const after = await state();
    assert(after.sessions[0].trackStops > 0, 'Late permission grant must release the old camera');
    assert.equal(after.sessions[0].decoderStarted, false, 'Old acquisition must not start decoding');
    assert.equal(after.currentStream, 1, 'Old acquisition must not replace the new preview');
    assert.equal(after.sessions[1].trackStops, 0, 'Active camera must remain running');
    assert.equal(after.status, before.status);
    assert.equal(after.focus, 'scanner-close');
    assert.equal(after.hidden, false);
    untouched(after);
    await close();
    const closed = await state();
    assert(closed.sessions[1].trackStops > 0 && closed.sessions[1].controlStops > 0);
  });

  await scenario('close then reopen while the old decoder starts', async () => {
    await open(); await act('grant', 0); await close();
    const closed = await state();
    assert(closed.sessions[0].trackStops > 0, 'Close must stop the known stream before decoder controls settle');
    await open(); await act('grant', 1); await act('finish', 1);
    const current = await state();
    assert.equal(current.currentStream, 1);
    assert.equal(current.hidden, false);
    assert.equal(current.focus, 'scanner-close');
    await act('finish', 0); await act('emit', 0, '4902370550733');
    const s = await state();
    assert(s.sessions[0].controlStops > 0, 'Late controls for the canceled scanner must be stopped');
    assert.equal(s.sessions[1].trackStops, 0, 'Old controls must not stop the new camera');
    assert.equal(s.currentStream, 1, 'Stale decoder must not detach the active preview');
    assert.equal(s.hidden, false, 'Stale result must not close the new scanner');
    assert.equal(s.focus, 'scanner-close', 'Stale result must not take focus');
    assert.equal(s.status, current.status, 'Stale completion must not replace the new status');
    untouched(s);
    await close();
    const after = await state();
    assert(after.sessions[1].controlStops > 0 && after.sessions[1].trackStops > 0, 'New scanner must still be releasable');
  });

  await scenario('reject a canceled acquisition, then deny the current one', async () => {
    await open(); await close(); await open();
    await act('deny', 0);
    const s = await state();
    assert(s.status.includes('起動しています'), 'Old denial must not replace the current startup status');
    assert.equal(s.hidden, false);
    assert.equal(s.focus, 'scanner-close');
    untouched(s);
    await act('deny', 1);
    const denied = await state();
    assert(denied.status.includes('許可されていません'), 'Current denial must display the permission message');
    assert.equal(denied.hidden, false);
    await close();
    assert.equal((await state()).focus, 'scan-button');
  });

  await scenario('normal denial and successful barcode flow', async () => {
    await open(); await act('deny', 0);
    assert((await state()).status.includes('許可されていません'));
    await close(); await open(); await act('grant', 1); await act('finish', 1);
    await act('emit', 1, '12345678');
    assert((await state()).status.includes('JANコード以外'));
    await act('emit', 1, '4902370550733');
    const s = await state();
    assert.equal(s.hidden, true);
    assert.equal(s.input, '4902370550733');
    assert.equal(s.query, '4902370550733');
    assert.equal(s.tabs, 14);
    assert.equal(s.focus, 'jan-results-title');
    assert(s.sessions[1].trackStops > 0 && s.sessions[1].controlStops > 0);
    assert.equal(s.currentStream, null);
  });

  await scenario('valid callback during decoder startup', async () => {
    await open(); await act('grant', 0); await act('emit', 0, '4902370550733');
    await act('finish', 0);
    const s = await state();
    assert.equal(s.hidden, true);
    assert.equal(s.query, '4902370550733');
    assert.equal(s.tabs, 14);
    assert.equal(s.focus, 'jan-results-title');
    assert(s.sessions[0].trackStops > 0 && s.sessions[0].controlStops > 0,
      'A successful scan before decoder controls settle must also release late controls');
    assert.equal(s.currentStream, null);
  });

  console.log('JAN scanner lifecycle: ' + JSON.stringify(results));
  if (errors.length) throw new Error('Scanner lifecycle regressions: ' + errors.join('; '));
}

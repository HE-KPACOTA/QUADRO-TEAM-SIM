import { flightRecorder } from './hangar/record.js';
import { trainingOnly } from './hangar/driveConfig.js';
import { mountFlightHud } from './pro/hud.js';
import { controllerText } from './ui/Controller.js';
import * as THREE from 'three';
import { config } from './config.js';
import { FlightState } from './betaflight/state.js';
import { InputManager } from './input/InputManager.js';
import { keepDrone } from './fleet/catalog.js';
import { DroneModel } from './drone/DroneModel.js';
import { CameraRig } from './cameras/CameraRig.js';
import { Rendering } from './render/Renderer.js';
import { FlightLink } from './betaflight/flight.js';
import { Menu } from './ui/Menu.js';

// Imported only by the explicit flight action. No game objects exist on the title screen.

import { pilotLogger } from './pilot/telemetry.js';

export function startFlight(audio, session = null, droneId, assembly = null) {
  if (!session?.world) throw new Error('Choose a map before launch');
  const canvas = document.getElementById('view');
  const scene = new THREE.Scene();
  const rendering = new Rendering(canvas, scene, config);
  const world = session.world;
  const trials = session?.trials;
  let timer = session?.timer ?? null;
  session?.world.attach(scene, rendering.renderer);
  const quad = new FlightState(config, world.terrain);
  const dispatchLog = flightRecorder(assembly,quad);
  window.addEventListener('pagehide',()=>dispatchLog.flush());
  document.addEventListener('visibilitychange',()=>{if(document.hidden)dispatchLog.flush();});
  let serviceNotified = false;
  const link = new FlightLink(quad, world, droneId, () => timer);
  const input = new InputManager(config, link.radio);
  const pad = session?.world?.doc?.list?.find(obj => obj.type === 'pad' && !obj.hidden);
  const model = new DroneModel(world.textures, droneId, pad, assembly?.build);
  scene.add(model.group);
  const rig = new CameraRig(config, model.group, world.terrain, model.chaseScale, assembly?.build.layout.tilt);
  rendering.setCamera(rig.active);
  // Assisted runs stay in the local aircraft journal, outside the shared standings.
  const training = trainingOnly(assembly?.spec?.hangar, link.driveLab);
  const pilotBook = training ? {sample(){},reset(){},close(){}} : pilotLogger({quad,world,droneId,assembly,trials,timer:()=>timer});
  let prevArmed = false;
  let last = null;
  let loadingFrame = 0;
  let redrawPaused = false;

  const spawnGroundY = config.world.plateauHeight + 0.12; // launch pad top
  let checkpoint = null;
  let feedbackTimer;
  function notify(key) {
    const box = document.getElementById('rc-feedback');
    box.textContent = controllerText(config, key);
    box.hidden = false;
    clearTimeout(feedbackTimer);
    feedbackTimer = setTimeout(() => { box.hidden = true; }, 2200);
  }
  function trainingAction(action) {
    if (!link.ready) return;
    if (action === 'restart' && !quad.hangar?.grounded) {
      checkpoint = null;
      resetDrone();
      notify('restarted');
    } else if (action === 'point' && !timer) {
      if (!quad.onGround || quad.crashed) return notify('land');
      const { x, y, z } = quad.pos;
      const yaw = new THREE.Euler().setFromQuaternion(quad.quat, 'YXZ').y * 180 / Math.PI;
      checkpoint = { x, z, ground: y - (quad.restHeight ?? config.physics.colliderRadius), yaw };
      notify('savedPoint');
    }
  }
  function resetDrone() {
    if (quad.hangar?.grounded) return;
    if (link.gen && !link.ready) return;
    const { x, z, ground = spawnGroundY, yaw } = trials?.active?.spawn || checkpoint || session?.world.spawn || config.spawn;
    pilotBook.reset();
    quad.reset(x, z, ground, yaw);
    quad.setRace(!!timer);
    if (trials) trials.result = null;
    quad.osdReset = (quad.osdReset ?? 0) + 1;
    last = null;
    timer?.reset(quad.pos);
    link.reset({x,z,ground,yaw}, input);
    rig.setLosPosition(x + 5, ground + 1.75, z + 6);
  }
  resetDrone();

  const menu = new Menu(config, {
    droneId: model.id,
    quad, input, rig, audio,
    onQuality: (preset) => {
      world.applyQuality(preset);
      rendering.applyQuality(preset);
      redrawPaused = true;
    },
    onReset: resetDrone,
    onRestart: () => trainingAction('restart'),
  });
  const showFlightHud = mountFlightHud({ link, menu, rig, session, canvas });
  canvas.classList.remove('hidden');
  onResize();
  requestAnimationFrame(frame);

  function onResize() { rig.resize(window.innerWidth / window.innerHeight); redrawPaused = true; }
  window.addEventListener('resize', onResize);

  if (trials) {
    // Listen before the keyboard stick handler on window. Never steal the
    // space bar from a menu, form control, intro, or a suspended tab.
    document.addEventListener('keydown', event => {
      if (!link.ready) return;
      if (event.repeat || event.defaultPrevented || event.isComposing ||
          event.metaKey || event.ctrlKey || event.altKey || event.shiftKey ||
          menu.open || document.hidden || document.querySelector('dialog[open], #start-overlay:not(.hidden)') ||
          event.target?.isContentEditable || event.target?.closest?.('button,input,textarea,select,[role="textbox"]')) return;
      if (event.code === 'KeyG' && !timer) {
        trials.cycle();
      } else if (event.code === 'Space' && !timer && !quad.hangar?.grounded && trials.join(quad)) {
        timer = trials.timer;
        resetDrone();
      } else if (event.code === 'KeyX' && trials.active) {
        // Keep flying where we are. Leaving a trial never refills the pack
        // or arms the motors. R again uses the free-flight checkpoint.
        pilotBook.reset();
        trials.leave();
        timer = null;
        quad.setRace(false);
      } else return;
      event.preventDefault();
    });
  }
  // Do not charge a background tab or a paused race. Window transitions
  // (the desktop client toggling fullscreen) report the page hidden for a
  // few tens of milliseconds, so only pause once the hide outlasts them;
  // a real backgrounded tab stays hidden.
  let hiddenTimer = null;
  document.addEventListener('visibilitychange', () => {
    last = null;
    if (!document.hidden) {
      if (hiddenTimer) clearTimeout(hiddenTimer);
      hiddenTimer = null;
      return;
    }
    if (hiddenTimer) clearTimeout(hiddenTimer);
    hiddenTimer = setTimeout(() => {
      hiddenTimer = null;
      if (!document.hidden) return;
      if (!menu.open) menu.show();
      link.pauseNow();
    }, 200);
  });
  new MutationObserver(() => { last = null; if (menu.open) link.pauseNow(); }).observe(menu.root, {
    attributes: true, attributeFilter: ['open'],
  });

  function frame(now) {
    requestAnimationFrame(frame);
    if (document.hidden) { last = null; return; }
    const seconds = last === null ? 0 : Math.max(0, (now - last) / 1000);
    const dt = Math.min(seconds, 0.1);
    last = menu.open ? null : now;

    input.update(dt, menu.open || !link.ready || link.restarting > quad.time, timer?.counting);
    link.update(input, menu.open || document.hidden);
    if (link.clockCheck != null && !menu.open) return;
    dispatchLog.sample();
    if (quad.hangar?.grounded && !serviceNotified) {
      serviceNotified=true;
      dispatchLog.flush();
      const box = document.getElementById('rc-feedback');
      box.textContent = ({en:'Service required · Esc → Hangar PRO', be:'Патрэбны рамонт · Esc → Ангар PRO'})[document.documentElement.lang]||'Требуется ремонт · Esc → Ангар PRO';
      box.hidden=false;
      clearTimeout(feedbackTimer);
      feedbackTimer=setTimeout(()=>{box.hidden=true;},8000);
    }
    pilotBook.sample(link);
    if (link.error) {
      audio.update(dt, quad, true);
      return;
    }
    if (menu.open) {
      menu.sync();
      // Leave the last frame in the compositor while the FC is paused.
      // Re-render only if resize or graphics settings invalidated the canvas.
      // Menu, transmitter, pause handshake and localized labels still tick above.
      if (menu.controller.open || !redrawPaused || (link.ready && quad.fc?.running)) {
        audio.update(dt, quad, true);
        return;
      }
    }
    // Warm up WebGL once per load. Avoid rendering the same city repeatedly
    // while the local FC is starting, especially during a race restart.
    if (!link.ready && !menu.open) {
      if (loadingFrame === link.gen) return;
      loadingFrame = link.gen;
    }
    trainingAction(input.takeTrainingAction());
    if (input.takeReset()) resetDrone();
    if (input.takeCameraCycle()) {
      rig.cycle();
      rendering.setCamera(rig.active);
    }

    if (quad.armed !== prevArmed) {
      audio.armBeep(quad.armed);
      prevArmed = quad.armed;
    }
    if (quad.justCrashed) {
      audio.crash();
      quad.justCrashed = false;
    }

    trials?.update();
    model.update(quad, menu.open ? 0 : dt);
    model.group.visible = rig.mode !== 'fpv' || quad.crashed || !!quad.hangar?.powerOff;
    world.update(now / 1000, quad.pos, quad.time);
    rig.update(dt, quad);
    rendering.update(now / 1000, quad.speed, rig.mode === 'fpv', quad.hangar);
    audio.update(dt, quad, menu.open);

    rendering.render();
    redrawPaused = false;
    link.osd.update({state:link.state, fpv:rig.mode === 'fpv', paused:menu.open, canvas});
    session?.draw?.(canvas, rig.active, quad.pos, quad, menu.open || !link.ready);
    showFlightHud();
  }

  // dev/debug hook (used by automated tests too)
  keepDrone(model.id);
  window.__sim = { model, quad, input, config, world, rig, rendering, resetDrone, trials, get timer() { return timer; } };
}

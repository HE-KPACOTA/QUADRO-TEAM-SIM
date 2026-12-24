// Fixed geometry, 5 × 3.75 in. Precompute coefficients at build time; no
// browser data, shell command, or path is accepted by the rotor solver.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { aero } from './drive-aero.mjs';

export function aeroSource(rows = aero) {
  function number(value, lower, upper) {
    if (!Number.isFinite(value) || value < lower || value > upper) throw Error('Drive Lab · неверный коэффициент');
    return value.toExponential(15);
  }
  if (rows.length !== 3) throw Error('Drive Lab · нужны три таблицы');
  return rows.map(({ kT, kQ, advance }) => {
    if (advance.length !== 86 || advance[0][0] !== 1 || advance[0][1] !== 1) {
      throw Error('Drive Lab · неверная сетка CCBlade');
    }
    const pairs = advance.map(([t, q]) => '[' + number(t, 0, 3) + ',' + number(q, 0, 3) + ']');
    return 'Aero { kt:' + number(kT, 1e-8, 1e-4) + ', kq:' + number(kQ, 1e-10, 1e-5) +
      ', advance:[' + pairs.join(',\n') + '] }';
  }).join(',\n');
}

export function prepareDriveOfs(ofs, changeOnce) {
  const src = join(ofs, 'crates/ofs-sim/src');
  const template = readFileSync(new URL('./drive-ofs.rs', import.meta.url), 'utf8');
  if (template.split('/*TABLE*/').length !== 2) throw Error('Drive Lab · missing aero slot');
  writeFileSync(join(src, 'quadro_drive.rs'), template.replace('/*TABLE*/', aeroSource()), {flag:'wx'});
  changeOnce(join(src,'lib.rs'), 'pub mod vehicle;', 'pub mod vehicle;\nmod quadro_drive;');
  const file = join(src, 'vehicle.rs');
  const first = '    for i in 0..n {\n        models.push(Box::new(Propeller::new(i, drivetrain_params(cfg, i).prop, &mut bus)));';
  const last = '        models.push(Box::new(EscMotor::new(i, d.esc, d.motor, d.prop_inertia_kgm2, &mut bus)));\n    }';
  changeOnce(file, first, `    let drive = crate::quadro_drive::load(cfg)?;
    if let Some(ref settings) = drive {
        for i in 0..n {
            models.push(Box::new(settings.unit(i, drivetrain_params(cfg,i), &mut bus)?));
        }
    } else {
` + first);
  changeOnce(file, last, last + '\n    }');
  changeOnce(file,
    'rotor_inertia_kgm2: (0..n).map(|i| cfg.motors[i].rotor_inertia_kgm2 + cfg.props[i].inertia_kgm2).collect(),',
    `rotor_inertia_kgm2: (0..n).map(|i| cfg.motors[i].rotor_inertia_kgm2 +
            cfg.props[i].inertia_kgm2 * drive.as_ref().map_or(1.0, |d| d.prop_scale())).collect(),`);
}

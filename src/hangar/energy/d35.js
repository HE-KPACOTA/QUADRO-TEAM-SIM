// The board's defect list is the active projection used by maintenance and
// by the existing SITL packet. Only removed packs have a second location.
// Keep both sides in one hangar record, never in the charge/lease database.
const serial = id => typeof id === 'string' && /^QT-[0-9]{3,8}$/.test(id);
const resistance = d => d?.id === 'D35';

export function hasD35(state, id) {
  const book = state?.energyD35ByPack;
  if (!book || !serial(id)) return false;
  return book.active === id
    ? !!state.p?.bat?.defects?.some(resistance)
    : resistance(book.stored?.[id]);
}

// Call with the committed mount (null means off the aircraft), never with
// a pack selected for preview. Personal serials are unique to a factory slot.
export function bindD35(state, id, catalog) {
  const bat = state?.p?.bat;
  if (!Array.isArray(bat?.defects) || (id !== null && !serial(id))) return false;
  let book = state.energyD35ByPack;
  if (book && book.active === id) return false;
  if (!book) {
    // v1.5.0 may have been closed after a swap, before a new dispatch.
    // Prefer a recorded flight with D35 to a guess about today's mount.
    const d = state.dispatch;
    const old = d?.energy?.id;
    const confirmed = serial(old) && (!catalog || catalog[old]?.k === state.b?.id) &&
      d.setup?.issues?.some(issue => issue.k === 'bat' && resistance(issue));
    const active = confirmed ? old : id;
    book = state.energyD35ByPack = { active, stored: {} };
    if (active && active === id) return true;
  }
  const issue = bat.defects.find(resistance);
  if (issue) {
    if (serial(book.active)) book.stored[book.active] = issue;
    else book.unassigned = issue; // no serial in the detached legacy save
    bat.defects = bat.defects.filter(d => !resistance(d));
  }
  if (id && resistance(book.stored[id])) {
    bat.defects.push(book.stored[id]);
    delete book.stored[id];
  }
  book.active = id;
  return true;
}

// A passive refresh of another tab must not overwrite a newer diagnosis
// or restore a repaired defect. Only compare if the persisted history moved.
function signature(raw) {
  const values = [];
  for (const [slot, state] of Object.entries(JSON.parse(raw || '{}') || {})) {
    const active = state?.p?.bat?.defects?.find?.(resistance);
    const book = state?.energyD35ByPack;
    if (active || book?.unassigned || Object.keys(book?.stored || {}).length) {
      values.push([slot, active, book]);
    }
  }
  return JSON.stringify(values);
}
export function changedD35(before, after) {
  return before !== after && signature(before) !== signature(after);
}

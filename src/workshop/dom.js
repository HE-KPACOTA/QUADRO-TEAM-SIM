// The Mac shell only admits the game document. Mount one isolated, lazy
// workshop in that same document, without subframes or remote resources.
export let desk;
export let surface;
export function bindDesk(node) {
  desk = node;
  surface = node.querySelector('.ws-body');
}

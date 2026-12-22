// The companion's shared state. Plain numbers, so the page (its speech bubble) and the crab physics can read it without
// importing the 3D character (three/Pal.tsx), which fills it in every frame.
export const PAL_H = 1.72 // m, to the top of the hair
export const pal = {
  x: 0, y: 0, z: 0, // his feet
  on: false, // standing in the walk, so a thrown crab can hit him
  nested: false, // in the crate: crabs slide off him into it, and clicks throw instead of poking
  ground: false, // on the floor in his own place, so the crabs crowd round him and not round the line
  landed: false, // after the drop at the start: the buddy follows
  seated: false, // there is a seat for the buddy (three/crab.ts) at `seat`: where his feet go
  seat: [0, 0, 0],
  size: 1, // smaller on a phone's card, the buddy too
  job: '' as '' | 'hammer' | 'wave' | 'dance' | 'nap', // and what he does there; dance and nap are for the whole crowd
  busy: false, // a press started on him: the click that follows is his, not a throw or a board's
  bubble: null as HTMLElement | null,
  under: (_x: number, _y: number) => false, // is this client point on him?
  struck: (_speed: number, _high: boolean) => {},
}

// Which hand carries a prop, and by which grip point. Data lives in the acting file (`propHand`, `propGrip`) and in the
// shot's `held` list; the prop is parented to that hand's socket and shifted so its grip point sits in the palm.
export const handOf = (acting, side) => `hand_${side ?? acting.propHand ?? 'R'}`;

export function hold(rig, prop, side, grip, spec) {
  const at = grip ? spec.sockets[grip] : null;
  if (at) prop.position.set(-at[0], -at[1], -at[2]);
  rig.S[`hand_${side}`].add(prop);
  return prop;
}

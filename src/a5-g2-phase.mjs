// The frozen 6.1667s source begins seated and rises, then settles standing.
// Align the existing contact controller's .55 boundary with the authored
// rising segment (2s, before the near-standing tail). Keep all source keys,
// both endpoints, duration and the original physical correction guards.
export const G2_SOURCE_DURATION=185/30;
export const G2_CONTACT_BOUNDARY=.55;
export const G2_RISE_ANCHOR=2;
export function g2SeatSourceTime(weight){
 if(!Number.isFinite(weight)||weight<0||weight>1)throw new RangeError('G2 contact weight');
 return weight>=G2_CONTACT_BOUNDARY
  ? G2_RISE_ANCHOR*(1-weight)/(1-G2_CONTACT_BOUNDARY)
  : G2_RISE_ANCHOR+(G2_SOURCE_DURATION-G2_RISE_ANCHOR)*(G2_CONTACT_BOUNDARY-weight)/G2_CONTACT_BOUNDARY;
}

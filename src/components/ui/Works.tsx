import React from 'react';

/** Line drawings for a town's buildings and its daily works. */
const ART: Record<string, string> = {
  walls: 'M3 21 V8 H6 V11 H9 V8 H12 M12 8 H15 V11 H18 V8 H21 V21Z M9 21 V17 Q12 13.5 15 17 V21', barracks: 'M3 21 V11 L12 5 L21 11 V21Z M9 21 V15 H15 V21 M12 5 V2 H16 L14.6 3.5 L16 5 H12',
  militia_grounds: 'M12 3 V21 M7 8 H17 M12 3 a2 2 0 1 0 .1 0 M8 21 H16 M9 12 H15 V16 H9Z', granary: 'M5 21 V10 Q12 2 19 10 V21Z M12 19 V11 M12 14 Q8.5 13.5 8.5 11 Q12 11 12 14 M12 17 Q15.5 16.5 15.5 14 Q12 14 12 17',
  forum: 'M3 8 L12 3 L21 8Z M5 8 V18 M9.6 8 V18 M14.4 8 V18 M19 8 V18 M3 18 H21 V21 H3Z', market: 'M3 9 L5 4 H19 L21 9 Q19.5 11.5 18 9 Q16.5 11.5 15 9 Q13.5 11.5 12 9 Q10.5 11.5 9 9 Q7.5 11.5 6 9 Q4.5 11.5 3 9Z M5 11 V21 H19 V11 M5 16 H19',
  bazaar: 'M4 21 V11 Q4 5 12 2 Q20 5 20 11 V21 M8 21 V14 Q8 10.5 12 9 Q16 10.5 16 14 V21 M4 21 H20', fairground: 'M4 21 L14 5 M20 21 L10 5 M8 14.5 H16 M14 5 H18 M10 5 H6 M12 12 a3 3 0 1 0 .1 0',
  aqueduct: 'M2 6 H22 V9 H2Z M4 9 V21 M20 9 V21 M4 15 Q8 9.5 12 15 V21 M12 15 Q16 9.5 20 15', waterworks: 'M12 3 Q18 10.5 18 14.5 A6 6 0 0 1 6 14.5 Q6 10.5 12 3Z M9 15 Q9.5 17.5 12 18', shipyard: 'M2 15 H22 Q20 21 15 21 H8 Q4 21 2 15Z M11 15 V3 Q18 6 17 12 H11',
  stables: 'M4 21 V10 L12 4 L20 10 V21 M8 21 V16 Q8 12 12 10.5 L15 9.5 L15.6 12 Q17 13.6 16 15.4 L13.4 15 Q14 18 15 21', fletcher: 'M8 3 Q19 12 8 21 M8 3 V21 M4 12 H20 M20 12 L16.5 9.5 M20 12 L16.5 14.5', hall: 'M2 12 L12 4 L22 12 M5 10 V21 H19 V10 M12 20 Q8.6 18.5 10.4 15.5 Q11 17 12 13 Q15.5 16.5 12 20Z',
  civic: 'M4 21 V7 H20 V21 M4 7 L12 2 L20 7 M8 11 H16 M8 14.5 H16 M8 18 H12',
  irrigation: 'M3 7 Q7.5 3.5 12 7 T21 7 M3 12.5 Q7.5 9 12 12.5 T21 12.5 M12 21 V16 M12 18.5 Q8 18 8 15.5 M12 17.5 Q16 17 16 14.8', festival: 'M9 18 V5 L19 3 V16 M9 18 a3 2.4 0 1 1 -.1 -1 M19 16 a3 2.4 0 1 1 -.1 -1 M9 8 L19 6',
  militia: 'M12 3 L19 6 V12 Q18 18 12 21 Q6 18 5 12 V6Z M12 7 V16 M8.5 11 H15.5', housing: 'M2 12 L8 6 L14 12 M4 11 V20 H12 V11 M12 10 L16.5 6 L22 11.5 M12 20 H20 V11 M7 20 V15.5 H9 V20',
};
export const WorkIcon: React.FC<{ id: string; size?: number }> = ({ id, size = 24 }) => <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={size > 40 ? 1.1 : 1.5} strokeLinejoin="round" strokeLinecap="round" aria-hidden="true"><path d={ART[id] ?? 'M12 3 L20 12 L12 21 L4 12Z'} /></svg>;

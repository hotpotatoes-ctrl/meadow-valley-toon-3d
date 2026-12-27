/**
 * Five scenic zones across the expanded 192x192 Meadow Valley map.
 * Used for effortless linear camera navigation (01 -> 05).
 */
export const ZONES = [
  {
    id: 'meadow',
    label: '01 Meadow',
    title: 'Sunlit Meadow Clearing',
    camPos: [-2.2, 3.8, 16.0],
    target: [2.0, 1.5, -3.5],
  },
  {
    id: 'river',
    label: '02 Lagoon & Falls',
    title: 'Caustic River & Waterfall',
    camPos: [16.5, 4.8, 14.5],
    target: [8.5, 1.6, -12.0],
  },
  {
    id: 'windmill',
    label: '03 Windmill Ridge',
    title: 'Windmill & Cottage Terrace',
    camPos: [-13.5, 9.2, -1.0],
    target: [-26.5, 5.4, -19.5],
  },
  {
    id: 'shrine',
    label: '04 Cypress Shrine',
    title: 'Cypress Grove & Torii Hollow',
    camPos: [-5.5, 4.4, -11.8],
    target: [-12.5, 2.5, -26.0],
  },
  {
    id: 'arena',
    label: '05 Sky Arena',
    title: 'Ruins Plateau Overlook',
    camPos: [45.0, 10.2, 1.2],
    target: [32.0, 3.8, -15.5],
  },
];

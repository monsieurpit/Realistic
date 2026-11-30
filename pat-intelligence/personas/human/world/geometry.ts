/* What the map draws under the places (roadmap §10; PatOS 4.6.0 beta 10): the river, the main streets, the canal and the
   parks, as approximate shapes ([lat, lon] points, a few hundred metres of error is normal here). They're for drawing
   and for knowing what's near what, not routing (routes come from world/routes.ts). Real places, approximate lines. */
export interface Shape { id: string; name: string; kind: 'water' | 'street' | 'park' | 'canal'; line?: Array<[number, number]>; area?: Array<[number, number]> }

export const SHAPES: Shape[] = [
  // the St. Lawrence along Verdun's shore (and the far bank: Île-des-Sœurs)
  { id: 'shape:river', name: 'the St. Lawrence', kind: 'water', area: [[45.4405, -73.5895], [45.4480, -73.5795], [45.4535, -73.5715], [45.4568, -73.5655], [45.4610, -73.5590], [45.4660, -73.5530], [45.4710, -73.5465], [45.4680, -73.5395], [45.4580, -73.5440], [45.4500, -73.5520], [45.4420, -73.5620], [45.4360, -73.5760]] },
  { id: 'shape:wellington', name: 'rue Wellington', kind: 'street', line: [[45.4560, -73.5760], [45.4590, -73.5712], [45.4620, -73.5660], [45.4652, -73.5622], [45.4690, -73.5580], [45.4745, -73.5600], [45.4779, -73.5688]] },
  { id: 'shape:verdun_ave', name: 'avenue de Verdun', kind: 'street', line: [[45.4535, -73.5790], [45.4570, -73.5738], [45.4600, -73.5695], [45.4630, -73.5652], [45.4660, -73.5612]] },
  { id: 'shape:lasalle', name: 'boulevard LaSalle', kind: 'street', line: [[45.4495, -73.5800], [45.4540, -73.5730], [45.4565, -73.5675], [45.4600, -73.5615], [45.4640, -73.5570], [45.4680, -73.5520]] },
  { id: 'shape:eglise', name: 'rue de l\'Église', kind: 'street', line: [[45.4578, -73.5715], [45.4613, -73.5670], [45.4645, -73.5640], [45.4672, -73.5612]] },
  { id: 'shape:atwater', name: 'avenue Atwater', kind: 'street', line: [[45.4772, -73.5760], [45.4829, -73.5797], [45.4889, -73.5848], [45.4935, -73.5880]] },
  { id: 'shape:ste_catherine', name: 'rue Sainte-Catherine', kind: 'street', line: [[45.4880, -73.5880], [45.4920, -73.5810], [45.4975, -73.5740], [45.5040, -73.5680], [45.5110, -73.5610]] },
  { id: 'shape:canal', name: 'the Lachine Canal', kind: 'canal', line: [[45.4645, -73.6010], [45.4700, -73.5900], [45.4772, -73.5770], [45.4810, -73.5680], [45.4880, -73.5600], [45.4950, -73.5545]] },
  { id: 'shape:park_river', name: 'the parks along the river', kind: 'park', area: [[45.4530, -73.5745], [45.4560, -73.5690], [45.4590, -73.5640], [45.4620, -73.5590], [45.4608, -73.5580], [45.4575, -73.5630], [45.4545, -73.5680], [45.4515, -73.5730]] },
  { id: 'shape:angrignon', name: 'Angrignon Park', kind: 'park', area: [[45.4455, -73.6080], [45.4460, -73.5990], [45.4400, -73.5960], [45.4385, -73.6060]] },
  { id: 'shape:mount_royal', name: 'Mount Royal', kind: 'park', area: [[45.5050, -73.5960], [45.5150, -73.5930], [45.5100, -73.5800], [45.5010, -73.5850]] }
];

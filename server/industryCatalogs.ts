import type { BusinessType, Category, PricingMode, Product } from '../src/shared/types.ts';

export const INDUSTRY_SECTORS: readonly BusinessType[] = [
  'Automobile Industry',
  'Industrial Machinery Industry',
  'Electrical Industry',
  'Electronics Industry',
  'Construction and Heavy Equipments',
] as const;

interface RawPartSpec {
  name: string;
  description?: string;
  unit?: string;
  hsnCode?: string;
  gstRate?: number;
  purchasePrice?: number;
  sellingPrice?: number;
}

interface RawCategoryGroup {
  category: string;
  defaultHsn: string;
  defaultGst: number;
  defaultUnit: string;
  baseCost: number;
  items: RawPartSpec[];
}

const AUTOMOBILE_GROUPS: RawCategoryGroup[] = [
  {
    category: 'Engine Parts',
    defaultHsn: '8409',
    defaultGst: 28,
    defaultUnit: 'Pcs',
    baseCost: 1450,
    items: [
      { name: 'Piston', description: 'Converts combustion pressure into motion', purchasePrice: 1650, sellingPrice: 2250 },
      { name: 'Piston rings', description: 'Seal combustion chamber', unit: 'Set', purchasePrice: 680, sellingPrice: 950 },
      { name: 'Cylinder block', description: 'Houses engine cylinders', purchasePrice: 14500, sellingPrice: 18900 },
      { name: 'Cylinder head', description: 'Covers cylinders', purchasePrice: 9200, sellingPrice: 12100 },
      { name: 'Crankshaft', description: 'Converts reciprocating motion into rotation', purchasePrice: 7800, sellingPrice: 10200 },
      { name: 'Camshaft', description: 'Controls valve timing', purchasePrice: 3600, sellingPrice: 4850 },
      { name: 'Connecting rod', description: 'Connects piston to crankshaft', purchasePrice: 1420, sellingPrice: 1920 },
      { name: 'Engine valves', description: 'Control air and exhaust flow', unit: 'Set', purchasePrice: 890, sellingPrice: 1240 },
      { name: 'Valve springs', description: 'Return valves to position', unit: 'Set', purchasePrice: 420, sellingPrice: 590 },
      { name: 'Timing chain/belt', description: 'Synchronizes engine timing', purchasePrice: 1180, sellingPrice: 1620 },
      { name: 'Gaskets', description: 'Prevent fluid and gas leakage', unit: 'Set', purchasePrice: 540, sellingPrice: 760 },
      { name: 'Oil seals', description: 'Prevent oil leakage', unit: 'Set', purchasePrice: 280, sellingPrice: 410 },
      { name: 'Engine bearings', description: 'Reduce friction', unit: 'Set', purchasePrice: 960, sellingPrice: 1350 },
      { name: 'Flywheel', description: 'Stores rotational energy', purchasePrice: 3450, sellingPrice: 4600 },
      { name: 'Oil pump', description: 'Circulates engine oil', purchasePrice: 1850, sellingPrice: 2480 },
      { name: 'Water pump', description: 'Circulates coolant', purchasePrice: 1620, sellingPrice: 2190 },
      { name: 'Turbocharger', description: 'Increases engine air intake', purchasePrice: 16800, sellingPrice: 21500 },
    ],
  },
  {
    category: 'Transmission & Clutch Parts',
    defaultHsn: '8708',
    defaultGst: 28,
    defaultUnit: 'Pcs',
    baseCost: 1850,
    items: [
      { name: 'Clutch plate', description: 'Transmits torque from flywheel to gearbox input shaft', purchasePrice: 2100, sellingPrice: 2850 },
      { name: 'Pressure plate', description: 'Applies clamping force on the clutch disc', purchasePrice: 2400, sellingPrice: 3250 },
      { name: 'Clutch release bearing', description: 'Engages and disengages clutch diaphragm fingers', purchasePrice: 720, sellingPrice: 990 },
      { name: 'Clutch cable', description: 'Transfers pedal actuation to clutch fork', purchasePrice: 340, sellingPrice: 490 },
      { name: 'Gearbox assembly', description: 'Complete multi-speed manual/automated transmission unit', purchasePrice: 24500, sellingPrice: 31500 },
      { name: 'Gear sets', description: 'Precision helical gear pairs for ratio selection', unit: 'Set', purchasePrice: 5200, sellingPrice: 6900 },
      { name: 'Synchronizer rings', description: 'Matches shaft speeds for smooth gear shifting', unit: 'Set', purchasePrice: 1350, sellingPrice: 1820 },
      { name: 'Gear selector fork', description: 'Slides synchronizer sleeve onto target gear', purchasePrice: 820, sellingPrice: 1120 },
      { name: 'Input shaft', description: 'Carries engine torque from clutch into gearbox', purchasePrice: 2950, sellingPrice: 3900 },
      { name: 'Output shaft', description: 'Delivers selected gear output to propeller/axle drive', purchasePrice: 3100, sellingPrice: 4150 },
      { name: 'Differential assembly', description: 'Splits drive torque between left and right wheels', purchasePrice: 12400, sellingPrice: 16200 },
      { name: 'Drive shaft', description: 'Transmits rotational power from gearbox to differential', purchasePrice: 4600, sellingPrice: 6100 },
      { name: 'CV joints', description: 'Constant velocity joints accommodating suspension travel', purchasePrice: 1950, sellingPrice: 2640 },
      { name: 'Axle shafts', description: 'Hardened half-shafts driving wheel hubs', purchasePrice: 2800, sellingPrice: 3750 },
      { name: 'Transmission oil seals', description: 'Prevents gear oil leakage at shaft housings', unit: 'Set', purchasePrice: 310, sellingPrice: 450 },
    ],
  },
  {
    category: 'Braking System',
    defaultHsn: '8708',
    defaultGst: 28,
    defaultUnit: 'Set',
    baseCost: 1150,
    items: [
      { name: 'Brake pads', description: 'High-friction disc brake pads for front & rear calipers' },
      { name: 'Brake shoes', description: 'Curved friction linings for drum brake assemblies' },
      { name: 'Brake discs/rotors', description: 'Ventilated cast-iron brake rotors', unit: 'Pcs', purchasePrice: 1950, sellingPrice: 2650 },
      { name: 'Brake drums', description: 'Machined rear brake drums', unit: 'Pcs', purchasePrice: 1720, sellingPrice: 2350 },
      { name: 'Brake calipers', description: 'Hydraulic caliper assembly clamping brake pads', unit: 'Pcs', purchasePrice: 2850, sellingPrice: 3800 },
      { name: 'Master cylinder', description: 'Generates hydraulic pressure from brake pedal force', unit: 'Pcs', purchasePrice: 1680, sellingPrice: 2290 },
      { name: 'Wheel cylinders', description: 'Actuates drum brake shoes under hydraulic pressure', unit: 'Pcs', purchasePrice: 540, sellingPrice: 760 },
      { name: 'Brake booster', description: 'Vacuum servo multiplying braking pedal force', unit: 'Pcs', purchasePrice: 3400, sellingPrice: 4550 },
      { name: 'ABS sensors', description: 'Wheel speed inductive/Hall sensors for anti-lock braking', unit: 'Pcs', purchasePrice: 890, sellingPrice: 1250 },
      { name: 'ABS control module', description: 'Electronic hydraulic modulator for ABS stability', unit: 'Pcs', purchasePrice: 11200, sellingPrice: 14800 },
      { name: 'Brake hoses', description: 'Flexible reinforced hydraulic lines at wheel assemblies' },
      { name: 'Brake pipes', description: 'Corrosion-resistant rigid steel brake lines' },
      { name: 'Handbrake cable', description: 'Mechanical parking brake actuator cable', unit: 'Pcs', purchasePrice: 460, sellingPrice: 650 },
    ],
  },
  {
    category: 'Suspension & Steering',
    defaultHsn: '8708',
    defaultGst: 28,
    defaultUnit: 'Pcs',
    baseCost: 1350,
    items: [
      { name: 'Shock absorbers', description: 'Hydraulic gas-charged dampers controlling rebound' },
      { name: 'Struts', description: 'MacPherson structural suspension strut assemblies', purchasePrice: 2650, sellingPrice: 3550 },
      { name: 'Coil springs', description: 'Helical suspension springs supporting vehicle load' },
      { name: 'Leaf springs', description: 'Multi-leaf heavy-duty commercial suspension springs', purchasePrice: 3850, sellingPrice: 5100 },
      { name: 'Ball joints', description: 'Articulating spherical joints connecting control arms to knuckles' },
      { name: 'Tie rod ends', description: 'Steering linkage pivot joints controlling wheel toe' },
      { name: 'Steering rack', description: 'Rack-and-pinion power steering gear assembly', purchasePrice: 7400, sellingPrice: 9800 },
      { name: 'Steering pump', description: 'Hydraulic power steering vane pump', purchasePrice: 4200, sellingPrice: 5600 },
      { name: 'Control arms', description: 'Forged wishbone suspension arms' },
      { name: 'Bushings', description: 'Elastomer/polyurethane vibration isolation bushings', unit: 'Set', purchasePrice: 480, sellingPrice: 690 },
      { name: 'Stabilizer links', description: 'Anti-roll bar drop links reducing body roll' },
      { name: 'Wheel hubs', description: 'Precision machined hub flange assemblies' },
      { name: 'Wheel bearings', description: 'Double-row angular contact hub bearings' },
      { name: 'Steering columns', description: 'Collapsible steering shaft & universal joint column', purchasePrice: 4900, sellingPrice: 6500 },
    ],
  },
  {
    category: 'Electrical & Electronic Parts',
    defaultHsn: '8511',
    defaultGst: 18,
    defaultUnit: 'Pcs',
    baseCost: 1100,
    items: [
      { name: 'Starter motor', description: 'High-torque 12V/24V cranking motor assembly', purchasePrice: 4100, sellingPrice: 5450 },
      { name: 'Alternator', description: 'Three-phase charging alternator with built-in regulator', purchasePrice: 5200, sellingPrice: 6850 },
      { name: 'Battery', description: 'Maintenance-free automotive starter battery', purchasePrice: 4600, sellingPrice: 5950 },
      { name: 'Ignition coil', description: 'High-voltage step-up ignition coil pack' },
      { name: 'Spark plugs', description: 'Iridium/nickel spark plugs for petrol engines', unit: 'Set', purchasePrice: 520, sellingPrice: 740 },
      { name: 'Glow plugs', description: 'Rapid-heating diesel pre-heat plugs', unit: 'Set', purchasePrice: 880, sellingPrice: 1220 },
      { name: 'Wiring harness', description: 'OEM color-coded engine & chassis wiring loom', purchasePrice: 3600, sellingPrice: 4800 },
      { name: 'Fuses', description: 'Blade & maxi automotive circuit protection fuses', unit: 'Box', purchasePrice: 240, sellingPrice: 360 },
      { name: 'Relays', description: '4-pin & 5-pin 12V/24V switching relays', unit: 'Pcs', purchasePrice: 160, sellingPrice: 240 },
      { name: 'ECU (Engine Control Unit)', description: 'Electronic engine management control module', purchasePrice: 18500, sellingPrice: 23800 },
      { name: 'Sensors', description: 'Crank, cam, MAP, MAF & O2 engine sensors' },
      { name: 'Headlights', description: 'Projector / halogen headlamp assembly', purchasePrice: 2900, sellingPrice: 3850 },
      { name: 'Tail lights', description: 'LED combination rear lamp assembly', purchasePrice: 1750, sellingPrice: 2350 },
      { name: 'Indicators', description: 'Side & fender turn signal indicator lamps' },
      { name: 'Wiper motor', description: '12V/24V windshield wiper drive motor' },
      { name: 'Power window motor', description: 'Door window regulator electric drive motor' },
      { name: 'Horn', description: 'Dual-tone electromagnetic automotive horn', unit: 'Set', purchasePrice: 420, sellingPrice: 590 },
      { name: 'Dashboard instruments', description: 'Digital/analog instrument cluster gauge unit', purchasePrice: 4800, sellingPrice: 6400 },
    ],
  },
  {
    category: 'Fuel & Cooling System',
    defaultHsn: '8708',
    defaultGst: 18,
    defaultUnit: 'Pcs',
    baseCost: 1250,
    items: [
      { name: 'Fuel pump', description: 'In-tank/inline electric high-pressure fuel delivery pump', purchasePrice: 2450, sellingPrice: 3250 },
      { name: 'Fuel injectors', description: 'Precision solenoid/piezo fuel injection nozzles', purchasePrice: 3800, sellingPrice: 4950 },
      { name: 'Fuel filter', description: 'Fine micron fuel & water separator filter', purchasePrice: 360, sellingPrice: 510 },
      { name: 'Air filter', description: 'Pleated intake air filter element', purchasePrice: 320, sellingPrice: 460 },
      { name: 'Oil filter', description: 'Spin-on engine lubrication oil filter', purchasePrice: 240, sellingPrice: 350 },
      { name: 'Radiator', description: 'Aluminum core engine cooling radiator', purchasePrice: 4400, sellingPrice: 5850 },
      { name: 'Radiator fan', description: 'Electric shroud cooling fan assembly', purchasePrice: 2150, sellingPrice: 2890 },
      { name: 'Thermostat', description: 'Temperature-regulating coolant valve housing', purchasePrice: 580, sellingPrice: 820 },
      { name: 'Coolant reservoir', description: 'Pressurized expansion coolant overflow tank', purchasePrice: 640, sellingPrice: 890 },
      { name: 'Fuel tank', description: 'Coated steel/HDPE automotive fuel tank', purchasePrice: 6800, sellingPrice: 8900 },
      { name: 'Fuel pressure regulator', description: 'Common-rail/manifold fuel pressure control valve', purchasePrice: 1450, sellingPrice: 1950 },
      { name: 'Fuel lines', description: 'High-pressure braided fuel supply & return hoses', unit: 'Set', purchasePrice: 690, sellingPrice: 960 },
      { name: 'Intercooler', description: 'Charge air cooler for turbocharged engines', purchasePrice: 5600, sellingPrice: 7400 },
    ],
  },
  {
    category: 'Body & Exterior Parts',
    defaultHsn: '8708',
    defaultGst: 28,
    defaultUnit: 'Pcs',
    baseCost: 1600,
    items: [
      { name: 'Bumper', description: 'Impact-absorbing front/rear bumper fascia', purchasePrice: 3200, sellingPrice: 4300 },
      { name: 'Bonnet', description: 'Stamped steel engine hood panel', purchasePrice: 6400, sellingPrice: 8400 },
      { name: 'Doors', description: 'Complete automotive outer & inner door shell', purchasePrice: 8900, sellingPrice: 11600 },
      { name: 'Door handles', description: 'Exterior chrome/matte door pull handles', purchasePrice: 480, sellingPrice: 680 },
      { name: 'Side mirrors', description: 'Electric/manual wing mirror assembly', purchasePrice: 1450, sellingPrice: 1980 },
      { name: 'Windshield', description: 'Laminated safety front windscreen glass', purchasePrice: 5200, sellingPrice: 6850 },
      { name: 'Window glass', description: 'Tempered side door & quarter glass' },
      { name: 'Grille', description: 'Front radiator air-intake grille' },
      { name: 'Fenders', description: 'Front wheel-arch steel fender panel', purchasePrice: 2450, sellingPrice: 3250 },
      { name: 'Mudguards', description: 'Molded splash & mud flap guards', unit: 'Set', purchasePrice: 380, sellingPrice: 540 },
      { name: 'Wiper blades', description: 'Aerodynamic silicone/rubber wiper blades', unit: 'Set', purchasePrice: 340, sellingPrice: 490 },
      { name: 'Door locks', description: 'Central locking latch & actuator mechanism' },
      { name: 'Hinges', description: 'Heavy-duty door & bonnet pivot hinges', unit: 'Set', purchasePrice: 490, sellingPrice: 690 },
      { name: 'Weather strips', description: 'EPDM rubber door & window sealing beadings', unit: 'Set', purchasePrice: 560, sellingPrice: 790 },
    ],
  },
  {
    category: 'Tyres & Wheels',
    defaultHsn: '4011',
    defaultGst: 28,
    defaultUnit: 'Pcs',
    baseCost: 2200,
    items: [
      { name: 'Tyres', description: 'Radial tubeless highway & all-terrain tyres', purchasePrice: 4600, sellingPrice: 5950 },
      { name: 'Alloy wheels', description: 'CNC diamond-cut aluminum alloy rims', purchasePrice: 5400, sellingPrice: 7100 },
      { name: 'Steel rims', description: 'Pressed heavy-duty steel wheel rims', purchasePrice: 1850, sellingPrice: 2490 },
      { name: 'Wheel nuts', description: 'High-tensile chrome lug nuts', unit: 'Set', purchasePrice: 380, sellingPrice: 540 },
      { name: 'Wheel bolts', description: 'Hub mounting wheel studs & bolts', unit: 'Set', purchasePrice: 420, sellingPrice: 590 },
      { name: 'Wheel balancing weights', description: 'Adhesive & clip-on balancing weights', unit: 'Box', purchasePrice: 320, sellingPrice: 460 },
      { name: 'Tyre valves', description: 'Brass & snap-in tubeless tyre valve stems', unit: 'Set', purchasePrice: 180, sellingPrice: 270 },
      { name: 'TPMS sensors', description: 'Wireless tyre pressure monitoring valve sensors', purchasePrice: 1350, sellingPrice: 1820 },
    ],
  },
  {
    category: 'Interior Parts',
    defaultHsn: '8708',
    defaultGst: 28,
    defaultUnit: 'Pcs',
    baseCost: 1400,
    items: [
      { name: 'Seats', description: 'Ergonomic contoured driver & passenger seat assembly', purchasePrice: 7200, sellingPrice: 9500 },
      { name: 'Seat belts', description: '3-point ELR retractable safety seat belt assembly', purchasePrice: 1150, sellingPrice: 1580 },
      { name: 'Seat covers', description: 'Tailored leatherette breathable seat cover set', unit: 'Set', purchasePrice: 2400, sellingPrice: 3250 },
      { name: 'Dashboard', description: 'Molded instrument & center console dashboard assembly', purchasePrice: 8400, sellingPrice: 11000 },
      { name: 'AC vents', description: 'Directional cabin air conditioning louver vents', unit: 'Set', purchasePrice: 520, sellingPrice: 740 },
      { name: 'Cabin filters', description: 'Activated carbon HVAC cabin air filter', purchasePrice: 290, sellingPrice: 420 },
      { name: 'AC compressor', description: 'Belt-driven automotive air conditioning compressor', purchasePrice: 8200, sellingPrice: 10800 },
      { name: 'Blower motor', description: 'Cabin HVAC squirrel-cage blower fan motor', purchasePrice: 1850, sellingPrice: 2490 },
      { name: 'Window switches', description: 'Master driver power window control switch panel', purchasePrice: 780, sellingPrice: 1090 },
      { name: 'Door trims', description: 'Molded interior door trim & armrest panels' },
      { name: 'Pedals', description: 'Accelerator, brake & clutch pedal assembly with pads', unit: 'Set', purchasePrice: 920, sellingPrice: 1280 },
    ],
  },
];

const INDUSTRIAL_MACHINERY_GROUPS: RawCategoryGroup[] = [
  {
    category: 'Mechanical Components',
    defaultHsn: '8483',
    defaultGst: 18,
    defaultUnit: 'Pcs',
    baseCost: 1100,
    items: [
      { name: 'Bearings', description: 'Precision industrial radial & axial bearings for rotating machinery' },
      { name: 'Ball bearings', description: 'Deep-groove sealed ball bearings for high-RPM shafts' },
      { name: 'Roller bearings', description: 'Cylindrical & tapered roller bearings for heavy radial loads' },
      { name: 'Needle bearings', description: 'Compact needle roller bearings for high load capacity' },
      { name: 'Thrust bearings', description: 'Axial thrust ball & roller bearings for gearboxes' },
      { name: 'Bushings', description: 'Self-lubricating bronze & polymer sleeve bushings' },
      { name: 'Shafts', description: 'Hardened & ground alloy steel transmission shafts', purchasePrice: 2450, sellingPrice: 3250 },
      { name: 'Gears', description: 'Precision spur, helical & bevel industrial gears', purchasePrice: 2100, sellingPrice: 2850 },
      { name: 'Gearboxes', description: 'Helical & worm reduction industrial gearbox units', purchasePrice: 14500, sellingPrice: 18900 },
      { name: 'Couplings', description: 'Flexible jaw, gear & grid shaft couplings' },
      { name: 'Pulleys', description: 'V-belt & timing belt cast-iron/steel pulleys' },
      { name: 'Belts', description: 'Reinforced industrial V-belts & timing belts' },
      { name: 'Chains', description: 'Simplex, duplex & triplex roller transmission chains', unit: 'Meter', purchasePrice: 680, sellingPrice: 940 },
      { name: 'Sprockets', description: 'Induction-hardened steel roller chain sprockets' },
      { name: 'Flywheels', description: 'Balanced cast-iron inertia flywheels', purchasePrice: 3800, sellingPrice: 5100 },
      { name: 'Springs', description: 'Compression, torsion & die springs for machine tooling', unit: 'Set', purchasePrice: 450, sellingPrice: 640 },
      { name: 'Fasteners', description: 'High-tensile SS-316 & Grade 10.9 industrial fasteners', unit: 'Box', purchasePrice: 620, sellingPrice: 880 },
      { name: 'Nuts and bolts', description: 'Hex head bolts, lock nuts & stud fasteners', unit: 'Box', purchasePrice: 540, sellingPrice: 760 },
      { name: 'Washers', description: 'Spring, flat & Belleville industrial washers', unit: 'Box', purchasePrice: 290, sellingPrice: 420 },
      { name: 'Mechanical seals', description: 'SiC/Carbon cartridge & pusher shaft seals for industrial pumps', purchasePrice: 1950, sellingPrice: 2650 },
    ],
  },
  {
    category: 'Hydraulic System Parts',
    defaultHsn: '8412',
    defaultGst: 18,
    defaultUnit: 'Pcs',
    baseCost: 2100,
    items: [
      { name: 'Hydraulic pumps', description: 'High-pressure axial piston, vane & gear hydraulic pumps', purchasePrice: 12400, sellingPrice: 16200 },
      { name: 'Hydraulic motors', description: 'High-torque orbital & radial piston hydraulic motors', purchasePrice: 9800, sellingPrice: 12900 },
      { name: 'Hydraulic cylinders', description: 'Double-acting welded & tie-rod hydraulic actuators', purchasePrice: 8200, sellingPrice: 10800 },
      { name: 'Directional control valves', description: 'Solenoid & manual spool directional control valves', purchasePrice: 3400, sellingPrice: 4550 },
      { name: 'Pressure relief valves', description: 'Proportional & direct-acting system pressure relief valves', purchasePrice: 1850, sellingPrice: 2480 },
      { name: 'Flow control valves', description: 'Pressure-compensated needle & throttle flow valves', purchasePrice: 1620, sellingPrice: 2180 },
      { name: 'Hydraulic hoses', description: 'SAE R2/4SP high-pressure braided hydraulic hose assemblies', unit: 'Meter', purchasePrice: 740, sellingPrice: 1020 },
      { name: 'Hydraulic pipes', description: 'Seamless cold-drawn hydraulic steel tubing', unit: 'Meter', purchasePrice: 620, sellingPrice: 860 },
      { name: 'Hydraulic filters', description: 'Return-line & high-pressure spin-on hydraulic filter elements', purchasePrice: 890, sellingPrice: 1240 },
      { name: 'Oil reservoirs', description: 'Baffled hydraulic power-pack oil tanks with sight glass', purchasePrice: 7400, sellingPrice: 9600 },
      { name: 'Accumulators', description: 'Bladder & diaphragm hydraulic pressure accumulators', purchasePrice: 6800, sellingPrice: 8900 },
      { name: 'Pressure gauges', description: 'Glycerin-filled stainless steel hydraulic pressure gauges', purchasePrice: 640, sellingPrice: 890 },
      { name: 'Hydraulic fittings', description: 'BSP/JIC/DIN high-pressure crimped adapters & tees', unit: 'Set', purchasePrice: 780, sellingPrice: 1080 },
      { name: 'O-rings', description: 'Viton & NBR high-pressure hydraulic O-ring assortment', unit: 'Box', purchasePrice: 490, sellingPrice: 710 },
      { name: 'Sealing kits', description: 'Complete cylinder rod & piston seal rebuild kits', unit: 'Set', purchasePrice: 1180, sellingPrice: 1620 },
    ],
  },
  {
    category: 'Pneumatic System Parts',
    defaultHsn: '8414',
    defaultGst: 18,
    defaultUnit: 'Pcs',
    baseCost: 1150,
    items: [
      { name: 'Air compressors', description: 'Industrial rotary screw & reciprocating air compressor units', purchasePrice: 28500, sellingPrice: 36500 },
      { name: 'Pneumatic cylinders', description: 'ISO 15552 double-acting pneumatic air cylinders', purchasePrice: 2450, sellingPrice: 3250 },
      { name: 'Solenoid valves', description: '5/2 and 3/2 DIN-coil pneumatic solenoid directional valves', purchasePrice: 1450, sellingPrice: 1950 },
      { name: 'FRL units (filter, regulator, lubricator)', description: 'Combined compressed air preparation FRL assembly', purchasePrice: 2150, sellingPrice: 2890 },
      { name: 'Air regulators', description: 'Precision diaphragm pneumatic pressure regulator valves', purchasePrice: 960, sellingPrice: 1320 },
      { name: 'Air filters', description: 'Coalescing & particulate compressed air line filters', purchasePrice: 740, sellingPrice: 1040 },
      { name: 'Pneumatic hoses', description: 'Flexible PU & nylon compressed air tubing', unit: 'Meter', purchasePrice: 140, sellingPrice: 210 },
      { name: 'Air fittings', description: 'Push-to-connect nickel-plated brass pneumatic fittings', unit: 'Set', purchasePrice: 540, sellingPrice: 760 },
      { name: 'Pressure switches', description: 'Adjustable pneumatic differential pressure switches', purchasePrice: 890, sellingPrice: 1240 },
      { name: 'Vacuum pumps', description: 'Oil-free rotary vane industrial vacuum pumps', purchasePrice: 14200, sellingPrice: 18400 },
      { name: 'Vacuum generators', description: 'Venturi multi-stage pneumatic vacuum ejectors', purchasePrice: 2650, sellingPrice: 3550 },
      { name: 'Air blow guns', description: 'Ergonomic OSHA-compliant pneumatic cleaning air guns', purchasePrice: 480, sellingPrice: 680 },
    ],
  },
  {
    category: 'CNC & Machine Tool Parts',
    defaultHsn: '8466',
    defaultGst: 18,
    defaultUnit: 'Pcs',
    baseCost: 2600,
    items: [
      { name: 'Spindle assemblies', description: 'High-speed precision CNC cartridge spindle unit', purchasePrice: 26500, sellingPrice: 33800 },
      { name: 'Ball screws', description: 'Ground C5/C7 precision ball screw & nut assemblies', purchasePrice: 7800, sellingPrice: 10200 },
      { name: 'Linear guideways', description: 'Hardened profile rail & preloaded carriage blocks', purchasePrice: 4200, sellingPrice: 5600 },
      { name: 'Tool holders', description: 'BT40/CAT40 balanced CNC machining tool holders', purchasePrice: 2450, sellingPrice: 3250 },
      { name: 'Collets', description: 'ER16/ER25/ER32 high-precision spring collets', unit: 'Set', purchasePrice: 1450, sellingPrice: 1980 },
      { name: 'Cutting tools', description: 'Indexable carbide turning & boring cutting inserts', unit: 'Box', purchasePrice: 2100, sellingPrice: 2850 },
      { name: 'Milling cutters', description: 'Solid carbide 4-flute end mills & face milling cutters' },
      { name: 'Drill bits', description: 'Cobalt & carbide-tipped industrial twist drills', unit: 'Set', purchasePrice: 1250, sellingPrice: 1720 },
      { name: 'CNC controllers', description: 'Multi-axis industrial CNC motion control console', purchasePrice: 34500, sellingPrice: 43500 },
      { name: 'Servo motors', description: 'Closed-loop AC brushless industrial servo drive motors', purchasePrice: 14800, sellingPrice: 19200 },
      { name: 'Stepper motors', description: 'High-torque NEMA 23/34 hybrid stepper motors', purchasePrice: 3200, sellingPrice: 4250 },
      { name: 'Encoders', description: 'Incremental & absolute optical rotary feedback encoders', purchasePrice: 3600, sellingPrice: 4800 },
      { name: 'Limit switches', description: 'IP67 heavy-duty precision mechanical limit switches', purchasePrice: 640, sellingPrice: 890 },
      { name: 'Coolant pumps', description: 'Immersion centrifugal machine-tool coolant pumps', purchasePrice: 2850, sellingPrice: 3800 },
      { name: 'Tool changers', description: 'Automatic arm/carousel ATC CNC tool changer mechanism', purchasePrice: 24000, sellingPrice: 31000 },
    ],
  },
  {
    category: 'Conveyor System Parts',
    defaultHsn: '8431',
    defaultGst: 18,
    defaultUnit: 'Pcs',
    baseCost: 1500,
    items: [
      { name: 'Conveyor belts', description: 'PVC, PU & rubber multi-ply industrial conveyor belting', unit: 'Meter', purchasePrice: 1450, sellingPrice: 1980 },
      { name: 'Rollers', description: 'Precision zinc-plated & SS conveyor carrying rollers' },
      { name: 'Idler rollers', description: 'Troughing & return idler roller sets with sealed bearings' },
      { name: 'Conveyor chains', description: 'Heavy-duty slat & hollow-pin conveyor chains', unit: 'Meter', purchasePrice: 1280, sellingPrice: 1740 },
      { name: 'Drive pulleys', description: 'Rubber-lagged crowned conveyor head drive drums', purchasePrice: 4800, sellingPrice: 6400 },
      { name: 'Tensioners', description: 'Screw & spring automatic belt take-up tensioners', purchasePrice: 1950, sellingPrice: 2620 },
      { name: 'Belt scrapers', description: 'Polyurethane primary & secondary conveyor belt cleaners' },
      { name: 'Bearings', description: 'Pillow-block & flange-mounted conveyor housing bearings' },
      { name: 'Gear motors', description: 'Helical inline geared conveyor drive motors', purchasePrice: 9600, sellingPrice: 12600 },
      { name: 'Conveyor sensors', description: 'Photoelectric & belt-alignment safety sensors' },
    ],
  },
  {
    category: 'Furnace & Processing Equipment Parts',
    defaultHsn: '8514',
    defaultGst: 18,
    defaultUnit: 'Pcs',
    baseCost: 2200,
    items: [
      { name: 'Heating elements', description: 'Kanthal / SiC high-temperature industrial heating coils', purchasePrice: 3400, sellingPrice: 4550 },
      { name: 'Temperature sensors', description: 'RTD PT-100 stainless steel process temperature probes' },
      { name: 'Thermocouples', description: 'Type-K / Type-S high-temperature furnace thermocouples' },
      { name: 'Industrial burners', description: 'Modulating gas/oil dual-fuel process burners', purchasePrice: 18500, sellingPrice: 23900 },
      { name: 'Ignition systems', description: 'High-energy spark igniters & UV flame safeguard controls', purchasePrice: 4200, sellingPrice: 5600 },
      { name: 'Refractory materials', description: 'High-alumina refractory bricks & castables', unit: 'Set', purchasePrice: 2800, sellingPrice: 3750 },
      { name: 'Insulation materials', description: 'Ceramic fiber thermal insulation blankets & boards', unit: 'Roll', purchasePrice: 1950, sellingPrice: 2640 },
      { name: 'Industrial valves', description: 'High-temperature SS-316 process control & gate valves', purchasePrice: 4600, sellingPrice: 6100 },
      { name: 'Heat exchangers', description: 'Brazed plate & shell-and-tube industrial heat exchangers', purchasePrice: 22500, sellingPrice: 28900 },
      { name: 'Pressure gauges', description: 'Diaphragm-sealed high-temperature process gauges', purchasePrice: 980, sellingPrice: 1350 },
    ],
  },
];

const ELECTRICAL_GROUPS: RawCategoryGroup[] = [
  {
    category: 'Power Distribution Parts',
    defaultHsn: '8536',
    defaultGst: 18,
    defaultUnit: 'Pcs',
    baseCost: 1450,
    items: [
      { name: 'Circuit breakers', description: 'Air & vacuum main industrial circuit breakers', purchasePrice: 8400, sellingPrice: 11200 },
      { name: 'MCBs', description: 'Miniature circuit breakers 6A–63A C-curve protection', purchasePrice: 320, sellingPrice: 450 },
      { name: 'MCCBs', description: 'Molded case circuit breakers 100A–800A adjustable trip', purchasePrice: 3800, sellingPrice: 5100 },
      { name: 'RCCBs', description: 'Residual current earth-leakage circuit breakers', purchasePrice: 1650, sellingPrice: 2240 },
      { name: 'RCBOs', description: 'Combined overload & residual current protection breakers', purchasePrice: 1950, sellingPrice: 2620 },
      { name: 'Isolators', description: 'Four-pole load break isolator switches', purchasePrice: 780, sellingPrice: 1080 },
      { name: 'Switch disconnectors', description: 'On-load fuse-switch disconnector units', purchasePrice: 2450, sellingPrice: 3280 },
      { name: 'Distribution boards', description: 'IP54 powder-coated TPN distribution enclosures', purchasePrice: 3200, sellingPrice: 4300 },
      { name: 'Busbars', description: 'Electrolytic copper & aluminum panel busbar sets', unit: 'Set', purchasePrice: 2900, sellingPrice: 3850 },
      { name: 'Fuse units', description: 'DIN-rail & panel-mount fuse holder assemblies' },
      { name: 'HRC fuses', description: 'High rupturing capacity ceramic cartridge fuses', unit: 'Box', purchasePrice: 860, sellingPrice: 1190 },
      { name: 'Lightning arresters', description: 'Surge & lightning arrestor units for LT/HT lines', purchasePrice: 2150, sellingPrice: 2890 },
      { name: 'Surge protection devices', description: 'Type 1+2 modular SPD surge protection units', purchasePrice: 2600, sellingPrice: 3480 },
    ],
  },
  {
    category: 'Motor & Generator Parts',
    defaultHsn: '8503',
    defaultGst: 18,
    defaultUnit: 'Pcs',
    baseCost: 1800,
    items: [
      { name: 'Stator', description: 'Pre-wound laminated silicon steel motor stator core', purchasePrice: 7800, sellingPrice: 10200 },
      { name: 'Rotor', description: 'Dynamically balanced squirrel-cage & wound motor rotor', purchasePrice: 5400, sellingPrice: 7100 },
      { name: 'Motor windings', description: 'Class-F enameled copper motor stator coil sets', unit: 'Set', purchasePrice: 3600, sellingPrice: 4800 },
      { name: 'Bearings', description: 'Insulated & C3 clearance electric motor bearings' },
      { name: 'Cooling fans', description: 'Motor shaft-mounted polypropylene & cast-aluminum cooling fans', purchasePrice: 540, sellingPrice: 760 },
      { name: 'Terminal boxes', description: 'IP55 die-cast aluminum motor terminal housings', purchasePrice: 780, sellingPrice: 1090 },
      { name: 'Motor shafts', description: 'Precision machined EN24 motor drive shafts', purchasePrice: 2100, sellingPrice: 2850 },
      { name: 'Brushes', description: 'Electro-graphite carbon brushes for slip-ring & DC motors', unit: 'Set', purchasePrice: 480, sellingPrice: 690 },
      { name: 'Slip rings', description: 'Phosphor-bronze rotor slip ring assemblies', purchasePrice: 2450, sellingPrice: 3250 },
      { name: 'Commutators', description: 'Mica-insulated copper segment DC motor commutators', purchasePrice: 3100, sellingPrice: 4150 },
      { name: 'Generator AVR', description: 'Automatic voltage regulator module for alternators', purchasePrice: 3400, sellingPrice: 4550 },
      { name: 'Excitation components', description: 'Rotating diode bridges & exciter field coils', unit: 'Set', purchasePrice: 2650, sellingPrice: 3550 },
    ],
  },
  {
    category: 'Transformer Parts',
    defaultHsn: '8504',
    defaultGst: 18,
    defaultUnit: 'Pcs',
    baseCost: 2400,
    items: [
      { name: 'Transformer core', description: 'CRGO stacked silicon steel magnetic transformer core', purchasePrice: 18500, sellingPrice: 23800 },
      { name: 'Copper windings', description: 'Paper-insulated electrolytic copper HV/LV coils', unit: 'Set', purchasePrice: 14200, sellingPrice: 18400 },
      { name: 'Transformer oil', description: 'Inhibited mineral dielectric insulating oil', unit: 'Litre', purchasePrice: 165, sellingPrice: 230 },
      { name: 'Bushings', description: 'Porcelain & epoxy HV/LV terminal bushings', purchasePrice: 1450, sellingPrice: 1980 },
      { name: 'Insulators', description: 'High-voltage ceramic & composite post insulators', purchasePrice: 680, sellingPrice: 950 },
      { name: 'Conservator tank', description: 'Top-mounted oil expansion conservator drum', purchasePrice: 6800, sellingPrice: 8900 },
      { name: 'Breather', description: 'Silica-gel dehydrating transformer breather assembly', purchasePrice: 740, sellingPrice: 1040 },
      { name: 'Buchholz relay', description: 'Double-float gas & oil surge protection relay', purchasePrice: 4200, sellingPrice: 5600 },
      { name: 'Cooling radiators', description: 'Pressed-steel finned transformer oil cooling banks', purchasePrice: 8400, sellingPrice: 11000 },
      { name: 'Tap changers', description: 'Off-circuit & on-load voltage tap changer switches', purchasePrice: 7200, sellingPrice: 9500 },
      { name: 'Temperature indicators', description: 'Oil & winding temperature dial indicators with alarm contacts', purchasePrice: 2950, sellingPrice: 3900 },
    ],
  },
  {
    category: 'Wiring & Connection Components',
    defaultHsn: '8544',
    defaultGst: 18,
    defaultUnit: 'Meter',
    baseCost: 420,
    items: [
      { name: 'Electrical cables', description: 'Armored XLPE multi-core industrial power cables', purchasePrice: 480, sellingPrice: 650 },
      { name: 'Wires', description: 'FRLS copper control & panel wiring coils', unit: 'Coil', purchasePrice: 1450, sellingPrice: 1950 },
      { name: 'Cable glands', description: 'Double-compression nickel-plated brass cable glands', unit: 'Box', purchasePrice: 890, sellingPrice: 1240 },
      { name: 'Cable trays', description: 'Perforated galvanized steel cable management trays', unit: 'Pcs', purchasePrice: 960, sellingPrice: 1320 },
      { name: 'Cable lugs', description: 'Tinned copper crimping ring & pin lugs', unit: 'Box', purchasePrice: 460, sellingPrice: 650 },
      { name: 'Connectors', description: 'Heavy-duty multipin industrial power connectors', unit: 'Pcs', purchasePrice: 640, sellingPrice: 890 },
      { name: 'Terminal blocks', description: 'DIN-rail screw & spring-clamp terminal blocks', unit: 'Box', purchasePrice: 520, sellingPrice: 740 },
      { name: 'Junction boxes', description: 'IP66 weatherproof polycarbonate/metal junction boxes', unit: 'Pcs', purchasePrice: 480, sellingPrice: 680 },
      { name: 'Conduits', description: 'Flexible GI & PVC corrugated electrical conduits', unit: 'Meter', purchasePrice: 110, sellingPrice: 165 },
      { name: 'Cable ties', description: 'UV-resistant Nylon 66 industrial cable ties', unit: 'Pack', purchasePrice: 190, sellingPrice: 280 },
      { name: 'Insulation tapes', description: 'High-dielectric PVC & self-amalgamating tapes', unit: 'Box', purchasePrice: 280, sellingPrice: 410 },
    ],
  },
  {
    category: 'Control & Automation Parts',
    defaultHsn: '8537',
    defaultGst: 18,
    defaultUnit: 'Pcs',
    baseCost: 1900,
    items: [
      { name: 'Contactors', description: 'AC-3 duty 3-pole & 4-pole magnetic power contactors', purchasePrice: 1350, sellingPrice: 1820 },
      { name: 'Overload relays', description: 'Thermal & electronic motor overload protection relays', purchasePrice: 920, sellingPrice: 1260 },
      { name: 'Auxiliary relays', description: '8-pin & 14-pin plug-in control relays with base', purchasePrice: 340, sellingPrice: 480 },
      { name: 'Timers', description: 'Star-delta & multifunction DIN-rail electronic timers', purchasePrice: 780, sellingPrice: 1090 },
      { name: 'Push buttons', description: '22.5mm illuminated start/stop & emergency push buttons', unit: 'Set', purchasePrice: 420, sellingPrice: 590 },
      { name: 'Selector switches', description: '2-position & 3-position cam rotary selector switches', purchasePrice: 360, sellingPrice: 510 },
      { name: 'Limit switches', description: 'Roller-lever industrial limit position switches', purchasePrice: 580, sellingPrice: 810 },
      { name: 'Proximity switches', description: 'M12/M18 inductive PNP/NPN proximity switches', purchasePrice: 690, sellingPrice: 960 },
      { name: 'PLC modules', description: 'Programmable logic controller CPU & I/O expansion modules', purchasePrice: 14500, sellingPrice: 18900 },
      { name: 'VFDs', description: 'Variable frequency drives for 3-phase motor speed control', purchasePrice: 16800, sellingPrice: 21800 },
      { name: 'Soft starters', description: 'Thyristor-based motor soft starter controllers', purchasePrice: 12400, sellingPrice: 16200 },
      { name: 'Control panels', description: 'Pre-wired MCC/PCC industrial automation control panels', purchasePrice: 28500, sellingPrice: 36500 },
    ],
  },
];

const ELECTRONICS_GROUPS: RawCategoryGroup[] = [
  {
    category: 'Passive Components',
    defaultHsn: '8533',
    defaultGst: 18,
    defaultUnit: 'Pack',
    baseCost: 260,
    items: [
      { name: 'Resistors', description: 'Metal-film & SMD precision resistor assortment kits' },
      { name: 'Capacitors', description: 'Electrolytic, ceramic MLCC & film capacitors' },
      { name: 'Inductors', description: 'Toroidal & shielded SMD power inductors' },
      { name: 'Transformers', description: 'High-frequency SMPS ferrite & step-down transformers', unit: 'Pcs', purchasePrice: 420, sellingPrice: 590 },
      { name: 'Potentiometers', description: 'Rotary & multi-turn precision trimmer potentiometers' },
      { name: 'Thermistors', description: 'NTC inrush-limiting & PTC temperature thermistors' },
      { name: 'Varistors', description: 'MOV surge-suppressing metal oxide varistors' },
      { name: 'Crystal oscillators', description: 'Quartz crystal & MEMS clock oscillators' },
      { name: 'Filters', description: 'EMI/RFI line filters & LC bandpass modules', unit: 'Pcs', purchasePrice: 380, sellingPrice: 540 },
    ],
  },
  {
    category: 'Semiconductor Components',
    defaultHsn: '8541',
    defaultGst: 18,
    defaultUnit: 'Pack',
    baseCost: 480,
    items: [
      { name: 'Diodes', description: 'Fast-recovery & Schottky barrier rectifier diodes' },
      { name: 'Zener diodes', description: 'Precision voltage reference Zener diodes' },
      { name: 'LEDs', description: 'High-brightness SMD & through-hole indicator LEDs' },
      { name: 'Transistors', description: 'NPN/PNP small-signal & power BJT transistors' },
      { name: 'MOSFETs', description: 'Low-RDS(on) N-channel & P-channel power MOSFETs' },
      { name: 'IGBTs', description: 'High-voltage insulated-gate bipolar power transistors', unit: 'Pcs', purchasePrice: 680, sellingPrice: 950 },
      { name: 'Integrated circuits', description: 'Op-amps, logic gates & timing ICs' },
      { name: 'Microcontrollers', description: '32-bit ARM & 8-bit industrial MCU chips', unit: 'Pcs', purchasePrice: 340, sellingPrice: 490 },
      { name: 'Microprocessors', description: 'Embedded SoC & industrial microprocessor units', unit: 'Pcs', purchasePrice: 1250, sellingPrice: 1720 },
      { name: 'Voltage regulators', description: 'Linear LDO & buck-boost switching regulator ICs' },
      { name: 'Rectifiers', description: 'Single & three-phase bridge rectifier modules', unit: 'Pcs', purchasePrice: 420, sellingPrice: 590 },
      { name: 'Thyristors', description: 'SCR & TRIAC phase-control power thyristors', unit: 'Pcs', purchasePrice: 540, sellingPrice: 760 },
    ],
  },
  {
    category: 'Circuit Board Components',
    defaultHsn: '8534',
    defaultGst: 18,
    defaultUnit: 'Pack',
    baseCost: 520,
    items: [
      { name: 'Printed circuit boards (PCBs)', description: 'Multi-layer FR-4 ENIG industrial bare & proto PCBs', unit: 'Pcs', purchasePrice: 640, sellingPrice: 890 },
      { name: 'PCB connectors', description: 'JST, Molex & board-to-wire shrouded connectors' },
      { name: 'PCB sockets', description: 'Gold-plated IC & module DIP/PLCC sockets' },
      { name: 'Pin headers', description: '2.54mm & 2.0mm male/female breakaway headers' },
      { name: 'PCB relays', description: '5V/12V/24V miniature PCB-mount electromagnetic relays' },
      { name: 'PCB terminals', description: 'Screw & push-in PCB terminal block connectors' },
      { name: 'PCB mounting hardware', description: 'Brass hex standoffs, spacers & nylon mounting clips' },
      { name: 'Soldering materials', description: 'Lead-free SAC305 solder wire, flux & paste', unit: 'Kg', purchasePrice: 1450, sellingPrice: 1980 },
      { name: 'PCB holders', description: 'ESD-safe adjustable PCB assembly & rework jigs', unit: 'Pcs', purchasePrice: 780, sellingPrice: 1090 },
    ],
  },
  {
    category: 'Sensors & Modules',
    defaultHsn: '9031',
    defaultGst: 18,
    defaultUnit: 'Pcs',
    baseCost: 460,
    items: [
      { name: 'Temperature sensors', description: 'Digital DS18B20, TMP117 & thermistor sensor modules' },
      { name: 'Pressure sensors', description: 'MEMS barometric & differential transducer modules' },
      { name: 'Proximity sensors', description: 'Capacitive & optical proximity detection modules' },
      { name: 'IR sensors', description: 'Infrared obstacle & thermal receiver modules' },
      { name: 'Ultrasonic sensors', description: 'Precision ultrasonic distance & level transducer modules' },
      { name: 'Hall effect sensors', description: 'Magnetic field & non-contact current Hall sensors' },
      { name: 'Motion sensors', description: 'PIR & microwave radar occupancy motion modules' },
      { name: 'Light sensors', description: 'BH1750 digital lux & photodiode ambient light sensors' },
      { name: 'Humidity sensors', description: 'Calibrated digital relative humidity & temp modules' },
      { name: 'Accelerometers', description: '3-axis MEMS vibration & tilt accelerometer modules' },
      { name: 'Gyroscopes', description: '6-DOF / 9-DOF IMU gyroscope orientation modules' },
      { name: 'GPS modules', description: 'Multi-constellation GNSS/GPS receiver boards', purchasePrice: 920, sellingPrice: 1280 },
    ],
  },
  {
    category: 'Display & Communication Parts',
    defaultHsn: '8524',
    defaultGst: 18,
    defaultUnit: 'Pcs',
    baseCost: 780,
    items: [
      { name: 'LCD displays', description: '16x2, 20x4 & TFT IPS industrial graphic LCD screens' },
      { name: 'LED displays', description: '7-segment & dot-matrix high-contrast LED modules' },
      { name: 'OLED displays', description: 'I2C/SPI crisp monochrome & color OLED modules' },
      { name: 'Touchscreens', description: 'Capacitive & resistive HMI touchscreen overlays', purchasePrice: 2150, sellingPrice: 2890 },
      { name: 'Display controllers', description: 'SPI/LVDS LCD & HMI graphics driver boards', purchasePrice: 1450, sellingPrice: 1960 },
      { name: 'Wi-Fi modules', description: 'Dual-band embedded Wi-Fi IoT transceiver modules' },
      { name: 'Bluetooth modules', description: 'BLE 5.x low-energy serial communication modules' },
      { name: 'GSM modules', description: '4G LTE / GSM cellular M2M telemetry modems', purchasePrice: 1850, sellingPrice: 2490 },
      { name: 'Antennas', description: 'SMA external 2.4GHz / 4G / GPS patch antennas', purchasePrice: 320, sellingPrice: 460 },
      { name: 'Communication connectors', description: 'RJ45, RS-485, USB-C & SMA RF connectors', unit: 'Pack', purchasePrice: 490, sellingPrice: 690 },
    ],
  },
  {
    category: 'Power Supply Components',
    defaultHsn: '8504',
    defaultGst: 18,
    defaultUnit: 'Pcs',
    baseCost: 920,
    items: [
      { name: 'AC-DC adapters', description: 'Regulated 12V/24V industrial desktop & wall adapters' },
      { name: 'SMPS units', description: 'DIN-rail & enclosed switched-mode power supplies', purchasePrice: 1650, sellingPrice: 2240 },
      { name: 'DC-DC converters', description: 'Isolated step-down & boost DC-DC converter modules' },
      { name: 'Battery management systems', description: 'Smart LiFePO4 / Li-ion multi-cell BMS protection boards', purchasePrice: 1280, sellingPrice: 1740 },
      { name: 'Battery connectors', description: 'High-current Anderson & XT60/XT90 battery plugs', unit: 'Pack', purchasePrice: 440, sellingPrice: 620 },
      { name: 'Charging modules', description: 'CC/CV multi-chemistry smart battery charger PCBs' },
      { name: 'Heat sinks', description: 'Extruded anodized aluminum thermal dissipation fins', unit: 'Pack', purchasePrice: 360, sellingPrice: 510 },
      { name: 'Cooling fans', description: 'Brushless DC 5V/12V/24V electronics enclosure fans', purchasePrice: 390, sellingPrice: 550 },
    ],
  },
];

const CONSTRUCTION_HEAVY_GROUPS: RawCategoryGroup[] = [
  {
    category: 'Heavy Engine Parts',
    defaultHsn: '8409',
    defaultGst: 28,
    defaultUnit: 'Pcs',
    baseCost: 3400,
    items: [
      { name: 'Pistons', description: 'Heavy-duty forged diesel pistons for excavators & loaders' },
      { name: 'Piston rings', description: 'Chrome-moly heavy diesel piston ring sets', unit: 'Set', purchasePrice: 1450, sellingPrice: 1980 },
      { name: 'Cylinder liners', description: 'Induction-hardened wet & dry engine cylinder sleeves' },
      { name: 'Cylinder heads', description: 'Heavy diesel multi-valve cylinder head assembly', purchasePrice: 24500, sellingPrice: 31800 },
      { name: 'Crankshafts', description: 'Forged alloy-steel diesel engine crankshafts', purchasePrice: 22000, sellingPrice: 28500 },
      { name: 'Camshafts', description: 'High-lift hardened diesel valve camshafts', purchasePrice: 8600, sellingPrice: 11400 },
      { name: 'Engine bearings', description: 'Tri-metal main & connecting rod bearing shells', unit: 'Set', purchasePrice: 2450, sellingPrice: 3250 },
      { name: 'Fuel injectors', description: 'High-pressure common-rail heavy diesel injectors', purchasePrice: 7400, sellingPrice: 9800 },
      { name: 'Fuel pumps', description: 'Heavy-duty inline & common-rail fuel injection pumps', purchasePrice: 16500, sellingPrice: 21500 },
      { name: 'Turbochargers', description: 'Wastegate & VGT heavy equipment turbochargers', purchasePrice: 23500, sellingPrice: 30500 },
      { name: 'Oil pumps', description: 'High-flow gear-driven diesel lubrication oil pumps', purchasePrice: 4800, sellingPrice: 6400 },
      { name: 'Water pumps', description: 'Heavy-duty coolant circulation water pump assemblies', purchasePrice: 4200, sellingPrice: 5600 },
      { name: 'Engine gaskets', description: 'Full top & bottom engine overhaul gasket kits', unit: 'Set', purchasePrice: 3100, sellingPrice: 4150 },
      { name: 'Engine mounts', description: 'Vibration-damping heavy-duty elastomer engine mounts' },
      { name: 'Radiators', description: 'Heavy-core aluminum/brass off-highway cooling radiators', purchasePrice: 16800, sellingPrice: 21900 },
    ],
  },
  {
    category: 'Hydraulic Components',
    defaultHsn: '8412',
    defaultGst: 18,
    defaultUnit: 'Pcs',
    baseCost: 4200,
    items: [
      { name: 'Hydraulic pumps', description: 'Main tandem variable-displacement excavator hydraulic pumps', purchasePrice: 38500, sellingPrice: 48900 },
      { name: 'Hydraulic motors', description: 'Swing & travel axial-piston hydraulic drive motors', purchasePrice: 26500, sellingPrice: 34000 },
      { name: 'Hydraulic cylinders', description: 'Boom, arm & bucket heavy hydraulic cylinder assemblies', purchasePrice: 22000, sellingPrice: 28500 },
      { name: 'Hydraulic pistons', description: 'Hard-chromed rod & piston assemblies for cylinders', purchasePrice: 6800, sellingPrice: 8900 },
      { name: 'Hydraulic valves', description: 'Main relief, check & pilot hydraulic cartridge valves' },
      { name: 'Control valves', description: 'Multi-spool main excavator directional control valve blocks', purchasePrice: 29500, sellingPrice: 37800 },
      { name: 'Hydraulic hoses', description: '4-wire spiral extreme-pressure excavator hoses', unit: 'Meter', purchasePrice: 1250, sellingPrice: 1680 },
      { name: 'Hydraulic pipes', description: 'Boom & stick rigid seamless hydraulic steel pipes', unit: 'Pcs', purchasePrice: 2450, sellingPrice: 3250 },
      { name: 'Hydraulic filters', description: 'Pilot, return & suction heavy equipment hydraulic filters', purchasePrice: 1450, sellingPrice: 1960 },
      { name: 'Hydraulic seals', description: 'Heavy-duty boom/bucket cylinder seal overhaul kits', unit: 'Set', purchasePrice: 2800, sellingPrice: 3750 },
      { name: 'Hydraulic accumulators', description: 'Nitrogen-charged pilot pressure accumulators', purchasePrice: 5400, sellingPrice: 7100 },
      { name: 'Hydraulic reservoirs', description: 'Pressurized off-highway hydraulic fluid tanks', purchasePrice: 14200, sellingPrice: 18500 },
      { name: 'Pressure sensors', description: 'High-pressure transducer sensors for hydraulic pump control', purchasePrice: 2900, sellingPrice: 3850 },
    ],
  },
  {
    category: 'Undercarriage Parts',
    defaultHsn: '8431',
    defaultGst: 18,
    defaultUnit: 'Pcs',
    baseCost: 3600,
    items: [
      { name: 'Track chains', description: 'Sealed & lubricated excavator crawler track link chains', purchasePrice: 34500, sellingPrice: 44000 },
      { name: 'Track shoes', description: 'Triple-grouser forged steel track pad shoes', purchasePrice: 2450, sellingPrice: 3250 },
      { name: 'Track rollers', description: 'Single & double-flange bottom undercarriage track rollers', purchasePrice: 4600, sellingPrice: 6100 },
      { name: 'Carrier rollers', description: 'Top carrier support rollers for crawler tracks', purchasePrice: 3200, sellingPrice: 4250 },
      { name: 'Idler wheels', description: 'Front idler wheel & yoke assembly', purchasePrice: 9800, sellingPrice: 12900 },
      { name: 'Sprockets', description: 'Induction-hardened drive segments & track sprockets', purchasePrice: 7200, sellingPrice: 9500 },
      { name: 'Track adjusters', description: 'Grease-cylinder recoil spring track tensioner assemblies', purchasePrice: 8400, sellingPrice: 11000 },
      { name: 'Rubber tracks', description: 'Steel-cord reinforced mini-excavator & loader rubber tracks', purchasePrice: 22500, sellingPrice: 28900 },
      { name: 'Track bolts', description: 'Grade 12.9 heat-treated track shoe bolts & nuts', unit: 'Box', purchasePrice: 1650, sellingPrice: 2240 },
      { name: 'Track bushings', description: 'Case-hardened undercarriage master pins & bushings', unit: 'Set', purchasePrice: 2400, sellingPrice: 3200 },
    ],
  },
  {
    category: 'Bucket & Attachment Parts',
    defaultHsn: '8431',
    defaultGst: 18,
    defaultUnit: 'Pcs',
    baseCost: 2400,
    items: [
      { name: 'Bucket teeth', description: 'Forged rock & penetration excavator bucket tooth points', purchasePrice: 980, sellingPrice: 1350 },
      { name: 'Bucket adapters', description: 'Weld-on heavy-duty shank bucket tooth adapters', purchasePrice: 1450, sellingPrice: 1960 },
      { name: 'Cutting edges', description: 'Boron-steel bolt-on loader & grader cutting blades', purchasePrice: 6800, sellingPrice: 8900 },
      { name: 'Side cutters', description: 'Wear-resistant bucket cheek side cutter plates', unit: 'Set', purchasePrice: 3200, sellingPrice: 4250 },
      { name: 'Bucket pins', description: 'Hard-chromed alloy steel linkage hinge pins', purchasePrice: 1850, sellingPrice: 2480 },
      { name: 'Bucket bushes', description: 'Grease-grooved hardened steel bucket pivot bushes', purchasePrice: 740, sellingPrice: 1020 },
      { name: 'Quick couplers', description: 'Hydraulic safety quick-hitch bucket couplers', purchasePrice: 28500, sellingPrice: 36500 },
      { name: 'Excavator buckets', description: 'Heavy-duty rock & trenching excavator bucket assemblies', purchasePrice: 42000, sellingPrice: 53500 },
      { name: 'Breaker chisels', description: 'Moil-point & blunt hydraulic rock breaker tool chisels', purchasePrice: 7800, sellingPrice: 10200 },
      { name: 'Hydraulic breaker seals', description: 'High-impact rock hammer nitrogen & oil seal kits', unit: 'Set', purchasePrice: 3400, sellingPrice: 4550 },
    ],
  },
  {
    category: 'Transmission & Drivetrain',
    defaultHsn: '8708',
    defaultGst: 28,
    defaultUnit: 'Pcs',
    baseCost: 4800,
    items: [
      { name: 'Gearboxes', description: 'Powershift & planetary off-highway transmission gearboxes', purchasePrice: 46000, sellingPrice: 58500 },
      { name: 'Torque converters', description: 'Heavy-duty fluid coupling torque converter units', purchasePrice: 22500, sellingPrice: 28900 },
      { name: 'Transmission clutches', description: 'Sintered friction & steel clutch plate packs', unit: 'Set', purchasePrice: 6400, sellingPrice: 8400 },
      { name: 'Differential gears', description: 'Crown wheel, pinion & spider differential gear sets', unit: 'Set', purchasePrice: 14800, sellingPrice: 19200 },
      { name: 'Axles', description: 'Heavy planetary rigid & steering axle assemblies', purchasePrice: 38500, sellingPrice: 48900 },
      { name: 'Drive shafts', description: 'Heavy-duty cardan & propeller drive shafts', purchasePrice: 8200, sellingPrice: 10800 },
      { name: 'Final drives', description: 'Planetary track & wheel hub final drive travel motors', purchasePrice: 44000, sellingPrice: 56000 },
      { name: 'Wheel hubs', description: 'Heavy loader planetary wheel hub housings', purchasePrice: 9600, sellingPrice: 12600 },
      { name: 'Bearings', description: 'Heavy-load tapered & spherical drivetrain bearings' },
      { name: 'Brake assemblies', description: 'Wet multi-disc & caliper off-highway brake assemblies', purchasePrice: 11200, sellingPrice: 14600 },
    ],
  },
  {
    category: 'Heavy Electrical Components',
    defaultHsn: '8511',
    defaultGst: 18,
    defaultUnit: 'Pcs',
    baseCost: 2200,
    items: [
      { name: 'Starter motors', description: '24V heavy-duty reduction starter motor assemblies', purchasePrice: 8400, sellingPrice: 11000 },
      { name: 'Alternators', description: '24V 80A–110A brushless off-highway alternators', purchasePrice: 7800, sellingPrice: 10200 },
      { name: 'Batteries', description: 'Heavy-vibration N150/N200 commercial equipment batteries', purchasePrice: 9200, sellingPrice: 11800 },
      { name: 'Wiring harnesses', description: 'Waterproof Deutsch-connector main cabin & engine looms', purchasePrice: 6400, sellingPrice: 8500 },
      { name: 'Control modules', description: 'Machine hydraulic & powertrain ECU controller modules', purchasePrice: 22500, sellingPrice: 28900 },
      { name: 'Sensors', description: 'Throttle position, oil pressure & hydraulic temp sensors' },
      { name: 'Relays', description: '24V high-amperage battery master & glow relays', purchasePrice: 680, sellingPrice: 950 },
      { name: 'Fuses', description: '24V heavy-duty mega & blade fuse kits', unit: 'Box', purchasePrice: 420, sellingPrice: 590 },
      { name: 'Joysticks', description: 'Proportional pilot hydraulic & electronic operator joysticks', purchasePrice: 6800, sellingPrice: 8900 },
      { name: 'Display units', description: 'IP65 ruggedized LCD machine monitor display clusters', purchasePrice: 14500, sellingPrice: 18900 },
      { name: 'Warning alarms', description: 'Heavy-duty 112dB reverse & overload travel alarms', purchasePrice: 740, sellingPrice: 1040 },
      { name: 'Work lights', description: '24V IP68 LED boom & cabin flood work lamps', purchasePrice: 1350, sellingPrice: 1840 },
    ],
  },
  {
    category: 'Cabin & Operator Parts',
    defaultHsn: '8431',
    defaultGst: 18,
    defaultUnit: 'Pcs',
    baseCost: 1900,
    items: [
      { name: 'Operator seats', description: 'Air/mechanical suspension ergonomic operator seat', purchasePrice: 12800, sellingPrice: 16500 },
      { name: 'Seat belts', description: 'Retractable high-visibility orange ROPS seat belts', purchasePrice: 1350, sellingPrice: 1820 },
      { name: 'Mirrors', description: 'Wide-angle convex cab rear & side view mirrors', purchasePrice: 920, sellingPrice: 1280 },
      { name: 'Cabin glass', description: 'ROPS/FOPS tinted tempered excavator cab glass', purchasePrice: 4600, sellingPrice: 6100 },
      { name: 'Wiper motors', description: '24V heavy-duty pantograph cabin wiper drive motor', purchasePrice: 2800, sellingPrice: 3750 },
      { name: 'Wiper blades', description: 'All-weather heavy equipment wiper blade assemblies', purchasePrice: 480, sellingPrice: 680 },
      { name: 'Door handles', description: 'Lockable heavy-duty steel cab door latch & handles', purchasePrice: 1150, sellingPrice: 1580 },
      { name: 'AC compressors', description: '24V heavy off-highway cabin air conditioning compressors', purchasePrice: 11200, sellingPrice: 14600 },
      { name: 'Cabin filters', description: 'Dust-resistant dual-stage excavator cab air filters', purchasePrice: 640, sellingPrice: 890 },
      { name: 'Control levers', description: 'Safety lock & travel pedal control lever assemblies', purchasePrice: 2450, sellingPrice: 3250 },
    ],
  },
];

function getGroupsForIndustry(businessType: string): RawCategoryGroup[] | null {
  switch (businessType) {
    case 'Automobile Industry':
      return AUTOMOBILE_GROUPS;
    case 'Industrial Machinery Industry':
      return INDUSTRIAL_MACHINERY_GROUPS;
    case 'Electrical Industry':
      return ELECTRICAL_GROUPS;
    case 'Electronics Industry':
      return ELECTRONICS_GROUPS;
    case 'Electrical and Electronics':
      return [...ELECTRICAL_GROUPS, ...ELECTRONICS_GROUPS];
    case 'Construction and Heavy Equipments':
      return CONSTRUCTION_HEAVY_GROUPS;
    default:
      return null;
  }
}

export function isIndustryBusinessType(businessType: string): boolean {
  return getGroupsForIndustry(businessType) !== null;
}

function getPrefixCode(businessType: string): string {
  switch (businessType) {
    case 'Automobile Industry':
      return 'AUT';
    case 'Industrial Machinery Industry':
      return 'IND';
    case 'Electrical Industry':
      return 'ELC';
    case 'Electronics Industry':
      return 'ELX';
    case 'Electrical and Electronics':
      return 'ELE';
    case 'Construction and Heavy Equipments':
      return 'CON';
    default:
      return 'GEN';
  }
}

export function buildIndustryCatalogRecords(params: {
  businessId: string;
  businessType: string;
  warehouseId?: string;
  preferredSupplierId?: string;
  pricingMode?: PricingMode;
}): { categories: Category[]; products: Product[] } {
  const groups = getGroupsForIndustry(params.businessType);
  if (!groups) {
    return { categories: [], products: [] };
  }

  const codePrefix = getPrefixCode(params.businessType);
  const bizSlug = params.businessId.replace(/[^a-zA-Z0-9]/g, '').slice(-6).toUpperCase();
  const categories: Category[] = [];
  const products: Product[] = [];
  const nowIso = new Date().toISOString();

  let seq = 1;
  groups.forEach((group, gIdx) => {
    categories.push({
      id: `cat_${params.businessId}_${gIdx + 1}`,
      businessId: params.businessId,
      name: group.category,
      type: 'product',
    });

    group.items.forEach((item, iIdx) => {
      const idx = seq++;
      const purchasePrice = item.purchasePrice ?? Math.round((group.baseCost + ((iIdx * 173) % 900)) / 10) * 10;
      const sellingPrice = item.sellingPrice ?? Math.round((purchasePrice * 1.32) / 10) * 10;
      const wholesalePrice = Math.round((purchasePrice * 1.18) / 10) * 10;
      const openingStock = 18 + ((idx * 7) % 45);
      const minStock = 8 + ((idx * 3) % 10);
      const maxDesiredStock = openingStock + 30;
      const barcodeNum = String(8900000000000 + ((gIdx + 1) * 100000) + idx * 137 + Math.abs(bizSlug.charCodeAt(0) || 65)).slice(0, 13);

      products.push({
        id: `prod_${params.businessId}_${idx}`,
        businessId: params.businessId,
        name: item.name,
        productCode: `${codePrefix}-${String(idx).padStart(3, '0')}`,
        sku: `${codePrefix}-${bizSlug}-${String(idx).padStart(3, '0')}`,
        barcode: barcodeNum,
        category: group.category,
        description: item.description || `${item.name} — ${group.category} (${params.businessType})`,
        purchasePrice,
        sellingPrice,
        wholesalePrice,
        gstRate: item.gstRate ?? group.defaultGst,
        hsnCode: item.hsnCode || group.defaultHsn,
        unit: item.unit || group.defaultUnit,
        openingStock,
        minStock,
        maxDesiredStock,
        preferredSupplierId: params.preferredSupplierId,
        pricingMode: params.pricingMode || 'exclusive',
        warehouseStock: params.warehouseId ? { [params.warehouseId]: openingStock } : {},
        createdAt: nowIso,
      });
    });
  });

  return { categories, products };
}

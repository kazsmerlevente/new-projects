// Fictional makes and models, loosely inspired by real cars (names, looks and logos are not copies).
// price: list price of a new car in 2026, EUR. from/to: production years. cls: repair cost class.
// body: drives the 3D shape. pop: how common it is on the used market.

export const MAKES = {
  volkner:  { name: 'Volkner',  origin: 'német',   cls: 1.25 },
  skodia:   { name: 'Skodia',   origin: 'cseh',    cls: 1.1 },
  opal:     { name: 'Opal',     origin: 'német',   cls: 1.05 },
  fordan:   { name: 'Fordan',   origin: 'amerikai', cls: 1.1 },
  suzuka:   { name: 'Suzuka',   origin: 'japán',   cls: 0.9 },
  toyoda:   { name: 'Toyoda',   origin: 'japán',   cls: 1.0 },
  renaud:   { name: 'Renaud',   origin: 'francia', cls: 1.0 },
  dacio:    { name: 'Dacio',    origin: 'román',   cls: 0.85 },
  peugo:    { name: 'Peugo',    origin: 'francia', cls: 1.05 },
  fiato:    { name: 'Fiato',    origin: 'olasz',   cls: 0.9 },
  hyundo:   { name: 'Hyundo',   origin: 'koreai',  cls: 0.95 },
  kiara:    { name: 'Kiara',    origin: 'koreai',  cls: 0.95 },
  hondo:    { name: 'Hondo',    origin: 'japán',   cls: 1.05 },
  mazdo:    { name: 'Mazdo',    origin: 'japán',   cls: 1.05 },
  bavarra:  { name: 'Bavarra',  origin: 'német',   cls: 1.9 },
  mercedor: { name: 'Mercedor', origin: 'német',   cls: 2.0 },
  audex:    { name: 'Audex',    origin: 'német',   cls: 1.85 },
  teslo:    { name: 'Teslo',    origin: 'amerikai', cls: 1.6 },
};

export const MODELS = [
  { id: 'volkner-pollo',   make: 'volkner', name: 'Pollo',    seg: 'kisautó',     body: 'hatch', price: 23500, from: 1995, to: 2026, pop: 8 },
  { id: 'volkner-golfo',   make: 'volkner', name: 'Golfo',    seg: 'kompakt',     body: 'hatch', price: 31000, from: 1995, to: 2026, pop: 12 },
  { id: 'volkner-passant', make: 'volkner', name: 'Passant',  seg: 'középkategória', body: 'wagon', price: 43000, from: 1996, to: 2026, pop: 9 },
  { id: 'volkner-tiguro',  make: 'volkner', name: 'Tiguro',   seg: 'SUV',         body: 'suv',   price: 42000, from: 2008, to: 2026, pop: 6 },
  { id: 'skodia-fabio',    make: 'skodia',  name: 'Fabio',    seg: 'kisautó',     body: 'hatch', price: 20500, from: 2000, to: 2026, pop: 10 },
  { id: 'skodia-octavio',  make: 'skodia',  name: 'Octavio',  seg: 'kompakt',     body: 'wagon', price: 30000, from: 1996, to: 2026, pop: 14 },
  { id: 'skodia-superbo',  make: 'skodia',  name: 'Superbo',  seg: 'középkategória', body: 'sedan', price: 42000, from: 2002, to: 2026, pop: 5 },
  { id: 'opal-korsa',      make: 'opal',    name: 'Korsa',    seg: 'kisautó',     body: 'hatch', price: 21000, from: 1995, to: 2026, pop: 9 },
  { id: 'opal-astro',      make: 'opal',    name: 'Astro',    seg: 'kompakt',     body: 'hatch', price: 28000, from: 1995, to: 2026, pop: 11 },
  { id: 'opal-insigno',    make: 'opal',    name: 'Insigno',  seg: 'középkategória', body: 'sedan', price: 39000, from: 2009, to: 2022, pop: 4 },
  { id: 'fordan-fiest',    make: 'fordan',  name: 'Fiest',    seg: 'kisautó',     body: 'hatch', price: 21000, from: 1995, to: 2023, pop: 8 },
  { id: 'fordan-fokus',    make: 'fordan',  name: 'Fokus',    seg: 'kompakt',     body: 'hatch', price: 29000, from: 1998, to: 2025, pop: 11 },
  { id: 'fordan-mondeon',  make: 'fordan',  name: 'Mondeon',  seg: 'középkategória', body: 'wagon', price: 40000, from: 1996, to: 2022, pop: 5 },
  { id: 'suzuka-swifty',   make: 'suzuka',  name: 'Swifty',   seg: 'kisautó',     body: 'hatch', price: 19000, from: 2005, to: 2026, pop: 10 },
  { id: 'suzuka-vitarra',  make: 'suzuka',  name: 'Vitarra',  seg: 'SUV',         body: 'suv',   price: 30000, from: 1998, to: 2026, pop: 8 },
  { id: 'suzuka-ignes',    make: 'suzuka',  name: 'Ignes',    seg: 'kisautó',     body: 'suv',   price: 18500, from: 2016, to: 2026, pop: 5 },
  { id: 'toyoda-yarin',    make: 'toyoda',  name: 'Yarin',    seg: 'kisautó',     body: 'hatch', price: 23000, from: 1999, to: 2026, pop: 8 },
  { id: 'toyoda-corollo',  make: 'toyoda',  name: 'Corollo',  seg: 'kompakt',     body: 'sedan', price: 31000, from: 1995, to: 2026, pop: 9 },
  { id: 'toyoda-rav5',     make: 'toyoda',  name: 'RAV-5',    seg: 'SUV',         body: 'suv',   price: 44000, from: 2000, to: 2026, pop: 5 },
  { id: 'renaud-clion',    make: 'renaud',  name: 'Clion',    seg: 'kisautó',     body: 'hatch', price: 21500, from: 1995, to: 2026, pop: 8 },
  { id: 'renaud-megano',   make: 'renaud',  name: 'Megano',   seg: 'kompakt',     body: 'hatch', price: 29000, from: 1996, to: 2024, pop: 7 },
  { id: 'dacio-sandor',    make: 'dacio',   name: 'Sandor',   seg: 'kisautó',     body: 'hatch', price: 15500, from: 2008, to: 2026, pop: 9 },
  { id: 'dacio-daster',    make: 'dacio',   name: 'Daster',   seg: 'SUV',         body: 'suv',   price: 21000, from: 2010, to: 2026, pop: 8 },
  { id: 'peugo-280',       make: 'peugo',   name: '280',      seg: 'kisautó',     body: 'hatch', price: 22000, from: 2012, to: 2026, pop: 6 },
  { id: 'peugo-380',       make: 'peugo',   name: '380',      seg: 'kompakt',     body: 'hatch', price: 30000, from: 2007, to: 2026, pop: 7 },
  { id: 'peugo-3800',      make: 'peugo',   name: '3800',     seg: 'SUV',         body: 'suv',   price: 38000, from: 2009, to: 2026, pop: 5 },
  { id: 'fiato-pandino',   make: 'fiato',   name: 'Pandino',  seg: 'kisautó',     body: 'hatch', price: 16500, from: 2003, to: 2026, pop: 7 },
  { id: 'fiato-cinque',    make: 'fiato',   name: 'Cinque',   seg: 'kisautó',     body: 'hatch', price: 19500, from: 2007, to: 2026, pop: 5 },
  { id: 'hyundo-i33',      make: 'hyundo',  name: 'i33',      seg: 'kompakt',     body: 'hatch', price: 27000, from: 2007, to: 2026, pop: 8 },
  { id: 'hyundo-tucsan',   make: 'hyundo',  name: 'Tucsan',   seg: 'SUV',         body: 'suv',   price: 37000, from: 2004, to: 2026, pop: 6 },
  { id: 'kiara-cido',      make: 'kiara',   name: 'Cido',     seg: 'kompakt',     body: 'hatch', price: 27000, from: 2007, to: 2026, pop: 7 },
  { id: 'kiara-sportaga',  make: 'kiara',   name: 'Sportaga', seg: 'SUV',         body: 'suv',   price: 38000, from: 2004, to: 2026, pop: 6 },
  { id: 'hondo-civix',     make: 'hondo',   name: 'Civix',    seg: 'kompakt',     body: 'hatch', price: 32000, from: 1995, to: 2026, pop: 6 },
  { id: 'hondo-crw',       make: 'hondo',   name: 'CR-W',     seg: 'SUV',         body: 'suv',   price: 45000, from: 1997, to: 2026, pop: 4 },
  { id: 'mazdo-3',         make: 'mazdo',   name: 'Mazdo 3',  seg: 'kompakt',     body: 'hatch', price: 30000, from: 2003, to: 2026, pop: 5 },
  { id: 'mazdo-cx50',      make: 'mazdo',   name: 'CX-50',    seg: 'SUV',         body: 'suv',   price: 40000, from: 2012, to: 2026, pop: 4 },
  { id: 'bavarra-b3',      make: 'bavarra', name: 'B3 Series', seg: 'prémium középkategória', body: 'sedan', price: 52000, from: 1995, to: 2026, pop: 7 },
  { id: 'bavarra-b5',      make: 'bavarra', name: 'B5 Series', seg: 'prémium felső-közép', body: 'sedan', price: 68000, from: 1995, to: 2026, pop: 4 },
  { id: 'bavarra-bx5',     make: 'bavarra', name: 'BX5',      seg: 'prémium SUV', body: 'suv',   price: 78000, from: 2000, to: 2026, pop: 3 },
  { id: 'mercedor-c',      make: 'mercedor', name: 'Klasse C', seg: 'prémium középkategória', body: 'sedan', price: 54000, from: 1995, to: 2026, pop: 6 },
  { id: 'mercedor-e',      make: 'mercedor', name: 'Klasse E', seg: 'prémium felső-közép', body: 'sedan', price: 70000, from: 1995, to: 2026, pop: 4 },
  { id: 'mercedor-glx',    make: 'mercedor', name: 'GLX',     seg: 'prémium SUV', body: 'suv',   price: 76000, from: 2015, to: 2026, pop: 2 },
  { id: 'audex-ax3',       make: 'audex',   name: 'AX3',      seg: 'prémium kompakt', body: 'hatch', price: 40000, from: 1996, to: 2026, pop: 6 },
  { id: 'audex-ax4',       make: 'audex',   name: 'AX4',      seg: 'prémium középkategória', body: 'wagon', price: 52000, from: 1995, to: 2026, pop: 6 },
  { id: 'audex-ax6',       make: 'audex',   name: 'AX6',      seg: 'prémium felső-közép', body: 'sedan', price: 69000, from: 1997, to: 2026, pop: 3 },
  { id: 'audex-qx5',       make: 'audex',   name: 'QX5',      seg: 'prémium SUV', body: 'suv',   price: 62000, from: 2008, to: 2026, pop: 4 },
  { id: 'teslo-t3',        make: 'teslo',   name: 'T3',       seg: 'elektromos',  body: 'sedan', price: 42000, from: 2019, to: 2026, pop: 4, ev: true },
  { id: 'teslo-ty',        make: 'teslo',   name: 'TY',       seg: 'elektromos SUV', body: 'suv', price: 47000, from: 2021, to: 2026, pop: 3, ev: true },
];

export const MODEL = Object.fromEntries(MODELS.map(m => [m.id, m]));

export const COLORS = [
  { name: 'fehér', hex: '#e9ebee', w: 18 }, { name: 'fekete', hex: '#1d1f24', w: 16 },
  { name: 'ezüst', hex: '#aeb4bc', w: 16 }, { name: 'szürke', hex: '#5f666f', w: 16 },
  { name: 'kék', hex: '#2f5ea8', w: 10 }, { name: 'piros', hex: '#b3262a', w: 8 },
  { name: 'sötétzöld', hex: '#2e5a43', w: 4 }, { name: 'bordó', hex: '#6d1f2c', w: 4 },
  { name: 'bézs', hex: '#c8b48e', w: 3 }, { name: 'sárga', hex: '#e0b22a', w: 2 },
  { name: 'narancs', hex: '#d9682a', w: 2 },
];

export const COMPONENTS = {
  motor:   { name: 'Motor',        w: 0.24 },
  valto:   { name: 'Váltó',        w: 0.14 },
  futomu:  { name: 'Futómű',       w: 0.12 },
  fek:     { name: 'Fékek',        w: 0.08 },
  karossz: { name: 'Karosszéria',  w: 0.18 },
  belter:  { name: 'Belső tér',    w: 0.10 },
  elektr:  { name: 'Elektronika',  w: 0.08 },
  gumi:    { name: 'Gumik',        w: 0.06 },
};

// Faults. cost: base repair cost in EUR for a class 1.0 car. hit: component damage it implies.
// hide: chance it is hidden from a buyer who only looks. min age: shows up from this age (years).
export const FAULTS = [
  { id: 'vezerles',  comp: 'motor',   name: 'Esedékes vezérlés-csere',           cost: 450,  hit: 12, hide: 0.8, age: 5 },
  { id: 'olajfogy',  comp: 'motor',   name: 'Olajfogyasztás, kopott dugattyúgyűrűk', cost: 1600, hit: 30, hide: 0.9, age: 10 },
  { id: 'hengerfej', comp: 'motor',   name: 'Hengerfej-tömítés hiba',           cost: 1300, hit: 40, hide: 0.85, age: 8 },
  { id: 'turbo',     comp: 'motor',   name: 'Turbófeltöltő kopás',              cost: 1100, hit: 28, hide: 0.75, age: 6 },
  { id: 'injektor',  comp: 'motor',   name: 'Hibás injektor',                   cost: 520,  hit: 15, hide: 0.7, age: 6 },
  { id: 'dpf',       comp: 'motor',   name: 'Eltömődött részecskeszűrő',        cost: 900,  hit: 14, hide: 0.7, age: 5 },
  { id: 'kettos',    comp: 'valto',   name: 'Kopott kettőstömegű lendkerék',    cost: 1150, hit: 25, hide: 0.75, age: 6 },
  { id: 'kuplung',   comp: 'valto',   name: 'Csúszó kuplung',                   cost: 650,  hit: 20, hide: 0.5, age: 5 },
  { id: 'automata',  comp: 'valto',   name: 'Rángató automata váltó',           cost: 2400, hit: 45, hide: 0.65, age: 8 },
  { id: 'lengo',     comp: 'futomu',  name: 'Kopott lengőkar-szilentek',        cost: 380,  hit: 18, hide: 0.6, age: 6 },
  { id: 'lengcsill', comp: 'futomu',  name: 'Folyó lengéscsillapítók',          cost: 420,  hit: 20, hide: 0.55, age: 7 },
  { id: 'fektarcsa', comp: 'fek',     name: 'Elkopott féktárcsák és betétek',   cost: 320,  hit: 30, hide: 0.4, age: 3 },
  { id: 'fekcso',    comp: 'fek',     name: 'Korrodált fékcsövek',              cost: 280,  hit: 25, hide: 0.8, age: 12 },
  { id: 'rozsda',    comp: 'karossz', name: 'Rozsdás küszöb és kerékív',        cost: 950,  hit: 30, hide: 0.3, age: 12 },
  { id: 'horpadas',  comp: 'karossz', name: 'Horpadások, karcok',               cost: 550,  hit: 18, hide: 0.05, age: 1 },
  { id: 'baleset',   comp: 'karossz', name: 'Rosszul javított baleseti kár',    cost: 1800, hit: 35, hide: 0.85, age: 2 },
  { id: 'kopottbel', comp: 'belter',  name: 'Kopott, foltos kárpit',            cost: 380,  hit: 25, hide: 0.05, age: 6 },
  { id: 'beazas',    comp: 'belter',  name: 'Beázás, dohos szag',               cost: 600,  hit: 30, hide: 0.7, age: 8 },
  { id: 'klima',     comp: 'elektr',  name: 'Nem hűt a klíma',                  cost: 480,  hit: 20, hide: 0.65, age: 5 },
  { id: 'elektrhiba',comp: 'elektr',  name: 'Időszakos elektromos hiba',        cost: 700,  hit: 30, hide: 0.85, age: 6 },
  { id: 'kmora',     comp: 'elektr',  name: 'Visszatekert kilométeróra',        cost: 0,   hit: 0,  hide: 0.9, age: 8, odo: true },
  { id: 'gumik',     comp: 'gumi',    name: 'Elhasznált gumiabroncsok',         cost: 340,  hit: 50, hide: 0.1, age: 2 },
];
export const FAULT = Object.fromEntries(FAULTS.map(f => [f.id, f]));

export const FIRST_NAMES = ['Gábor', 'Zoltán', 'László', 'Péter', 'Tamás', 'Attila', 'Krisztina', 'Andrea', 'Erzsébet', 'Katalin', 'István', 'Balázs', 'Dóra', 'Zsófia', 'Ferenc', 'Norbert', 'Edit', 'Márk', 'Bence', 'Judit'];
export const LAST_NAMES = ['Nagy', 'Kovács', 'Tóth', 'Szabó', 'Horváth', 'Varga', 'Kiss', 'Molnár', 'Németh', 'Farkas', 'Balogh', 'Papp', 'Takács', 'Juhász', 'Lakatos', 'Mészáros', 'Oláh', 'Simon', 'Rácz', 'Fekete'];

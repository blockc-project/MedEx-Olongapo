/**
 * Medicine types and names offered as dropdowns in the merchant "Add Medicine" form.
 * Edit these lists to add or remove options. Merchants can always pick "Other"
 * to type a name that is not listed.
 */

export interface MedicineType {
  type: string;
  /** Pre-tick "Requires prescription" when this type is chosen (merchant can untick). */
  rxByDefault: boolean;
  names: string[];
}

export const MEDICINE_TYPES: MedicineType[] = [
  {
    type: 'Antibiotic – Penicillin',
    rxByDefault: true,
    names: ['Amoxicillin', 'Ampicillin', 'Cloxacillin', 'Dicloxacillin', 'Penicillin V'],
  },
  {
    type: 'Antibiotic – Others',
    rxByDefault: true,
    names: ['Azithromycin', 'Cefalexin', 'Ciprofloxacin', 'Clarithromycin', 'Co-trimoxazole', 'Doxycycline', 'Metronidazole'],
  },
  {
    type: 'Pain & Fever',
    rxByDefault: false,
    names: ['Paracetamol', 'Ibuprofen', 'Mefenamic Acid', 'Naproxen', 'Celecoxib'],
  },
  {
    type: 'Cough & Cold',
    rxByDefault: false,
    names: ['Carbocisteine', 'Ambroxol', 'Guaifenesin', 'Dextromethorphan', 'Phenylephrine + Paracetamol'],
  },
  {
    type: 'Allergy (Antihistamine)',
    rxByDefault: false,
    names: ['Cetirizine', 'Loratadine', 'Diphenhydramine', 'Chlorphenamine'],
  },
  {
    type: 'Blood Pressure',
    rxByDefault: true,
    names: ['Losartan', 'Amlodipine', 'Metoprolol', 'Captopril'],
  },
  {
    type: 'Diabetes',
    rxByDefault: true,
    names: ['Metformin', 'Gliclazide', 'Glimepiride', 'Insulin'],
  },
  {
    type: 'Cholesterol',
    rxByDefault: true,
    names: ['Atorvastatin', 'Simvastatin', 'Rosuvastatin'],
  },
  {
    type: 'Asthma & Breathing',
    rxByDefault: true,
    names: ['Salbutamol', 'Salbutamol Nebule', 'Budesonide', 'Montelukast'],
  },
  {
    type: 'Stomach & Digestion',
    rxByDefault: false,
    names: ['Loperamide', 'Omeprazole', 'Oral Rehydration Salts', 'Aluminum Hydroxide + Magnesium Hydroxide'],
  },
  {
    type: 'Vitamins & Supplements',
    rxByDefault: false,
    names: ['Ascorbic Acid (Vitamin C)', 'Multivitamins', 'Ferrous Sulfate', 'Folic Acid', 'Calcium + Vitamin D'],
  },
];

export const OTHER_OPTION = '__other__';

/** Finds the medicine type for a saved product name, or null if it is not in the list. */
export function findMedicineTypeByName(name: string | undefined): MedicineType | null {
  const n = (name || '').trim().toLowerCase();
  if (!n) return null;
  return MEDICINE_TYPES.find((t) => t.names.some((x) => x.toLowerCase() === n)) || null;
}

/** Unit / pack size choices, grouped for the dropdown. */
export const UNIT_OPTION_GROUPS: Array<{ group: string; units: string[] }> = [
  {
    group: 'Tablets & Capsules',
    units: [
      'Tablet',
      'Capsule',
      'Strip of 10 tablets',
      'Strip of 10 capsules',
      'Box of 20 tablets',
      'Box of 21 capsules',
      'Box of 30 tablets',
      'Box of 100 tablets',
      'Box of 100 capsules',
    ],
  },
  {
    group: 'Liquids & Others',
    units: [
      'Bottle 60 ml',
      'Bottle 120 ml',
      'Bottle 500 ml',
      'Sachet',
      'Nebule',
      'Box of 10 nebules',
      'Tube 15 g',
      'Vial',
      'Ampule',
      'Inhaler',
    ],
  },
  {
    group: 'Packs & Items',
    units: ['Piece', 'Unit', 'Bar', 'Bottle', 'Pair', 'Roll', 'Pack of 10', 'Pack of 24', 'Pack of 80', 'Box of 50'],
  },
];

export const ALL_UNITS = UNIT_OPTION_GROUPS.flatMap((g) => g.units);

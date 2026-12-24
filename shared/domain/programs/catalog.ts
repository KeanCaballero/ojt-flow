export interface ProgramOption {
  name: string;
  suggestedHours?: number;
}

export interface ProgramCategory {
  id: string;
  label: string;
  programs: readonly ProgramOption[];
}

export const OTHER_PROGRAM_VALUE = '__other__';

export const PROGRAM_CATEGORIES: readonly ProgramCategory[] = [
  {
    id: 'business',
    label: 'Business, Accountancy & Management',
    programs: [
      { name: 'BS Accountancy (BSA)', suggestedHours: 400 },
      { name: 'BS Management Accounting (BSMA)', suggestedHours: 400 },
      { name: 'BS Business Administration (BSBA)', suggestedHours: 300 },
      { name: 'BS Entrepreneurship', suggestedHours: 300 },
      { name: 'BS Office Administration (BSOA)', suggestedHours: 300 },
      { name: 'BS Real Estate Management', suggestedHours: 300 },
    ],
  },
  {
    id: 'computing',
    label: 'Computing & Information Technology',
    programs: [
      { name: 'BS Information Technology (BSIT)', suggestedHours: 486 },
      { name: 'BS Computer Science (BSCS)', suggestedHours: 486 },
      { name: 'BS Information Systems (BSIS)', suggestedHours: 486 },
      { name: 'BS Entertainment & Multimedia Computing', suggestedHours: 486 },
    ],
  },
  {
    id: 'healthcare',
    label: 'Healthcare & Allied Health',
    programs: [
      { name: 'BS Nursing (BSN)', suggestedHours: 1000 },
      { name: 'BS Medical Technology (BSMT)', suggestedHours: 1000 },
      { name: 'BS Pharmacy', suggestedHours: 1000 },
      { name: 'BS Physical Therapy (BSPT)', suggestedHours: 1000 },
      { name: 'BS Radiologic Technology', suggestedHours: 1000 },
      { name: 'BS Psychology', suggestedHours: 300 },
      { name: 'BS Nutrition & Dietetics', suggestedHours: 600 },
    ],
  },
  {
    id: 'hospitality',
    label: 'Hospitality, Tourism & Culinary',
    programs: [
      { name: 'BS Hospitality Management (BSHM)', suggestedHours: 600 },
      { name: 'BS Tourism Management (BSTM)', suggestedHours: 600 },
      { name: 'BS Culinary Management', suggestedHours: 600 },
    ],
  },
  {
    id: 'engineering',
    label: 'Engineering & Architecture',
    programs: [
      { name: 'BS Civil Engineering (BSCE)', suggestedHours: 240 },
      { name: 'BS Electrical Engineering (BSEE)', suggestedHours: 240 },
      { name: 'BS Mechanical Engineering (BSME)', suggestedHours: 240 },
      { name: 'BS Electronics Engineering (BSECE)', suggestedHours: 240 },
      { name: 'BS Industrial Engineering (BSIE)', suggestedHours: 300 },
      { name: 'BS Computer Engineering (BSCpE)', suggestedHours: 300 },
      { name: 'BS Architecture (BSArch)', suggestedHours: 300 },
    ],
  },
  {
    id: 'education',
    label: 'Education & Teaching',
    programs: [
      { name: 'Bachelor of Elementary Education (BEEd)', suggestedHours: 360 },
      { name: 'Bachelor of Secondary Education (BSEd)', suggestedHours: 360 },
      { name: 'Bachelor of Early Childhood Education (BECEd)', suggestedHours: 360 },
      { name: 'Bachelor of Physical Education (BPEd)', suggestedHours: 360 },
    ],
  },
  {
    id: 'criminology_public',
    label: 'Criminology & Public Service',
    programs: [
      { name: 'BS Criminology (BSCrim)', suggestedHours: 540 },
      { name: 'BS Public Administration', suggestedHours: 300 },
      { name: 'BS Social Work (BSSW)', suggestedHours: 1000 },
    ],
  },
  {
    id: 'arts_comms',
    label: 'Arts, Communication & Humanities',
    programs: [
      { name: 'BA Communication', suggestedHours: 300 },
      { name: 'BS Multimedia Arts (BMMA)', suggestedHours: 300 },
      { name: 'BA Political Science', suggestedHours: 200 },
      { name: 'BFA Fine Arts / Visual Design', suggestedHours: 300 },
    ],
  },
  {
    id: 'sciences_agri',
    label: 'Sciences, Maritime & Agriculture',
    programs: [
      { name: 'BS Agriculture', suggestedHours: 400 },
      { name: 'BS Biology', suggestedHours: 240 },
      { name: 'BS Chemistry', suggestedHours: 240 },
      { name: 'BS Marine Transportation / Engineering', suggestedHours: 1000 },
    ],
  },
] as const;

export const ALL_PROGRAM_OPTIONS: readonly ProgramOption[] = PROGRAM_CATEGORIES.flatMap(
  (category) => category.programs,
);

export function findProgramOption(value: string): ProgramOption | undefined {
  const normalized = value.trim().toLowerCase();
  if (!normalized) return undefined;
  return ALL_PROGRAM_OPTIONS.find((item) => item.name.toLowerCase() === normalized);
}

export function isKnownProgram(value: string): boolean {
  return Boolean(findProgramOption(value));
}

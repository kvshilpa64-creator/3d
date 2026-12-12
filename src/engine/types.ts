export type InstitutionalCategory =
  | 'academic_building'
  | 'faculty_area'
  | 'student_facility'
  | 'classroom'
  | 'laboratory'
  | 'examination_block'
  | 'transportation'
  | 'hostel'
  | 'placement_center'
  | 'event_facility'
  | 'infrastructure_utility'
  | 'administrative_office';

export const CATEGORY_LABELS: Record<InstitutionalCategory, string> = {
  academic_building: 'Academic Buildings',
  faculty_area: 'Faculty Department Areas',
  student_facility: 'Student Facilities',
  classroom: 'Classrooms',
  laboratory: 'Laboratories',
  examination_block: 'Examination Blocks',
  transportation: 'Transportation Facilities',
  hostel: 'Hostel Buildings',
  placement_center: 'Placement & Training Centres',
  event_facility: 'Event Facilities',
  infrastructure_utility: 'Infrastructure & Utilities',
  administrative_office: 'Administrative Offices',
};

export type OperationalState =
  | 'normal'
  | 'degraded'
  | 'failed'
  | 'recovering'
  | 'recovered';

export type FailureImpactLevel = 'none' | 'primary' | 'secondary' | 'tertiary';

export type FailureType =
  | 'power_outage'
  | 'network_collapse'
  | 'hvac_thermal'
  | 'water_disruption'
  | 'structural_lockdown'
  | 'transport_gridlock';

export const FAILURE_TYPE_LABELS: Record<FailureType, string> = {
  power_outage: 'Electrical Power Supply Failure',
  network_collapse: 'Core Network & Fiber Collapse',
  hvac_thermal: 'Thermal / Chiller Plant Failure',
  water_disruption: 'Water & Cooling Supply Disruption',
  structural_lockdown: 'Facility Structural / Safety Lockdown',
  transport_gridlock: 'Campus Transit & Access Disruption',
};

export type DependencyType =
  | 'power'
  | 'network'
  | 'water_hvac'
  | 'access_logistics'
  | 'academic_workflow';

export const DEPENDENCY_TYPE_LABELS: Record<DependencyType, string> = {
  power: 'Power Grid',
  network: 'Fiber & IT Network',
  water_hvac: 'Water & Chilled HVAC',
  access_logistics: 'Transit & Physical Access',
  academic_workflow: 'Academic & Operational Workflow',
};

export type DependencyCriticality = 'hard' | 'soft';

export type EdgeSimulationState =
  | 'nominal'
  | 'propagating_failure'
  | 'severed'
  | 'recovering'
  | 'restored';

export interface RoomData {
  id: string;
  name: string;
  code: string;
  roomType: string;
  capacity: number;
  state: OperationalState;
  criticality: 'standard' | 'high';
}

export interface FloorData {
  id: string;
  level: number;
  name: string;
  elevationLabel: string;
  state: OperationalState;
  occupancy: number;
  capacity: number;
  rooms: RoomData[];
}

export interface ConstraintRule {
  id: string;
  label: string;
  requiredDependencyType: DependencyType;
  minimumHealthyRatio: number; // 0..1 required fraction of incoming dependencies of this type
  failureImpact: 'fail' | 'degrade';
  satisfied: boolean;
  violationReason?: string;
}

export interface RecoveryOption {
  id: string;
  label: string;
  description: string;
  mitigatesFailureTypes: FailureType[];
  mitigatesDependencyTypes: DependencyType[];
  restorationMode: 'full_restore' | 'bypass_redundancy';
  estimatedMinutes: number;
}

export interface ComponentMetrics {
  powerLoadKw: number;
  networkMbps: number;
  occupancy: number;
  maxCapacity: number;
  backupReservePct: number;
}

export type ArchitecturalStyle =
  | 'modern_academic'
  | 'glass_pavilion'
  | 'lab_industrial'
  | 'substation_yard'
  | 'cooling_plant'
  | 'network_noc'
  | 'hostel_tower'
  | 'auditorium_dome'
  | 'transit_terminal'
  | 'admin_chancellery';

export interface InstitutionalComponent {
  id: string;
  code: string;
  name: string;
  category: InstitutionalCategory;
  architecturalStyle: ArchitecturalStyle;
  position: [number, number]; // [x, z] campus coordinates in meters-like units
  footprint: [number, number]; // [width, depth]
  rotationY: number;
  floors: FloorData[];
  state: OperationalState;
  impactLevel: FailureImpactLevel;
  waveDepth: number; // -1 when unaffected, 0 for primary root, 1+ for cascade
  activeFailureType: FailureType | null;
  constraints: ConstraintRule[];
  recoveryOptions: RecoveryOption[];
  appliedRecoveryIds: string[];
  metrics: ComponentMetrics;
  description: string;
}

export interface DependencyEdge {
  id: string;
  sourceId: string;
  targetId: string;
  dependencyType: DependencyType;
  criticality: DependencyCriticality;
  label: string;
  activeState: EdgeSimulationState;
}

export interface ActiveFault {
  id: string;
  componentId: string;
  failureType: FailureType;
  injectedAtStep: number;
}

export interface CascadePathStep {
  fromId: string;
  fromName: string;
  toId: string;
  toName: string;
  dependencyType: DependencyType;
  edgeId: string;
  wave: number;
  resultingState: OperationalState;
  violatedConstraint: string;
}

export interface SimulationSnapshot {
  isRunning: boolean;
  isPaused: boolean;
  currentWave: number;
  maxWave: number;
  mode: 'normal' | 'failure_cascade' | 'recovery';
  activeFaults: ActiveFault[];
  cascadePaths: CascadePathStep[];
  affectedComponentIds: string[];
  recoveredComponentIds: string[];
  unresolvedViolationsCount: number;
  lastEventMessage: string;
}

export interface SelectionTarget {
  componentId: string;
  floorId?: string | null;
  roomId?: string | null;
}

export type CameraPreset = 'campus_overview' | 'isometric_north' | 'utility_corridor' | 'academic_quad';

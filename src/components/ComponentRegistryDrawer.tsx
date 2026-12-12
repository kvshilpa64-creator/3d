import React, { useState } from 'react';
import { Plus, Trash2, X, Link2 } from 'lucide-react';
import {
  ArchitecturalStyle,
  CATEGORY_LABELS,
  DEPENDENCY_TYPE_LABELS,
  DependencyCriticality,
  DependencyEdge,
  DependencyType,
  InstitutionalCategory,
  InstitutionalComponent,
} from '../engine/types';

interface ComponentRegistryDrawerProps {
  mode: 'registry' | 'dependencies';
  components: InstitutionalComponent[];
  dependencies: DependencyEdge[];
  onAddComponent: (comp: InstitutionalComponent, initialUpstreamId?: string, initialDepType?: DependencyType) => void;
  onUpdateComponentName: (id: string, name: string, floorsCount: number) => void;
  onDeleteComponent: (id: string) => void;
  onAddDependency: (edge: DependencyEdge) => void;
  onDeleteDependency: (id: string) => void;
  onFocusComponent: (id: string) => void;
  onClose: () => void;
}

const STYLE_BY_CATEGORY: Record<InstitutionalCategory, ArchitecturalStyle> = {
  academic_building: 'modern_academic',
  faculty_area: 'modern_academic',
  student_facility: 'glass_pavilion',
  classroom: 'glass_pavilion',
  laboratory: 'lab_industrial',
  examination_block: 'modern_academic',
  transportation: 'transit_terminal',
  hostel: 'hostel_tower',
  placement_center: 'glass_pavilion',
  event_facility: 'auditorium_dome',
  infrastructure_utility: 'substation_yard',
  administrative_office: 'admin_chancellery',
};

export const ComponentRegistryDrawer: React.FC<ComponentRegistryDrawerProps> = ({
  mode,
  components,
  dependencies,
  onAddComponent,
  onUpdateComponentName,
  onDeleteComponent,
  onAddDependency,
  onDeleteDependency,
  onFocusComponent,
  onClose,
}) => {
  // Add Component form state
  const [newName, setNewName] = useState('');
  const [newCode, setNewCode] = useState('');
  const [newCategory, setNewCategory] = useState<InstitutionalCategory>('laboratory');
  const [newFloors, setNewFloors] = useState(5);
  const [newX, setNewX] = useState(0);
  const [newZ, setNewZ] = useState(0);
  const [upstreamId, setUpstreamId] = useState(components[0]?.id ?? '');
  const [upstreamDepType, setUpstreamDepType] = useState<DependencyType>('power');

  // Add Dependency form state
  const [depSource, setDepSource] = useState(components[0]?.id ?? '');
  const [depTarget, setDepTarget] = useState(components[3]?.id ?? components[1]?.id ?? '');
  const [depType, setDepType] = useState<DependencyType>('power');
  const [depCriticality, setDepCriticality] = useState<DependencyCriticality>('hard');
  const [depLabel, setDepLabel] = useState('');

  // Inline edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editFloors, setEditFloors] = useState(2);

  const compMap = new Map(components.map((c) => [c.id, c]));

  const handleCreateComponent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const id = `comp-${Date.now()}`;
    const code = newCode.trim() || `SYS-${String(components.length + 1).padStart(2, '0')}`;
    const assignedLevel = Math.max(1, Math.min(6, newFloors));
    const floors = [
      {
        id: `${id}-f${assignedLevel}`,
        level: assignedLevel,
        name: `Level ${assignedLevel} Operations`,
        elevationLabel: `Level ${assignedLevel}`,
        state: 'normal' as const,
        occupancy: 60,
        capacity: 100,
        rooms: [
          {
            id: `${id}-r-a`,
            name: `Suite ${assignedLevel}01`,
            code: `${code}-A`,
            roomType: CATEGORY_LABELS[newCategory],
            capacity: 50,
            state: 'normal' as const,
            criticality: 'high' as const,
          },
          {
            id: `${id}-r-b`,
            name: `Suite ${assignedLevel}02`,
            code: `${code}-B`,
            roomType: CATEGORY_LABELS[newCategory],
            capacity: 50,
            state: 'normal' as const,
            criticality: 'standard' as const,
          },
        ],
      },
    ];

    const comp: InstitutionalComponent = {
      id,
      code,
      name: newName.trim(),
      category: newCategory,
      architecturalStyle: STYLE_BY_CATEGORY[newCategory],
      position: [Math.max(-8, Math.min(8, Number(newX) || 0)), Math.max(-4, Math.min(4, Number(newZ) || 0))],
      footprint: [6.2, 10.4],
      rotationY: 0,
      floors,
      state: 'normal',
      impactLevel: 'none',
      waveDepth: -1,
      activeFailureType: null,
      constraints: upstreamId
        ? [
            {
              id: `c-${id}`,
              label: `Required ${DEPENDENCY_TYPE_LABELS[upstreamDepType]}`,
              requiredDependencyType: upstreamDepType,
              minimumHealthyRatio: 1,
              failureImpact: 'fail',
              satisfied: true,
            },
          ]
        : [],
      recoveryOptions: [
        {
          id: `rec-${id}`,
          label: `Restore ${code} Redundant Feed`,
          description: 'Engages local backup protocol and clears component constraint violation.',
          mitigatesFailureTypes: ['power_outage', 'network_collapse', 'hvac_thermal', 'water_disruption', 'structural_lockdown', 'transport_gridlock'],
          mitigatesDependencyTypes: [upstreamDepType],
          restorationMode: 'full_restore',
          estimatedMinutes: 5,
        },
      ],
      appliedRecoveryIds: [],
      metrics: {
        powerLoadKw: 320,
        networkMbps: 2500,
        occupancy: 60,
        maxCapacity: 100,
        backupReservePct: 65,
      },
      description: `Added institutional ${CATEGORY_LABELS[newCategory].toLowerCase()} synchronized with the 3D digital twin.`,
    };

    onAddComponent(comp, upstreamId || undefined, upstreamDepType);
    setNewName('');
    setNewCode('');
  };

  const handleCreateDependency = (e: React.FormEvent) => {
    e.preventDefault();
    if (!depSource || !depTarget || depSource === depTarget) return;
    onAddDependency({
      id: `dep-${Date.now()}`,
      sourceId: depSource,
      targetId: depTarget,
      dependencyType: depType,
      criticality: depCriticality,
      label: depLabel.trim() || `${DEPENDENCY_TYPE_LABELS[depType]} Link`,
      activeState: 'nominal',
    });
    setDepLabel('');
  };

  return (
    <aside className="fixed top-16 left-4 bottom-36 z-20 w-[410px] max-w-[92vw] bg-[#0B1120]/96 border border-slate-700/90 rounded-xl shadow-2xl flex flex-col overflow-hidden">
      <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between">
        <div>
          <h2 className="text-sm font-semibold text-white">
            {mode === 'registry' ? 'Institutional Components Registry' : 'Dependency & Constraint Graph'}
          </h2>
          <p className="text-xs text-slate-400">
            Changes sync immediately to the 3D campus and simulation engine.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Drawer"
          className="p-1.5 text-slate-400 hover:text-white rounded-md hover:bg-slate-800 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-5">
        {mode === 'registry' ? (
          <>
            {/* Add Component Form */}
            <form onSubmit={handleCreateComponent} className="space-y-2.5 pb-4 border-b border-slate-800">
              <h3 className="text-xs font-semibold text-slate-200">
                Add Institutional Component to 3D Campus
              </h3>
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="text"
                  placeholder="Code (e.g. LAB-09)"
                  value={newCode}
                  onChange={(e) => setNewCode(e.target.value)}
                  className="h-8 px-2.5 text-xs bg-slate-900 border border-slate-700 rounded-md text-slate-100"
                />
                <input
                  type="text"
                  required
                  placeholder="Component Name"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="col-span-2 h-8 px-2.5 text-xs bg-slate-900 border border-slate-700 rounded-md text-slate-100"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value as InstitutionalCategory)}
                  className="h-8 px-2 text-xs bg-slate-900 border border-slate-700 rounded-md text-slate-100"
                >
                  {(Object.keys(CATEGORY_LABELS) as InstitutionalCategory[]).map((cat) => (
                    <option key={cat} value={cat}>
                      {CATEGORY_LABELS[cat]}
                    </option>
                  ))}
                </select>
                <div className="flex items-center gap-1.5">
                  <label className="text-[11px] text-slate-400 whitespace-nowrap">Floors</label>
                  <input
                    type="number"
                    min={1}
                    max={5}
                    value={newFloors}
                    onChange={(e) => setNewFloors(Number(e.target.value))}
                    className="w-full h-8 px-2 text-xs bg-slate-900 border border-slate-700 rounded-md text-slate-100 font-mono-tabular"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="flex items-center gap-1.5">
                  <label className="text-[11px] text-slate-400">X</label>
                  <input
                    type="number"
                    min={-35}
                    max={35}
                    value={newX}
                    onChange={(e) => setNewX(Number(e.target.value))}
                    className="w-full h-8 px-2 text-xs bg-slate-900 border border-slate-700 rounded-md text-slate-100 font-mono-tabular"
                  />
                </div>
                <div className="flex items-center gap-1.5">
                  <label className="text-[11px] text-slate-400">Z</label>
                  <input
                    type="number"
                    min={-35}
                    max={35}
                    value={newZ}
                    onChange={(e) => setNewZ(Number(e.target.value))}
                    className="w-full h-8 px-2 text-xs bg-slate-900 border border-slate-700 rounded-md text-slate-100 font-mono-tabular"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={upstreamId}
                  onChange={(e) => setUpstreamId(e.target.value)}
                  className="h-8 px-2 text-xs bg-slate-900 border border-slate-700 rounded-md text-slate-100"
                >
                  <option value="">No Upstream Dependency</option>
                  {components.map((c) => (
                    <option key={c.id} value={c.id}>
                      Depends on: {c.code}
                    </option>
                  ))}
                </select>
                <select
                  value={upstreamDepType}
                  onChange={(e) => setUpstreamDepType(e.target.value as DependencyType)}
                  className="h-8 px-2 text-xs bg-slate-900 border border-slate-700 rounded-md text-slate-100"
                >
                  {(Object.keys(DEPENDENCY_TYPE_LABELS) as DependencyType[]).map((dt) => (
                    <option key={dt} value={dt}>
                      {DEPENDENCY_TYPE_LABELS[dt]}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="submit"
                className="w-full h-8 text-xs font-semibold bg-cyan-500 hover:bg-cyan-400 text-slate-950 rounded-md flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Component to Digital Twin</span>
              </button>
            </form>

            {/* Existing Components List with Edit / Delete */}
            <div className="space-y-2">
              <h3 className="text-xs font-semibold text-slate-200">
                Active Institutional Systems ({components.length})
              </h3>
              {components.map((c) => {
                const isEditing = editingId === c.id;
                return (
                  <div
                    key={c.id}
                    className="p-2.5 rounded-md bg-slate-900/75 border border-slate-800 text-xs space-y-2"
                  >
                    {isEditing ? (
                      <div className="space-y-2">
                        <input
                          type="text"
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          className="w-full h-7 px-2 text-xs bg-slate-950 border border-slate-700 rounded text-slate-100"
                        />
                        <div className="flex items-center justify-between gap-2">
                          <label className="text-[11px] text-slate-400">
                            Floors:
                            <input
                              type="number"
                              min={1}
                              max={5}
                              value={editFloors}
                              onChange={(e) => setEditFloors(Number(e.target.value))}
                              className="ml-2 w-14 h-7 px-2 bg-slate-950 border border-slate-700 rounded text-slate-100 font-mono-tabular"
                            />
                          </label>
                          <div className="flex gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                onUpdateComponentName(c.id, editName, editFloors);
                                setEditingId(null);
                              }}
                              className="px-2.5 py-1 bg-cyan-500 text-slate-950 font-semibold rounded cursor-pointer"
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="px-2.5 py-1 bg-slate-800 text-slate-300 rounded cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => onFocusComponent(c.id)}
                          className="text-left min-w-0 cursor-pointer"
                        >
                          <div className="font-medium text-slate-100 hover:text-cyan-300 truncate">
                            {c.code} · {c.name}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            {CATEGORY_LABELS[c.category]} · {c.floors.length} floor(s) · {c.state}
                          </div>
                        </button>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(c.id);
                              setEditName(c.name);
                              setEditFloors(c.floors.length);
                            }}
                            className="px-2 py-1 text-[11px] bg-slate-800 hover:bg-slate-700 text-slate-200 rounded cursor-pointer"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteComponent(c.id)}
                            aria-label={`Remove ${c.name}`}
                            className="p-1 text-slate-400 hover:text-rose-400 rounded cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </>
        ) : (
          <>
            {/* Add Dependency Link Form */}
            <form onSubmit={handleCreateDependency} className="space-y-2.5 pb-4 border-b border-slate-800">
              <h3 className="text-xs font-semibold text-slate-200">
                Model New Dependency Connection
              </h3>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={depSource}
                  onChange={(e) => setDepSource(e.target.value)}
                  className="h-8 px-2 text-xs bg-slate-900 border border-slate-700 rounded-md text-slate-100"
                >
                  {components.map((c) => (
                    <option key={c.id} value={c.id}>
                      From: {c.code}
                    </option>
                  ))}
                </select>
                <select
                  value={depTarget}
                  onChange={(e) => setDepTarget(e.target.value)}
                  className="h-8 px-2 text-xs bg-slate-900 border border-slate-700 rounded-md text-slate-100"
                >
                  {components.map((c) => (
                    <option key={c.id} value={c.id}>
                      To: {c.code}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={depType}
                  onChange={(e) => setDepType(e.target.value as DependencyType)}
                  className="h-8 px-2 text-xs bg-slate-900 border border-slate-700 rounded-md text-slate-100"
                >
                  {(Object.keys(DEPENDENCY_TYPE_LABELS) as DependencyType[]).map((dt) => (
                    <option key={dt} value={dt}>
                      {DEPENDENCY_TYPE_LABELS[dt]}
                    </option>
                  ))}
                </select>
                <select
                  value={depCriticality}
                  onChange={(e) => setDepCriticality(e.target.value as DependencyCriticality)}
                  className="h-8 px-2 text-xs bg-slate-900 border border-slate-700 rounded-md text-slate-100"
                >
                  <option value="hard">Hard Dependency (Fail)</option>
                  <option value="soft">Soft Dependency (Degrade)</option>
                </select>
              </div>
              <input
                type="text"
                placeholder="Connection label (optional)"
                value={depLabel}
                onChange={(e) => setDepLabel(e.target.value)}
                className="w-full h-8 px-2.5 text-xs bg-slate-900 border border-slate-700 rounded-md text-slate-100"
              />
              <button
                type="submit"
                className="w-full h-8 text-xs font-semibold bg-cyan-500 hover:bg-cyan-400 text-slate-950 rounded-md flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Link2 className="w-3.5 h-3.5" />
                <span>Add Dependency Link</span>
              </button>
            </form>

            {/* List of Active Dependencies */}
            <div className="space-y-1.5">
              <h3 className="text-xs font-semibold text-slate-200">
                Modeled Dependency Links ({dependencies.length})
              </h3>
              {dependencies.map((d) => {
                const src = compMap.get(d.sourceId);
                const tgt = compMap.get(d.targetId);
                if (!src || !tgt) return null;
                return (
                  <div
                    key={d.id}
                    className="px-2.5 py-2 rounded-md bg-slate-900/75 border border-slate-800 text-xs flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-slate-100 font-medium truncate">
                        {src.code} → {tgt.code} · {DEPENDENCY_TYPE_LABELS[d.dependencyType]}
                      </div>
                      <div className="text-[11px] text-slate-400 truncate">
                        {d.label} · {d.criticality} · <span className="font-mono-tabular">{d.activeState}</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteDependency(d.id)}
                      aria-label={`Delete dependency ${d.label}`}
                      className="p-1 text-slate-400 hover:text-rose-400 rounded cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    </aside>
  );
};

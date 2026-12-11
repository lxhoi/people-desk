"use client";

import {
  CalendarDays,
  ChevronDown,
  ChevronUp,
  CircleUserRound,
  Filter,
  ListFilter,
  MapPin,
  EllipsisVertical,
  Search,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import React, { useEffect, useRef, useState } from "react";
import { useToast } from "@/components/providers";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input, Select } from "@/components/ui/input";
import { useClickOutside } from "@/components/ui/use-click-outside";
import { cn } from "@/lib/utils";

export type FilterClause = { id: string; field: string; operator: string; values: string[]; join?: "AND" | "OR"; negated?: boolean };
export type FilterField = { id: string; label: string; type: "text" | "select" | "date"; options?: string[]; optionLabels?: Record<string, string>; operators?: string[] };
type SavedView = { id: string; name: string; clauses: FilterClause[]; owner: "system" | "personal" | "shared"; creator: string };

const BUILT_IN_VIEWS: Record<string, SavedView[]> = {
  jobs: [
    { id: "my-jobs", name: "My Jobs", clauses: [], owner: "system", creator: "System" },
  ],
  candidates: [{ id: "my-candidates", name: "My Candidates", clauses: [], owner: "system", creator: "System" }],
  leave: [{ id: "my-jobs", name: "All requests", clauses: [], owner: "system", creator: "System" }],
};

const FIELD_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  status: ListFilter,
  title: Search,
  name: CircleUserRound,
  department: Tag,
  type: Tag,
  location: MapPin,
  candidate: CircleUserRound,
  person: CircleUserRound,
  outcome: ListFilter,
  date: CalendarDays,
  created: CalendarDays,
  from: CalendarDays,
};

function newId() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`;
}

function operatorLabel(operator: string) {
  return operator === "equals" ? "is" : operator;
}

export function matchesFilters<T>(item: T, clauses: FilterClause[], fields: FilterField[]) {
  const matchesClause = (clause: FilterClause) => {
    const field = fields.find((candidate) => candidate.id === clause.field);
    if (!field) return true;
    const raw = (item as Record<string, unknown>)[field.id];
    const value = raw == null ? "" : String(raw).toLowerCase();
    const normalizeDate = (date: string) => date.replace(/^(\d{2})\/(\d{2})\/(\d{4})$/, "$3-$2-$1").toLowerCase();
    const choices = clause.values.map((choice) => (field.type === "date" ? normalizeDate(choice) : choice.toLowerCase()));
    if (!choices.length) return true;
    let result = clause.operator === "contains" ? choices.some((choice) => value.includes(choice))
      : clause.operator === "does not contain" ? choices.every((choice) => !value.includes(choice))
      : clause.operator === "is after" ? value > choices[0]
      : clause.operator === "is before" ? value < choices[0]
      : clause.operator === "is not" ? !choices.includes(value)
      : choices.includes(value);
    if (clause.negated) result = !result;
    return result;
  };
  return clauses.slice(1).reduce((result, clause) => clause.join === "OR" ? result || matchesClause(clause) : result && matchesClause(clause), clauses.length ? matchesClause(clauses[0]) : true);
}

export function SavedFilterBar({
  scope,
  fields,
  clauses,
  onClausesChange,
  onUndoClear,
  canSeeShared = false,
  onViewChange,
  compact = false,
}: {
  scope: "jobs" | "candidates" | "leave" | string;
  fields: FilterField[];
  clauses: FilterClause[];
  onClausesChange: (next: FilterClause[]) => void;
  onUndoClear?: (previous: FilterClause[]) => void;
  canSeeShared?: boolean;
  onViewChange?: (viewId: string) => void;
  compact?: boolean;
}) {
  const { notify, notifyAction } = useToast();
  const [savedViews, setSavedViews] = useState<SavedView[]>(BUILT_IN_VIEWS[scope] ?? BUILT_IN_VIEWS.candidates);
  const [activeView, setActiveView] = useState("new");
  const [collapsed, setCollapsed] = useState(false);
  const [advanced, setAdvanced] = useState(false);
  const [editor, setEditor] = useState<"new" | string | null>(null);
  const [editField, setEditField] = useState(fields[0]?.id ?? "");
  const [editOperator, setEditOperator] = useState("equals");
  const [editValues, setEditValues] = useState<string[]>([]);
  const [valueText, setValueText] = useState("");
  const [valueDrafts, setValueDrafts] = useState<Record<string, string>>({});
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saveOpen, setSaveOpen] = useState(false);
  const [saveName, setSaveName] = useState("");
  const savePanelRef = useRef<HTMLDivElement>(null);
  useClickOutside(savePanelRef, saveOpen, () => setSaveOpen(false), "[data-save-filter-trigger]");
  const [deleteTarget, setDeleteTarget] = useState<SavedView | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deletedViewIds, setDeletedViewIds] = useState<Set<string>>(new Set());
  const [loaded, setLoaded] = useState(false);
  const activeSavedView = savedViews.find((view) => view.id === activeView);
  const baseline = activeSavedView?.clauses ?? [];
  const isDirty = Boolean(activeSavedView && JSON.stringify(clauses) !== JSON.stringify(baseline));
  const showFilterAction = activeView === "new"
    ? clauses.length > 0
    : Boolean(activeSavedView && activeSavedView.owner !== "system");
  const field = fields.find((item) => item.id === editField) ?? fields[0];
  const scopePrefix = scope === "jobs" ? "Job’s" : scope === "candidates" ? "Candidate’s" : scope === "leave" ? "Leave request’s" : "Record’s";
  const operators = field?.operators ?? (field?.type === "text" ? ["contains", "does not contain", "equals", "is not"] : ["equals", "is not"]);
  const canSaveName = saveName.trim().length > 0 && saveName.trim().length <= 30 && !savedViews.some((view) => view.name.toLowerCase() === saveName.trim().toLowerCase());

  useEffect(() => {
    try {
      const stored = localStorage.getItem(`saved-filter-views:${scope}`);
      if (stored) {
        const parsed = JSON.parse(stored) as SavedView[] | { views?: SavedView[]; deletedViewIds?: string[] };
        const builtIns = BUILT_IN_VIEWS[scope] ?? BUILT_IN_VIEWS.candidates;
        const hiddenIds = Array.isArray(parsed) ? [] : parsed.deletedViewIds ?? [];
        const customViews = Array.isArray(parsed) ? parsed : parsed.views ?? [];
        // Hydrate browser storage after mount to avoid a server/client storage mismatch.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setDeletedViewIds(new Set(hiddenIds));
        setSavedViews([...builtIns.filter((view) => !hiddenIds.includes(view.id) && !customViews.some((custom) => custom.id === view.id)), ...customViews.filter((view) => view.owner !== "system" && !(scope === "jobs" && view.id === "epd"))]);
      }
    } catch {
      // Keep the built-in views when local storage is unavailable or malformed.
    }
    setLoaded(true);
  }, [scope]);

  useEffect(() => {
    if (!loaded) return;
    const custom = savedViews.filter((view) => view.owner !== "system");
    localStorage.setItem(`saved-filter-views:${scope}`, JSON.stringify({ views: custom, deletedViewIds: [...deletedViewIds] }));
  }, [deletedViewIds, loaded, savedViews, scope]);

  const openEditor = (target: "new" | FilterClause) => {
    const selectedField = target === "new" ? fields[0] : fields.find((item) => item.id === target.field);
    setEditor(target === "new" ? "new" : target.id);
    setEditingId(target === "new" ? null : target.id);
    setEditField(target === "new" ? fields[0]?.id ?? "" : target.field);
    setEditOperator(target === "new" ? "equals" : target.operator);
    setEditValues(target === "new" || selectedField?.type !== "select" ? [] : target.values);
    setValueText(target !== "new" && selectedField?.type !== "select" ? target.values.join(", ") : "");
  };

  const applyClause = () => {
    const values = [...editValues, ...valueText.split(",").map((item) => item.trim()).filter(Boolean)];
    if (!field || !values.length) return;
    const clause = { id: editingId ?? newId(), field: field.id, operator: editOperator, values };
    onClausesChange(editingId ? clauses.map((item) => item.id === editingId ? clause : item) : [...clauses, clause]);
    setEditor(null);
  };

  const updateClause = (id: string, update: Partial<FilterClause>) => onClausesChange(clauses.map((clause) => clause.id === id ? { ...clause, ...update } : clause));
  const addConditionValue = (id: string) => {
    const value = valueDrafts[id]?.trim();
    if (!value) return;
    const clause = clauses.find((item) => item.id === id);
    if (!clause) return;
    updateClause(id, { values: [...clause.values, value] });
    setValueDrafts((items) => ({ ...items, [id]: "" }));
  };

  const chooseView = (view: SavedView) => {
    setActiveView(view.id);
    onViewChange?.(view.id);
    onClausesChange(view.clauses.map((clause) => ({ ...clause, values: [...clause.values] })));
    setEditor(null);
  };

  const saveAsNew = () => {
    if (!canSaveName) return;
    const view: SavedView = { id: newId(), name: saveName.trim(), clauses: clauses.map((clause) => ({ ...clause, values: [...clause.values] })), owner: "personal", creator: "You" };
    setSavedViews((items) => [...items, view]);
    setActiveView(view.id);
    onViewChange?.(view.id);
    setSaveOpen(false);
    setSaveName("");
    notify("Filter saved");
  };

  const saveChanges = () => {
    if (!activeSavedView || activeSavedView.owner === "system") return;
    setSavedViews((items) => items.map((view) => view.id === activeView ? { ...view, clauses: clauses.map((clause) => ({ ...clause, values: [...clause.values] })) } : view));
    notify("Filter changes saved");
  };

  const clearFilters = () => {
    const previous = clauses.map((clause) => ({ ...clause, values: [...clause.values] }));
    onClausesChange([]);
    if (activeView !== "new") setActiveView("new");
    onViewChange?.("new");
    if (previous.length) notifyAction("Filters cleared", "Undo", () => onUndoClear?.(previous));
    else notify("Filters cleared");
  };

  const confirmDelete = () => {
    if (!deleteTarget || deleteTarget.owner === "system") return;
    const removed = deleteTarget;
    setSavedViews((items) => items.filter((view) => view.id !== removed.id));
    if ((BUILT_IN_VIEWS[scope] ?? []).some((view) => view.id === removed.id)) {
      setDeletedViewIds((items) => new Set([...items, removed.id]));
    }
    setActiveView("new");
    onViewChange?.("new");
    onClausesChange([]);
    setDeleteDialogOpen(false);
    setDeleteTarget(null);
    notify(`Filter '${removed.name}' deleted`);
  };

  return (
    <section className={cn("relative", compact ? "border-b border-[#e7e1f7] pb-2" : "rounded-xl border border-[#e7e1f7] bg-white shadow-sm")} aria-label="Saved filters">
      <div className={cn("flex min-h-12 flex-wrap items-center justify-between gap-2", compact ? "bg-transparent px-0" : "rounded-t-xl border-b border-[#e7e1f7] bg-[#f6f4fb] px-4")}>
        <div className="flex min-w-0 flex-wrap items-center gap-1">
          <button type="button" aria-current={activeView === "new" ? "page" : undefined} onClick={() => { setActiveView("new"); onViewChange?.("new"); }} className={cn("inline-flex min-h-10 items-center gap-2 rounded-t-lg px-3 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#613ae5]", activeView === "new" ? "-mb-px border border-b-white border-[#e7e1f7] bg-white text-[#29213d]" : "text-[#625878] hover:bg-white/70 active:bg-[#efeafd]")}>
            <Filter className="h-4 w-4 text-[#613ae5]" /> New Filter
          </button>
          {savedViews.filter((view) => view.owner === "system" || (view.owner === "shared" && canSeeShared) || (view.owner === "personal" && view.creator === "You")).map((view) => (
            <React.Fragment key={view.id}>
              <span className="h-5 w-px bg-[#e7e1f7]" aria-hidden="true" />
              <button type="button" aria-current={activeView === view.id ? "page" : undefined} onClick={() => chooseView(view)} className={cn("inline-flex min-h-10 items-center gap-1.5 rounded-lg px-3 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#613ae5]", activeView === view.id ? "bg-white text-[#29213d] shadow-sm ring-1 ring-[#e7e1f7]" : "text-[#625878] hover:bg-white/70 hover:text-[#29213d] active:bg-[#efeafd]")}>{view.name}{activeView === view.id && isDirty ? <span className="h-1.5 w-1.5 rounded-full bg-[#613ae5]" aria-label="Unsaved changes" title="Unsaved changes" /> : null}</button>
            </React.Fragment>
          ))}
          <button type="button" data-save-filter-trigger onClick={() => { setSaveName(""); setSaveOpen((value) => !value); }} className="ml-1 inline-flex min-h-9 items-center rounded-lg border border-[#dfd8f7] bg-white px-3 text-sm font-semibold text-[#613ae5] shadow-sm hover:bg-[#f4f0ff] active:bg-[#efeafd] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#613ae5]">+ Save as New</button>
          {compact ? <div className="relative"><Button type="button" variant="secondary" size="sm" data-filter-editor-trigger onClick={() => openEditor("new")} className="min-h-9"><Filter className="h-4 w-4" />+ Filter</Button>{editor === "new" ? <FilterEditor fields={fields} field={field} editField={editField} setEditField={setEditField} operators={operators} operator={editOperator} setOperator={setEditOperator} options={field?.options} optionLabels={field?.optionLabels} values={editValues} setValues={setEditValues} valueText={valueText} setValueText={setValueText} onApply={applyClause} onCancel={() => setEditor(null)} /> : null}</div> : null}
        </div>
        <div className="flex items-center gap-2 pr-1">
          <button type="button" role="switch" aria-checked={advanced} onClick={() => setAdvanced((value) => !value)} className="inline-flex min-h-9 items-center gap-2 rounded-md px-2 text-sm font-medium text-[#625878] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#613ae5]"><span>Advanced</span><span className={cn("relative h-5 w-9 shrink-0 rounded-full transition-colors", advanced ? "bg-[#613ae5]" : "bg-[#e7e1f7]")}><span className={cn("absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform", advanced ? "translate-x-4" : "translate-x-0")} /></span></button>
          <button type="button" aria-label={collapsed ? "Expand filter bar" : "Collapse filter bar"} onClick={() => setCollapsed((value) => !value)} className="grid h-9 w-9 place-items-center rounded-lg text-[#613ae5] hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#613ae5]">{collapsed ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />}</button>
        </div>
      </div>

      {!collapsed ? <>
        {advanced ? <div className={cn("grid gap-3", compact ? "pt-3" : "p-3 sm:p-4")} aria-label="Advanced filter conditions">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Select aria-label="Filter logic" value={clauses[0]?.join === "OR" ? "OR" : "AND"} onChange={(event) => onClausesChange(clauses.map((clause) => ({ ...clause, join: event.target.value as "AND" | "OR" })))} className="h-8 w-[150px] border-[#898795] bg-white px-2.5 text-xs font-semibold text-[#29213d]"><option value="AND">All are true:</option><option value="OR">Any are true:</option></Select>
              <details className="relative"><summary aria-label="Root filter options" className="grid h-8 w-8 cursor-pointer list-none place-items-center rounded-md text-[#625878] hover:bg-[#f1f1f4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#613ae5]"><EllipsisVertical className="h-4 w-4" /></summary><div role="menu" className="absolute left-0 top-9 z-30 grid min-w-40 gap-1 rounded-lg border border-[#898795] bg-white p-1.5 shadow-lg"><button type="button" role="menuitem" onClick={() => { onClausesChange([]); }} className="rounded-md px-3 py-2 text-left text-xs text-[#29213d] hover:bg-[#f4f0ff]">Clear conditions</button></div></details>
            </div>
            {showFilterAction ? <button type="button" aria-label={activeView === "new" ? "Clear filters" : "Delete saved filter"} title={activeView === "new" ? "Clear filters" : "Delete saved filter"} onClick={() => { if (activeView === "new") clearFilters(); else if (activeSavedView) { setDeleteTarget(activeSavedView); setDeleteDialogOpen(true); } }} className="grid h-8 w-8 place-items-center rounded-md text-[#b4233b] hover:bg-[#fff5f6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#613ae5]"><Trash2 className="h-4 w-4" /></button> : null}
          </div>

          <div className="grid gap-3">
            {clauses.map((clause) => {
              const clauseField = fields.find((item) => item.id === clause.field);
              const Icon = FIELD_ICONS[clause.field] ?? Filter;
              const label = clause.field === "title" ? `${scopePrefix} Title` : clause.field === "hiringTeam" ? `${scopePrefix} Hiring Manager` : `${scopePrefix} ${clauseField?.label ?? clause.field}`;
              return <div key={clause.id} className="ml-2 border-l border-[#898795] pl-4 sm:ml-5 sm:pl-5">
                <div className="flex flex-wrap items-center gap-2">
                  <button type="button" data-filter-editor-trigger onClick={() => openEditor(clause)} className="inline-flex min-h-8 items-center gap-2 rounded-md border border-[#898795] bg-white px-2.5 text-xs font-semibold text-[#29213d] hover:bg-[#f6f4fb] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#613ae5]"><Icon className="h-3.5 w-3.5 text-[#625878]" />{label}</button>
                  <details className="relative"><summary aria-label={`Options for ${clauseField?.label ?? clause.field}`} className="grid h-8 w-8 cursor-pointer list-none place-items-center rounded-md text-[#625878] hover:bg-[#f1f1f4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#613ae5]"><EllipsisVertical className="h-4 w-4" /></summary><div role="menu" className="absolute left-0 top-9 z-30 grid min-w-44 gap-1 rounded-lg border border-[#898795] bg-white p-1.5 shadow-lg"><button type="button" role="menuitem" onClick={() => updateClause(clause.id, { negated: !clause.negated })} className="rounded-md px-3 py-2 text-left text-xs text-[#29213d] hover:bg-[#f4f0ff]">{clause.negated ? "Remove NOT group" : "Wrap in NOT group"}</button><button type="button" role="menuitem" data-filter-editor-trigger onClick={() => openEditor("new")} className="rounded-md px-3 py-2 text-left text-xs text-[#29213d] hover:bg-[#f4f0ff]">Add condition</button><button type="button" role="menuitem" onClick={() => onClausesChange(clauses.filter((item) => item.id !== clause.id))} className="rounded-md px-3 py-2 text-left text-xs text-[#9f2338] hover:bg-[#fff5f6]">Remove field</button></div></details>
                </div>
                <div className={cn("ml-3 mt-1.5 border-l pl-4 sm:ml-5", clause.negated ? "border-[#898795]" : "border-transparent")}>
                  {clause.negated ? <div className="mb-1.5 inline-flex min-h-7 items-center rounded-md bg-[#f0f0f3] px-2.5 text-xs font-medium text-[#29213d]">The following is not true:</div> : null}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Select aria-label={`${clauseField?.label ?? clause.field} operator`} value={clause.operator} onChange={(event) => updateClause(clause.id, { operator: event.target.value })} className="h-8 w-[90px] border-[#898795] bg-white px-2 text-xs text-[#29213d]"><option value="equals">is</option><option value="is not">is not</option><option value="contains">contains</option><option value="does not contain">does not contain</option></Select>
                    {clause.values.map((value, index) => <React.Fragment key={`${value}-${index}`}>{index > 0 ? <span className="px-1 text-[10px] font-bold text-[#625878]">OR</span> : null}<span className="inline-flex min-h-8 items-center gap-2 rounded-md border border-[#898795] bg-white px-2.5 text-xs text-[#29213d]">{clauseField?.optionLabels?.[value] ?? value}<button type="button" aria-label={`Remove ${value}`} onClick={() => updateClause(clause.id, { values: clause.values.filter((item, itemIndex) => itemIndex !== index) })} className="grid h-5 w-5 place-items-center rounded text-[#625878] hover:bg-[#f6f4fb] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#613ae5]"><X className="h-3 w-3" /></button></span></React.Fragment>)}
                    <Input aria-label={`Add ${clauseField?.label ?? clause.field} value`} list={clauseField?.options?.length ? `advanced-options-${scope}-${clause.id}` : undefined} value={valueDrafts[clause.id] ?? ""} onChange={(event) => setValueDrafts((items) => ({ ...items, [clause.id]: event.target.value }))} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); addConditionValue(clause.id); } }} onBlur={() => addConditionValue(clause.id)} placeholder={clause.field === "hiringTeam" ? "Search for user…" : clause.values.length ? "Add value…" : "Enter value…"} className="h-8 w-[min(210px,100%)] border-[#898795] bg-white text-xs text-[#29213d] placeholder:text-[#625878]" />
                    {clauseField?.options?.length ? <datalist id={`advanced-options-${scope}-${clause.id}`}>{clauseField.options.map((option) => <option key={option} value={option}>{clauseField.optionLabels?.[option] ?? option}</option>)}</datalist> : null}
                    <details className="relative"><summary aria-label={`More condition options for ${clauseField?.label ?? clause.field}`} className="grid h-8 w-8 cursor-pointer list-none place-items-center rounded-md text-[#625878] hover:bg-[#f1f1f4] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#613ae5]"><EllipsisVertical className="h-4 w-4" /></summary><div role="menu" className="absolute left-0 top-9 z-30 grid min-w-40 gap-1 rounded-lg border border-[#898795] bg-white p-1.5 shadow-lg"><button type="button" role="menuitem" onClick={() => updateClause(clause.id, { negated: !clause.negated })} className="rounded-md px-3 py-2 text-left text-xs text-[#29213d] hover:bg-[#f4f0ff]">{clause.negated ? "Remove NOT" : "Wrap in NOT"}</button><button type="button" role="menuitem" onClick={() => onClausesChange(clauses.filter((item) => item.id !== clause.id))} className="rounded-md px-3 py-2 text-left text-xs text-[#9f2338] hover:bg-[#fff5f6]">Remove condition</button></div></details>
                  </div>
                </div>
                {editor === clause.id ? <FilterEditor fields={fields} field={field} editField={editField} setEditField={setEditField} operators={operators} operator={editOperator} setOperator={setEditOperator} options={field?.options} optionLabels={field?.optionLabels} values={editValues} setValues={setEditValues} valueText={valueText} setValueText={setValueText} onApply={applyClause} onCancel={() => setEditor(null)} /> : null}
              </div>;
            })}
            {!compact ? <Button type="button" variant="ghost" data-filter-editor-trigger onClick={() => openEditor("new")} className="h-8 w-fit px-3 text-xs font-semibold text-[#5147bd]">+ Add Field to Match</Button> : null}
          </div>
          {isDirty ? <div className="flex justify-end gap-2 border-t border-[#e7e1f7] pt-3">{activeSavedView?.owner !== "system" ? <Button type="button" variant="secondary" size="sm" onClick={saveChanges}>Save changes</Button> : null}<Button type="button" variant="ghost" size="sm" onClick={() => activeSavedView && chooseView(activeSavedView)}>Discard</Button></div> : null}
          {editor === "new" ? <FilterEditor fields={fields} field={field} editField={editField} setEditField={setEditField} operators={operators} operator={editOperator} setOperator={setEditOperator} options={field?.options} optionLabels={field?.optionLabels} values={editValues} setValues={setEditValues} valueText={valueText} setValueText={setValueText} onApply={applyClause} onCancel={() => setEditor(null)} /> : null}
        </div> : <div className={cn("flex flex-wrap items-center gap-2", compact ? "pt-2" : "min-h-[68px] p-4")}>
          {!compact ? <div className="relative">
            <Button type="button" data-filter-editor-trigger onClick={() => openEditor("new")} className="min-h-9 rounded-lg bg-[#613ae5] px-3.5 text-sm text-white hover:bg-[#512ed0] active:bg-[#512ed0] focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#613ae5]"><Filter className="h-4 w-4" />{advanced ? "+ Add Field to Match" : "+ Filter"}</Button>
            {editor === "new" ? <FilterEditor fields={fields} field={field} editField={editField} setEditField={setEditField} operators={operators} operator={editOperator} setOperator={setEditOperator} options={field?.options} optionLabels={field?.optionLabels} values={editValues} setValues={setEditValues} valueText={valueText} setValueText={setValueText} onApply={applyClause} onCancel={() => setEditor(null)} /> : null}
          </div> : null}
          {clauses.map((clause, clauseIndex) => {
            const clauseField = fields.find((item) => item.id === clause.field);
            const Icon = FIELD_ICONS[clause.field] ?? Filter;
            return <div key={clause.id} className="relative flex flex-wrap items-center gap-2">
              {advanced && clauseIndex > 0 ? <Select aria-label={`Join condition ${clauseIndex + 1}`} value={clause.join ?? "AND"} onChange={(event) => updateClause(clause.id, { join: event.target.value as "AND" | "OR" })} className="h-8 w-[76px] px-2 text-xs font-bold"><option>AND</option><option>OR</option></Select> : null}
              {advanced && clause.negated ? <span className="basis-full pl-5 text-xs font-semibold text-[#625878]">The following is not true:</span> : null}
              {advanced ? <button type="button" aria-pressed={Boolean(clause.negated)} onClick={() => updateClause(clause.id, { negated: !clause.negated })} className={cn("min-h-8 rounded-md border px-2 text-xs font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#613ae5]", clause.negated ? "border-[#613ae5] bg-[#efeafd] text-[#5147bd]" : "border-[#e1e2e8] bg-white text-[#625878]")}>NOT</button> : null}
              <div className={cn("group flex min-h-9 max-w-full flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border border-[#dfd8f7] bg-[#f4f0ff] px-3 py-1.5 text-sm text-[#29213d] hover:border-[#613ae5] focus-within:ring-2 focus-within:ring-[#613ae5]", advanced && clause.negated ? "ml-5 border-l-2 border-l-[#613ae5]" : "")} title={`${clauseField?.label ?? clause.field} ${operatorLabel(clause.operator)} ${clause.values.join(" OR ")}`}>
                <button type="button" data-filter-editor-trigger onClick={() => openEditor(clause)} aria-label={`Edit ${clauseField?.label ?? clause.field} filter`} className="inline-flex min-h-8 flex-wrap items-center gap-2 rounded-sm text-left active:bg-[#efeafd] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#613ae5]"><Icon className="h-4 w-4 shrink-0 text-[#613ae5]" /><strong className="text-[#29213d]">{clauseField?.label ?? clause.field}</strong><em className="text-[#613ae5]">{operatorLabel(clause.operator)}</em>{clause.values.map((value, index) => <React.Fragment key={`${value}-${index}`}>{index ? <span className="rounded-md bg-[#efeafd] px-1.5 py-0.5 text-[11px] font-bold text-[#625878]">OR</span> : null}<span className="break-words text-[#29213d]">{clauseField?.optionLabels?.[value] ?? value}</span></React.Fragment>)}</button>
                <button type="button" aria-label={`Remove ${clauseField?.label ?? clause.field} filter`} onClick={() => onClausesChange(clauses.filter((item) => item.id !== clause.id))} className="ml-1 grid h-8 w-8 shrink-0 place-items-center rounded-md text-[#625878] opacity-0 transition-opacity hover:bg-white hover:text-[#29213d] active:bg-[#efeafd] focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#613ae5] group-hover:opacity-100"><X className="h-3.5 w-3.5" /></button>
              </div>
              {editor === clause.id ? <FilterEditor fields={fields} field={field} editField={editField} setEditField={setEditField} operators={operators} operator={editOperator} setOperator={setEditOperator} options={field?.options} optionLabels={field?.optionLabels} values={editValues} setValues={setEditValues} valueText={valueText} setValueText={setValueText} onApply={applyClause} onCancel={() => setEditor(null)} /> : null}
            </div>;
          })}
          <div className="ml-auto flex items-center gap-1">
            {isDirty ? <>{activeSavedView?.owner !== "system" ? <Button type="button" variant="secondary" size="sm" onClick={saveChanges}>Save changes</Button> : null}<Button type="button" variant="ghost" size="sm" onClick={() => activeSavedView && chooseView(activeSavedView)}>Discard</Button></> : null}
            {showFilterAction ? <button type="button" aria-label={activeView === "new" ? "Clear filters" : "Delete saved filter"} title={activeView === "new" ? "Clear filters" : "Delete saved filter"} onClick={() => { if (activeView === "new") clearFilters(); else if (activeSavedView) { setDeleteTarget(activeSavedView); setDeleteDialogOpen(true); } }} className="grid h-9 w-9 place-items-center rounded-lg text-[#b4233b] hover:bg-[#fff5f6] active:bg-[#efeafd] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#613ae5]"><Trash2 className="h-4 w-4" /></button> : null}
          </div>
        </div>
      }</> : null}

      {saveOpen ? <div ref={savePanelRef} className="absolute left-4 top-[52px] z-40 w-[min(360px,calc(100vw-40px))] rounded-xl border border-[#e7e1f7] bg-white p-4 shadow-xl" role="dialog" aria-label="Save filter as new"><label htmlFor={`saved-filter-name-${scope}`} className="mb-2 block text-sm font-semibold text-[#29213d]">Filter name</label><Input autoFocus id={`saved-filter-name-${scope}`} value={saveName} maxLength={30} onChange={(event) => setSaveName(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && canSaveName) saveAsNew(); if (event.key === "Escape") setSaveOpen(false); }} placeholder="Enter a name" aria-invalid={saveName.length > 0 && !canSaveName} aria-describedby={`saved-filter-hint-${scope}`} className="h-9"/><p id={`saved-filter-hint-${scope}`} className={cn("mt-1.5 text-xs", saveName.length > 0 && !canSaveName ? "text-[#b4233b]" : "text-[#625878]")}>{saveName.length > 30 ? "Name must be 30 characters or fewer." : savedViews.some((view) => view.name.toLowerCase() === saveName.trim().toLowerCase()) ? "A filter with this name already exists." : `${saveName.length}/30`}</p><div className="mt-3 flex justify-end gap-2"><Button type="button" size="sm" variant="secondary" onClick={() => setSaveOpen(false)}>Cancel</Button><Button type="button" size="sm" onClick={saveAsNew} disabled={!canSaveName}>Save</Button></div></div> : null}

      <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}><DialogContent className="max-w-md"><DialogHeader><DialogTitle>Delete filter &apos;{deleteTarget?.name}&apos;?</DialogTitle><DialogDescription>This only removes the saved view, not any data.</DialogDescription></DialogHeader><DialogFooter><Button variant="secondary" onClick={() => setDeleteDialogOpen(false)}>Cancel</Button><Button variant="danger" onClick={confirmDelete}>Delete</Button></DialogFooter></DialogContent></Dialog>
    </section>
  );
}

function FilterEditor({
  fields, field, editField, setEditField, operators, operator, setOperator, options, optionLabels, values, setValues, valueText, setValueText, onApply, onCancel,
}: {
  fields: FilterField[]; field?: FilterField; editField: string; setEditField: (value: string) => void; operators: string[]; operator: string; setOperator: (value: string) => void; options?: string[]; optionLabels?: Record<string, string>; values: string[]; setValues: (value: string[]) => void; valueText: string; setValueText: (value: string) => void; onApply: () => void; onCancel: () => void;
}) {
  const editorRef = useRef<HTMLDivElement>(null);
  useClickOutside(editorRef, true, onCancel, "[data-filter-editor-trigger]");

  return (
    <div ref={editorRef} onKeyDown={(event) => { if (event.key === "Escape") onCancel(); }} className="absolute left-0 top-[calc(100%+8px)] z-40 grid w-[min(340px,calc(100vw-40px))] gap-3 rounded-xl border border-[#e7e1f7] bg-white p-4 shadow-xl" role="dialog" aria-label="Edit filter">
      <label className="grid gap-1 text-xs font-semibold text-[#625878]">Field
        <Select autoFocus value={editField} onChange={(event) => { setEditField(event.target.value); setOperator("equals"); setValues([]); setValueText(""); }} className="h-9 text-sm">{fields.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}</Select>
      </label>
      <label className="grid gap-1 text-xs font-semibold text-[#625878]">Operator
        <Select value={operator} onChange={(event) => setOperator(event.target.value)} className="h-9 text-sm">{operators.map((item) => <option key={item} value={item}>{operatorLabel(item)}</option>)}</Select>
      </label>
      <div className="grid gap-1 text-xs font-semibold text-[#625878]">Value
        {options?.length ? (
          <div className="grid max-h-36 gap-1 overflow-y-auto rounded-lg border border-[#e7e1f7] p-2">
            {options.map((option) => <label key={option} className="flex min-h-8 items-center gap-2 rounded-md px-1 text-sm font-medium text-[#29213d] hover:bg-[#f4f0ff]"><input type="checkbox" checked={values.includes(option)} onChange={(event) => setValues(event.target.checked ? [...values, option] : values.filter((item) => item !== option))} className="h-4 w-4 accent-[#613ae5]" />{optionLabels?.[option] ?? option}</label>)}
          </div>
        ) : (
          <Input type="text" value={valueText} onChange={(event) => setValueText(event.target.value)} placeholder={field?.type === "date" ? "dd/mm/yyyy" : "Separate multiple values with commas"} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); onApply(); } }} className="h-9 text-sm" />
        )}
      </div>
      <p className="text-xs text-[#625878]">Multiple values match any value (OR).</p>
      <div className="flex justify-end gap-2"><Button type="button" size="sm" variant="secondary" onClick={onCancel}>Cancel</Button><Button type="button" size="sm" onClick={onApply} disabled={!values.length && !valueText.trim()}>Apply filter</Button></div>
    </div>
  );
}
